import { assault, rank } from '../content/assault';
import { bossCueNames, hazardCues, type exposureNames } from '../content/cues';
import { type CatalogTable, EnemyId, ElementId, BossId, RegionId } from '../content/ids';
import { liftStop } from '../content/lifts';
import { inField } from '../content/footprint';
import { battlefield, maps } from '../content';
import {
  approachHeight,
  beneath,
  floorAt,
  groundAt,
  innerBounds,
  innerGate,
  point,
  type Point,
} from '../content/layout';
import {
  type Arena,
  type Member,
  type EnemyState,
  alive,
  at,
  centerOf,
  inPlay,
  toward,
  within,
} from './arena';
import { cancelCast, expose, hit, hostileArea, hostileBeam, originAttack } from './damage';
import { clamp, direction, plus, slideBody } from './move';
import { recoverLane } from './navigation';
import { landing } from './rewards';
import { spawn } from './spawn';

function naturalAttack(m: Member, p: Point, element = 0) {
  return originAttack(m, 'environment', { id: -1 }, element, p);
}
function operator(a: Arena) {
  return [...a.members.values()].find((m) => inPlay(m));
}
function flood(a: Arena, e: EnemyState) {
  return Number(e.view.x > 0) === (a.world.state & 1);
}
function changeGeometry(a: Arena, state: number) {
  const old = a.scene;
  a.world.state = state;
  a.newGeometry();
  for (const [i, core] of a.world.objectives.entries()) core.y = a.scene.objectives[i].y;
  for (const m of a.members.values()) {
    for (const drop of m.data.drops) Object.assign(drop, landing(a, drop));
    const p = m.view;
    const before = approachHeight(old, p.x, p.z);
    const after = approachHeight(a.scene, p.x, p.z);
    // Carry a grounded rider with either direction of travel. Airborne
    // heroes above the new surface continue their original jump.
    if (before !== after && ((p.grounded && Math.abs(p.y - before) < 0.2) || p.y < after)) {
      p.y = after;
      if (p.vy < 0) p.vy = 0;
    }
    for (const s of a.scene.solids)
      if (beneath(s, p.x, p.z, 0.4) && p.y < floorAt(s, p.x, p.z) && p.y + 1.6 > s.y) {
        if (!s.approach && (s.kind === 'ice' || s.kind === 'bridge')) p.y = floorAt(s, p.x, p.z);
      }
  }
}
/** Map changes are authoritative. Re-anchor riders and recover each walking lane once. */
export function setState(a: Arena, state: number) {
  if (state === a.world.state) return;
  if (a.scene.land) {
    a.world.state = state;
    return;
  }
  if (a.world.map === RegionId.CrownOfChains) {
    a.world.liftStep ??= liftStop(a.world.state);
    a.world.state = state;
    return;
  }
  changeGeometry(a, state);
  for (const z of a.zones) if (z.kind !== 'gas') Object.assign(z.effect, a.nav.nearest(z.effect));
  for (const e of a.foes) {
    recoverLane(a.scene, e);
    const v = e.view;
    const ice = a.scene.solids.find((s) => s.kind === 'ice' && beneath(s, v.x, v.z, 0.5));
    if (ice) v.z = ice.z - ice.d / 2 - 1;
    if (!v.flying) v.y = a.nav.height(v.x, v.z);
  }
  // Player-owned anchors are valid on both sides of every moving span.
  // Summons use temporary anchors and follow the ground when it retracts.
  for (const t of a.structures) {
    const v = t.view;
    if (v.temporary && v.surface === 'ground') {
      v.y = Math.max(a.nav.height(v.x, v.z), groundAt(a.scene, v.x, v.z, v.y + 0.1));
    }
  }
}
/** Read the label for the next switch state using its zero-based bit index in the current region. */
export function controlText(a: Arena, index: number) {
  const map = battlefield(a.world.map, a.mode);
  return map ? map.choices[1 - ((a.world.state >> index) & 1)] : '';
}
/**
 * Toggle an authorized switch and resolve any timed boss counter. Ignore activation during lift
 * travel or within 27 ticks of the previous operation. The caller checks proximity.
 */
