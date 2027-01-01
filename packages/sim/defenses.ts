import { type CatalogTable, ClassId, DefenseId, RegionId } from '../content/ids';
import {
  type FittedTwist,
  BoonId,
  TwistId,
  boonRules,
  defenses,
  mortarDeadZone,
  twistRules,
  twistScale,
} from '../content';
import type { FacingPoint, Point } from '../content/layout';
import type { Surface } from '../content/defenses';
import type { Action, HeroBuild, Tool, Stats, Tower, UpgradePreview } from './types';
import {
  type Zone,
  type Arena,
  type Member,
  type Attack,
  type Structure,
  type EnemyState,
  at,
  active,
  defenseReport,
  alive,
  buildOf,
  bonus,
  centerOf,
  close,
  combine,
  deltaAngle,
  hasBoon,
  rallyAt,
  toward,
  within,
} from './arena';
import { area, areaRadius, chain, damageZone, hit } from './damage';
import { accelerate, creditService, empower, fortify, haste, heal, mend } from './party';
import { flightTicks, intercept, shotSpeed } from './flight';
import { direction, dist2, HZ, plus } from './move';
import {
  defenseProfile,
  improveCost,
  repairCost,
  repairQueue,
  refund,
  sellValue,
  validateOperation,
  validatePlacement,
} from './build';
import { attract, provoke } from './crowd';
import { reclaimCore } from './cores';
import { runTowerPowers } from './powers';
import { type DefenseHandler, idleTwist, netted, withTwist } from './twists';
import { normalize } from './weapons';

/** Combine placement-time stats and native deck synergies before applying any upgrade. */
export function towerStats(source: HeroBuild, tool: Tool, deck: HeroBuild[]) {
  const stats = combine(source.stats, tool.stats);
  const element = tool.element ?? defenses[tool.id].element;
  if (
    element &&
    deck.some((h) => h.classId === ClassId.Arcanist) &&
    deck.some((h) => h.classId === ClassId.Engineer)
  )
    stats.towerSpeed = (stats.towerSpeed ?? 0) + 15;
  return {
    stats,
    element,
    ...(tool.twist && { twist: { ...tool.twist } }),
    ...(tool.power !== undefined && { power: tool.power }),
  };
}

/** Assemble the original chassis. Callers supply the owner's real hero and tool calculations. */
export function towerForm(
  id: number,
  owner: string,
  hero: string,
  c: FacingPoint & { surface?: Surface },
  cost: number,
  kind: number,
  stats: Stats,
  element: number,
  twist?: FittedTwist,
) {
  const hp = Math.round(defenses[kind].hp * bonus(stats, 'towerHealth') * twistScale(twist, 'health'));
  const profile = defenseProfile(kind, stats, element, twist);
  const t: Tower = {
    id,
    owner,
    hero,
    ...profile,
    ...at(c),
    yaw: c.yaw,
    aim: c.yaw,
    surface: c.surface ?? 'ground',
    hp,
    maxHp: hp,
    tier: 1,
    branch: -1,
    evolution: -1,
    priority: kind === DefenseId.DroneNest ? 4 : 0,
    damage: 0,
    kills: 0,
    disabled: 0,
    spent: cost,
    temporary: false,
    repair: stats.repair,
    ...(twist && { twist: twist.id }),
    ...(twist?.perfect && { perfect: true as const }),
  };
  return t;
}

type BuildAction = Extract<Action, { type: 'place' | 'sell' | 'move' | 'upgrade' | 'repair' | 'target' }>;
/**
 * Apply a placement or management command. Return the failed rule or null on success. A move keeps
 * the existing build stats and clears the previous activation at the old location.
 */
