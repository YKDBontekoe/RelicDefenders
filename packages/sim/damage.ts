import { exposureNames } from '../content/cues';
import { tickEnemy } from './timers';
import {
  AbilityId,
  CompanionId,
  ClassId,
  DefenseId,
  EnemyId,
  BossId,
  ModifierId,
  ElementId,
} from '../content/ids';
import {
  BoonId,
  boonRules,
  reactions,
  defenses,
  enemyById,
  TwistId,
  rulesFor,
  twistRules,
  twistScale,
} from '../content';
import { packImpact } from '../content/impact';
import type { Point } from '../content/layout';
import {
  type Arena,
  type Attack,
  type EnemyState,
  type Member,
  type Structure,
  type Supporter,
  type Zone,
  active,
  at,
  defenseReport,
  bonus,
  buildOf,
  centerOf,
  close,
  combine,
  deltaAngle,
  geometryOf,
  hasBoon,
  inPlay,
  toward,
  within,
} from './arena';
import { assist, charge, grantResource, heal, hurt, mend, revive } from './party';
import { coreFury, towerLost } from './cores';
import { petReactions, powerReactions } from './reactions';
import { creditKill } from './rewards';
import { clamp, dist2, HZ } from './move';
import type { Tool } from './types';

/**
 * Capture the active hero slot, tool, origin and combined stats at launch. Child hits must share the
 * same mutable budget even when they resolve after the player switches heroes.
 */
export function originAttack(
  m: Member,
  source: Attack['source'],
  tool: Tool,
  element: number,
  origin: Point,
): Attack {
  return {
    owner: m,
    source,
    hero: m.view.active,
    weapon: tool.id,
    origin: at(origin),
    stats: combine(buildOf(m).stats, tool.stats),
    element: tool.element ?? element,
    budget: { left: 54 },
    ...(tool.power !== undefined && { power: tool.power }),
  };
}
/** Last stand holds once per wave. Return whether the defense survives this blow. */
function stands(a: Arena, t: Structure) {
  const v = t.view;
  if (t.twist?.id !== TwistId.LastStand || t.stoodWave === a.world.wave) return false;
  t.stoodWave = a.world.wave;
  v.hp = Math.max(1, Math.ceil(v.maxHp * twistRules.standHealth));
  a.fx('shield', at(v, 0.8), 1.7, 26, { owner: v.owner, element: ElementId.Fire });
  return true;
}
/** Share of the ordinary decoy blast after its twist. */
function blastShare(t: Structure) {
  if (t.twist?.id === TwistId.FlashPowder) return twistRules.flashShare;
  if (t.twist?.id !== TwistId.Grudge) return 1;
  return Math.min(twistRules.grudgeMax, (twistRules.grudgeShare * (t.tally ?? 0)) / t.view.maxHp);
}
function breakTower(a: Arena, t: Structure) {
  const v = t.view;
  if (v.hp <= 0 || stands(a, t)) return;
  v.hp = 0;
  towerLost(a, t);
  a.fx('death', v, 1.3, 18, { owner: v.owner });
  if (v.kind === DefenseId.Decoy) {
    const attack: Attack = {
      owner: t.owner,
      source: 'defense',
      tower: t,
      hero: 0,
      weapon: -1,
      origin: at(v),
      stats: t.stats,
      element: v.element,
      budget: { left: 32 },
    };
    const share = blastShare(t);
    if (t.twist?.id === TwistId.FlashPowder) attack.jolt = rulesFor(t.twist).flash * HZ;
    a.fx('explosion', v, 5, 16, { element: v.element || 1, owner: v.owner, tower: v.id });
    area(a, attack, v, 5, defenses[15].damage * (1 + 0.45 * v.tier) * bonus(t.stats, 'towerDamage') * share);
  }
}
/** The standing wall that swore to guard this defense. */
const oathOf = (a: Arena, t: Structure) =>
  a.structures.find(
    (w) =>
      w !== t &&
      w.twist?.id === TwistId.MarshalsOath &&
      w.view.hp > 0 &&
      w.view.disabled <= 0 &&
      close(w.view, t.view, twistRules.oathRange),
  );
/** Marshal's Oath: hand part of a blow to the wall and return what is left for the target. */
function shareBlow(a: Arena, t: Structure, damage: number) {
  // Walls do not guard each other, or a blow could travel in a circle.
  if (t.twist?.id === TwistId.MarshalsOath) return damage;
  const wall = oathOf(a, t);
  if (!wall) return damage;
  const taken = damage * rulesFor(wall.twist!).oathShare;
  a.fx('tether', at(wall.view, 1), 0.08, 8, {
    to: at(t.view, 0.7),
    owner: wall.view.owner,
    tower: wall.view.id,
    element: ElementId.Fire,
  });
  hurtTower(a, wall, taken);
  return damage - taken;
}
/**
 * Round incoming loss up before deciding whether a tower breaks. A working wall can reflect against
 * the supplied attacker. Skip training, temporary and already destroyed defenses.
 */
export function hurtTower(a: Arena, t: Structure, damage: number, attacker?: EnemyState) {
  const v = t.view;
  if (v.hp <= 0 || v.temporary || a.training) return;
  damage = shareBlow(a, t, damage);
  if (v.kind === DefenseId.IronWall && attacker && v.disabled <= 0) {
    v.activated = a.tick;
    const attack: Attack = {
      owner: t.owner,
      source: 'defense',
      tower: t,
      hero: 0,
      weapon: -1,
      origin: at(v),
      stats: t.stats,
      element: v.element,
      budget: { left: 12 },
    };
    hit(a, attack, attacker, damage * 0.4 * bonus(t.stats, 'towerDamage') * twistScale(t.twist, 'power'));
  }
  // Use the rounded loss for both branches. A sliver rounded away still
  // breaks the defense and must return its DU and trigger a decoy blast.
  const loss = Math.ceil(damage * coreFury(a.config.difficulty, t, attacker) * (a.frontier?.damage ?? 1));
  if (t.twist?.id === TwistId.Grudge) t.tally = (t.tally ?? 0) + loss;
  if (v.hp <= loss) breakTower(a, t);
  else v.hp -= loss;
}
/**
 * Apply a hostile blast in metres to players, defenses and Heartstones with target-specific padding.
 * The optional frost effect slows players who are inside and not dodging.
 */