export function useControl(a: Arena, m: Member, index: number, socket?: Point) {
  if (a.tick - a.lastControl < 27 || a.world.liftStep != null) return;
  a.lastControl = a.tick;
  const where = socket ?? a.scene.switches[index];
  const label = controlText(a, index);
  setState(a, a.world.state ^ (1 << index));
  a.fx('shock', where, 2, 18, { owner: m.view.id, element: 3 });
  a.announce(label, 70);
  const attack = naturalAttack(m, where, 3);
  for (const e of a.foes) {
    const v = e.view;
    if (v.boss < 0 || v.hp <= 0) continue;
    const counter = encounters[v.boss].counter?.(a, e, v);
    if (counter) {
      expose(a, e, 210, counter);
      a.fx('bolt', where, 0.18, 12, { owner: m.view.id, to: centerOf(v), element: 3 });
      hit(a, attack, e, v.maxHp * (v.boss === BossId.QuartzMaw ? 0.14 : 0.06));
    }
  }
}

/** Persistent marks are visible and can be attacked as independent targets. */
export function hazard(
  a: Arena,
  e: EnemyState,
  kind: keyof typeof hazardCues,
  where: Point,
  life: number,
  hp: number,
) {
  const { kind: shape, cueKind, text } = hazardCues[kind];
  const effect = a.fx(shape, a.nav.nearest(where), 1.24, life, {
    hostile: true,
    text,
    cueKind,
    to: kind === 'portal' ? undefined : centerOf(e.view),
    element: kind === 'roots' ? 4 : kind === 'anchor' ? 2 : 3,
  });
  a.zones.push({
    effect,
    owner: e,
    kind,
    hp,
    due: a.tick + (kind === 'portal' ? 60 : 90),
    lane: e.view.lane,
  });
}
function anchors(a: Arena, e: EnemyState, kind: keyof typeof hazardCues) {
  const v = e.view;
  const count = a.activity.rules.anchors(a.playersAtStart);
  for (let n = 0; n < count; n++) {
    const pos = plus(v, direction(v.yaw + Math.PI * 0.35 + (n * Math.PI * 2) / count), 4);
    pos.x = clamp(pos.x, 2 - a.scene.bounds, a.scene.bounds - 2);
    pos.z = clamp(pos.z, 2 - a.scene.bounds, a.scene.bounds - 2);
    const floor = inField(a.scene, pos.x, pos.z) ? pos : a.nav.nearest(pos);
    hazard(a, e, kind, floor, 230, 110 + a.playersAtStart * 24);
  }
  v.shield = true;
}
/**
 * Advance active hazards at their scheduled tick. A delayed strike rechecks both the owning
 * enemy and its hazard before dealing damage.
 */
export function tickZones(a: Arena) {
  for (const z of a.zones) {
    if (z.effect.end <= a.tick || z.hp <= 0) continue;
    if (z.kind === 'tether' && z.owner) z.effect.to = centerOf(z.owner.view);
    if (z.due > a.tick) continue;
    if (z.kind === 'portal' && a.foes.length < assault.maxActive) {
      spawn(a, EnemyId.Grunt, z.lane, -1, false, z.effect, true, false, rank(a.config.difficulty));
      z.due = a.tick + 65;
    }
    if (z.kind === 'corpse' && a.foes.length < assault.maxActive) {
      spawn(a, EnemyId.Grunt, z.lane, -1, false, z.effect, true, false, rank(a.config.difficulty));
      z.effect.end = a.tick;
    }
    if (z.kind === 'anchor' || z.kind === 'tether' || z.kind === 'roots') {
      const e = z.owner;
      if (e && e.view.hp > 0) {
        const v = e.view;
        if (z.kind === 'roots') v.hp = Math.min(v.maxHp, v.hp + Math.floor(v.maxHp * 0.018));
        else {
          const point = z.effect;
          a.fx('warn', point, 4.1, 26, { hostile: true, cueKind: 'zonePulse' });
          a.after(26, () => {
            if (e.view.hp > 0 && z.hp > 0 && z.effect.end > a.tick)
              hostileArea(a, point, 4.1, e.attack * 0.62, e, z.kind === 'anchor');
          });
        }
      }
      z.due = a.tick + 90;
    }
  }
}
/**
 * Apply region mechanics using the combat wave clock and current switch bits. Some hazards
 * schedule impacts after their visible warnings.
 */