export function build(a: Arena, m: Member, c: BuildAction): string | null {
  const v = m.view;
  if (c.type === 'place') {
    const err = validatePlacement(a.scene, a.world, v, c, m.data.costs, m.decor);
    if (err) return err;
    const source = buildOf(m),
      tool = source.defenses[c.slot];
    const cost = m.data.costs[c.slot];
    const { stats, element, twist, power } = towerStats(source, tool, m.build);
    const t = towerForm(a.uid(), v.id, source.id, c, cost, tool.id, stats, element, twist);
    if (power !== undefined) t.power = power;
    if (!a.training) v.mana -= cost;
    a.addTower({
      view: t,
      owner: m,
      stats,
      due: a.tick + 8,
      boost: 0,
      expires: 0,
      ...(twist && { twist }),
      ...(power !== undefined && { power }),
    });
    a.fx('summon', t, 1, 16, { element: t.element, owner: v.id });
    return null;
  }
  const tower = a.structures.find((t) => t.view.id === c.id);
  if (!tower) return 'This defense no longer exists.';
  const t = tower.view;
  const error = validateOperation(a.world, v, t, c.type === 'sell' ? 'sell' : 'manage');
  if (error) return error;
  switch (c.type) {
    case 'move': {
      const err = validatePlacement(a.scene, a.world, v, { ...c, slot: 0 }, m.data.costs, m.decor);
      if (err) return err;
      Object.assign(t, at(c), { yaw: c.yaw, aim: c.yaw, surface: c.surface ?? 'ground' });
      delete t.activated;
      tower.due = Math.max(tower.due, a.tick + 12);
      break;
    }
    case 'sell': {
      if (!a.training) {
        v.mana += sellValue(t);
        for (const [id, paid] of tower.contributors ?? []) {
          const ally = a.members.get(id);
          if (ally) ally.view.mana += refund(paid);
        }
      }
      if (m.core?.tower === tower) reclaimCore(m);
      t.hp = 0;
      a.sweep();
      break;
    }
    case 'upgrade':
      return upgrade(a, m, tower, c);
    case 'repair': {
      const price = repairCost(t, v);
      if (!price) return 'Already at full health.';
      if (!a.training && v.mana < price) return 'Not enough mana.';
      if (!a.training) v.mana -= price;
      mend(a, m, tower, t.maxHp);
      break;
    }
    case 'target':
      t.priority = c.priority;
      break;
  }
  return null;
}

/** Restore the weakest defenses first and stop charging when the mana runs out. */
export function repairAll(a: Arena, m: Member): string | null {
  const queue = repairQueue(a.world, m.view);
  if (!queue.length)
    return a.inBattle ? 'No damaged defenses within 10 m.' : 'Every defense is at full health.';
  let repaired = false;
  for (const t of queue) {
    const tower = a.structures.find((s) => s.view === t);
    const price = a.training ? 0 : repairCost(t, m.view);
    if (!tower || m.view.mana < price) continue;
    m.view.mana -= price;
    mend(a, m, tower, t.maxHp);
    repaired = true;
  }
  return repaired ? null : 'Not enough mana.';
}

function upgrade(a: Arena, m: Member, tower: Structure, c: Extract<BuildAction, { type: 'upgrade' }>) {
  const v = m.view,
    t = tower.view;
  if (c.tier !== t.tier) return 'The tier changed. Check this defense again.';
  if (t.tier >= 5) return 'Already at maximum level.';
  if (t.tier === 2 && (c.branch === undefined || c.branch >= 2)) return 'Choose a specialization.';
  if (t.tier === 4 && c.branch === undefined) return 'Choose a final evolution.';
  const price = improveCost(t);
  if (!a.training && v.mana < price) return 'Not enough mana.';
  if (!a.training) {
    v.mana -= price;
    if (v.id !== t.owner) {
      const contributors = (tower.contributors ??= new Map());
      contributors.set(v.id, (contributors.get(v.id) ?? 0) + price);
      t.allySpent = (t.allySpent ?? 0) + price;
    }
  }
  t.spent += price;
  defenseReport(tower).spent += price;

  evolve(tower, c.branch);
  a.fx('summon', t, 1.4, 21, { element: t.element, owner: v.id });
  return null;
}
/** Apply one authoritative tier, specialization or final evolution to a defense. */
export function evolve(tower: Pick<Structure, 'view' | 'stats'>, branch?: number) {
  const t = tower.view;
  t.tier++;
  if (t.tier === 3) {
    t.branch = branch!;
    if (defenses[t.kind].support) {
      if (t.branch === 1) t.range *= 1.35;
      else tower.stats.towerDamage = (tower.stats.towerDamage ?? 0) + 32;
    } else if (t.branch === 0) tower.stats.pierce = (tower.stats.pierce ?? 0) + 2;
    else tower.stats.multishot = (tower.stats.multishot ?? 0) + 1;
  }
  if (t.tier === 4) t.range *= 1.22;
  if (t.tier === 5) {
    t.evolution = branch!;
    if (t.evolution === 0) {
      if (defenses[t.kind].support) t.maxHp = Math.round(t.maxHp * 1.6);
      tower.stats.bossDamage = (tower.stats.bossDamage ?? 0) + 100;
    }
    if (t.evolution === 2) t.element = 3;
  }
  t.maxHp = Math.round(t.maxHp * 1.31);
  t.hp = t.maxHp;
}