export function hostileArea(
  a: Arena,
  p: Point,
  radius: number,
  damage: number,
  source?: EnemyState,
  freeze = false,
) {
  a.fx(freeze ? 'freeze' : 'explosion', p, radius, 15, { hostile: true, element: freeze ? 2 : 1 });
  hostileTargets(a, (q, padding) => close(p, q, radius + padding), p, damage, source, freeze, radius);
}
/** Sweep a boss beam once per target. The end blast owns the overlapping
 * volume, so grouping up cannot turn one attack into eight copies of it. */
export function hostileBeam(a: Arena, source: EnemyState, end: Point, blast: number, damage: number) {
  const start = source.view;
  const x = end.x - start.x,
    y = end.y - start.y,
    z = end.z - start.z;
  const lengthSquared = x * x + y * y + z * z;
  if (!lengthSquared) return;
  hostileTargets(
    a,
    (q, padding) => {
      if (close(end, q, blast + padding)) return false;
      const dx = q.x - start.x,
        dy = q.y - start.y,
        dz = q.z - start.z;
      const t = clamp((x * dx + y * dy + z * dz) / lengthSquared, 0, 1);
      return (dx - x * t) ** 2 + (dy - y * t) ** 2 + (dz - z * t) ** 2 <= (1.4 + padding) ** 2;
    },
    start,
    damage,
    source,
  );
}
function hostileTargets(
  a: Arena,
  inside: (target: Point, padding: number) => boolean,
  origin: Point,
  damage: number,
  source?: EnemyState,
  freeze = false,
  radius?: number,
) {
  for (const m of a.members.values())
    if (inside(m.view, 0.45)) {
      hurt(a, m, damage, source?.view ?? origin);
      if (freeze && m.view.dodgeTicks <= 0) m.slow = Math.max(70, m.slow);
    }
  const towers = radius != null && a.frontier ? a.frontier.allies(origin, radius + 0.65) : a.structures;
  for (const t of towers) if (inside(t.view, 0.65)) hurtTower(a, t, damage * 1.35, source);
  if (a.frontier?.injury) {
    a.frontier.injury(inside, damage, origin, radius);
    return;
  }
  for (const o of a.world.objectives)
    if (inside(o, 1.25)) {
      if (damage > 0) a.coreDamaged = true;
      o.hp = Math.max(0, o.hp - Math.ceil(damage * 0.72));
      o.hit = 13;
      a.fx('spark', at(o, 1.8), 1.2, 15, { hostile: true, amount: Math.ceil(damage * 0.72) });
    }
}
/** Credit only newly covered control time. Freezing a foe who is already
 * rooted must not count the same seconds twice, even across two owners. */
export const controlWindow = (e: EnemyState) => Math.max(e.stunned, e.rooted, e.slow, e.taunt);
/**
 * Compare the current control window with its previous length in ticks. Credit only newly covered
 * time on a living target, including deployment credit for permanent towers.
 */
export function creditControl(a: Arena, source: Supporter, e: EnemyState, previous: number) {
  const added = controlWindow(e) - previous;
  if (added <= 0 || e.view.hp <= 0) return;
  const m = 'owner' in source ? source.owner : source;
  if ('owner' in source && !source.view.temporary) {
    const row = defenseReport(source);
    row.control = (row.control ?? 0) + added;
  }
  m.data.report.control += added;
  charge(a, m, 2, added / 100);
}
/** End the linked warning at this tick and clear the windup. Independent hazards remain active. */
export function cancelCast(a: Arena, e: EnemyState) {
  if (e.warning) e.warning.end = a.tick;
  e.warning = undefined;
  e.view.tell = 0;
}
/**
 * Apply a stun duration in ticks adjusted for bosses and elites. Interrupt a non-boss windup and
 * credit only the extra time covered by control.
 */
export function control(a: Arena, attack: Attack, e: EnemyState, ticks: number) {
  if (ticks <= 0) return;
  if (e.view.boss >= 0) ticks = Math.ceil(ticks * 0.22);
  else if (e.view.elite) ticks = Math.ceil(ticks * 0.66);
  const previous = controlWindow(e);
  e.stunned = Math.max(e.stunned, ticks);
  if (e.view.boss < 0 && e.view.tell > 0) {
    cancelCast(a, e);
    e.cd = Math.max(e.cd, 22);
  }
  creditControl(a, attack.tower ?? attack.owner, e, previous);
}
/** Drop shield and breakable part, interrupt the current cast and extend vulnerability in ticks. */
export function expose(
  a: Arena,
  e: EnemyState,
  ticks: number,
  cueKind: keyof typeof exposureNames = 'guardBroken',
) {
  e.exposed = Math.max(ticks, e.exposed);
  e.view.shield = false;
  e.view.part = 0;
  cancelCast(a, e);
  e.cd = Math.max(e.cd, 24);
  e.stunned = Math.max(e.stunned, 23);
  a.fx('shock', centerOf(e.view), 2.5, 20, { text: exposureNames[cueKind], cueKind, element: 3 });
}
/**
 * Damage an active destructible hazard. Fire deals extra damage to roots. Breaking the last linked
 * anchor, root or tether of its kind can expose its living owner.
 */