export function tickMap(a: Arena) {
  regionalHazards[a.world.map]?.(a, a.world);
}

type RegionalHazard = (a: Arena, w: Arena['world']) => void;
const regionalHazards: CatalogTable<typeof RegionId, RegionalHazard | null> = {
  [RegionId.Headquarters]: null,
  [RegionId.EmberfallKeep]: null,
  [RegionId.VerdantRuins]: null,
  [RegionId.BrasswaterMill]: (a, w) => {
    for (const e of a.foes)
      if (
        Math.max(Math.abs(e.view.x), Math.abs(e.view.z)) <= innerBounds(RegionId.BrasswaterMill) &&
        (Math.abs(Math.abs(e.view.x) - 7) < 3 || (!a.scene.indoor && Math.abs(e.view.z + 2) < 2.8))
      )
        e.wet = 85;
    if (w.state & 1 && a.waveTime % 65 === 0) {
      const op = operator(a);
      if (!op) return;
      for (const x of [-7, 7]) {
        const source = point(x, 9);
        const attack = naturalAttack(op, source, 3);
        a.fx('bolt', source, 0.45, 13, { to: point(x, -8), element: 3 });
        for (const e of a.foes)
          if (Math.abs(e.view.x - x) < 2.4 && Math.abs(e.view.z) < 10) hit(a, attack, e, 32);
      }
    }
  },
  [RegionId.LanternQuarry]: (a, w) => {
    if (a.waveTime % 210 === 1) {
      const x = w.state & 1 ? 10 : -10,
        op = operator(a);
      if (!op) return;
      const start = point(x, 20);
      const end = point(x, -12);
      a.fx('wedge', start, 1.7, 34, { to: end, text: 'Ore cart', cueKind: 'oreCart' });
      a.after(34, () => {
        a.fx('strike', start, 1.4, 28, { to: end });
        const attack = naturalAttack(op, start);
        attack.stun = 28;
        for (const e of a.foes)
          if (Math.abs(e.view.x - x) < 2.9 && e.view.z >= -12 && e.view.z < 20) hit(a, attack, e, 195);
      });
    }
  },
  [RegionId.FrostveilPass]: (a, w) => {
    if (w.state & 1 && a.tick - a.lastControl === 300)
      a.announce('Vents close in 5 s. Ice will redirect the mountain lanes.');
    if (w.state & 1 && a.tick - a.lastControl >= 450) setState(a, 0);
  },
  [RegionId.AshenFoundry]: (a) => {
    for (const e of a.foes)
      if (flood(a, e)) {
        e.wet = 48;
        if (
          Math.abs(e.view.x) >= 4 &&
          Math.abs(e.view.x) <= innerBounds(RegionId.AshenFoundry) &&
          Math.abs(e.view.z) < 10
        )
          e.slow = 35;
        if (e.view.boss === BossId.MoltenColossus && e.view.phase === 2 && e.exposed <= 0)
          expose(a, e, 210, 'shellCooled');
      }
  },
  [RegionId.GalehookIsles]: (a, w) => {
    for (const e of a.foes) if (e.view.flying && Number(e.view.x > 0) === (w.state & 1)) e.slow = 55;
  },
  [RegionId.HollowObservatory]: (a, w) => {
    for (const e of a.foes) if (Number(e.view.x > 0) === (w.state & 1)) e.reveal = 35;
  },
  [RegionId.CrownOfChains]: (a, w) => {
    if (a.waveTime % 480 === 330) a.announce('Lifts swap in 5 s.');
    if (a.waveTime % 480 === 0 && w.liftStep == null) setState(a, w.state ^ 1);
  },
  [RegionId.RiftNexus]: (a, w) => {
    // A breach reinforces the scheduled wave. Its own summons cannot sustain
    // an infinite wave when the outer road takes longer than nine seconds.
    if (
      w.state !== 0 &&
      w.state !== 3 &&
      a.waveTime % 270 === 0 &&
      (w.toSpawn > 0 || a.foes.some((e) => !e.bonusSpawn && e.view.hp > 0))
    ) {
      const lane = Math.floor(a.streams.spawning() * a.scene.lanes.length);
      const p = innerGate(w.map, a.scene.lanes[lane]);
      a.fx('portal', p, 2.1, 55, { hostile: true, text: 'Unstable route', cueKind: 'unstableRoute' });
      a.after(50, () => {
        if (
          a.world.state !== 0 &&
          a.world.state !== 3 &&
          a.foes.length < assault.maxActive - assault.reserves
        )
          spawn(a, EnemyId.RiftMage, lane, -1, false, p, true);
      });
    }
  },
};