function score(a: Arena, t: Tower, e: EnemyState) {
  const v = e.view;
  const d = dist2(t, v);
  switch (t.priority) {
    case 1:
      return -v.hp;
    case 2:
      return v.hp;
    case 3:
      return d;
    case 4:
      return d - (v.flying ? 10000 : 0);
    case 5:
      return d - (v.boss >= 0 ? 10000 : 0);
    default:
      return dist2(v, a.scene.objectives[a.scene.routes[v.lane]] ?? t);
  }
}
function targets(a: Arena, structure: Structure) {
  const t = structure.view;
  const spec = defenses[t.kind];
  const arc = (t.arc ?? defenseProfile(t.kind, structure.stats).arc) * 0.5;
  const from = at(t, t.surface === 'ceiling' ? -0.38 : t.surface === 'wall' ? 0 : 1.04);
  if (t.surface === 'wall') {
    from.x += Math.sin(t.yaw) * 0.3;
    from.z += Math.cos(t.yaw) * 0.3;
  }
  const list = (a.frontier?.candidates(t, t.range) ?? a.foes).filter((e) => {
    const v = e.view;
    if (v.hp <= 0 || (v.hidden && !spec.seesHidden)) return false;
    if (netted(structure, e)) return true;
    if (!close(v, t, t.range)) return false;
    if (t.kind === DefenseId.Mortar && within(t, v, mortarDeadZone)) return false;
    if (v.flying && spec.groundOnly) return false;
    if (spec.arc < 360 && Math.abs(deltaAngle(t.yaw, toward(t, v))) > arc) return false;
    if (!a.frontier && spec.needsLineOfSight && !a.physics.clear(from, centerOf(v))) return false;
    return true;
  });
  list.sort((x, y) => score(a, t, x) - score(a, t, y));
  if (!a.frontier || !spec.needsLineOfSight) return list;
  return exposed(a, structure, from, list);
}
/** A bolt strikes its target on arrival. If that foe fell on the way, it hits whoever stands there. */
function strikeAt(a: Arena, target: EnemyState, to: Point) {
  if (target.view.hp > 0) return target;
  return a.foes.find((e) => e.view.hp > 0 && !e.view.hidden && close(centerOf(e.view), to, 2));
}
/** Passing foes in line with the first target take a reduced hit. */
function skewer(
  a: Arena,
  attack: Attack,
  t: Tower,
  target: EnemyState,
  targets: EnemyState[],
  power: number,
  pierce: number,
) {
  const to = centerOf(target.view);
  const line = toward(t, target.view);
  let left = pierce;
  for (const other of targets)
    if (other !== target && left > 0 && Math.abs(deltaAngle(line, toward(t, other.view))) < 0.17) {
      hit(a, attack, other, power * 0.78, 1);
      a.fx('beam', to, 0.07, 6, { to: centerOf(other.view), owner: t.owner, element: t.element });
      left--;
    }
}
// Ray tests dominate a concentrated battery. Keep the same stable priority order, then
// stop at the last possible target of a non-piercing shot. Area effects retain every target.
function exposed(a: Arena, structure: Structure, from: Point, candidates: EnemyState[]) {
  const { stats, view: t } = structure;
  const direct =
    !structure.twist &&
    activations[t.kind] === shootVolley &&
    t.kind !== DefenseId.PrismBeam &&
    !(stats.pierce ?? 0);
  const max = direct
    ? 1 + Math.min(4, stats.multishot ?? 0) + Number(t.kind === DefenseId.DroneNest)
    : Infinity;
  let count = 0;
  for (const e of candidates) {
    if (!a.physics.clear(from, centerOf(e.view))) continue;
    candidates[count++] = e;
    if (count >= max) break;
  }
  candidates.length = count;
  return candidates;
}

