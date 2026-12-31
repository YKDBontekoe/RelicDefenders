import { DefenseId, ElementId } from '../content/ids';
import { TwistId, rulesFor, twistRules } from '../content';
import type { Point } from '../content/layout';
import {
  type Arena,
  type Attack,
  type EnemyState,
  type Structure,
  active,
  alive,
  at,
  bonus,
  centerOf,
  close,
  defenseReport,
  toward,
  within,
} from './arena';
import { attract } from './abilities';
import { area, chain, control, controlWindow, creditControl, hit, shoveBack } from './damage';
import { clamp, direction, dist2, HZ, plus } from './move';
import { creditService, fortify, heal, mend } from './party';

/** Resolve one activation of a defense against the foes it selected. */
export type DefenseHandler = (
  a: Arena,
  structure: Structure,
  attack: Attack,
  damage: number,
  all: EnemyState[],
) => void;
/** One activation of a twisted defense. `base` runs the ordinary behavior, in part or in full. */
interface Turn {
  a: Arena;
  structure: Structure;
  attack: Attack;
  damage: number;
  all: EnemyState[];
  base: DefenseHandler;
  /** Numbers at the strength of this core. */
  rules: typeof twistRules;
}

const ticks = (seconds: number) => Math.round(seconds * HZ);
/** Run the ordinary attack with some parts changed. */
const usual = ({ a, structure, attack, damage, all, base }: Turn, share = 1, foes = all) =>
  base(a, structure, attack, damage * share, foes);
/** Count activations and report every nth one. */
function every(structure: Structure, n: number) {
  structure.tally = (structure.tally ?? 0) + 1;
  if (structure.tally < n) return false;
  structure.tally = 0;
  return true;
}
/** Look of an effect that belongs to this tower. */
const tint = ({ structure: { view } }: Turn) => ({
  owner: view.owner,
  tower: view.id,
  element: view.element,
});
function hinder(turn: Turn, foes: EnemyState[], seconds: number) {
  for (const e of foes) {
    const previous = controlWindow(e);
    e.slow = Math.max(e.slow, ticks(seconds));
    creditControl(turn.a, turn.structure, e, previous);
  }
}
/** Living foes on the ground around a point. */
const grounded = (a: Arena, p: Point, radius: number) =>
  a.foes.filter((e) => e.view.hp > 0 && !e.view.hidden && !e.view.flying && close(e.view, p, radius));
