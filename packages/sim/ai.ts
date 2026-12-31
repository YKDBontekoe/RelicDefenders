import { assault } from '../content/assault';
import { strikeNames } from '../content/cues';
import { type CatalogTable, EnemyId, RegionId } from '../content/ids';
import { defenses, enemyById } from '../content';
import { innerBounds, type Point } from '../content/layout';
import {
  type Arena,
  type EnemyState,
  type Member,
  type Structure,
  alive,
  at,
  centerOf,
  close,
  toward,
  within,
} from './arena';
import { senseCore } from './cores';
import { ageEnemy, hostileArea, hurtTower } from './damage';
import { bossImpact, bossTell, hazard, phases } from './encounters';
import { hurt } from './party';
import { checkCarrier } from './rewards';
import { normalize } from './weapons';
import { dist2, distance2, HZ } from './move';

function closest<T extends { view: Point }>(
  items: Iterable<T>,
  p: Point,
  include: (item: T) => boolean,
  limit = Infinity,
) {
  let nearest: T | undefined,
    best = limit * limit;
  for (const item of items) {
    const d = dist2(p, item.view);
    if (d < best && include(item)) {
      nearest = item;
      best = d;
    }
  }
  return nearest;
}
function tell(
  a: Arena,
  e: EnemyState,
  dest: Point,
  kind: keyof typeof impacts,
  delay: number,
  radius: number,
  aimId: string | number = '',
) {
  const v = e.view;
  const wedge = kind === 'slam' || kind === 'ambush';
  e.target = at(dest);
  e.purposeKind = kind;
  e.purpose = strikeNames[kind];
  e.aimId = aimId;
  v.yaw = toward(v, dest);
  v.tell = delay;
  const help = kind === 'heal';
  const warning = kind === 'disable' || kind === 'drain' || kind === 'heal';
  e.warning = a.fx(
    wedge ? 'wedge' : warning ? 'tether' : 'warn',
    wedge || warning ? v : dest,
    radius,
    delay,
    {
      hostile: !help,
      to: wedge || warning ? dest : undefined,
      cueKind: kind,
      text: kind === 'hit' ? undefined : e.purpose,
      element:
        v.kind === EnemyId.FrostHerald
          ? 2
          : kind === 'drain'
            ? 4
            : kind === 'disable' || kind === 'breach'
              ? 3
              : 0,
    },
  );
}
function launch(a: Arena, e: EnemyState) {
  const origin = centerOf(e.view);
  const d = normalize(origin, at(e.target, 0.6));
  const speed = e.view.kind === EnemyId.SiegeBeast ? 11 : 15;
  a.addShot({
    view: {
      id: a.uid(),
      kind: 'shell',
      ...origin,
      vx: d.x * speed,
      vy: d.y * speed,
      vz: d.z * speed,
      hostile: true,
      element: e.view.kind === EnemyId.Wyvern ? 1 : e.view.kind === EnemyId.MirrorWisp ? 3 : 0,
    },
    damage: e.attack,
    radius: e.view.kind === EnemyId.SiegeBeast ? 3.5 : 2,
    age: 0,
    duration: Math.ceil((Math.sqrt(dist2(origin, e.target)) / speed) * HZ),
    bounces: 0,
    remote: false,
  });
}
function resolve(a: Arena, e: EnemyState) {
  const v = e.view;
  e.warning = undefined;
  e.cd = v.kind === EnemyId.Brute ? 46 : v.kind === EnemyId.SiegeBeast ? 70 : 29;
  if (e.purposeKind && isStrike(e.purposeKind)) impacts[e.purposeKind](a, e, v);
  else if (v.boss >= 0) bossImpact(a, e);
}
function isStrike(kind: string): kind is keyof typeof impacts {
  return Object.hasOwn(impacts, kind);
}