function volley(a: Arena, attack: Attack, t: Tower, targets: EnemyState[], damage: number) {
  const origin = attack.origin;
  const beam = t.kind === DefenseId.PrismBeam;
  const pierce = Math.min(5, (attack.stats.pierce ?? 0) + (beam ? 3 : 0));
  const shots = 1 + Math.min(4, attack.stats.multishot ?? 0) + (t.kind === DefenseId.DroneNest ? 1 : 0);
  for (let n = 0; n < shots; n++) {
    const target = targets[n % targets.length];
    if (target.view.hp <= 0) continue;
    const amount = n ? damage * 0.67 : damage;
    if (shotSpeed[t.kind]) {
      const { to, ticks } = intercept(a, t.kind, origin, target);
      a.fx('shot', origin, 0.08, ticks, { to, tower: t.id, owner: t.owner, element: t.element });
      a.after(ticks, () => {
        const struck = strikeAt(a, target, to);
        if (!struck) return;
        if (!n) discharge(a, attack, t, struck, damage);
        hit(a, attack, struck, amount);
        skewer(a, attack, t, struck, targets, amount, pierce);
      });
      continue;
    }
    const to = centerOf(target.view);
    if (t.kind === DefenseId.DroneNest) {
      const perch = plus(at(origin, 1.36), direction(a.tick * 0.05 + n * 2.85), 1.85);
      a.fx('bolt', perch, 0.12, 7, { to, element: t.element, owner: t.owner, tower: t.id });
    } else {
      a.fx(beam ? 'beam' : 'shot', origin, beam ? 0.14 : 0.08, beam ? 9 : 5, {
        to,
        tower: t.id,
        owner: t.owner,
        element: t.element,
      });
    }
    hit(a, attack, target, amount);
    skewer(a, attack, t, target, targets, amount, pierce);
  }
}
/** Narrow a crew's work to the one hero or defense with the least health left. */
function neediest(friends: Member[], towers: Structure[]): [Member[], Structure[]] {
  let least = 1;
  let result: [Member[], Structure[]] = [[], []];
  for (const m of friends) {
    const h = active(m);
    if (alive(m) && h.hp / h.maxHp < least) {
      least = h.hp / h.maxHp;
      result = [[m], []];
    }
  }
  for (const s of towers)
    if (s.view.hp > 0 && s.view.hp / s.view.maxHp < least) {
      least = s.view.hp / s.view.maxHp;
      result = [[], [s]];
    }
  return result;
}
function alliesInRange(a: Arena, t: Structure['view']) {
  return a.frontier?.allies(t, t.range) ?? a.structures;
}
function pulse(a: Arena, structure: Structure, attack: Attack, damage: number, crit: boolean) {
  const t = structure.view;
  const power =
    damage * (crit ? 1.4 * bonus(attack.stats, 'critDamage') : 1) * bonus(attack.stats, 'elemental');
  let used = false;
  let healing = 0,
    repairs = 0;
  if (t.kind === DefenseId.RepairStation) {
    let friends = [...a.members.values()].filter((m) => close(m.view, t, t.range));
    let towers = alliesInRange(a, t).filter((s) => close(s.view, t, t.range));
    let effort = power;
    if (structure.twist?.id === TwistId.EmergencyCrew) {
      [friends, towers] = neediest(friends, towers);
      effort *= twistRules.crewPower;
    }
    for (const friend of friends)
      healing += heal(a, structure.owner, friend, effort * 0.66 * bonus(attack.stats, 'healing'));
    for (const tower of towers)
      repairs += mend(a, structure.owner, tower, effort * bonus(attack.stats, 'repair'));
  } else if (t.kind === DefenseId.RallyStandard) {
    for (const friend of a.members.values())
      if (alive(friend) && close(friend.view, t, t.range)) {
        if (t.branch === 0 || crit) empower(friend, structure, 39);
        if (t.evolution === 0) fortify(friend, structure, 45);
        used = true;
      }
    for (const ally of alliesInRange(a, t))
      if (ally !== structure && close(ally.view, t, t.range)) {
        if (t.branch === 0 || crit) accelerate(ally, structure, 38);
        if (t.evolution === 0) repairs += mend(a, structure.owner, ally, power);
        used = true;
      }
  }
  if (t.evolution === 2 || t.evolution === 3 || t.element) {
    if (t.evolution === 3) attack.slow = 65;
    area(a, attack, t, t.range, power * 0.58);
  }
  if (healing + repairs) {
    creditService(structure, healing, repairs);
    used = true;
  }
  if (used || t.evolution === 2 || t.evolution === 3 || t.element) t.activated = a.tick;
  if (used) a.fx('ring', t, t.range, 14, { owner: t.owner, tower: t.id, element: t.element });
}
function readyToFire(a: Arena, structure: Structure) {
  const t = structure.view;
  if (t.hp <= 0) return false;
  if (t.temporary && a.tick >= structure.expires) {
    t.hp = 0;
    return false;
  }
  if (structure.boost > 0 && --structure.boost === 0) structure.boostFrom = undefined;
  if (structure.cadence && structure.cadence.ready <= a.tick) structure.cadence = undefined;
  if (t.disabled > 0) {
    t.disabled--;
    return false;
  }
  return structure.due <= a.tick;
}
/**
 * Advance defense timers, expire summons and resolve due attacks and services in placement order.
 * Leave destroyed structures for the arena sweep.
 */