type BossEvent = (a: Arena, e: EnemyState, v: EnemyState['view']) => void;
interface Encounter {
  kind: keyof typeof bossCueNames;
  element: number;
  radius: number;
  time: number;
  wedge?: boolean;
  shortRange?: boolean;
  hint?: boolean;
  frost?: boolean;
  counter?: (a: Arena, e: EnemyState, v: EnemyState['view']) => keyof typeof exposureNames | undefined;
  phase?: BossEvent;
  windup?: BossEvent;
  impact?: (a: Arena, e: EnemyState, v: EnemyState['view'], dest: Point, radius: number) => void;
}

function charge(a: Arena, e: EnemyState, v: EnemyState['view'], dest: Point) {
  // Keep damage on the marked spot, but stop on the approach side of
  // the stone even when the mark belongs to a hero standing beside it.
  const core = a.world.objectives.find((o) => within(dest, o, e.reach));
  const landing = core ? plus(core, direction(toward(core, v)), e.reach) : dest;
  if (!a.nav.blocked(landing.x, landing.z)) {
    v.x = landing.x;
    v.z = landing.z;
    v.y = a.nav.height(v.x, v.z);
    recoverLane(a.scene, e);
  }

  if (v.boss === BossId.CinderMarshal) v.shield = false;
}
function beam(a: Arena, e: EnemyState, v: EnemyState['view'], dest: Point, radius: number) {
  a.fx('beam', centerOf(v), 0.85, 17, { to: dest, hostile: true, element: encounters[v.boss].element });
  hostileBeam(a, e, dest, radius, e.attack * 0.7);
}

function portal(a: Arena, e: EnemyState) {
  setState(a, 1);
  anchors(a, e, 'portal');
}

