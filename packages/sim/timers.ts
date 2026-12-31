import type { Member, EnemyState } from './arena';

// Preserve the public and private state shapes. A zero timer stays idle. Keep
// absolute deadlines (casts, summons) and counters (chill stacks) out of here.
const next = (remaining: number) => (remaining > 0 ? remaining - 1 : remaining);

/** Start independent member status countdowns at zero. Values count simulation ticks. */
export function memberTimers() {
  return { invuln: 0, hit: 0, slow: 0, boost: 0, power: 0, guard: 0, ward: 0 };
}

/** Start independent enemy status countdowns at zero. Values count simulation ticks. */
export function enemyTimers() {
  return {
    cd: 0,
    stunned: 0,
    rooted: 0,
    slow: 0,
    wet: 0,
    burn: 0,
    poison: 0,
    marked: 0,
    corrosion: 0,
    viral: 0,
    exposed: 0,
    reveal: 0,
    magnetic: 0,
    pulls: 0,
    taunt: 0,
    /** Extra hero damage from a twist. */
    spotted: 0,
    /** Ticks before another twist can move or jolt this foe. */
    resist: 0,
  };
}

/** Tick a participating seat before its input and retire expired assist sources. */
export function tickMember(m: Member, tick: number) {
  m.view.swap = next(m.view.swap);
  m.invuln = next(m.invuln);
  m.hit = next(m.hit);
  if (m.boost === 1) m.boostFrom = undefined;
  if (m.power === 1) m.powerFrom = undefined;
  if (m.guard === 1) m.guardFrom = undefined;
  m.boost = next(m.boost);
  m.power = next(m.power);
  m.guard = next(m.guard);
  if (m.cadence && m.cadence.ready <= tick) m.cadence = undefined;
  m.ward = next(m.ward);
  m.slow = next(m.slow);
}

/** Tick a living foe before damage over time. Status ownership expires before a coincident pulse. */
export function tickEnemy(e: EnemyState, tick: number) {
  e.view.hit = next(e.view.hit);
  e.cd = next(e.cd);
  e.stunned = next(e.stunned);
  e.rooted = next(e.rooted);
  e.slow = next(e.slow);
  e.wet = next(e.wet);
  e.marked = next(e.marked);
  e.corrosion = next(e.corrosion);
  e.viral = next(e.viral);
  e.exposed = next(e.exposed);
  e.reveal = next(e.reveal);
  e.magnetic = next(e.magnetic);
  e.pulls = next(e.pulls);
  e.taunt = next(e.taunt);
  e.spotted = next(e.spotted);
  e.resist = next(e.resist);

  if (!e.stunned) e.view.frozen = false;
  if (e.until < tick) e.chill = 0;
  if (e.burn === 1) e.burning = undefined;
  if (e.poison === 1) e.poisoned = undefined;
  e.burn = next(e.burn);
  e.poison = next(e.poison);
}