export function runDefenses(a: Arena) {
  for (const structure of a.structures) {
    const t = structure.view;
    if (!readyToFire(a, structure)) continue;
    const handler = activations[t.kind];
    const support = handler === service;
    const all = support ? [] : targets(a, structure);
    const hazard =
      !support &&
      a.zones.find(
        (z) =>
          z.hp > 0 &&
          z.effect.end > a.tick &&
          z.kind !== 'gas' &&
          z.kind !== 'rupture' &&
          close(z.effect, t, t.range),
      );
    if (!all.length && !support && !hazard) {
      idleTwist(a, structure, 4);
      structure.due = a.tick + 4;
      continue;
    }
    const attack = beginAttack(a, structure);
    const damage = attackPower(a, structure, attack);
    if (support) withTwist(service)(a, structure, attack, damage, all);
    else engage(a, structure, attack, damage, all, hazard, handler);
  }
  runTowerPowers(a);
}
type Ratings = Pick<Structure, 'view' | 'stats' | 'twist'>;
function attackInterval({ view: t, stats, twist }: Ratings, cooled: boolean) {
  const speed =
    bonus(stats, 'towerSpeed') *
    (cooled ? 1.35 : 1) *
    (t.tier >= 4 ? 1.21 : 1) *
    (t.evolution === 1 ? 1.65 : 1) *
    twistScale(twist, 'rate');
  return defenses[t.kind].interval / speed;
}
function basePower({ view: t, stats, twist }: Ratings) {
  return (
    defenses[t.kind].damage *
    bonus(stats, 'towerDamage') *
    [0, 1, 1.42, 1.69, 2.1, 2.55][t.tier] *
    twistScale(twist, 'power')
  );
}
function impactFactor(stats: Structure['stats']) {
  return 1 + 0.12 * Math.min(4, stats.pierce ?? 0) + 0.17 * Math.min(4, stats.multishot ?? 0);
}
function ratings(tower: Ratings) {
  const { kind, range, maxHp, branch, evolution } = tower.view;
  const handler = activations[kind];
  let power = basePower(tower);
  // Service pulses use the normal elemental cap. Combat hits use applyDamage's tighter cap.
  if (handler === service) power *= bonus(tower.stats, 'elemental');
  else {
    if (handler !== shootVolley) power *= impactFactor(tower.stats);
    // Quote the Decoy's recurring pulse, separate from its blast on destruction.
    if (handler === decoy) power *= branch === 0 || evolution === 2 || evolution === 3 ? 0.45 : 0;
    power *= bonus(tower.stats, 'elemental', 0.3, 5);
  }
  return Object.freeze({ power, ticks: Math.max(3, Math.round(attackInterval(tower, false))), range, maxHp });
}

