import { type Arena, type Member, alive, buildOf, inPlay, movementStats, still } from './arena';
import { area, originAttack } from './damage';
import { interactions } from './interactions';
import { move } from './move';
import { clockMember } from './party';
import { inputSchema, type Input } from './schemas';
import { fire } from './weapons';

/** Enqueue one newer input for a connected seat, dropping the oldest frame on overflow. */
export function enqueue(a: Arena, id: string, frame: Input): boolean {
  const m = a.members.get(id);
  if (!m || !m.view.connected || !inPlay(m) || a.world.phase === 'victory' || a.world.phase === 'defeat')
    return false;
  const incoming = inputSchema.safeParse(frame);
  if (!incoming.success || incoming.data.seq <= m.seq) return false;
  m.seq = frame.seq;
  if (m.queue.length >= 6) m.queue.shift();
  m.queue.push(incoming.data);
  m.lastInput = a.tick;
  return true;
}
/** Advance a participant one tick. Movement precedes weapon use, then contextual interaction. */
export function readInput(a: Arena, m: Member) {
  const p = m.view;
  clockMember(a, m);
  const frame = m.queue.shift() ?? (a.tick - m.lastInput > 6 ? still(p) : m.frame);
  m.frame = frame;
  p.ack = frame.seq;
  if (p.state === 'dead') return;
  const interact = !!frame.interact && !(p.held & 16);
  const objects = { world: a.world, decor: m.decor };
  const wasGrounded = p.grounded;
  const skillTicks = p.skillTicks;
  if (alive(m)) {
    move(p, frame, a.scene, movementStats(m), buildOf(m).mobility, objects);
    if (!skillTicks && p.skillTicks > 0 && frame.moveSkill === 'slam') m.slam = true;
    if (!wasGrounded && p.grounded && m.slam) {
      m.slam = false;
      if (!a.activity.rules.weaponsOnly && (a.inBattle || a.training)) {
        const attack = originAttack(m, 'spell', { id: -1 }, 0, p);
        attack.heavy = true;
        attack.stun = 28;
        a.fx('shock', p, 5, 14, { owner: p.id });
        area(a, attack, p, 5, 145);
      }
    }
    if (!wasGrounded && p.grounded) a.fx('jump', p, 0.5, 8, { owner: p.id });
    if (p.dodgeTicks === 8) a.fx('dash', p, 0.5, 10, { owner: p.id });
  } else {
    p.yaw = frame.yaw;
    p.pitch = frame.pitch;
    move(p, still(p), a.scene, {}, [], objects);
  }
  if (!p.connected) return;
  if (a.world.phase !== 'postmatch' && m.data.talkingTo == null && !(a.training && interact))
    fire(a, m, frame);
  if (alive(m)) interactions(a, m, interact);
}
