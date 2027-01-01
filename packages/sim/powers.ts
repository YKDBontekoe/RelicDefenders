import { BossId, ElementId, WeaponId } from '../content/ids';
import { powerRules as rules, weapons } from '../content';
import type { Point } from '../content/layout';
import {
  type Arena,
  type Attack,
  type EnemyState,
  type Member,
  type Structure,
  alive,
  at,
  bonus,
  buildOf,
  centerOf,
  close,
  combine,
  deltaAngle,
  geometryOf,
  toward,
  within,
} from './arena';
import { attract } from './crowd';
import { area, areaRadius, hit, originAttack, shoveBack } from './damage';
import { direction, dist2, HZ, plus } from './move';
import { powerReactions } from './reactions';
import type { PowerState, Stats } from './types';
import { aimPoint } from './weapons';

/**
 * Powers of the signature equipment that bosses leave. Horde waves put hundreds of foes in reach, so
 * every power either rests or spends something its owner had to do, and none sets off another.
 */
const ticks = (seconds: number) => Math.round(seconds * HZ);
const living = (e: EnemyState) => e.view.hp > 0 && !e.view.hidden;
const fighting = (a: Arena) => a.inBattle || a.training;

/** The active hero's copy of a power, if it is worn or held. */
const powerOf = (m: Member, id: number) => m.data.powers?.find((p) => p.id === id);
/** Claim a power that is done resting and start its next rest. */
function claim(a: Arena, state: PowerState | undefined, rest: number) {
  if (!state || state.ready > a.tick) return false;
  state.ready = a.tick + ticks(rest);
  return true;
}

/** Counts that multiply hits. A power is worth one hit per foe whatever else the hero wears. */
const procs = [
  'multishot',
  'ricochet',
  'split',
  'critBlast',
  'echoes',
  'chainOnCrit',
  'summonOnCrit',
] as const;
function plain(stats: Stats) {
  const out = combine(stats);
  for (const key of procs) delete out[key];
  return out;
}
/** A strike of its own budget that never triggers a power or a shared blow. */
const strike = (attack: Attack, origin: Point, left: number, extra: Partial<Attack> = {}): Attack => ({
  owner: attack.owner,
  source: attack.source,
  tower: attack.tower,
  hero: attack.hero,
  weapon: attack.weapon,
  rally: attack.rally,
  powerFrom: attack.powerFrom,
  element: attack.element,
  stats: plain(attack.stats),
  origin: at(origin),
  echo: true,
  budget: { left },
  ...extra,
});
/** A strike that belongs to the hero and not to a tool. */
const heroStrike = (m: Member, element: number, origin: Point, left: number, extra?: Partial<Attack>) =>
  strike(originAttack(m, 'spell', { id: -1 }, element, origin), origin, left, { element, ...extra });
/** A strike credited to a defense. */
const towerStrike = (t: Structure, element: number, origin: Point, left: number): Attack => ({
  owner: t.owner,
  source: 'defense',
  tower: t,
  hero: 0,
  weapon: -1,
  origin: at(origin),
  stats: plain(t.stats),
  element,
  echo: true,
  budget: { left },
});
/** Show a power. The cue is always sent, because nothing else explains what just happened. */
const show = (
  a: Arena,
  power: number,
  kind: Parameters<Arena['fx']>[0],
  where: Point,
  radius: number,
  life: number,
  options: Parameters<Arena['fx']>[4],
) => a.fx(kind, where, radius, life, { ...options, power }, true);