export function damageZone(a: Arena, attack: Attack, z: Zone, power: number) {
  if (z.effect.end <= a.tick || z.hp <= 0 || z.kind === 'gas' || z.kind === 'rupture') return;
  const fire = z.kind === 'roots' && attack.element === ElementId.Fire;
  z.hp -= power * (fire ? 4 : 1);
  a.fx('spark', z.effect, 0.75, 12, {
    owner: attack.owner.view.id,
    amount: Math.ceil(power),
    element: attack.element,
  });
  if (z.hp > 0) return;
  z.effect.end = a.tick;
  const owner = z.owner;
  if (owner && owner.view.hp > 0 && ['anchor', 'roots', 'tether'].includes(z.kind)) {
    const siblings = a.zones.some(
      (q) => q.owner === owner && q.kind === z.kind && q.effect.end > a.tick && q.hp > 0,
    );
    if (!siblings) expose(a, owner, 240, 'vulnerable');
  }
  attack.owner.data.report.support += 25;
  charge(a, attack.owner, 2, 2);
  a.fx('explosion', z.effect, 1.8, 13, { element: 3, text: 'Interrupted', cueKind: 'interrupted' });
}
function knock(a: Arena, e: EnemyState, p: Point, amount: number) {
  if (e.view.boss >= 0 || !amount || e.view.kind === EnemyId.TrainingDummy) return;
  const v = e.view;
  const theta = toward(p, v);
  const x = v.x + amount * Math.sin(theta),
    z = v.z + amount * Math.cos(theta);
  const dest = { x, y: v.y + 0.65, z };
  if (
    Math.abs(x) < a.scene.bounds - 0.5 &&
    Math.abs(z) < a.scene.bounds - 0.5 &&
    a.physics.clear(at(v, 0.65), dest)
  ) {
    if (v.flying) {
      v.x = x;
      v.z = z;
    } else a.nav.displace(v, x, z);
  }
}
/** Regent's Garden: the ground foes around a death are held where they stand. */
function sprout(a: Arena, t: Structure, e: EnemyState) {
  const { garden, gardenRadius } = rulesFor(t.twist!);
  let held = false;
  for (const other of a.foes) {
    const v = other.view;
    if (v.hp <= 0 || v.flying || v.hidden || other.resist > 0 || !close(v, e.view, gardenRadius)) continue;
    const previous = controlWindow(other);
    other.rooted = Math.max(other.rooted, Math.ceil(garden * HZ * (v.boss >= 0 ? 0.16 : 1)));
    other.resist = Math.round((garden + twistRules.resist) * HZ);
    creditControl(a, t, other, previous);
    held = true;
  }
  if (held)
    a.fx('soak', e.view, gardenRadius, 24, {
      element: ElementId.Poison,
      owner: t.view.owner,
      tower: t.view.id,
    });
}
/** Maw's Teeth: a foe that dies on the blades cuts the ones beside it. */
function splinter(a: Arena, attack: Attack, t: Structure, e: EnemyState) {
  const { teethRadius, teethTargets } = twistRules;
  const shards: Attack = { ...attack, element: 0, echo: true, budget: { left: teethTargets } };
  a.fx('shock', e.view, teethRadius, 14, { element: ElementId.Ice, owner: t.view.owner, tower: t.view.id });
  area(a, shards, e.view, teethRadius, attack.shatter!, 1);
}
/** Twists that answer a nearby death. */
function mourn(a: Arena, e: EnemyState, attack: Attack) {
  const v = e.view;
  for (const t of a.structures) {
    if (!t.twist || t.view.hp <= 0) continue;
    if (t.twist.id === TwistId.GraveFeast && close(t.view, v, twistRules.feastRange))
      defenseReport(t).repairs += mend(a, t.owner, t, t.view.maxHp * rulesFor(t.twist).feast);
    if (t.twist.id === TwistId.RegentsGarden && close(t.view, v, t.view.range + 0.6)) sprout(a, t, e);
  }
  if (attack.shatter && attack.tower && !attack.echo) splinter(a, attack, attack.tower, e);
  const source = e.poisoned;
  if (source?.tower?.twist?.id !== TwistId.Contagion) return;
  e.poisoned = undefined;
  const { contagionRadius } = rulesFor(source.tower.twist);
  a.fx('gas', v, contagionRadius, 20, { element: ElementId.Poison, owner: source.owner.view.id });
  area(a, { ...source, budget: { left: 12 } }, v, contagionRadius, twistRules.contagion, 1);
}
function kill(a: Arena, attack: Attack, e: EnemyState, impact: number, crit: boolean) {
  const m = attack.owner,
    v = e.view;
  if (v.kind === EnemyId.TrainingDummy) {
    v.hp = v.maxHp;
    return;
  }
  cancelCast(a, e);
  a.fx('death', at(v, 0.65), v.boss >= 0 ? 3.5 : 1.2, 21, {
    element: attack.element,
    owner: m.view.id,
    victim: v.id,
    impact,
    crit,
  });
  if (v.boss >= 0) {
    a.world.bossIntro = 0;
    for (const z of a.zones) if (z.owner === e) z.effect.end = a.tick;
  }
  if ((a.has(ModifierId.Volatile) && v.kind !== EnemyId.TrainingDummy) || v.kind === EnemyId.Sapper) {
    const p = at(v);
    a.fx('warn', p, 3.8, 26, { hostile: true, cueKind: 'volatile' });
    a.after(26, () => hostileArea(a, p, 3.8, 35));
  }
  if (
    v.kind !== EnemyId.TrainingDummy &&
    !e.bonusSpawn &&
    v.boss < 0 &&
    a.foes.some((n) => n.view.kind === EnemyId.Necromancer && n.view.hp > 0 && within(n.view, v, 12))
  ) {
    const fx = a.fx('mark', a.nav.nearest(v), 1.2, 95, { hostile: true, text: 'Corpse', cueKind: 'corpse' });
    a.zones.push({ kind: 'corpse', effect: fx, hp: 24, due: a.tick + 90, lane: v.lane });
  }
  mourn(a, e, attack);
  petReactions.kill(a, m, e);
  powerReactions.kill(a, attack, e);
  creditKill(a, e, attack);
  if (!inPlay(m)) return;
  if (!a.frontier && m.view.state === 'down') revive(a, m, m);
  if (active(m).classId === ClassId.Reaper) {
    grantResource(m, 9);
    heal(a, m, m, 7);
  }
  if (
    m.build.some((h) => h.classId === ClassId.Reaper) &&
    m.build.some((h) => h.classId === ClassId.Engineer)
  ) {
    const wounded = a.structures.filter((t) => t.owner === m && t.view.hp > 0 && t.view.hp < t.view.maxHp);
    if (wounded.length) mend(a, m, wounded[Math.floor(a.streams.combat() * wounded.length)], 8);
  }
}
/** Credit damage to the tool that dealt it. */
function tally(attack: Attack, amount: number, index: number) {
  const m = attack.owner,
    { report } = m.data;
  if (attack.tower) {
    report.defenseDamage += amount;
    report.timeline[index][1] += amount;
    attack.tower.view.damage += amount;
    if (!attack.tower.view.temporary) defenseReport(attack.tower).damage += amount;
    const id = attack.tower.view.kind;
    m.earn.defenses[id] = (m.earn.defenses[id] ?? 0) + amount / 20;
  } else {
    report.damage += amount;
    report.timeline[index][0] += amount;
    if (attack.source === 'weapon') {
      m.earn.weapons[attack.weapon] = (m.earn.weapons[attack.weapon] ?? 0) + amount / 20;
      m.struck[attack.weapon] = (m.struck[attack.weapon] ?? 0) + amount;
    }
  }
}
function record(a: Arena, attack: Attack, e: EnemyState, amount: number, crit: boolean, uncapped: number) {
  const m = attack.owner,
    report = m.data.report;
  const index = Math.min(3599, Math.floor(a.battleTime / (10 * HZ)));
  while (report.timeline.length <= index) report.timeline.push([0, 0]);
  tally(attack, amount, index);
  a.waveDamage += amount;
  if (e.view.boss >= 0) report.bossDamage += amount;
  // Attribute each contribution once, after overkill and boss phase caps.
  // A 1-HP target that would have died without a buff grants no damage assist.
  let remaining = amount;
  if (attack.rally) {
    uncapped /= 1 + attack.rally.bonus;
    const baseline = clamp(Math.round(uncapped), 1, remaining);
    assist(a, attack.rally.standard, remaining - baseline);
    remaining = baseline;
  }
  if (attack.powerFrom) {
    const baseline = clamp(Math.round(uncapped / 1.32), 1, remaining);
    assist(a, attack.powerFrom, remaining - baseline);
    remaining = baseline;
  }
  if (attack.haste) assist(a, attack.haste.source, remaining * attack.haste.fraction);
  if (crit) report.crits++;
  if (!inPlay(m)) return;
  const hero = active(m);
  if (attack.source !== 'environment') charge(a, m, attack.tower ? 1 : 0, amount / (attack.tower ? 51 : 36));
  if (attack.tower && hero.classId === ClassId.Engineer) grantResource(m, amount * 0.014);
  if (hero.classId === ClassId.Vanguard) grantResource(m, amount * 0.033);
  if (attack.source === 'weapon') {
    if (hero.classId === ClassId.Engineer) grantResource(m, 1.2);
    if (hero.classId === ClassId.Huntress && crit) grantResource(m, 7);
  }
  if (hero.classId === ClassId.Huntress && attack.tower && defenses[attack.tower.view.kind].trap)
    grantResource(m, 2);
  if (attack.element && hero.classId === ClassId.Alchemist) grantResource(m, 1);
  const steal = (attack.stats.lifesteal ?? 0) + (attack.drain ?? 0);
  if (steal > 0) heal(a, m, m, Math.min(20, amount * steal * 0.01));
}