// Permanent stats are fixed at placement and change only on upgrade. Reuse
// immutable public values across frames without exposing the builder's gear.
const previews = new WeakMap<Structure, { twist: Structure['twist']; quote: UpgradePreview }>();
/** Quote each next tier without changing the tower. Temporary and max-tier defenses have no quote. */
export function upgradePreview(tower: Structure) {
  const { tier, temporary } = tower.view;
  if (temporary || tier >= 5) return;
  const prior = previews.get(tower);
  if (prior?.quote.tier === tier && prior.twist === tower.twist) return prior.quote;
  const count = tier === 2 ? 2 : tier === 4 ? 4 : 1;
  const choices = Array.from({ length: count }, (_, branch) => {
    const next = { view: { ...tower.view }, stats: { ...tower.stats }, twist: tower.twist };
    evolve(next, branch);
    return ratings(next);
  });
  const result = Object.freeze({ tier, current: ratings(tower), choices: Object.freeze(choices) });
  previews.set(tower, { twist: tower.twist, quote: result });
  return result;
}

/** Add a run-long bonus to every defense this member has already placed and requote its upgrades. */
export function reinforce(a: Arena, m: Member, stats: Stats) {
  for (const t of a.structures)
    if (t.owner === m) {
      t.stats = combine(t.stats, stats);
      previews.delete(t);
    }
}

function beginAttack(a: Arena, structure: Structure) {
  const t = structure.view,
    spec = defenses[t.kind];
  const stats = structure.stats;
  const cooled = a.world.map === RegionId.BrasswaterMill && !(a.world.state & 1) && !!spec.cooledByMill;
  const interval = attackInterval(structure, cooled);
  const delay = Math.max(3, Math.round(interval / (structure.boost ? 1.4 : 1)));
  structure.due = a.tick + delay;
  const origin = at(t, t.surface === 'ground' ? 1 : t.surface === 'ceiling' ? -0.25 : 0);
  const attack: Attack = {
    owner: structure.owner,
    source: 'defense',
    tower: structure,
    hero: Math.max(
      0,
      structure.owner.build.findIndex((h) => h.id === t.hero),
    ),
    weapon: -1,
    origin,
    stats,
    element: t.element,
    budget: { left: 42 },
    haste: haste(a, structure, Math.max(3, Math.round(interval)), delay),
  };
  if (t.evolution === 3) {
    attack.strip = 150;
    if (defenses[t.kind].support) attack.slow = 65;
  }
  return attack;
}
function attackPower(a: Arena, structure: Structure, attack: Attack) {
  const t = structure.view;
  let damage = basePower(structure);
  attack.rally = rallyAt(a, t, 0.18);
  if (attack.rally) damage *= 1 + attack.rally.bonus;
  return damage;
}
/** The Lightning evolution arcs onward from whatever the attack reached. */
function discharge(a: Arena, attack: Attack, t: Tower, target: EnemyState, damage: number) {
  if (t.evolution === 2) chain(a, attack, target, damage * 0.74, 3, 7, 1);
}
function engage(
  a: Arena,
  structure: Structure,
  attack: Attack,
  damage: number,
  all: EnemyState[],
  hazard: Zone | false | undefined,
  handler: DefenseHandler,
) {
  const t = structure.view,
    { origin, stats } = attack;
  t.activated = a.tick;
  if (
    hazard &&
    (!all.length || hazard.kind === 'anchor' || hazard.kind === 'tether' || hazard.kind === 'roots')
  ) {
    const to = at(hazard.effect);
    const travels = !!shotSpeed[t.kind];
    const ticks = travels ? flightTicks(t.kind, Math.sqrt(dist2(origin, to))) : 6;
    a.fx('shot', origin, t.kind === DefenseId.SiegeCannon ? 0.18 : 0.07, ticks, {
      to,
      owner: t.owner,
      tower: t.id,
      element: t.element,
    });
    if (travels) a.after(ticks, () => damageZone(a, attack, hazard, damage));
    else damageZone(a, attack, hazard, damage);
    if (!all.length || t.kind !== DefenseId.SpikeTrench) return;
  }
  const target = all[0];
  t.aim = toward(t, target.view);
  if (handler !== shootVolley) damage *= impactFactor(stats);
  if (!shotSpeed[t.kind]) discharge(a, attack, t, target, damage);
  const act = withTwist(handler);
  act(a, structure, attack, damage, all);
  if (defenses[t.kind].trap && hasBoon(structure.owner, BoonId.DoubleTrigger)) {
    // A second strike has its own hit budget and finds whoever is still inside.
    const repeat = { ...attack, budget: { left: 42 }, haste: undefined };
    a.after(boonRules.trapDelay * HZ, () => {
      if (t.hp <= 0 || t.disabled > 0) return;
      const again = targets(a, structure);
      if (again.length) act(a, structure, repeat, damage * boonRules.trapRepeat, again);
    });
  }
}

