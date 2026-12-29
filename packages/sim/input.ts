import type { Point } from '../content/layout';
import type { Mobility, Player } from './types';
import { type Arena, type Member, alive, buildOf, inPlay, movementStats, still } from './arena';
import { area, areaRadius, originAttack } from './damage';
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
const xyz = (p: Point): [number, number, number] => [p.x, p.y, p.z];
const heldTravel = (skill?: Mobility) => skill === 'glide' || skill === 'wallRun';

// Keep the same record for an entire glide or wall run. Only its start
// and release need to cross the wire, even if the player holds for minutes.
function traversal(p: Player, tick: number, used: ReturnType<typeof move>, from?: [number, number, number]) {
  const cue = p.traversal;
  if (cue) {
    if (
      !p.connected ||
      cue.slot !== p.active ||
      tick >= (cue.end ?? Infinity) ||
      (p.grounded && cue.skill !== 'teleport')
    )
      delete p.traversal;
    else if (cue.end == null) {
      if (cue.skill === used) return;
      cue.end = tick + 3;
    }
  }
  if (!used || !p.connected || (p.grounded && used !== 'teleport')) return;
  const skill = typeof used === 'object' ? used.skill : used;
  const current: NonNullable<Player['traversal']> = { skill, slot: p.active, start: tick };
  p.traversal = current;
  if (heldTravel(skill)) return;
  current.end = tick + (skill === 'teleport' ? 13 : skill === 'slam' ? 52 : p.dodgeTicks);
  if (from) current.from = from;
  if (typeof used === 'object') current.to = xyz(used.anchor);
  else if (skill === 'teleport') current.to = xyz(p);
}

/** Advance a participant one tick. Movement precedes weapon use, then contextual interaction. */
export function readInput(a: Arena, m: Member) {
  const p = m.view;
  clockMember(a, m);
  const frame = m.queue.shift() ?? (a.tick - m.lastInput > 6 ? still(p) : m.frame);
  m.frame = frame;
  p.ack = frame.seq;
  if (p.state !== 'alive' || !p.connected) delete p.traversal;
  if (p.state === 'dead') return;
  const interact = !!frame.interact && !(p.held & 16);
  if (alive(m)) advanceMovement(a, m, frame);
  else {
    p.yaw = frame.yaw;
    p.pitch = frame.pitch;
    move(p, still(p), a.scene, {}, [], { world: a.world, decor: m.decor });
  }
  if (!p.connected) return;
  if (a.world.phase !== 'postmatch' && m.data.talkingTo == null && !(a.training && interact))
    fire(a, m, frame);
  if (alive(m)) interactions(a, m, interact);
}

function advanceMovement(a: Arena, m: Member, frame: Input) {
  const p = m.view;
  const wasGrounded = p.grounded;
  const skillTicks = p.skillTicks;
  const objects = { world: a.world, decor: m.decor };
  const from =
    frame.moveSkill && skillTicks <= 1 && frame.moveSkill !== 'grapple' && !heldTravel(frame.moveSkill)
      ? xyz(p)
      : undefined;
  const used = move(p, frame, a.scene, movementStats(m), buildOf(m).mobility, objects);
  traversal(p, a.tick, used, from);
  if (!skillTicks && p.skillTicks > 0 && frame.moveSkill === 'slam') m.slam = true;
  if (!wasGrounded && p.grounded && m.slam) {
    m.slam = false;
    if (!a.activity.rules.weaponsOnly && (a.inBattle || a.training)) {
      const attack = originAttack(m, 'spell', { id: -1 }, 0, p);
      attack.heavy = true;
      attack.stun = 28;
      a.fx('shock', p, areaRadius(attack, 5), 14, { owner: p.id, mobility: 'slam' }, true);
      area(a, attack, p, 5, 145);
    }
  }
  if (!wasGrounded && p.grounded) a.fx('jump', p, 0.5, 8, { owner: p.id });
  if (p.dodgeTicks === 8) {
    const dash = a.fx('dash', p, 0.5, 10, { owner: p.id });
    if (p.traversal?.skill === 'airDash' || p.traversal?.skill === 'grapple')
      dash.mobility = p.traversal.skill;
  }
}