/** Leave fire on the ground. It burns once a second and shares one hit budget. */
function scorch(turn: Turn, p: Point, radius: number, seconds: number, power: number) {
  const { a, attack } = turn;
  const fire: Attack = {
    ...attack,
    element: ElementId.Fire,
    budget: { left: 24 },
    stun: undefined,
    heavy: false,
    haste: undefined,
  };
  a.fx('burn', p, radius, ticks(seconds), { ...tint(turn), element: ElementId.Fire });
  for (let n = 1; n <= seconds; n++) a.after(n * HZ - 2, () => area(a, fire, p, radius, power, 1));
}
/** A foe that walks away from this tower and has left the middle of its reach. */
function slippedPast(e: EnemyState, t: Structure['view']) {
  if (!e.step || within(t, e.view, t.range * 0.5)) return false;
  return e.step.x * (e.view.x - t.x) + e.step.z * (e.view.z - t.z) > 0;
}
/** The foe farthest from the Heartstone it is marching to. */
function rearmost(a: Arena, all: EnemyState[]) {
  const gap = (e: EnemyState) => {
    const core = a.scene.objectives[a.scene.routes[e.view.lane]];
    return core ? dist2(e.view, core) : 0;
  };
  return all.reduce((x, y) => (gap(y) > gap(x) ? y : x));
}
/** The foe closest to the Heartstone it is marching to. */
function foremost(a: Arena, all: EnemyState[]) {
  const gap = (e: EnemyState) => {
    const core = a.scene.objectives[a.scene.routes[e.view.lane]];
    return core ? dist2(e.view, core) : Infinity;
  };
  return all.reduce((x, y) => (gap(y) < gap(x) ? y : x));
}
/** The Last Star falls where its target stood, so a fast foe can still slip away. */
function callStar(turn: Turn) {
  const { a, structure, attack, damage, rules } = turn;
  const t = structure.view;
  const near = a.foes.filter(
    (e) => e.view.hp > 0 && !e.view.hidden && within(t, e.view, t.range * rules.starReach),
  );
  if (!near.length) return;
  const { view } = near.reduce((x, y) => (y.view.hp > x.view.hp ? y : x));
  const p = at(view);
  const delay = ticks(rules.starDelay);
  const star: Attack = { ...attack, budget: { left: 12 }, haste: undefined, strip: undefined };
  a.fx('mark', p, rules.starRadius, delay, tint(turn));
  a.fx('shot', at(p, 16), 0.3, delay, { ...tint(turn), to: at(p, 0.3) });
  a.after(delay, () => {
    a.fx('explosion', p, rules.starRadius, 20, { ...tint(turn), element: ElementId.Electricity });
    area(a, star, p, rules.starRadius, damage * rules.starShare);
  });
}
/** Release stored healing into whoever needs it most. */
function openJar(a: Arena, structure: Structure) {
  const t = structure.view;
  if (!structure.tally) return;
  for (const m of a.members.values()) {
    if (!alive(m) || !close(t, m.view, t.range)) continue;
    const h = active(m);
    if (h.hp >= h.maxHp * twistRules.jarBelow) continue;
    const healed = heal(a, structure.owner, m, structure.tally);
    structure.tally -= healed;
    defenseReport(structure).healing += healed;
    a.fx('ring', t, t.range, 16, { owner: t.owner, tower: t.id, element: t.element });
    if (structure.tally < 1) return;
  }
}

/** Every twist that changes an activation. Last stand, Grudge, Flash powder, Contagion's spread,
 * Marshal's Oath, Regent's Garden and Maw's Teeth answer damage instead and live in damage.ts. */