const service: DefenseHandler = (a, structure, attack, damage) => {
  pulse(a, structure, attack, damage, a.streams.combat() < 0.05 + (attack.stats.crit ?? 0) / 100);
};
const strike: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  const origin = attack.origin;
  const target = all[0];
  hit(a, attack, target, damage);
  a.fx('strike', origin, 1.8, 9, { to: target.view, owner: t.owner, tower: t.id });
  if (t.kind === DefenseId.BoneGuard)
    defenseReport(structure).repairs += mend(a, structure.owner, structure, damage * 0.3);
};
const trap: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  const target = all[0];
  if (t.kind === DefenseId.Snare) attack.root ??= 48;
  if (t.kind === DefenseId.FrostAura || t.kind === DefenseId.AcidBath) attack.slow ??= 55;
  if (t.kind === DefenseId.AcidBath) attack.strip ??= 125;
  for (const foe of all) hit(a, attack, foe, damage);
  a.fx(
    t.kind === DefenseId.FrostAura
      ? 'freeze'
      : t.kind === DefenseId.VolatileMine
        ? 'explosion'
        : t.kind === DefenseId.PoisonVent
          ? 'gas'
          : t.kind === DefenseId.FlameJet
            ? 'burn'
            : t.kind === DefenseId.SpectralBlades
              ? 'strike'
              : 'ring',
    t,
    t.range,
    14,
    { to: target.view, owner: t.owner, tower: t.id, element: t.element },
  );
  if (t.kind === DefenseId.CeilingVolley)
    for (const e of all.slice(0, 6))
      a.fx('shot', t, 0.08, 6, { to: e.view, owner: t.owner, tower: t.id, element: t.element });
};
/** The ball flies level and bursts on the first foe or wall in its way, or where the target should be. */
const cannonade: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  const { origin, stats } = attack;
  const target = all[0];
  const radius = 3.9;
  attack.stun = 12;
  attack.heavy = true;
  const { to } = intercept(a, t.kind, origin, target);
  const d = normalize(origin, to);
  const distance = Math.sqrt(dist2(origin, to));
  // Leave from the mouth of the barrel unless a foe is already pressed against it.
  const start = plus(origin, d, Math.min(1, distance * 0.4));
  const speed = shotSpeed[t.kind]!;
  a.fx('shot', origin, 0.18, 9, { tower: t.id, owner: t.owner, element: t.element });
  a.addShot({
    view: {
      id: a.uid(),
      kind: 'shell',
      ...start,
      owner: t.owner,
      vx: d.x * speed,
      vy: d.y * speed,
      vz: d.z * speed,
      hostile: false,
      element: t.element,
    },
    attack,
    target: stats.homing && !attack.rolls ? target : undefined,
    damage,
    radius,
    ...(attack.rolls && { rolls: true }),
    age: 0,
    // A rolling ball keeps going to the end of the cannon's reach.
    duration: flightTicks(t.kind, attack.rolls ? t.range : Math.sqrt(dist2(start, to))),
    bounces: 0,
    remote: false,
    land: (p) => {
      if (attack.rolls) {
        a.fx('shock', p, 0.8, 9, { element: t.element, owner: t.owner, tower: t.id });
        return;
      }
      a.fx('explosion', p, areaRadius(attack, radius), 16, {
        element: t.element || 1,
        owner: t.owner,
        tower: t.id,
      });
      if (target.view.hp > 0) discharge(a, attack, t, target, damage);
      area(a, attack, p, radius, damage);
      attack.aftermath?.(p);
    },
  });
};
/** A lobbed shell clears walls and falls on the marked floor. */
const bombard: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  const { origin, stats } = attack;
  const target = all[0];
  const { to: dest, ticks } = intercept(a, t.kind, origin, target);
  const radius = 5.2;
  a.fx('shot', origin, 0.18, ticks, { tower: t.id, to: dest, element: t.element, owner: t.owner });
  a.fx('mark', dest, radius, ticks, { owner: t.owner, element: t.element });
  a.after(ticks, () => {
    // Guidance follows a moving target partway toward its new position.
    const guidance = Math.min(1, (stats.homing ?? 0) * 0.5);
    if (guidance && target.view.hp > 0)
      for (const axis of ['x', 'y', 'z'] as const) dest[axis] += (target.view[axis] - dest[axis]) * guidance;
    a.fx('explosion', dest, areaRadius(attack, radius), 16, {
      element: t.element || 1,
      owner: t.owner,
      tower: t.id,
    });
    area(a, attack, dest, radius, damage);
    attack.aftermath?.(at(dest));
  });
};
const lightning: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  const origin = attack.origin;
  const target = all[0];
  a.fx('bolt', origin, 0.15, 9, {
    to: centerOf(target.view),
    owner: t.owner,
    tower: t.id,
    element: t.element,
  });
  hit(a, attack, target, damage);
  chain(a, attack, target, damage, 3, 8, 0);
};
const shootVolley: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  if (t.kind === DefenseId.Ballista) attack.strip ??= 48;
  volley(a, attack, t, all, damage);
};
const pull: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  attack.slow = 38;
  for (const e of all) {
    attract(a, e, t, 0.74);
    hit(a, attack, e, damage);
  }
  a.fx('pull', t, t.range, 30, { element: t.element, owner: t.owner, tower: t.id });
};
const decoy: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  let held = 0;
  for (const e of all) {
    held += Math.max(0, 59 - e.taunt);
    provoke(a, e, structure, 59);
  }
  const xp = structure.owner.earn.defenses;
  if (held) xp[t.kind] = (xp[t.kind] ?? 0) + held / 30;
  a.fx('ring', t, t.range, 18, { element: t.element, owner: t.owner, tower: t.id });
  if (t.branch === 0 || t.evolution === 2 || t.evolution === 3) area(a, attack, t, t.range, damage * 0.45);
};
const lantern: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  const stats = attack.stats;
  for (const e of all.slice(0, 4)) {
    hit(a, attack, e, damage);
    a.fx('tether', t, 0.13, 12, { to: e.view, owner: t.owner, tower: t.id, element: t.element });
  }
  for (const friend of a.members.values())
    if (close(t, friend.view, t.range)) {
      defenseReport(structure).healing += heal(
        a,
        structure.owner,
        friend,
        damage * 0.36 * bonus(stats, 'healing'),
      );
    }
};
const grave: DefenseHandler = (a, structure, attack, damage, all) => {
  const t = structure.view;
  const target = all[0];
  const flank = plus(target.view, direction(target.view.yaw + Math.PI), 1);
  attack.origin = flank;
  attack.stun = 9;
  a.fx('summon', flank, 1, 24, { owner: t.owner, tower: t.id, element: t.element });
  area(a, attack, flank, 3.3, damage);
};