/** Oathfire: throw every stored ember ahead at once. */
function oathfire(a: Arena, attack: Attack, power: number) {
  const m = attack.owner,
    p = m.view,
    state = powerOf(m, BossId.CinderMarshal);
  if (!state?.stacks) return;
  const { reach, arc, damage } = rules.oath;
  const embers = state.stacks;
  state.stacks = 0;
  const from = at(p, 1.15);
  const wave = strike(attack, from, 30, { element: ElementId.Fire, heavy: true, knockback: 0.25 * embers });
  show(a, BossId.CinderMarshal, 'wedge', at(p), reach, 16, {
    owner: p.id,
    element: ElementId.Fire,
    to: plus(p, direction(p.yaw), reach),
    amount: embers,
  });
  for (const e of a.foes) {
    const v = e.view;
    if (!living(e) || !within(p, v, reach + geometryOf(v).radius) || Math.abs(v.y - p.y) > 4.4) continue;
    if (Math.abs(deltaAngle(toward(p, v), p.yaw)) > arc || !a.physics.clear(from, centerOf(v))) continue;
    hit(a, wave, e, power * damage * embers);
  }
}
/** Fissure: a crack runs ahead and burns each foe as it passes under. */
function fissure(a: Arena, attack: Attack, power: number) {
  const { reach, width, damage, stun } = rules.fissure;
  const p = attack.owner.view,
    from = at(p),
    dir = direction(p.yaw);
  const length = a.physics.trace(at(from, 1), dir, reach)?.t ?? reach;
  const crack = strike(attack, from, 30, { element: ElementId.Fire, heavy: true, stun: ticks(stun) });
  show(a, BossId.MoltenColossus, 'wedge', from, length, 30, {
    owner: p.id,
    element: ElementId.Fire,
    to: plus(from, dir, length),
  });
  const struck = new Set<EnemyState>();
  const steps = 4;
  for (let i = 1; i <= steps; i++)
    a.after(i * 2, () => {
      const front = (length * i) / steps;
      for (const e of a.foes) {
        const v = e.view,
          x = v.x - from.x,
          z = v.z - from.z,
          along = x * dir.x + z * dir.z;
        if (along < 0 || along > front + 1 || Math.abs(x * dir.z - z * dir.x) > width) continue;
        if (struck.has(e) || !living(e) || v.flying || Math.abs(v.y - from.y) > 3) continue;
        struck.add(e);
        hit(a, crack, e, power * damage);
      }
    });
}
/** Living foes nearest to a point that it can see, skipping any already struck. */
function nearestFoes(a: Arena, from: Point, range: number, count: number, skip: ReadonlySet<EnemyState>) {
  const near = a.foes
    .flatMap((e) => {
      const d = dist2(e.view, from);
      return d <= range * range && living(e) && !skip.has(e) ? [{ e, d }] : [];
    })
    .sort((x, y) => x.d - y.d)
    .slice(0, count * 3);
  const out: EnemyState[] = [];
  for (const { e } of near) {
    if (out.length >= count) break;
    if (a.physics.clear(from, centerOf(e.view))) out.push(e);
  }
  return out;
}
/** Refraction: shards leave the foe that was hit, and again from every foe they kill. */
function refract(a: Arena, attack: Attack, first: EnemyState, power: number) {
  const { split, most, reach, damage, delay } = rules.shards;
  const struck = new Set([first]);
  const shards = strike(attack, attack.origin, most);
  const burst = (from: Point) => {
    const room = Math.min(split, most + 1 - struck.size);
    for (const e of nearestFoes(a, from, reach, room, struck)) {
      struck.add(e);
      show(a, BossId.QuartzMaw, 'bolt', from, 0.1, 9, {
        owner: attack.owner.view.id,
        element: attack.element,
        to: centerOf(e.view),
      });
      a.after(ticks(delay), () => {
        if (!living(e)) return;
        const where = centerOf(e.view);
        hit(a, shards, e, power * damage, 1, false, { origin: from });
        if (e.view.hp <= 0) burst(where);
      });
    }
  };
  burst(centerOf(first.view));
}
/** Severed chains: the fallen foe drags its neighbours in. */
function sever(a: Arena, attack: Attack, e: EnemyState) {
  const { rest, foes, reach, share, most } = rules.chains;
  const m = attack.owner;
  if (!claim(a, powerOf(m, BossId.ChainSovereign), rest)) return;
  const where = at(e.view),
    from = centerOf(e.view);
  const swing = weapons[WeaponId.Scythe].damage * bonus(attack.stats, 'damage');
  const power = Math.min(e.view.maxHp * share, swing * most);
  const cut = strike(attack, where, foes);
  const caught = nearestFoes(a, from, reach, foes, new Set([e]));
  for (const other of caught) {
    show(a, BossId.ChainSovereign, 'tether', centerOf(other.view), 0.1, 14, {
      owner: m.view.id,
      element: attack.element,
      to: from,
    });
    attract(a, other, where, 0.75);
  }
  // The cut lands once the chains are taut, after the swing that caused it has been resolved.
  a.after(5, () => {
    for (const other of caught) if (living(other)) hit(a, cut, other, power, 1, false, { origin: from });
  });
}
/** Floodgate: count the fallen near each wheel and let the water go when it is full. */
function fillWheels(a: Arena, e: EnemyState) {
  const { falls, near, reach, rest, push, wet, damage } = rules.flood;
  for (const t of a.structures) {
    const v = t.view;
    if (t.power !== BossId.Millbreaker || v.hp <= 0 || v.disabled > 0 || !close(v, e.view, near)) continue;
    t.fallen = Math.min(falls, (t.fallen ?? 0) + 1);
    if (t.fallen < falls || (t.powerAt ?? 0) > a.tick) continue;
    t.fallen = 0;
    t.powerAt = a.tick + ticks(rest);
    a.after(4, () => {
      if (v.hp <= 0) return;
      const wave = towerStrike(t, ElementId.Physical, v, 40);
      show(a, BossId.Millbreaker, 'soak', at(v), reach, 34, {
        owner: v.owner,
        tower: v.id,
        element: ElementId.Ice,
      });
      for (const foe of a.foes) {
        if (!living(foe) || foe.view.flying || !close(foe.view, v, reach)) continue;
        hit(a, wave, foe, damage * bonus(t.stats, 'towerDamage'), 1, false, { origin: at(v) });
        if (foe.view.hp <= 0) continue;
        foe.wet = Math.max(foe.wet, ticks(wet));
        shoveBack(a, foe, push);
      }
    });
  }
}
/** Collapse: gather a crowd around one of its own, then burst. */
function collapse(a: Arena, t: Structure, { view: center }: EnemyState) {
  const { rest, radius, pull, blast, damage } = rules.rift;
  t.powerAt = a.tick + ticks(rest);
  const v = t.view;
  const spot = a.nav.nearest({ x: center.x, y: center.y, z: center.z });
  const life = ticks(pull);
  const tint = { owner: v.owner, tower: v.id, element: ElementId.Electricity };
  show(a, BossId.RiftArchitect, 'pull', at(spot, 0.2), radius, life + 6, tint);
  for (let n = 0; n < life; n += 5)
    a.after(n, () => {
      for (const e of a.foes) if (living(e) && close(e.view, spot, radius)) attract(a, e, spot, 0.34);
    });
  a.after(life, () => {
    const attack = towerStrike(t, ElementId.Electricity, spot, 30);
    show(a, BossId.RiftArchitect, 'shock', spot, areaRadius(attack, blast), 20, tint);
    area(a, attack, spot, blast, damage * bonus(t.stats, 'towerDamage'));
  });
}
/** Open a rift beside every ready defense that is being crowded. */
export function runTowerPowers(a: Arena) {
  if (a.tick % 5) return;
  const { trigger, crowd, radius } = rules.rift;
  for (const t of a.structures) {
    const v = t.view;
    if (t.power !== BossId.RiftArchitect || v.hp <= 0 || v.disabled > 0 || (t.powerAt ?? 0) > a.tick)
      continue;
    const near = a.foes.filter((e) => living(e) && !e.view.flying && close(e.view, v, trigger));
    if (near.length < crowd) continue;
    // A horde needs no search: any few of its members already stand in a crowd.
    let most = crowd - 1,
      center: EnemyState | undefined;
    for (const e of near.slice(0, 12)) {
      const around = near.reduce((n, other) => n + Number(close(other.view, e.view, radius)), 0);
      if (around > most) [most, center] = [around, e];
    }
    if (center) collapse(a, t, center);
  }
}