// Radius is in metres. The warning and resolved impact share the same row.
const encounters: CatalogTable<typeof BossId, Encounter> = {
  [BossId.CinderMarshal]: {
    kind: 'shieldCharge',
    time: 48,
    radius: 3.6,
    element: ElementId.Fire,
    wedge: true,
    shortRange: true,
    impact: charge,
  },
  [BossId.ThornRegent]: {
    kind: 'thornBurst',
    time: 48,
    radius: 4.4,
    element: ElementId.Poison,
    phase: (a, e, v) => {
      if (v.phase <= 2) anchors(a, e, 'roots');
    },
    impact: (a, e) => anchors(a, e, 'roots'),
  },
  [BossId.Millbreaker]: {
    kind: 'wheelSpin',
    time: 102,
    radius: 5.8,
    element: ElementId.Physical,
    hint: true,
    counter: (a, e, v) =>
      e.purposeKind === 'wheelSpin' && v.tell && a.world.state & 1 ? 'wheelJammed' : undefined,
    impact: (_a, e) => {
      e.speed = Math.min(3, e.speed * 1.12);
    },
  },
  [BossId.QuartzMaw]: {
    kind: 'crystalBeam',
    time: 102,
    radius: 3.6,
    element: ElementId.Electricity,
    wedge: true,
    hint: true,
    counter: (_a, e, v) => (e.purposeKind === 'crystalBeam' && v.tell ? 'beamReflected' : undefined),
    impact: beam,
  },
  [BossId.RimeMatron]: {
    kind: 'whiteout',
    time: 48,
    radius: 5.4,
    element: ElementId.Ice,
    frost: true,
    phase: (a, e, v) => {
      if (v.phase === 2) anchors(a, e, 'anchor');
    },
    windup: (a, e, v) => {
      if (v.phase > 0 && e.casts % 3 === 0) anchors(a, e, 'anchor');
    },
  },
  [BossId.MoltenColossus]: {
    kind: 'moltenFissure',
    time: 48,
    radius: 5.1,
    element: ElementId.Fire,
    wedge: true,
    phase: (a, e, v) => {
      if (v.phase === 2 && flood(a, e)) setState(a, a.world.state ^ 1);
    },
    counter: (a, e, v) => (v.phase === 2 && flood(a, e) ? 'shellCooled' : undefined),
    impact: beam,
  },
  [BossId.TempestRoc]: {
    kind: 'skyDive',
    time: 64,
    radius: 5,
    element: ElementId.Electricity,
    shortRange: true,
    hint: true,
    counter: (a, e, v) => {
      if (!v.tell && !v.flying) return;
      v.flying = false;
      Object.assign(v, a.nav.nearest(v));
      recoverLane(a.scene, e);
      e.air = 0;
      return 'harpooned';
    },
    impact: charge,
  },
  [BossId.PaleAstronomer]: {
    kind: 'alignment',
    time: 102,
    radius: 7.4,
    element: ElementId.Electricity,
    hint: true,
    counter: (_a, e, v) => (v.tell && e.purposeKind === 'alignment' ? 'alignmentBroken' : undefined),
    impact: (_a, _e, v) => {
      v.hp = Math.min(v.maxHp, v.hp + Math.round(0.032 * v.maxHp));
    },
  },
  [BossId.ChainSovereign]: {
    kind: 'chainPull',
    time: 48,
    radius: 5.2,
    element: ElementId.Physical,
    phase: (a, e, v) => {
      if (v.phase === 2) anchors(a, e, 'tether');
    },
    windup: (a, e) => {
      if (e.casts % 2 === 0) anchors(a, e, 'tether');
    },
    impact: (a, _e, v, dest, radius) => {
      for (const m of a.members.values())
        if (alive(m) && within(dest, m.view, radius) && !m.view.dodgeTicks) {
          const x = (v.x + m.view.x) / 2,
            z = (v.z + m.view.z) / 2;
          if (!a.nav.blocked(x, z))
            slideBody(m.view, a.scene, x - m.view.x, z - m.view.z, false, { world: a.world, decor: m.decor });
        }
    },
  },
  [BossId.RiftArchitect]: {
    kind: 'riftCollapse',
    time: 48,
    radius: 5.7,
    element: ElementId.Poison,
    phase: (a, e, v) => {
      if (v.phase === 2) portal(a, e);
    },
    windup: (a, e) => {
      if (e.casts % 2 === 0) portal(a, e);
    },
    counter: (a, e) => {
      if (a.world.state !== 0 && a.world.state !== 3) return;
      for (const zone of a.zones) if (zone.owner === e) zone.effect.end = a.tick;
      return 'portalsSynchronized';
    },
    impact: (a, e, _v, dest) => hazard(a, e, 'portal', dest, 200, 155),
  },
};
/**
 * Advance a boss by at most one health threshold per call. Cancel its windup on transition, restore
 * breakable parts and apply phase-specific summons, hazards and defenses.
 */