type Impact = (a: Arena, e: EnemyState, v: EnemyState['view']) => void;
const impacts = {
  hit: (a, e, v) => {
    const ally = a.members.get(String(e.aimId));
    const structure = a.structures.find((t) => t.view.id === e.aimId);
    if (ally) {
      if (alive(ally) && within(v, ally.view, e.reach + 0.8) && Math.abs(v.y - ally.view.y) < 2.8)
        hurt(a, ally, e.attack, v);
    } else if (structure) {
      if (close(v, structure.view, e.reach + 1.6)) hurtTower(a, structure, e.attack * 1.38, e);
    } else if (e.aimId === 'core') {
      hostileArea(a, e.target, 1.35, e.attack, e);
    }
  },
  breach: (a, e) => {
    hostileArea(a, e.target, 1.8, e.attack * 0.75, e);
    e.cd = 75;
  },
  slam: (a, e) => {
    hostileArea(a, e.target, 3.2, e.attack, e);
  },
  ambush: (a, e, v) => {
    if (!a.nav.blocked(e.target.x, e.target.z)) {
      v.x = e.target.x;
      v.z = e.target.z;
      v.y = a.nav.height(v.x, v.z);
    }
    hostileArea(a, e.target, 2.4, e.attack, e);
  },
  disable: (a, e, v) => {
    const tower = a.structures.find((t) => t.view.id === e.aimId);
    if (tower && close(tower.view, v, 7.5)) {
      tower.view.disabled = 105;
      hurtTower(a, tower, e.attack, e);
    }
    e.cd = 75;
  },
  heal: (a, e, v) => {
    const target = a.foes.find((f) => f.view.id === e.aimId);
    if (target && target.view.hp > 0 && close(v, target.view, 12)) {
      const f = target.view;
      f.hp = Math.min(f.maxHp, f.hp + Math.min(138, Math.ceil(f.maxHp * 0.25)));
      a.fx('heal', centerOf(f), 1, 15, { hostile: true });
    }
  },
  raise: (a, _e, v) => {
    for (const z of a.zones)
      if (z.kind === 'corpse' && z.hp > 0 && z.effect.end > a.tick && close(z.effect, v, 14)) z.due = a.tick;
  },
  gate: (a, e) => {
    hazard(a, e, 'portal', e.target, 198, 95);
  },
  mortar: (a, e) => {
    hostileArea(a, e.target, 3.7, e.attack, e);
    // When the column ends, close the battery after each volley. Holding
    // maximum range forever can stalemate an out-of-range repair station.
    if (!a.world.toSpawn && !a.activity.rules.weaponsOnly)
      e.reach = Math.max(assault.artilleryMinReach, e.reach - assault.artilleryAdvance);
  },
  frost: (a, e) => {
    hostileArea(a, e.target, 3.6, e.attack, e, true);
  },
  burst: (a, e, v) => {
    hostileArea(a, e.target, 3.1, e.attack, e);
    v.hp = 0;
  },
  volley: (a, e) => {
    launch(a, e);
  },
  drain: (a, e, v) => {
    const m = a.members.get(String(e.aimId));
    if (m && alive(m) && close(m.view, v, 6.8)) {
      hurt(a, m, e.attack, v);
      v.hp = Math.min(v.maxHp, v.hp + e.attack);
    }
  },
  thunder: (a, e, v) => {
    hostileArea(a, v, 6.5, e.attack, e);
    for (const ally of a.foes) if (ally !== e && close(ally.view, v, 9)) ally.aid = 90;
  },
} satisfies Record<keyof typeof strikeNames, Impact>;
/** A straight shell hits the first piece of cover. Check the same muzzle
 * and aim height as launch() before committing to a volley. Mortars, frost
 * marks and thunder apply area effects without tracing a projectile. */
function clearShot(a: Arena, e: EnemyState, target: Point) {
  const v = e.view;
  if (!v.flying && (e.reach < 4 || enemyById[v.kind]?.indirect)) return true;
  return a.physics.clear(centerOf(v), at(target, 0.6));
}
interface Tactics {
  strike: typeof ordinary;
  special?: (a: Arena, e: EnemyState, v: EnemyState['view'], hero?: Member) => void;
  condition?: (a: Arena, e: EnemyState, v: EnemyState['view'], age: number) => void;
}