/** Push a ground foe back along the route it walked. Return whether it moved. */
export function shoveBack(a: Arena, e: EnemyState, metres: number) {
  const v = e.view;
  if (v.boss >= 0 || v.flying || v.kind === EnemyId.TrainingDummy || e.resist > 0) return false;
  if (!retreat(a, e, v.elite ? metres / 2 : metres)) return false;
  e.resist = twistRules.resist * HZ;
  return true;
}
/** Follow the road backwards. On open ground an unsteered shove reverses the foe's facing. */
export function retreat(a: Arena, e: EnemyState, metres: number, heading?: number) {
  const v = e.view,
    lane = a.scene.lanes[v.lane];
  if (!lane) return !!a.frontier && a.nav.push(v, heading ?? v.yaw + Math.PI, metres);
  let left = metres;
  let next = Math.min(e.waypoint, lane.length - 1);
  while (left > 0.05 && next > 0) {
    const back = lane[next - 1];
    const x = v.x,
      z = v.z;
    const gap = Math.hypot(back.x - x, back.z - z);
    const part = Math.min(1, left / Math.max(0.001, gap));
    a.nav.displace(v, x + (back.x - x) * part, z + (back.z - z) * part);
    const moved = Math.hypot(v.x - x, v.z - z);
    left -= gap * part;
    // Stop at a wall. A foe that reached the corner keeps going up the road.
    if (part < 1 || moved < gap * 0.9 || next === 1) break;
    next--;
  }
  e.waypoint = Math.max(1, next);
  return true;
}
/** Every twist that moves or stuns shares one resistance, so no group of defenses can hold a foe. */
function unsettle(a: Arena, attack: Attack, e: EnemyState) {
  if (attack.spot) e.spotted = Math.max(e.spotted, attack.spot);
  if (e.resist > 0) return;
  if (attack.jolt) {
    control(a, attack, e, Math.ceil(attack.jolt * bonus(attack.stats, 'duration')));
    e.resist = twistRules.resist * HZ;
  }
  if (attack.shove) {
    const from = at(e.view, 0.7);
    if (shoveBack(a, e, attack.shove))
      a.fx('pull', from, 0.9, 10, { to: at(e.view, 0.7), owner: attack.owner.view.id });
  }
}
/** Start damage over time for the attack's element. */
function afflict(attack: Attack, e: EnemyState, ticks: number) {
  if (attack.element === ElementId.Fire) {
    e.burn = Math.ceil(90 * ticks);
    e.burning = attack;
  }
  if (attack.element === ElementId.Poison) {
    e.poison = Math.ceil(130 * ticks);
    e.poisoned = attack;
  }
}
function status(a: Arena, attack: Attack, e: EnemyState, depth: number, amount: number) {
  const k = attack.element;
  const ticks = bonus(attack.stats, 'duration');
  if (attack.mark) e.marked = Math.max(e.marked, Math.ceil(attack.mark * ticks));
  if (depth === 0) unsettle(a, attack, e);
  if (attack.strip) e.corrosion = Math.max(e.corrosion, Math.ceil(attack.strip * ticks));
  if (attack.stun) control(a, attack, e, Math.ceil(attack.stun * ticks));
  const chills = attack.freeze || k === ElementId.Ice;
  if (chills) {
    e.chill++;
    if (e.chill >= 3 || attack.freeze) {
      control(a, attack, e, Math.round((attack.freeze ?? 36) * ticks));
      e.view.frozen = true;
      e.chill = 0;
    }
  }
  if (attack.slow || attack.root || chills) {
    const previous = controlWindow(e);
    if (attack.root && !e.view.flying)
      e.rooted = Math.max(e.rooted, Math.ceil(attack.root * ticks * (e.view.boss >= 0 ? 0.16 : 1)));
    if (attack.slow) e.slow = Math.max(e.slow, Math.ceil(attack.slow * ticks));
    if (chills) e.slow = Math.max(e.slow, Math.round(65 * ticks));
    creditControl(a, attack.tower ?? attack.owner, e, previous);
  }
  afflict(attack, e, ticks);
  if (attack.knockback) knock(a, e, attack.origin, attack.knockback * bonus(attack.stats, 'knockback'));
  else if (depth === 0 && attack.source === 'weapon' && attack.stats.knockback)
    knock(a, e, attack.origin, clamp(attack.stats.knockback * 0.012, 0, 1.2));
  if (k && depth === 0) reactToElement(a, attack, e, amount, ticks);
}
function reactToElement(a: Arena, attack: Attack, e: EnemyState, amount: number, ticks: number) {
  const k = attack.element;

  if (k === ElementId.Fire) ignite(a, attack, e.view);
  if (k === ElementId.Electricity && e.wet > 0) {
    e.wet = 0;
    chain(a, attack, e, amount * 0.55, 3, 7, 1);
  }
  const old = e.until > a.tick ? e.element : 0;
  e.element = k;
  e.until = a.tick + Math.ceil(115 * ticks);
  if (!old || old === k) return;
  const index = reactions.findIndex((r) => r.elements.includes(old) && r.elements.includes(k));
  if (index < 0) return;
  e.element = 0;
  e.until = 0;
  const { name: label, kind: cueKind } = reactions[index];
  a.fx('shock', centerOf(e.view), cueKind === 'blast' ? areaRadius(attack, 4.2) : 2.25, 18, {
    element: k,
    text: label,
    cueKind,
    owner: attack.owner.view.id,
  });
  if (active(attack.owner).classId === ClassId.Alchemist) grantResource(attack.owner, 10);
  react[cueKind](a, attack, e, amount, ticks);
}