/** Thornburst: answer the blow that got through. */
function thornburst(a: Arena, m: Member) {
  const { rest, radius, root, damage } = rules.briar;
  if (!claim(a, powerOf(m, BossId.ThornRegent), rest)) return;
  const p = m.view;
  // The blow may come from a loop over every foe, so the thorns wait until it is over.
  a.after(1, () => {
    const thorns = heroStrike(m, ElementId.Poison, p, 30, { root: ticks(root) });
    show(a, BossId.ThornRegent, 'shock', at(p), areaRadius(thorns, radius), 24, {
      owner: p.id,
      element: ElementId.Poison,
    });
    area(a, thorns, p, radius, damage * bonus(thorns.stats, 'damage'));
  });
}
/** Whiteout: leave a blizzard where the dodge began. */
export function powerOnDodge(a: Arena, m: Member) {
  const { rest, radius, lasts, pulse, damage } = rules.whiteout;
  if (!claim(a, powerOf(m, BossId.RimeMatron), rest)) return;
  const spot = at(m.view);
  const first = heroStrike(m, ElementId.Ice, spot, 24);
  show(a, BossId.RimeMatron, 'soak', spot, areaRadius(first, radius), ticks(lasts), {
    owner: m.view.id,
    element: ElementId.Ice,
  });
  for (let n = ticks(pulse); n <= ticks(lasts); n += ticks(pulse))
    a.after(n, () =>
      area(a, { ...first, budget: { left: 24 } }, spot, radius, damage * bonus(first.stats, 'damage')),
    );
}
/** Skydive: remember the top of a double jump and strike where it ends. Call after each movement step. */
export function powerInFlight(a: Arena, m: Member) {
  const state = powerOf(m, BossId.TempestRoc),
    p = m.view;
  if (!state || !fighting(a) || !alive(m)) {
    delete m.flight;
    return;
  }
  if (!p.grounded) {
    const { peak = p.y, doubled = false } = m.flight ?? {};
    m.flight = { peak: Math.max(peak, p.y), doubled: doubled || p.jumps >= 2 };
    return;
  }
  const { flight } = m;
  delete m.flight;
  const { rest, radius, damage, stun, least, from, full, bonus: extra } = rules.dive;
  const drop = flight ? flight.peak - p.y : 0;
  if (!flight?.doubled || drop < least || !claim(a, state, rest)) return;
  const bolt = heroStrike(m, ElementId.Electricity, p, 30, { stun: ticks(stun), heavy: true });
  show(a, BossId.TempestRoc, 'shock', at(p), areaRadius(bolt, radius), 22, {
    owner: p.id,
    element: ElementId.Electricity,
  });
  const fall = Math.min(1, Math.max(0, drop - from) / (full - from));
  area(a, bolt, p, radius, damage * (1 + extra * fall) * bonus(bolt.stats, 'damage'));
}
/** Alignment: a moon, then a sun, then a moon again. */
export function powerOnCast(a: Arena, m: Member) {
  const state = powerOf(m, BossId.PaleAstronomer);
  const { rest, reach, radius, fall, sun, moon, freeze } = rules.stars;
  if (!state || !claim(a, state, rest)) return;
  const burning = !!state.stacks;
  state.stacks = burning ? 0 : 1;
  const spot = aimPoint(a, m, reach);
  const element = burning ? ElementId.Fire : ElementId.Ice;
  const star = heroStrike(m, element, at(spot, 8), 24, burning ? { heavy: true } : { freeze: ticks(freeze) });
  const look = { owner: m.view.id, element };
  show(a, BossId.PaleAstronomer, 'mark', spot, areaRadius(star, radius), ticks(fall), look);
  const force = (burning ? sun : moon) * bonus(buildOf(m).stats ?? {}, 'abilityDamage');
  a.after(ticks(fall), () => {
    show(a, BossId.PaleAstronomer, 'shock', spot, areaRadius(star, radius), 20, look);
    area(a, star, spot, radius, force);
  });
}

Object.assign(powerReactions, {
  kill(a, attack, e) {
    if (a.training) return;
    fillWheels(a, e);
    if (attack.power === BossId.ChainSovereign && attack.source === 'weapon') sever(a, attack, e);
  },
  weakPoint(a, attack, e, power) {
    if (attack.power === BossId.QuartzMaw && attack.source === 'weapon') refract(a, attack, e, power);
  },
  hurt: thornburst,
  block(a, m, perfect) {
    const state = powerOf(m, BossId.CinderMarshal);
    const { embers, gap } = rules.oath;
    if (claim(a, state, gap)) state!.stacks = Math.min(embers, (state!.stacks ?? 0) + (perfect ? 2 : 1));
  },
  swing(a, attack, power, finisher) {
    if (attack.power === BossId.CinderMarshal) oathfire(a, attack, power);
    if (finisher && attack.power === BossId.MoltenColossus) fissure(a, attack, power);
  },
} satisfies typeof powerReactions);