const tactics: CatalogTable<typeof EnemyId, Tactics> = {
  [EnemyId.Grunt]: { strike: ordinary },
  [EnemyId.Brute]: { strike: (a, e, p, id) => tell(a, e, p, 'slam', 36, 3.2, id) },
  [EnemyId.Assassin]: {
    strike: (a, e, p, id) => tell(a, e, p, 'ambush', 24, 2.4, id),
    special: (a, e, v, hero) => {
      if (hero && within(hero.view, v, 14)) tell(a, e, hero.view, 'ambush', 28, 2.4, hero.view.id);
    },
    condition: (a, e, v, age) => {
      if (a.world.map === RegionId.HollowObservatory) v.hidden = !e.reveal && age % 180 < 108;
    },
  },
  [EnemyId.Saboteur]: {
    strike: ordinary,
    special: (a, e, v) => {
      const t = closest(a.structures, v, (s) => s.view.hp > 0 && s.view.disabled === 0, 7);
      if (t) tell(a, e, t.view, 'disable', 43, 0.28, t.view.id);
    },
  },
  [EnemyId.Shaman]: {
    strike: ordinary,
    special: (a, e, v) => {
      const other = closest(a.foes, v, (x) => x !== e && x.view.hp > 0 && x.view.hp < x.view.maxHp, 10);
      if (other) tell(a, e, other.view, 'heal', 39, 0.22, other.view.id);
    },
  },
  [EnemyId.Necromancer]: {
    strike: ordinary,
    special: (a, e, v) => {
      if (a.zones.some((z) => z.kind === 'corpse' && close(v, z.effect, 14))) tell(a, e, v, 'raise', 33, 4);
    },
  },
  [EnemyId.Burrower]: {
    strike: ordinary,
    condition: (a, e, v, age) => {
      v.hidden = e.reveal <= 0 && age < 165;
      if (v.hidden && age % 24 === 0)
        a.fx('ring', v, 1.5, 12, { hostile: true, text: 'Burrow', cueKind: 'burrow' });
    },
  },
  [EnemyId.Wyvern]: { strike: ordinary },
  [EnemyId.Shieldbearer]: {
    strike: ordinary,
    condition: (_a, e, v) => {
      v.shield = v.part > 0 && !e.magnetic && !e.exposed;
    },
  },
  [EnemyId.Mimic]: {
    strike: ordinary,
    condition: (a, e, v, age) => {
      if (v.hidden && age % 50 === 0) a.fx('loot', v, 0.72, 24, { hostile: true });
      v.hidden = e.reveal <= 0 && age < 125;
    },
  },
  [EnemyId.SiegeBeast]: { strike: (a, e, p, id) => tell(a, e, p, 'mortar', 43, 3.7, id) },
  [EnemyId.RiftMage]: {
    strike: ordinary,
    special: (a, e, v) => {
      if (e.casts < 2) {
        e.casts++;
        tell(a, e, v, 'gate', 34, 2);
      }
    },
  },
  [EnemyId.AshRunner]: { strike: ordinary },
  [EnemyId.FrostHerald]: { strike: (a, e, p, id) => tell(a, e, p, 'frost', 33, 3.6, id) },
  [EnemyId.Sapper]: { strike: (a, e, _p, id) => tell(a, e, e.view, 'burst', 21, 3.1, id) },
  [EnemyId.BannerCarrier]: {
    strike: ordinary,
    condition: (a, e, v) => {
      if (a.tick % 18 !== 0) return;
      for (const ally of a.foes) if (ally !== e && close(ally.view, v, 8)) ally.aid = 21;
      a.fx('ring', v, 8, 13, { hostile: true });
    },
  },
  [EnemyId.MirrorWisp]: {
    strike: ordinary,
    condition: (_a, e, v, age) => {
      v.shield = age % 99 < 48 && !e.magnetic && !e.exposed;
    },
  },
  [EnemyId.Golem]: { strike: ordinary },
  [EnemyId.Leech]: {
    strike: ordinary,
    special: (a, e, v, hero) => {
      if (hero && close(hero.view, v, 6.6)) tell(a, e, hero.view, 'drain', 36, 0.25, hero.view.id);
    },
  },
  [EnemyId.StormDrummer]: { strike: (a, e, _p, id) => tell(a, e, e.view, 'thunder', 36, 6.5, id) },
  [EnemyId.TrainingDummy]: { strike: ordinary },
};