type Reaction = (a: Arena, attack: Attack, e: EnemyState, amount: number, ticks: number) => void;
const react: Record<(typeof reactions)[number]['kind'], Reaction> = {
  gas: (a, attack, e) => {
    const fx = a.fx('gas', e.view, 3.8, 130, { element: 4 });
    a.zones.push({ kind: 'gas', effect: fx, hp: 1, due: a.tick + 130, lane: e.view.lane, attack });
  },
  corrosion: (_a, _attack, e, _amount, ticks) => {
    e.corrosion = Math.ceil(180 * ticks);
  },
  blast: (a, attack, e, amount) => {
    area(a, attack, e.view, 4.2, amount * 0.63 + 24, 1);
  },
  magnetic: (a, _attack, e) => {
    e.magnetic = 180;
    expose(a, e, 180);
  },
  plasma: (a, attack, e, amount) => {
    chain(a, attack, e, amount * 0.64 + 14, 4, 8, 1, true);
  },
  viral: (_a, _attack, e, _amount, ticks) => {
    e.viral = Math.ceil(180 * ticks);
  },
};

/** Consume each active gas zone covering the point in XZ before applying its secondary blast. */
export function ignite(a: Arena, attack: Attack, p: Point) {
  for (const zone of a.zones)
    if (zone.kind === 'gas' && zone.effect.end > a.tick && within(zone.effect, p, zone.effect.radius)) {
      zone.effect.end = a.tick;
      a.fx('explosion', zone.effect, areaRadius(attack, 5.6), 18, {
        element: 1,
        text: 'Ignited',
        cueKind: 'ignited',
      });
      area(a, attack, zone.effect, 5.6, 168, 1);
    }
}
function turret(a: Arena, attack: Attack, p: Point) {
  const m = attack.owner;
  if (a.activity.rules.weaponsOnly || m.summon > a.tick || !inPlay(m)) return;
  m.summon = a.tick + 135;
  a.addTower({
    owner: m,
    boost: 0,
    due: a.tick + 5,
    stats: attack.stats,
    expires: a.tick + 120,
    view: {
      id: a.uid(),
      owner: m.view.id,
      hero: active(m).id,
      kind: DefenseId.BoltTurret,
      ...at(p),
      yaw: 0,
      aim: 0,
      surface: 'ground',
      hp: 100,
      maxHp: 100,
      tier: 1,
      branch: -1,
      evolution: -1,
      priority: 3,
      range: 12,
      damage: 0,
      kills: 0,
      disabled: 0,
      element: 3,
      spent: 0,
      temporary: true,
    },
  });
}
/** A ray or a projectile already tested the exact collision surface. For
 * area effects use the side of the enemy facing the blast, even when the
 * hero who launched it has since moved to the opposite side. */