const activations: CatalogTable<typeof DefenseId, DefenseHandler> = {
  [DefenseId.RallyStandard]: service,
  [DefenseId.RepairStation]: service,
  [DefenseId.IronWall]: strike,
  [DefenseId.BoneGuard]: strike,
  [DefenseId.SpikeTrench]: trap,
  [DefenseId.FrostAura]: trap,
  [DefenseId.Snare]: trap,
  [DefenseId.CeilingVolley]: trap,
  [DefenseId.SpectralBlades]: trap,
  [DefenseId.PoisonVent]: trap,
  [DefenseId.FlameJet]: trap,
  [DefenseId.AcidBath]: trap,
  [DefenseId.VolatileMine]: trap,
  [DefenseId.SiegeCannon]: cannonade,
  [DefenseId.Mortar]: bombard,
  [DefenseId.LightningSpire]: lightning,
  [DefenseId.PrismBeam]: shootVolley,
  [DefenseId.BoltTurret]: shootVolley,
  [DefenseId.DroneNest]: shootVolley,
  [DefenseId.Ballista]: shootVolley,
  [DefenseId.GravityWell]: pull,
  [DefenseId.Decoy]: decoy,
  [DefenseId.SoulLantern]: lantern,
  [DefenseId.GraveGate]: grave,
};
