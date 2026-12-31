import type { Arena, Member } from './arena';
import { bodyOf } from './move';
import type { Body, Player } from './types';

/** Longest stretch, in ticks, that late input can still correct. */
const lateLimit = 20;
const repayEvery = 30;

function sameBody(a: Body, b: Body) {
  return (
    a.riding === b.riding &&
    a.x === b.x &&
    a.y === b.y &&
    a.z === b.z &&
    a.vx === b.vx &&
    a.vy === b.vy &&
    a.vz === b.vz &&
    a.grounded === b.grounded &&
    a.dodgeTicks === b.dodgeTicks
  );
}
/** Forget a pending rewind when the body moves for any reason other than its own input. */
export function dropLate(m: Member) {
  delete m.late;
  m.owed = 0;
}
/** Remember the last confirmed body before the server first guesses a missing input. */
export function beforeGuess(m: Member) {
  const p = m.view;
  const late = m.late;
  // A dash, lift, knockback or respawn already moved the hero. Accept that result.
  if (late && !sameBody(late.guess, p)) delete m.late;
  if (p.state !== 'alive' || (m.late?.ticks ?? 0) + m.owed >= lateLimit) {
    delete m.late;
    // Mark the guess as final so this gap cannot open another rewind.
    m.settled = true;
  }
  if (!m.late && !m.settled) m.late = { from: bodyOf(p), guess: bodyOf(p), ticks: 0 };
}
/** Record the result of a guessed step so any outside movement can be noticed later. */
export function afterGuess(m: Member) {
  if (!m.late) return;
  m.late.guess = bodyOf(m.view);
  m.late.ticks++;
}
/** Replace guessed steps with the real input that has now arrived. The ticks
 * taken back are the only ones a backlog can spend, so lag never adds speed. */
export function rewind(m: Member) {
  const late = m.late;
  m.settled = false;
  if (!late) return 0;
  delete m.late;
  // A slow browser sends fewer inputs than steps. Nothing is late in that case,
  // so keep the guesses instead of running its hero in slow motion.
  if (m.queue.length < late.ticks) return 0;
  if (m.view.state !== 'alive' || !sameBody(late.guess, m.view)) return 0;
  restore(m.view, late.from);
  m.owed += late.ticks;
  return late.ticks;
}
/** Let old debt lapse so a client cannot bank delay and release it much later. */
export function forgive(a: Arena, m: Member) {
  if (m.owed && a.tick % repayEvery === 0) m.owed--;
}
function restore(p: Player, body: Body) {
  Object.assign(p, body);
  if (!body.flip) delete p.flip;
  if (!body.early) delete p.early;
}
/** The confirmed body for the owner's replay, omitted when nothing was guessed. */
export function confirmedBody(m: Member): Body | undefined {
  const late = m.late;
  if (!late?.ticks || !sameBody(late.guess, m.view) || sameBody(late.from, m.view)) return;
  return bodyOf(late.from);
}