interface Contact {
  origin?: Point;
  point?: Point;
  direction?: Point;
  parry?: boolean;
}
function impactPoint(e: EnemyState, attack: Attack, trace?: Contact) {
  const v = e.view;
  const center = centerOf(v);
  const origin = trace?.origin ?? attack.origin;
  const x = trace?.direction?.x ?? center.x - origin.x;
  const z = trace?.direction?.z ?? center.z - origin.z;
  const y = trace?.direction?.y ?? center.y - origin.y;
  const flat = Math.hypot(x, z);
  const yaw = flat > 1e-5 ? Math.atan2(x, z) : v.yaw + Math.PI;
  const pitch = Math.atan2(y, flat);
  if (trace?.point) return { yaw, pitch, point: trace.point };
  const { radius, height } = geometryOf(v);
  const s = Math.min(radius / Math.max(1e-5, flat), (0.44 * height) / Math.max(1e-5, Math.abs(y)));
  return {
    yaw,
    pitch,
    point: { x: center.x - x * s, y: center.y - y * s, z: center.z - z * s },
  };
}
function armorDamage(e: EnemyState, attack: Attack, weak: boolean, amount: number) {
  const v = e.view;
  if (enemyById[v.kind]?.armored || v.boss === BossId.MoltenColossus) {
    if (e.corrosion <= 0 && !weak) amount *= v.kind === EnemyId.Golem ? 0.6 : 0.79;
    else amount *= 1.12;
  }
  if (v.boss === BossId.MoltenColossus && v.phase === 2 && e.exposed <= 0) amount *= 0.09;
  if (v.boss === BossId.TempestRoc && v.flying && !attack.tower && attack.heavy) amount *= 0.65;
  if (v.kind === EnemyId.Burrower && v.hidden && attack.source === 'weapon') amount *= 0.1;
  return amount;
}
function scaleDamage(a: Arena, attack: Attack, e: EnemyState, amount: number, crit: boolean, weak: boolean) {
  const v = e.view,
    stats = attack.stats;
  if (crit) amount *= 1.6 * bonus(stats, 'critDamage');
  if (weak) amount *= 1.45 * bonus(stats, 'weakpoint');
  if (v.elite) amount *= bonus(stats, 'eliteDamage');
  if (v.boss >= 0) amount *= bonus(stats, 'bossDamage');
  if (attack.element && v.element === attack.element) amount *= 0.55;
  if (e.marked > 0) amount *= 1.28;
  else if (e.spotted > 0 && !attack.tower) amount *= 1 + twistRules.spotted / 100;
  if (e.viral > 0) amount *= 1.34;
  if (e.exposed > 0) amount *= 1.34;
  if (v.frozen && attack.heavy) {
    amount *= 1.7;
    v.frozen = false;
    a.fx('explosion', v, 2.1, 14, { element: 2, text: 'Shatter', cueKind: 'shatter' });
  }
  return amount;
}
function mitigate(
  a: Arena,
  attack: Attack,
  e: EnemyState,
  amount: number,
  weak: boolean,
  shield: boolean,
  frontal: boolean,
) {
  const v = e.view;
  if (shield) {
    if (v.kind === EnemyId.MirrorWisp) amount *= 0.08;
    else if (v.kind === EnemyId.Shieldbearer || v.boss === BossId.CinderMarshal)
      amount *= frontal ? 0.17 : 1.3;
    else amount *= 0.36;
  }
  if (v.part > 0) {
    const effect = attack.element === ElementId.Fire && v.boss === BossId.ThornRegent ? 2.2 : 1;
    v.part = Math.max(0, v.part - Math.max(1, Math.round(amount * effect * (weak ? 1.7 : 1))));
    if (!v.part) expose(a, e, 180);
  }
  return armorDamage(e, attack, weak, amount);
}
function contactEffects(
  a: Arena,
  attack: Attack,
  e: EnemyState,
  amount: number,
  crit: boolean,
  weak: boolean,
  depth: number,
  trace: Contact | undefined,
  guard: boolean,
  part: boolean,
  shield: boolean,
  casting: boolean,
) {
  const m = attack.owner,
    v = e.view;
  // Preserve the emission order and shared attack budget if the status
  // triggers another attack. Ordinary DoT ticks don't need extra events.
  const lethal = v.hp <= 0;
  if (depth === 0 || lethal) {
    const { point, yaw, pitch } = impactPoint(e, attack, trace);
    // At saturation reserve one real contact per player attack, even for
    // a many-pellet volley. A missed attack never gets a confirmation.
    const first =
      !attack.budget.confirmed &&
      m.view.connected &&
      (attack.source === 'weapon' || attack.source === 'spell');
    const spark =
      depth === 0
        ? a.fx(
            'spark',
            point,
            0.6,
            10,
            {
              owner: m.view.id,
              element: attack.element,
              amount,
              crit,
              victim: v.id,
            },
            first,
          )
        : undefined;
    if (spark && first) attack.budget.confirmed = true;
    if (!lethal) status(a, attack, e, depth, amount);
    const impact = packImpact({
      kind: v.kind,
      boss: v.boss,
      weapon: attack.weapon,
      source: attack.source,
      yaw,
      pitch,
      guard,
      weak,
      broken: (part && !v.part) || (shield && !v.shield),
      interrupt: !!trace?.parry || (casting && !v.tell),
      lethal: lethal && v.kind !== EnemyId.TrainingDummy,
    });
    if (spark) spark.impact = impact;
    if (lethal) kill(a, attack, e, impact, crit);
  } else status(a, attack, e, depth, amount);
}
function secondaryHits(a: Arena, attack: Attack, e: EnemyState, amount: number, crit: boolean) {
  const v = e.view,
    stats = attack.stats;

  if (stats.ricochet) chain(a, attack, e, amount * 0.54, Math.min(5, stats.ricochet), 8, 1);
  if (stats.split) chain(a, attack, e, amount * 0.38, Math.min(5, stats.split * 2), 4, 1);
  if (stats.echoes && v.hp > 0)
    hit(a, { ...attack, element: (attack.element % 4) + 1 }, e, amount * 0.17 * Math.min(3, stats.echoes), 1);
  if (crit && stats.critBlast) {
    a.fx('explosion', v, areaRadius(attack, 3.5), 12, { element: 1 });
    area(a, attack, v, 3.5, amount * 0.28 * Math.min(3, stats.critBlast), 1);
  }
  if (crit && stats.chainOnCrit) chain(a, { ...attack, element: 3 }, e, amount * 0.6, 3, 8, 1);
  if (crit && stats.summonOnCrit && !attack.tower) turret(a, attack, v);
}
/** Sovereign's Chain: foes bound together feel a part of every blow to one of them. */
function shareChain(a: Arena, attack: Attack, e: EnemyState, amount: number) {
  const { chained } = e;
  if (!chained || attack.echo) return;
  if (chained.until <= a.tick) {
    delete e.chained;
    return;
  }
  const echo: Attack = {
    ...chained.attack,
    element: 0,
    slow: undefined,
    strip: undefined,
    echo: true,
    budget: { left: chained.foes.length },
  };
  for (const other of chained.foes)
    if (other !== e)
      hit(a, echo, other, amount * twistRules.chainShare, 2, false, { origin: at(e.view, 0.7) });
}
// Keep execution and phase floors together. The report credits only HP
// actually removed, while assist accounting also needs the uncapped hit.
function applyDamage(
  a: Arena,
  attack: Attack,
  e: EnemyState,
  amount: number,
  depth: number,
  weak: boolean,
  crit: boolean,
) {
  const v = e.view,
    m = attack.owner,
    stats = attack.stats;
  let executed = false;
  if (depth === 0) {
    amount *= bonus(stats, 'elemental', 0.3, 5);
    const threshold = clamp((attack.execute ?? 0) + (stats.execute ?? 0), 0, 35);
    if (v.boss < 0 && v.kind !== EnemyId.TrainingDummy && v.hp <= (v.maxHp * threshold) / 100) {
      amount = v.hp;
      executed = true;
    }
  }
  const uncapped = executed ? Infinity : amount;
  amount = clamp(Math.round(amount), 1, v.hp);
  // Honor every major phase transition even when a critical hit would skip one.
  if (v.boss >= 0 && v.phase < 3) {
    const floor = Math.floor(v.maxHp * (0.75 - 0.25 * v.phase));
    amount = Math.max(0, Math.min(amount, v.hp - floor));
  }
  if (!amount) return 0;
  v.hp -= amount;
  a.frontier?.engaged?.(m, e);
  v.hit = 5;
  record(a, attack, e, amount, crit, uncapped);
  if (weak && active(m).classId === ClassId.Huntress) grantResource(m, 6);
  if (v.tell > 0 && enemyById[v.kind]?.interruptible && (weak || amount >= v.maxHp * 0.18 || attack.heavy))
    control(a, attack, e, 20);
  return amount;
}
/** Skip the remaining recharge of the owner's nearest working defense. */
function conduct(a: Arena, m: Member) {
  if (m.wireAt > a.tick) return;
  let nearest: Structure | undefined,
    best = boonRules.wireRange ** 2;
  for (const t of a.structures) {
    const v = t.view;
    if (t.owner !== m || v.temporary || v.hp <= 0 || v.disabled > 0 || t.due <= a.tick) continue;
    const d = dist2(v, m.view);
    if (d <= best) {
      best = d;
      nearest = t;
    }
  }
  if (!nearest) return;
  nearest.due = a.tick;
  // The early shot belongs to the boon, not to an ally's speed bonus.
  nearest.cadence = undefined;
  m.wireAt = a.tick + boonRules.wireCooldown * HZ;
  a.fx('bolt', at(m.view, 1.2), 0.1, 7, { to: at(nearest.view, 1), owner: m.view.id, element: 3 });
}
/**
 * Resolve a single contact and return HP removed from this target. Dead, immune, over-depth or
 * exhausted attacks return zero. An accepted contact spends budget even if a boss phase threshold
 * prevents damage. Secondary contacts share the budget and skip the critical roll.
 */