function strike(a: Arena, e: EnemyState, p: Point, id: number | string) {
  if (e.cd > 0) return;
  const choose = e.view.boss >= 0 ? ordinary : tactics[e.view.kind].strike;
  choose(a, e, p, id);
}
function ordinary(a: Arena, e: EnemyState, p: Point, id: number | string) {
  if (e.reach >= 4) return tell(a, e, p, 'volley', 19, 1.65, id);
  tell(a, e, p, 'hit', e.view.boss >= 0 ? 21 : 10, 1.25, id);
}
function special(a: Arena, e: EnemyState, hero?: Member) {
  const v = e.view;
  const core = a.world.objectives[a.scene.routes[v.lane]];
  const target = hero?.view ?? core;
  if (v.boss >= 0) {
    if (target) bossTell(a, e, target);
    return;
  }
  e.ability = a.tick + 85 + Math.floor(a.streams.combat() * 55);
  tactics[v.kind].special?.(a, e, v, hero);
}
/** An unopposed column runs along the new outer roads. Ease back to the
 * regular combat pace before the first defended position or city entrance.
 * Once hurt, attackers never sprint through a second line of defenses. */
function march(a: Arena, e: EnemyState) {
  if (a.frontier) return e.speed;
  const v = e.view;
  const depth = Math.max(Math.abs(v.x), Math.abs(v.z)) - innerBounds(a.world.map);
  if (depth <= 0 || v.hp < v.maxHp || e.slow || e.taunt || v.flying || e.speed >= 5.4) return e.speed;
  let gap = Math.min(1, depth / 6);
  for (const m of a.members.values()) {
    if (alive(m)) gap = Math.min(gap, (distance2(m.view, v) - 24 ** 2) / (30 ** 2 - 24 ** 2));
    if (gap <= 0) return e.speed;
  }
  for (const tower of a.structures) {
    gap = Math.min(gap, (distance2(tower.view, v) - 21 ** 2) / (27 ** 2 - 21 ** 2));
    if (gap <= 0) return e.speed;
  }
  return e.speed + gap * Math.min(5.4 - e.speed, 2.4);
}
function advance(a: Arena, e: EnemyState, dest: Point) {
  const v = e.view;
  const speed =
    march(a, e) *
    (e.slow ? 0.54 : 1) *
    (e.aid ? 1.32 : 1) *
    (v.kind === EnemyId.AshRunner && (a.tick - e.started) % 115 < 44 ? 1.82 : 1);
  if (e.rooted) return;
  const start = a.timing?.now();
  const next = a.nav.steer(e, dest);
  if (a.timing) a.timing.path += a.timing.now() - start!;
  const d = Math.sqrt(distance2(v, next));
  if (d === 0) return;
  v.yaw = toward(v, next);
  const step = Math.min(d, speed / HZ);
  // Land exactly on the final point. Reconstructing it with sin/cos can
  // leave a runner a fraction of a step away from a narrow turning point.
  const x = step === d ? next.x : v.x + Math.sin(v.yaw) * step,
    z = step === d ? next.z : v.z + Math.cos(v.yaw) * step;
  if (v.flying) {
    v.x = x;
    v.z = z;
    return;
  }
  if (!a.nav.walk(v, x, z)) e.disengage = 36;
}
function conditions(a: Arena, e: EnemyState) {
  const v = e.view,
    age = a.tick - e.started;
  if (e.aid > 0) e.aid--;
  if (v.boss < 0) tactics[v.kind].condition?.(a, e, v, age);
  if (v.flying) {
    const altitude = a.nav.airFloor(v.x, v.z) + e.air + Math.sin(age * 0.11 + v.id) * 0.22;
    v.y = Math.max(altitude, v.y - 0.145);
  } else if (!a.training) v.y = a.nav.height(v.x, v.z);
}
interface HeroTarget {
  member: Member;
  nav?: Arena['nav'];
  x?: number;
  z?: number;
  floor?: number;
  blocked?: boolean;
}
/** Most enemies share a view of the same few heroes. Reuse the terrain
 * checks until a chain pull or switch changes the hero or the map. */