export function phases(a: Arena, e: EnemyState) {
  const v = e.view,
    b = v.boss;
  if (v.phase < 3 && v.hp <= v.maxHp * (0.75 - 0.25 * v.phase)) {
    v.phase++;
    e.phaseStart = a.tick;
    e.ability = a.tick + 24;
    e.cd = 18;
    e.exposed = 0;
    v.part = v.maxPart;
    cancelCast(a, e);
    if (v.phase === 1) {
      const adds = 2 + a.playersAtStart;
      // Even a guest boss from a cache must use the room's ground routes.
      const { roster } = a.scene.indoor ? battlefield(a.world.map, a.mode) : maps[b];
      for (let i = 0; i < adds && a.foes.length < assault.maxActive; i++)
        spawn(
          a,
          roster[(i + 1) % roster.length],
          a.scene.land ? 0 : (v.lane + i) % a.scene.lanes.length,
          -1,
          false,
          a.scene.land ? a.nav.nearest(plus(v, direction(i * 2.4), 3)) : undefined,
          true,
        );
    }
    encounters[b].phase?.(a, e, v);
    if (v.phase === 3) {
      e.attack = Math.ceil(e.attack * 1.25);
      e.speed *= 1.24;
      e.exposed = 120;
      v.part = 0;
    }
    a.announce(
      maps[b].boss + ' · ' + (v.phase === 1 ? 'Reinforcements' : v.phase === 2 ? maps[b].counter : 'Enraged'),
      140,
      v.phase === 2 ? b : undefined,
    );
  }
  if (b === BossId.TempestRoc && e.exposed <= 0 && !v.flying) {
    v.flying = true;
    e.air = 3.2;
    v.y = 3.2;
  }
  const wards = a.zones.some((z) => z.owner === e && z.hp > 0 && z.effect.end > a.tick);
  v.shield =
    e.exposed <= 0 &&
    ((b === BossId.CinderMarshal && v.part > 0) ||
      (b === BossId.MoltenColossus && v.phase < 3) ||
      wards ||
      (b === BossId.PaleAstronomer && v.tell > 0));
}
/**
 * Capture the target position and schedule the boss windup in ticks. Charge and dive stay ready
 * until a target is within fourteen horizontal metres.
 */
export function bossTell(a: Arena, e: EnemyState, target: Point) {
  const v = e.view,
    b = v.boss;
  // Keep the charge and dive ready while the boss closes the distance.
  // A distant Heartstone is the default target when no hero is nearby.
  const encounter = encounters[b];
  if (encounter.shortRange && !within(v, target, 14)) return;
  const { time, radius, wedge, element } = encounter;
  e.purposeKind = encounter.kind;
  e.purpose = bossCueNames[encounter.kind];
  e.target = at(target);
  e.casts++;
  v.tell = time;
  e.ability = a.tick + time + Math.max(74, 194 - v.phase * 21 - a.config.difficulty * 5);
  v.yaw = toward(v, target);
  e.warning = a.fx(wedge ? 'wedge' : 'warn', wedge ? v : e.target, radius, time, {
    to: wedge ? e.target : undefined,
    hostile: true,
    text: e.purpose,
    cueKind: encounter.kind,
    element,
  });
  if (encounter.hint) a.announce(maps[b].counter, time);
  encounter.windup?.(a, e, v);
}
/**
 * Resolve the completed windup at its recorded target. A charging boss may land short of a
 * Heartstone while the blast still covers the marked spot.
 */
export function bossImpact(a: Arena, e: EnemyState) {
  const v = e.view,
    b = v.boss,
    dest = e.target;
  const { radius, impact, frost } = encounters[b];
  impact?.(a, e, v, dest, radius);
  hostileArea(a, dest, radius, e.attack * 1.2, e, !!frost);
  if (a.config.difficulty >= 3 || v.phase === 3) {
    const flank = plus(dest, direction(v.yaw + Math.PI / 2), 5);
    a.fx('warn', flank, 3.8, 34, { hostile: true, cueKind: 'flank' });
    a.after(34, () => hostileArea(a, flank, 3.8, e.attack * 0.75, e, !!frost));
  }
}
