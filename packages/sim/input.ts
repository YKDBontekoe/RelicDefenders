import type { Point } from '../content/layout';
import type { Mobility, Player } from './types';
import { type Arena, type Member, alive, buildOf, inPlay, movementStats, still } from './arena';
import { afterGuess, beforeGuess, forgive, rewind } from './catchup';
import { petOnDodge } from './companions';
import { area, areaRadius, originAttack } from './damage';
import { interactions } from './interactions';
import { heldButtons, move } from './move';
import { clockMember } from './party';
import { powerInFlight, powerOnDodge } from './powers';
import { inputSchema, type Input } from './schemas';
import { technique } from './techniques';
import { fire } from './weapons';

// Steering and aim are continuous. Keep the original frame for a button change
// so a brief tap keeps its own direction, target, sequence and release.
function redundant(m: Member, index: number) {
  const frame = m.queue[index];
  const prior = index ? m.queue[index - 1] : m.frame;
  const held = index ? heldButtons(prior, prior.moveSkill) : m.view.held;
  return (
    heldButtons(frame, frame.moveSkill) === held &&
    frame.moveSkill === prior.moveSkill &&
    !!frame.reload === !!prior.reload
  );
}

/** Enqueue a newer input. Prefer losing a repeated sample over losing a button transition. */
export function enqueue(a: Arena, id: string, frame: Input): boolean {
  const m = a.members.get(id);
  if (!m || !m.view.connected || !inPlay(m) || a.world.phase === 'victory' || a.world.phase === 'defeat')
    return false;
  const incoming = inputSchema.safeParse(frame);
  if (!incoming.success || incoming.data.seq <= m.seq) return false;
  m.seq = frame.seq;
  if (a.world.paused) {
    m.view.ack = m.seq;
    return true;
  }
  // Leave room for the input that will replace guessed steps.
  if (m.queue.length >= 6 + (m.late?.ticks ?? 0) + m.owed) {
    const repeat = m.queue.findIndex((_, i) => redundant(m, i));
    m.queue.splice(Math.max(0, repeat), 1);
  }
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

function trimQueue(a: Arena, m: Member) {
  const p = m.view;
  // A stationary shooter need not wait for old idle aim samples.
  if (p.grounded && !p.held && Math.hypot(p.vx, p.vz) < 0.01) {
    while (m.queue.length > 1 && !m.queue[0].x && !m.queue[0].z && redundant(m, 0)) {
      m.queue.shift();
      if (m.owed) m.owed--;
    }
  }
  // Keep a short jitter buffer. Past what a rewind can replay, discard
  // repeats but keep each button change and the newest steering and aim.
  if (m.queue.length < 2) return;
  const gap = m.consumedAt == null ? 0 : a.tick - m.consumedAt;
  if (m.queue.length >= 6 + m.owed || (gap > 4 && !m.owed)) {
    for (let i = m.queue.length - 2; i >= 0; i--) {
      if (redundant(m, i)) m.queue.splice(i, 1);
    }
  }
}

/** Spend returned ticks on steering that arrived late. Button changes still
 * wait for a full tick, where they can fire weapons and trigger skills. */
function catchUp(a: Arena, m: Member, keep: number) {
  while (alive(m) && m.owed > 0 && m.queue.length > keep && redundant(m, 0)) {
    const frame = m.queue.shift()!;
    m.owed--;
    m.frame = frame;
    m.consumedAt = a.tick;
    advanceMovement(a, m, frame);
  }
}

/** Advance a participant one tick. Movement precedes weapon use, then contextual interaction. */
export function readInput(a: Arena, m: Member) {
  const p = m.view;
  clockMember(a, m);
  forgive(a, m);
  if (m.queue.length) {
    const returned = rewind(m);
    // After a stall, replay the whole backlog. Otherwise leave one spare
    // input behind so the next late packet does not cause another guess.
    catchUp(a, m, returned >= 4 ? 1 : 2);
  }
  trimQueue(a, m);
  const fresh = m.queue.shift();
  if (!fresh) beforeGuess(m);
  if (fresh) m.consumedAt = a.tick;
  const expired = !fresh && a.tick - m.lastInput > 6;
  const frame = fresh ?? (expired ? still(p) : m.frame);
  m.frame = frame;
  p.ack = frame.seq;
  if (p.state !== 'alive' || !p.connected) delete p.traversal;
  if (p.state === 'dead') return;
  const interact = !!frame.interact && !(p.held & 16);
  if (alive(m)) {
    const held = p.held;
    advanceMovement(a, m, frame);
    if (!fresh) afterGuess(m);
    // Neutral input stops motion, fire and interaction. Only a real release
    // can rearm jump, dodge, slide, a traversal skill or Use.
    if (expired) p.held = held & 31;
  } else {
    p.yaw = frame.yaw;
    p.pitch = frame.pitch;
    move(p, still(p), a.scene, {}, [], { world: a.world, decor: m.decor });
  }
  if (!p.connected) return;
  if (
    p.riding == null &&
    a.world.phase !== 'postmatch' &&
    m.data.talkingTo == null &&
    !(a.training && interact)
  )
    fire(a, m, technique(a, m, frame));
  if (alive(m) && !a.scene.land) interactions(a, m, interact);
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
  powerInFlight(a, m);
  if (!wasGrounded && p.grounded) a.fx('jump', p, 0.5, 8, { owner: p.id });
  if (p.dodgeTicks === 8) {
    if (a.inBattle || a.training) {
      petOnDodge(a, m);
      powerOnDodge(a, m);
    }
    const dash = a.fx('dash', p, 0.5, 10, { owner: p.id });
    if (p.traversal?.skill === 'airDash' || p.traversal?.skill === 'grapple')
      dash.mobility = p.traversal.skill;
  }
}