function targetHero(a: Arena, e: EnemyState, heroes: HeroTarget[]) {
  const v = e.view;
  const ignoresTerrain =
    a.activity.rules.weaponsOnly || v.flying || v.kind === EnemyId.Assassin || v.boss >= 0;
  let best = a.activity.rules.weaponsOnly ? Infinity : e.hunting ? 42 * 42 : 28 * 28,
    pick: Member | undefined;
  for (const candidate of heroes) {
    const m = candidate.member,
      p = m.view;
    if (!alive(m)) continue;
    const distance = dist2(v, p);
    if (distance >= best || a.frontier?.canPursue?.(e, m) === false) continue;
    if (!ignoresTerrain) {
      if (candidate.nav !== a.nav || candidate.x !== p.x || candidate.z !== p.z) {
        candidate.nav = a.nav;
        candidate.x = p.x;
        candidate.z = p.z;
        candidate.floor = a.nav.height(p.x, p.z);
        candidate.blocked = a.nav.blocked(p.x, p.z);
      }
      if (p.y - candidate.floor! >= 2.8 || (candidate.blocked && distance > (e.reach + 0.45) ** 2)) continue;
    }
    pick = m;
    best = distance;
  }
  return pick;
}
/** A reachable upper landing still requires the pursuer to climb the stairs.
 * Camping a roof or the middle of a channel cannot make an entire wave
 * harmless. Give plenty of notice and strike the original position only. */