export function hit(
  a: Arena,
  attack: Attack,
  e: EnemyState,
  power: number,
  depth = 0,
  weak = false,
  trace?: Contact,
) {
  const v = e.view;
  if (
    v.hp <= 0 ||
    depth > 2 ||
    power <= 0 ||
    attack.budget.left <= 0 ||
    (v.boss >= 0 && a.world.bossIntro > 0)
  )
    return 0;
  attack.budget.left--;
  const stats = attack.stats;
  let amount = power;
  const crit = depth === 0 && a.streams.combat() < clamp(0.05 + (stats.crit ?? 0) * 0.01, 0, 0.98);
  amount = scaleDamage(a, attack, e, amount, crit, weak);
  const casting = v.tell > 0;
  const part = v.part > 0;
  const frontal = Math.abs(deltaAngle(v.yaw, toward(v, attack.origin))) < 1.38;
  const shield = v.shield && e.magnetic <= 0 && e.exposed <= 0;
  const guard = shield && ((v.kind !== EnemyId.Shieldbearer && v.boss !== BossId.CinderMarshal) || frontal);
  amount = mitigate(a, attack, e, amount, weak, shield, frontal);
  amount = applyDamage(a, attack, e, amount, depth, weak, crit);
  if (!amount) return 0;
  if (crit && attack.source === 'weapon' && hasBoon(attack.owner, BoonId.LiveWire)) conduct(a, attack.owner);
  contactEffects(a, attack, e, amount, crit, weak, depth, trace, guard, part, shield, casting);
  if (depth === 0 && attack.budget.left > 0) secondaryHits(a, attack, e, amount, crit);
  if (e.chained) shareChain(a, attack, e, amount);
  if (weak && depth === 0 && attack.power !== undefined) powerReactions.weakPoint(a, attack, e, power);
  alertPets(a, attack, e, amount, depth, crit || weak);
  return amount;
}
function alertPets(a: Arena, attack: Attack, e: EnemyState, amount: number, depth: number, sharp: boolean) {
  if (attack.source === 'weapon' && depth === 0) petReactions.hit(a, attack.owner, e, amount, sharp);
  if (a.posts.length) petReactions.damage(a, attack, e, amount);
}