const twisted: Partial<Record<number, (turn: Turn) => void>> = {
  [TwistId.BatteringWall]: (turn) => {
    turn.attack.shove = turn.rules.shove;
    usual(turn);
  },
  [TwistId.BarbedHooks]: (turn) => {
    turn.attack.slow = ticks(turn.rules.hooks);
    usual(turn);
  },
  [TwistId.SpringSpikes]: (turn) => {
    turn.attack.shove = turn.rules.spring;
    usual(turn);
  },
  [TwistId.ClusterShell]: (turn) => {
    const { a, attack, damage } = turn;
    attack.aftermath = (p) => {
      const shard: Attack = { ...attack, stun: undefined, heavy: false };
      for (let n = 0; n < turn.rules.bomblets; n++) {
        const to = plus(p, direction((n * Math.PI * 2) / turn.rules.bomblets + a.tick * 0.7), 2.6);
        to.y = a.nav.height(to.x, to.z);
        a.fx('shot', at(p, 0.4), 0.08, 8, { ...tint(turn), to });
        a.after(8, () => {
          a.fx('explosion', to, turn.rules.bombletRadius, 12, {
            ...tint(turn),
            element: attack.element || ElementId.Fire,
          });
          area(a, shard, to, turn.rules.bombletRadius, damage * turn.rules.bombletShare);
        });
      }
    };
    usual(turn);
  },
  [TwistId.RollingBall]: (turn) => {
    turn.attack.rolls = true;
    turn.attack.budget.left = 14;
    usual(turn);
  },
  [TwistId.MendingColors]: (turn) => {
    const { a, structure, damage } = turn;
    usual(turn);
    let repaired = 0;
    for (const ally of a.structures)
      if (ally !== structure && close(ally.view, structure.view, structure.view.range))
        repaired += mend(a, structure.owner, ally, damage * turn.rules.mendShare);
    creditService(structure, 0, repaired);
  },
  [TwistId.DreadBanner]: (turn) => {
    const { a, structure } = turn;
    usual(turn);
    const foes = a.foes.filter((e) => e.view.hp > 0 && close(e.view, structure.view, structure.view.range));
    if (!foes.length) return;
    hinder(turn, foes, turn.rules.dread);
    a.fx('shock', structure.view, structure.view.range, 14, tint(turn));
  },
  [TwistId.BrittleIce]: (turn) => {
    turn.attack.element = ElementId.Ice;
    usual(turn);
    for (const e of turn.all)
      if (e.view.hp > 0 && e.view.frozen) e.spotted = Math.max(e.spotted, ticks(turn.rules.brittle));
  },
  [TwistId.LingeringFrost]: (turn) => {
    turn.attack.slow = ticks(turn.rules.linger);
    usual(turn);
  },
  [TwistId.Overload]: (turn) => {
    const { a, attack, damage, all } = turn;
    a.fx('bolt', attack.origin, 0.24, 11, { ...tint(turn), to: centerOf(all[0].view) });
    hit(a, { ...attack, jolt: ticks(turn.rules.overload) }, all[0], damage);
    chain(a, attack, all[0], damage, turn.rules.overloadJumps, 8, 0);
  },
  [TwistId.Capacitor]: (turn) => {
    const { a, structure } = turn;
    if ((structure.tally ?? 0) >= 1) {
      structure.tally!--;
      structure.due = Math.min(structure.due, a.tick + 7);
      a.fx('shock', at(structure.view, 1.6), 0.9, 8, tint(turn));
    }
    usual(turn);
  },
  [TwistId.FocusLens]: (turn) => {
    const { structure, all } = turn;
    const held = all.find((e) => e.view.id === structure.focus);
    structure.tally = held ? (structure.tally ?? 0) + 1 : 0;
    const target = held ?? all[0];
    structure.focus = target.view.id;
    structure.view.aim = toward(structure.view, target.view);
    const growth = Math.min(turn.rules.focusMax, 1 + turn.rules.focusStep * structure.tally);
    usual(turn, growth, [target, ...all.filter((e) => e !== target)]);
  },
  [TwistId.SplitPrism]: (turn) => {
    for (const e of turn.all.slice(0, turn.rules.splitTargets)) usual(turn, turn.rules.splitShare, [e]);
  },
  [TwistId.CrushingCore]: (turn) => {
    const { a, structure, attack, damage, all } = turn;
    const t = structure.view;
    attack.slow = 38;
    for (const e of all) {
      const share = within(t, e.view, t.range * turn.rules.coreReach)
        ? turn.rules.coreShare
        : turn.rules.rimShare;
      attract(a, e, t, 0.74);
      hit(a, attack, e, damage * share);
    }
    a.fx('pull', t, t.range, 30, tint(turn));
    a.fx('shock', t, t.range * turn.rules.coreReach, 16, tint(turn));
  },
  [TwistId.Undertow]: (turn) => {
    const { a, structure, attack, damage, all } = turn;
    attack.slow = 38;
    attack.shove = turn.rules.undertow;
    for (const e of all) hit(a, attack, e, damage);
    a.fx('pull', structure.view, structure.view.range, 30, tint(turn));
  },
  [TwistId.Spotter]: (turn) => {
    if (every(turn.structure, turn.rules.spotEvery)) {
      turn.attack.spot = ticks(turn.rules.spot);
      turn.a.fx('mark', turn.all[0].view, 1.2, 20, tint(turn));
    }
    usual(turn);
  },
  [TwistId.SuppressingFire]: (turn) => {
    turn.attack.slow = ticks(turn.rules.suppress);
    usual(turn);
  },
  [TwistId.RepairDrones]: (turn) => {
    const { a, structure, damage } = turn;
    usual(turn);
    const t = structure.view;
    let worst: Structure | undefined;
    for (const ally of a.structures) {
      const v = ally.view;
      if (v.hp <= 0 || v.temporary || v.hp >= v.maxHp || !close(v, t, turn.rules.droneMendRange)) continue;
      if (!worst || v.hp / v.maxHp < worst.view.hp / worst.view.maxHp) worst = ally;
    }
    if (!worst) return;
    a.fx('tether', at(t, 1.6), 0.1, 10, { ...tint(turn), to: at(worst.view, 0.8) });
    creditService(structure, 0, mend(a, structure.owner, worst, damage * turn.rules.droneMend));
  },
  [TwistId.Swarm]: (turn) => {
    const { all } = turn;
    usual(turn, turn.rules.swarmBase);
    // A launch always flies in pairs, so one more launch adds two drones.
    usual(turn, turn.rules.swarmShare, [...all.slice(2), ...all.slice(0, 2)]);
  },
  [TwistId.ScorchedEarth]: (turn) => {
    const { attack, damage } = turn;
    attack.aftermath = (p) =>
      scorch(turn, p, turn.rules.scorchRadius, turn.rules.scorchSeconds, damage * turn.rules.scorchShare);
    usual(turn);
  },
  [TwistId.TwinLoad]: (turn) => {
    const { a, structure, attack, damage, all, base } = turn;
    const second = { ...attack, budget: { left: attack.budget.left }, haste: undefined };
    usual(turn, turn.rules.twinShare);
    a.after(10, () => {
      if (structure.view.hp <= 0) return;
      const left = all.filter((e) => e.view.hp > 0);
      const other = left.find((e) => !within(e.view, all[0].view, turn.rules.twinGap)) ?? left[0];
      if (other) base(a, structure, second, damage * turn.rules.twinShare, [other]);
    });
  },
  [TwistId.FieldPlating]: (turn) => {
    const { a, structure } = turn;
    usual(turn);
    if (!every(structure, turn.rules.plateEvery)) return;
    for (const m of a.members.values())
      if (alive(m) && close(m.view, structure.view, structure.view.range)) {
        fortify(m, structure, ticks(turn.rules.plate));
        a.fx('shield', at(m.view, 1), 1, 20, tint(turn));
      }
  },
  [TwistId.Harpoon]: (turn) => {
    turn.attack.shove = turn.rules.harpoon;
    usual(turn);
  },
  [TwistId.LongShot]: (turn) => {
    const gap = Math.sqrt(dist2(turn.structure.view, turn.all[0].view));
    const part = clamp((gap - turn.rules.nearRange) / (turn.rules.farRange - turn.rules.nearRange), 0, 1);
    usual(turn, turn.rules.nearShare + (turn.rules.farShare - turn.rules.nearShare) * part);
  },
  [TwistId.BearTrap]: (turn) => {
    const { attack, all } = turn;
    const free = all.filter((e) => e.resist <= 0);
    const toughest = (free.length ? free : all).reduce((x, y) => (y.view.maxHp > x.view.maxHp ? y : x));
    if (free.length) {
      attack.root = ticks(turn.rules.bearRoot);
      toughest.resist = ticks(turn.rules.bearRoot + turn.rules.resist);
    } else attack.root = 0;
    usual(turn, turn.rules.bearShare, [toughest]);
    turn.a.fx('mark', toughest.view, 1, 24, tint(turn));
  },
  [TwistId.SkyNet]: (turn) => {
    turn.attack.slow = ticks(turn.rules.netSlow);
    usual(turn);
    for (const e of turn.all.slice(0, 6))
      if (e.view.flying)
        turn.a.fx('tether', turn.structure.view, 0.08, 20, { ...tint(turn), to: centerOf(e.view) });
  },
  [TwistId.FallingStones]: (turn) => {
    turn.attack.jolt = ticks(turn.rules.jolt);
    usual(turn);
    turn.a.fx('shock', turn.all[0].view, 1.8, 14, tint(turn));
  },
  [TwistId.TarDrip]: (turn) => {
    turn.attack.slow = ticks(turn.rules.tar);
    turn.attack.strip ??= ticks(turn.rules.tar);
    usual(turn);
    turn.a.fx('soak', turn.all[0].view, 2, 20, tint(turn));
  },
  [TwistId.GraveFeast]: (turn) => {
    const { a, attack, damage, all } = turn;
    hit(a, attack, all[0], damage);
    a.fx('strike', attack.origin, 1.8, 9, { ...tint(turn), to: all[0].view });
  },
  [TwistId.ScythingGuard]: (turn) => {
    const { a, structure, attack, damage, all } = turn;
    for (const e of all.slice(0, turn.rules.scytheTargets))
      hit(a, attack, e, damage * turn.rules.scytheShare);
    a.fx('strike', attack.origin, structure.view.range, 11, { ...tint(turn), to: all[0].view });
    creditService(structure, 0, mend(a, structure.owner, structure, damage * turn.rules.scytheShare * 0.3));
  },
  [TwistId.SoulJar]: (turn) => {
    const { a, structure, attack, damage } = turn;
    const t = structure.view;
    const healing = damage * 0.36 * bonus(attack.stats, 'healing');
    let spare = 0;
    for (const m of a.members.values())
      if (alive(m) && close(t, m.view, t.range)) {
        const h = active(m);
        spare += Math.max(0, healing - (h.maxHp - h.hp));
      }
    usual(turn);
    structure.tally = Math.min(turn.rules.jarMax, (structure.tally ?? 0) + spare);
    openJar(a, structure);
  },
  [TwistId.BindingLight]: (turn) => {
    turn.attack.slow = ticks(turn.rules.bind);
    usual(turn, 1, turn.all.slice(0, turn.rules.bindTargets));
  },
  [TwistId.BacklineAmbush]: (turn) => {
    turn.attack.jolt = ticks(turn.rules.ambush);
    usual(turn, 1, [rearmost(turn.a, turn.all)]);
  },
  [TwistId.GraveProcession]: (turn) => {
    const { attack } = turn;
    for (const e of turn.all.slice(0, turn.rules.processionTargets))
      usual({ ...turn, attack: { ...attack } }, turn.rules.processionShare, [e]);
  },
  [TwistId.Whirlwind]: (turn) => {
    const { a, structure, all } = turn;
    const t = structure.view;
    let pulled = false;
    for (const e of all)
      if (e.resist <= 0 && e.view.boss < 0 && slippedPast(e, t)) {
        attract(a, e, t, turn.rules.whirl);
        e.resist = ticks(turn.rules.resist);
        pulled = true;
      }
    usual(turn);
    if (pulled) a.fx('pull', t, t.range, 16, tint(turn));
  },
  [TwistId.ThrownBlades]: (turn) => {
    const { a, structure, attack, damage, all } = turn;
    for (const e of all.slice(0, turn.rules.thrownTargets)) {
      hit(a, attack, e, damage);
      a.fx('shot', at(structure.view, 0.9), 0.1, 6, { ...tint(turn), to: centerOf(e.view) });
    }
  },
  [TwistId.CreepingMiasma]: (turn) => {
    const { a, structure, attack } = turn;
    usual(turn);
    if (!every(structure, turn.rules.miasmaEvery)) return;
    const effect = a.fx('gas', turn.all[0].view, 3.8, 130, { ...tint(turn), element: ElementId.Poison });
    a.zones.push({ kind: 'gas', effect, hp: 1, due: a.tick + 130, lane: turn.all[0].view.lane, attack });
  },
  [TwistId.Contagion]: (turn) => {
    turn.attack.element = ElementId.Poison;
    usual(turn);
  },
  [TwistId.Afterburn]: (turn) => {
    usual(turn);
    if (every(turn.structure, turn.rules.burnEvery))
      scorch(
        turn,
        at(turn.all[0].view),
        turn.rules.burnRadius,
        turn.rules.burnSeconds,
        turn.damage * turn.rules.burnShare,
      );
  },
  [TwistId.BlueFlame]: (turn) => {
    turn.attack.strip ??= ticks(turn.rules.blueStrip);
    usual(turn);
  },
  [TwistId.Dissolve]: (turn) => {
    const { a, structure, attack, damage, all } = turn;
    const t = structure.view;
    const soaked = (structure.soaked ??= new WeakMap());
    attack.slow = 55;
    attack.strip ??= 125;
    for (const e of all) {
      const pulses = soaked.get(e) ?? 0;
      soaked.set(e, pulses + 1);
      hit(
        a,
        attack,
        e,
        damage *
          Math.min(turn.rules.dissolveMax, turn.rules.dissolveStart + turn.rules.dissolveStep * pulses),
      );
    }
    a.fx('ring', t, t.range, 14, { ...tint(turn), to: all[0].view });
  },
  [TwistId.Geyser]: (turn) => {
    const { a, structure } = turn;
    if (!every(structure, turn.rules.geyserEvery)) return usual(turn);
    const t = structure.view;
    const reach = t.range * turn.rules.geyserReach;
    const caught = a.foes.filter(
      (e) =>
        e.view.hp > 0 &&
        !e.view.hidden &&
        within(t, e.view, reach) &&
        Math.abs(e.view.y - t.y) < turn.rules.netHeight,
    );
    usual(turn, turn.rules.geyserShare, caught);
    a.fx('explosion', t, reach, 18, tint(turn));
  },
  [TwistId.Implosion]: (turn) => {
    const { a, structure } = turn;
    const t = structure.view;
    const reach = t.range * turn.rules.implosionReach;
    for (const e of grounded(a, t, reach))
      if (e.resist <= 0 && e.view.boss < 0) {
        attract(a, e, t, 0.7);
        e.resist = ticks(turn.rules.resist);
      }
    a.fx('pull', t, reach, ticks(turn.rules.implosionDelay), tint(turn));
    a.after(ticks(turn.rules.implosionDelay), () => {
      if (t.hp <= 0 || t.disabled > 0) return;
      const caught = grounded(a, t, t.range);
      if (caught.length) usual(turn, 1, caught);
    });
  },
  [TwistId.DaisyChain]: (turn) => {
    const { a, structure } = turn;
    usual(turn);
    for (const mine of a.structures) {
      const v = mine.view;
      if (mine === structure || v.kind !== DefenseId.VolatileMine || mine.owner !== structure.owner) continue;
      if (v.hp <= 0 || !close(v, structure.view, turn.rules.daisyRange) || (mine.sparkAt ?? 0) > a.tick)
        continue;
      if (mine.due <= a.tick + 6) continue;
      mine.due = a.tick + 6;
      mine.cadence = undefined;
      mine.sparkAt = a.tick + ticks(turn.rules.daisyEvery);
      a.fx('bolt', at(structure.view, 0.4), 0.08, 7, { ...tint(turn), to: at(v, 0.4) });
    }
  },
  [TwistId.BreakerWheel]: (turn) => {
    const { a, structure, rules } = turn;
    // A pause in the fight lets the wheel run down.
    const idle = a.tick - (structure.spunAt ?? 0) > 2 * HZ;
    structure.spunAt = a.tick;
    structure.tally = idle ? 1 : (structure.tally ?? 0) + 1;
    usual(turn);
    if (structure.tally >= rules.wheelShots) {
      structure.tally = 0;
      structure.due = a.tick + ticks(rules.wheelRest);
      a.fx('shock', at(structure.view, 1), 1.4, 20, { ...tint(turn), element: ElementId.Fire });
      return;
    }
    const speed = 1 + (rules.wheelSpeed - 1) * Math.min(1, structure.tally / rules.wheelRise);
    structure.due = a.tick + Math.max(2, Math.round((structure.due - a.tick) / speed));
  },
  [TwistId.MawsTeeth]: (turn) => {
    turn.attack.shatter = turn.damage * turn.rules.teethShare;
    usual(turn);
  },
  [TwistId.MatronsWinter]: (turn) => {
    const { a, structure, attack, all, rules } = turn;
    if (!every(structure, rules.winterEvery)) return usual(turn);
    const free = all.filter((e) => e.resist <= 0);
    usual(turn);
    if (!free.length) return;
    // The cold itself does no extra damage. It only holds what the pulse already touched.
    for (const e of free) {
      if (e.view.hp <= 0) continue;
      control(a, attack, e, ticks(rules.winter));
      e.view.frozen = true;
      e.resist = ticks(rules.winter + rules.resist);
    }
    a.fx('freeze', structure.view, structure.view.range * 1.15, 24, tint(turn));
  },
  [TwistId.ColossusHeart]: (turn) => {
    const { a, structure, attack, rules } = turn;
    const t = structure.view;
    const again: Attack = { ...attack, budget: { left: attack.budget.left }, haste: undefined };
    usual(turn);
    a.fx('mark', t, t.range * rules.heartReach, ticks(rules.heartDelay), tint(turn));
    a.after(ticks(rules.heartDelay), () => {
      if (t.hp <= 0 || t.disabled > 0) return;
      const caught = grounded(a, t, t.range * rules.heartReach);
      a.fx('burn', t, t.range * rules.heartReach, 20, { ...tint(turn), element: ElementId.Fire });
      for (const e of caught) hit(a, again, e, turn.damage * rules.heartShare);
    });
  },
  [TwistId.RocsBrood]: (turn) => {
    const { a, structure, attack, damage, all, rules } = turn;
    usual(turn);
    if (!every(structure, rules.broodEvery)) return;
    const storm: Attack = {
      ...attack,
      element: ElementId.Electricity,
      jolt: ticks(rules.brood),
      budget: { left: rules.broodTargets },
      haste: undefined,
    };
    for (const e of all.slice(0, rules.broodTargets)) {
      if (e.view.hp <= 0) continue;
      const to = centerOf(e.view);
      a.fx('bolt', at(to, 9), 0.2, 9, { ...tint(turn), to, element: ElementId.Electricity });
      hit(a, storm, e, damage * rules.broodShare);
    }
  },
  [TwistId.LastStar]: (turn) => {
    usual(turn);
    if (every(turn.structure, turn.rules.starEvery)) callStar(turn);
  },
  [TwistId.SovereignsChain]: (turn) => {
    const { a, attack, all, rules } = turn;
    const foes = all.slice(0, rules.chainTargets);
    usual(turn);
    const bound = foes.filter((e) => e.view.hp > 0);
    if (bound.length < 2) return;
    const until = a.tick + ticks(rules.chainHold);
    for (const [i, e] of bound.entries()) {
      e.chained = { foes: bound, until, attack };
      const next = bound[(i + 1) % bound.length];
      a.fx('tether', at(e.view, 0.7), 0.1, 14, { ...tint(turn), to: at(next.view, 0.7) });
    }
  },
  [TwistId.ArchitectsDoor]: (turn) => {
    const { a, structure, all, rules } = turn;
    usual(turn);
    if (!every(structure, rules.doorEvery)) return;
    const near = all.filter((e) => e.view.hp > 0 && !e.view.flying && e.resist <= 0 && e.view.boss < 0);
    if (!near.length) return;
    const e = foremost(a, near);
    const from = at(e.view, 0.8);
    if (!shoveBack(a, e, rules.door)) return;
    a.fx('summon', from, 1.3, 24, tint(turn));
    a.fx('summon', at(e.view, 0.8), 1.3, 24, tint(turn));
    a.fx('tether', from, 0.14, 14, { ...tint(turn), to: at(e.view, 0.8) });
  },
};

/** Run one activation through the fitted twist, or unchanged without one. */
export function withTwist(base: DefenseHandler): DefenseHandler {
  return (a, structure, attack, damage, all) => {
    const fitted = structure.twist;
    const twist = fitted && twisted[fitted.id];
    if (twist) twist({ a, structure, attack, damage, all, base, rules: rulesFor(fitted) });
    else base(a, structure, attack, damage, all);
  };
}
/** Work a twist does while its defense has nothing to attack. */
export function idleTwist(a: Arena, structure: Structure, elapsed: number) {
  if (structure.twist?.id === TwistId.Capacitor)
    structure.tally = Math.min(
      twistRules.charges,
      (structure.tally ?? 0) + elapsed / (twistRules.chargeEvery * HZ),
    );
  if (structure.twist?.id === TwistId.SoulJar) openJar(a, structure);
}
/** A net reaches flyers above its ring, measured along the ground. */
export function netted(structure: Structure, e: EnemyState) {
  const t = structure.view;
  return (
    structure.twist?.id === TwistId.SkyNet &&
    e.view.flying &&
    within(t, e.view, t.range) &&
    Math.abs(e.view.y - t.y) < twistRules.netHeight
  );
}