function pursuit(a: Arena, e: EnemyState, m: Member) {
  const v = e.view,
    p = m.view;
  const near = within(v, p, e.reach + 0.45);
  const artillery = enemyById[v.kind]?.canReachAbove;
  const direct = e.reach >= 4;
  if (near && (artillery || (direct ? e.cd > 0 || clearShot(a, e, p) : Math.abs(v.y - p.y) < 2.8))) {
    e.pursuit = undefined;
    strike(a, e, p, p.id);
    return;
  }
  if (
    !e.cd &&
    !e.rooted &&
    p.grounded &&
    within(v, p, 9) &&
    ((direct && near) || Math.abs(p.y - a.nav.height(p.x, p.z)) >= 2.8 || a.nav.blocked(p.x, p.z))
  ) {
    const probe = e.pursuit;
    if (!probe || probe.hero !== p.id || !close(probe, p, 1.4)) {
      e.pursuit = { ...at(p), hero: p.id, tick: a.tick };
    } else if (a.tick - probe.tick >= 45 + (v.id % 16)) {
      e.pursuit = undefined;
      tell(a, e, p, 'breach', 39, 1.8, p.id);
      return;
    }
  } else e.pursuit = undefined;
  advance(a, e, p);
}
// Keep an acquired target while navigating the next corner. Rechecking
// line of sight as an aggro switch stranded Assassins between their lane
// and a hidden hero. Attacks still need a clear shot.
function hunt(a: Arena, e: EnemyState, hero?: Member) {
  const v = e.view;
  const pursue = enemyById[v.kind]?.huntsHeroes;
  if (!hero) {
    e.hunting = false;
    return false;
  }
  if (!pursue && !close(v, hero.view, Math.min(4, e.reach + 0.45))) return false;
  const visible = clearShot(a, e, hero.view);
  if (!visible && !e.hunting) return false;
  if (pursue) e.hunting = true;
  if (visible && within(v, hero.view, e.reach + 0.45)) strike(a, e, hero.view, hero.view.id);
  else advance(a, e, hero.view);
  return true;
}
// Elites leave their lane for a charging core. One that cannot reach it within ten seconds gives up.
function huntCore(a: Arena, e: EnemyState) {
  if (!e.view.elite || e.view.boss >= 0 || (e.chase ?? 0) > 10 * HZ) return false;
  const prey = senseCore(a, e)?.view;
  if (!prey) return false;
  e.view.hidden = false;
  if (within(e.view, prey, e.reach + 0.9) && clearShot(a, e, prey)) {
    e.chase = 0;
    strike(a, e, prey, prey.id);
  } else {
    e.chase = (e.chase ?? 0) + 1;
    advance(a, e, prey);
  }
  return true;
}
// A taunt outranks the scent of a core, so a decoy can draw hunters away.
function followLure(a: Arena, e: EnemyState) {
  const v = e.view;
  if (
    !e.lure ||
    e.taunt <= 0 ||
    ('deck' in e.lure.view ? e.lure.view.state !== 'alive' : e.lure.view.hp <= 0)
  )
    return huntCore(a, e);
  const target = e.lure.view;
  if (within(v, target, e.reach + 0.8) && clearShot(a, e, target)) strike(a, e, target, target.id);
  else advance(a, e, target);
  return true;
}
function think(a: Arena, e: EnemyState, heroes: HeroTarget[], blockers: Structure[]) {
  const v = e.view;
  if (v.boss >= 0) {
    phases(a, e);
    // A non-interrupting stagger or a second boss's entrance suspends the
    // cast timer. The warning must stay visible for every remaining tick.
    if (e.warning && (e.stunned || a.world.bossIntro > 0)) e.warning.end = a.tick + v.tell;
    if (a.world.bossIntro > 0) return;
  }
  conditions(a, e);
  if (e.stunned || e.view.hp <= 0) return;
  if (v.tell > 0) {
    if (--v.tell === 0) resolve(a, e);
    return;
  }
  const hero = targetHero(a, e, heroes);
  if (e.ability <= a.tick) {
    special(a, e, hero);
    if (v.tell > 0) return;
  }
  if (a.frontier) {
    const decision = a.timing?.now();
    const order = a.frontier.target(e, hero);
    if (a.timing) a.timing.path += a.timing.now() - decision!;
    if (!order) return;
    if (order.attack !== undefined) strike(a, e, order.at, order.attack);
    else advance(a, e, order.at);
    return;
  }
  followLane(a, e, hero, blockers);
}
function strikeBlocker(a: Arena, e: EnemyState, blockers: Structure[]) {
  const v = e.view;
  if (v.flying || v.hidden || !blockers.length) return false;
  const blocker = closest(blockers, v, (t) => t.view.hp > 0, e.reach + 1.3);
  if (!blocker || !clearShot(a, e, blocker.view)) return false;
  strike(a, e, blocker.view, blocker.view.id);
  return true;
}
function followLane(a: Arena, e: EnemyState, hero: Member | undefined, blockers: Structure[]) {
  const v = e.view;
  const lane = a.scene.lanes[v.lane];
  const core = a.world.objectives[a.scene.routes[v.lane]];
  const reach = e.reach;
  if (strikeBlocker(a, e, blockers) || followLure(a, e)) return;
  if (a.activity.rules.weaponsOnly) {
    if (hero) pursuit(a, e, hero);
    return;
  }
  if (hunt(a, e, hero)) return;
  if (enemyById[v.kind]?.huntsTowers) {
    const tower = closest(a.structures, v, (t) => t.view.hp > 0, reach + 0.9);
    if (tower && clearShot(a, e, tower.view)) {
      strike(a, e, tower.view, tower.view.id);
      return;
    }
  }
  if (core && within(v, core, reach + 1) && clearShot(a, e, core)) {
    v.hidden = false;
    strike(a, e, core, 'core');
    return;
  }
  // Burrowers bypass tower barriers while hidden, but must still follow
  // the ground route. A straight line to the core can lead under water
  // or strand one at a wall when it surfaces.
  if (v.flying) {
    if (core) advance(a, e, core);
    return;
  }
  if (!lane) return;
  while (e.waypoint < lane.length - 1 && within(v, lane[e.waypoint], 0.35)) e.waypoint++;
  advance(a, e, lane[e.waypoint] ?? lane[lane.length - 1]);
}
/**
 * Age living foes before choosing their actions. Visit only the initial roster so reinforcements
 * wait until the next tick. Training targets recover periodically and skip normal AI.
 */
export function runEnemies(a: Arena) {
  if (!a.foes.length) return;
  const heroes = a.training
    ? []
    : Array.from(a.members.values(), (member) => ({ member })).filter(
        ({ member }) => !a.frontier || member.view.connected,
      );
  const blockers = a.training || a.frontier ? [] : a.structures.filter((t) => defenses[t.view.kind].block);
  // Any adds spawned by bosses are visited on the following simulation step.
  for (let n = a.foes.length, i = 0; i < n; i++) {
    const e = a.foes[i];
    if (e.view.hp <= 0) continue;
    if (a.world.carrier === e.view.id) checkCarrier(a, e);
    ageEnemy(a, e);
    if (e.view.hp <= 0) continue;
    if (!a.training && e.view.kind !== EnemyId.TrainingDummy) {
      const { x, z } = e.view;
      think(a, e, heroes, blockers);
      e.step = { x: e.view.x - x, z: e.view.z - z };
    } else {
      e.view.hidden = false;
      if (a.tick % 180 === 0) e.view.hp = e.view.maxHp;
    }
  }
}