/** Return the splash-adjusted radius in metres shared by area damage and its visible boundary. */
export function areaRadius(attack: Attack, radius: number) {
  return radius * bonus(attack.stats, 'splash', 0.4, 2.2);
}

/**
 * Scale the blast radius in metres and visit foes in arena order while hit budget remains. Only a
 * primary blast can ignite gas or directly damage nearby zones.
 */
export function area(a: Arena, attack: Attack, p: Point, radius: number, power: number, depth = 0) {
  const r = areaRadius(attack, radius);
  if (attack.element === ElementId.Fire && depth === 0) ignite(a, attack, p);
  for (const e of a.foes) {
    if (!attack.budget.left) break;
    if (e.view.hp > 0 && close(e.view, p, r + geometryOf(e.view).radius))
      hit(a, attack, e, power, depth, false, { origin: p });
  }
  if (!depth) for (const z of a.zones) if (close(p, z.effect, r + 1)) damageZone(a, attack, z, power);
}
/**
 * Jump to the nearest unused living foe strictly within range in metres. Stop when no target
 * qualifies or the shared budget runs out. Each hop retains 86 percent of the previous power.
 */
export function chain(
  a: Arena,
  attack: Attack,
  start: EnemyState,
  power: number,
  count: number,
  range: number,
  depth = 1,
  burst = false,
) {
  let prev = start;
  const used = new Set([prev]);
  while (count-- > 0 && attack.budget.left > 0) {
    let pick: EnemyState | undefined,
      best = range * range;
    for (const e of a.foes)
      if (!used.has(e) && e.view.hp > 0) {
        const d = dist2(e.view, prev.view);
        if (d < best) {
          best = d;
          pick = e;
        }
      }
    if (!pick) break;
    used.add(pick);
    const fork =
      attack.cast != null &&
      attack.source === 'spell' &&
      attack.weapon === AbilityId.ForkedSpark &&
      depth === 0;
    const wolf =
      attack.source === 'pet' &&
      attack.cast != null &&
      attack.weapon === CompanionId.ThunderWolf &&
      depth === 0;
    a.fx(
      'bolt',
      centerOf(prev.view),
      0.12,
      8,
      {
        ...(fork
          ? { ability: AbilityId.ForkedSpark, cast: attack.cast }
          : wolf
            ? { pet: attack.weapon, cast: attack.cast }
            : {}),
        to: centerOf(pick.view),
        element: attack.element,
        owner: attack.owner.view.id,
      },
      fork || wolf,
    );
    hit(a, attack, pick, power, depth, false, { origin: centerOf(prev.view) });
    if (burst) {
      a.fx('explosion', pick.view, areaRadius(attack, 2.6), 10, { element: 3 });
      area(a, attack, pick.view, 2.6, power * 0.3, depth + 1);
    }
    prev = pick;
    power *= 0.86;
  }
}

/** Timers and recurring damage run exactly once per enemy per step. */
export function ageEnemy(a: Arena, e: EnemyState) {
  tickEnemy(e, a.tick);
  if (a.tick % 20 !== 0) return;
  // Damage over time belongs to the player and tool that applied each
  // status. An unrelated hit must not steal credit or replay a heavy strike.
  if (e.burning) tickStatus(a, e, e.burning, 8);
  if (e.poisoned) tickStatus(a, e, e.poisoned, 6);
}
function tickStatus(a: Arena, e: EnemyState, attack: Attack, power: number) {
  const { owner, source, tower, hero, weapon, origin, stats } = attack;
  hit(a, { owner, source, tower, hero, weapon, origin, stats, element: 0, budget: { left: 1 } }, e, power, 2);
}
