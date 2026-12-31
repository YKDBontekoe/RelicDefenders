import { DefenseId } from '../../../../packages/content/ids';
import {
  crown,
  gravityRings,
  hangar,
  interceptor,
  watchGlass,
  iris,
  sleeve,
  jaws,
  conduit,
  alembic,
  strikers,
} from './defense-machinery';
import {
  rampart,
  pennants,
  windlass,
  limbTrim,
  harvest,
  graveKnight,
  soulGlass,
  gateWings,
  reliquary,
} from './defense-ornaments';
import { ceilingScale, towerScale, wallMount } from '../../../../packages/content/props';
import { footing, mountBase } from './defense-site';
import { ringBase } from '../world/foundations';
import {
  animateTower,
  bowTip,
  bowstring,
  rows,
  Arm,
  Barrel,
  Aim,
  Cloth,
  Drone,
  Gear,
  Orb,
  Rotary,
  Trigger,
} from './defense-motion';
import { borePoint, drawBarrels, mantlet, type Chassis as Model } from './turret-forge';
import type { Tower } from '../../../../packages/sim/types';
import { coreGrade, defenses, isUnique } from '../../../../packages/content';
import type { Environment, Layer, Stage } from '../core/pipeline';
import type { Director } from '../core/camera';
import {
  type V,
  type M,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  sides,
  point,
  multiply,
  at,
  sin,
  cos,
  abs,
  hypot,
} from '../core/sculpt';
import { band, contact, halo, line, mote } from '../world/ambient';
import {
  brass,
  edge,
  cream,
  arc,
  ember,
  steel,
  iron,
  ink,
  wood,
  cog,
  bolt,
  elements,
} from '../actors/weapons';

type TowerOptions = {
  inspect?: boolean;
  scale?: number;
  ghost?: boolean;
  ghostTint?: number;
  valid?: boolean;
  attack?: number;
};

const barrelWeapons: readonly number[] = [
  DefenseId.SiegeCannon,
  DefenseId.BoltTurret,
  DefenseId.Mortar,
  DefenseId.FlameJet,
];
const idleMotion: readonly number[] = [
  DefenseId.FrostAura,
  DefenseId.LightningSpire,
  DefenseId.PrismBeam,
  DefenseId.GravityWell,
  DefenseId.DroneNest,
  DefenseId.RepairStation,
  DefenseId.SoulLantern,
  DefenseId.GraveGate,
  DefenseId.SpectralBlades,
  DefenseId.PoisonVent,
  DefenseId.AcidBath,
];
function towerTint(tower: Tower, options: TowerOptions) {
  return options.ghost
    ? options.valid !== false
      ? (options.ghostTint ?? 0x73ffe1)
      : 0xff4a4b
    : tower.disabled
      ? 0x81737d
      : tower.temporary
        ? 0xb395f9
        : 0xffffff;
}

/** Chassis and turret aim are separate. One bounded recipe per tier and
 * specialization, with evolution tokens instanced across all families. */
export function drawTower(
  stage: Stage,
  tower: Tower,
  e: Environment,
  camera: Director,
  options: TowerOptions = {},
) {
  const { kind: id, tier, branch, disabled } = tower;
  const spec = defenses[id];
  if (!spec) return;
  const p = point(tower);
  const inspect = !!options.inspect;
  const ghost = !!options.ghost;
  const distance = hypot(camera.eye[0] - p[0], camera.eye[1] - p[1], camera.eye[2] - p[2]);
  const detail = Number(inspect || ghost || distance < (e.low ? 6 : 17));
  const size = (options.scale ?? 1) * towerScale(tier);
  const wall = tower.surface === 'wall';
  const hanging = inspect && id === DefenseId.CeilingVolley;
  const flip = tower.surface === 'ceiling' || hanging;
  // Values over 1.9 select the depth-writing preview material in sceneSource.
  const visible = ghost ? 2 : tower.temporary ? 0.79 : 1;
  const layer = visible >= 1 ? 'opaque' : 'translucent';
  const hue = towerTint(tower, options);
  const fit = inspect ? undefined : footing(camera.layout, tower);
  if (fit) {
    mountBase(stage, p, fit, hue, visible, detail);
    p[1] += fit.lift;
  }
  const base = T(...p, tower.yaw, 0, 0, size);
  const root = wall
    ? multiply(base, T(0, wallMount.up, wallMount.forward, 0, 0, 0, wallMount.scale))
    : flip
      ? multiply(base, T(0, hanging ? rackHeight : 0, 0, 0, 0, PI, hanging ? 1 : ceilingScale))
      : base;
  const fired = ghost || disabled || e.still ? 0 : (options.attack ?? 0);
  const joints = animateTower(tower, root, fired, e.time, inspect, ghost || !!e.still);
  if (hanging) stage.draw('tower/stand', hangingStand, base, hue, visible, layer);
  if (wall) stage.draw('tower/bracket', bracket, base, hue, visible, layer, undefined, detail);
  const key = 'tower/' + id + '/' + tier + '/' + (tier >= 3 ? branch : 0);
  stage.draw(key, (s) => turretBody(s, { id, tier, branch }), root, hue, visible, layer, joints, detail);
  drawEvolution(stage, tower, root, hue, visible, layer, detail);
  if (!ghost) drawPower(stage, camera, tower, base, e, detail);
  if (!inspect && !ghost && !wall && !flip)
    contact(stage, [p[0], p[1] + 0.037, p[2]], spec.radius * 1.14, 0.702);
  if (ghost) return;
  if (inspect) {
    if (fired > 0 && fired < 0.39 && barrelWeapons.includes(id)) {
      const muzzles = shotSockets(tower, joints, root);
      if (muzzles)
        for (const tip of muzzles.exits)
          halo(stage, camera, tip, 0.322, colors[id], sin((fired / 0.39) * PI) * 0.722);
    }
    return;
  }
  const activeColor = disabled ? ember : tower.element ? elements[tower.element] : colors[id];
  const token = at(root, [0, glowHeights[id], 0]);
  if (disabled) {
    stage.draw(
      'tower/disabled',
      (s) => {
        for (const d of sides) s.rod([-0.164, -0.164 * d, 0], [0.164, 0.164 * d, 0], 0.039, ember, Mat.Light);
      },
      T(token[0], token[1] + 0.513, token[2], e.time * 1.59),
    );
    return;
  }
  const k = sin(fired * PI);
  if ((detail || !e.low) && tier >= 4) {
    stage.draw(
      'tower/band',
      (s) => s.ring(O, 1, 0.028, 0xffffff, Mat.Rune, 32),
      multiply(root, T(0, 0.039, 0, e.time * 0.54, 0, 0, spec.radius * 1.09)),
      activeColor,
      0.514,
      'translucent',
    );
  }
  const socketsNow = options.attack === undefined ? undefined : shotSockets(tower, joints, root);
  if (!detail) return socketsNow;
  if (k > 0 || idleMotion.includes(id)) {
    halo(stage, camera, token, 0.286 + 0.429 * k, activeColor, 0.25 + 0.26 * k);
    if (!e.low)
      for (let i = 0; i < 3; i++) {
        const v = (e.time * 0.696 + i * 0.437) % 1;
        const a = (i * TAU) / 3 + v * 1.743;
        const radius = spec.radius * (1 - v * 0.4) * 0.628;
        mote(
          stage,
          at(root, [sin(a) * radius, glowHeights[id] + v * 0.43, cos(a) * radius]),
          0.031 * size,
          activeColor,
          0.917 - v * 0.87,
          1.35,
        );
      }
  }
  if (k && socketsNow && barrelWeapons.includes(id)) {
    for (const barrel of socketsNow.exits) halo(stage, camera, barrel, 0.417, activeColor, k * 0.854);
  }
  return socketsNow;
}

const basalt = 0x5c5365,
  ash = 0x80707c,
  coal = 0x292840,
  deep = 0x141724,
  copper = 0xb06a36,
  wine = 0x9b2b36,
  scarlet = 0xe34130,
  frost = 0x6ee5ff,
  blue = 0x347db7,
  acid = 0xb6fc41,
  purple = 0xad55ff,
  violet = 0x6b44a4,
  cyan = 0x50cafa,
  aura = 0x5bf4ae,
  straw = 0xedb34f,
  bone = 0xefd8aa;

const flat = new Set([1, 4, 13, 14, 20, 22, 23]);

const twin = (m: Model) => m.tier >= 3 && m.branch === 1;
const long = (m: Model) => m.tier >= 3 && m.branch === 0;
function radial(s: Sculpt, num: number, f: (n: number) => void, start = 0) {
  for (let i = 0; i < num; i++) s.group(T(0, 0, 0, start + (i * TAU) / num), () => f(i));
}
function drum(s: Sculpt, p: V, r: number, depth: number, metal: number, ring = brass, slices = 10) {
  s.group(T(...p, 0, PI / 2), () => {
    s.cylinder(O, r, depth, metal, Mat.Metal, slices);
    s.cylinder([0, depth * 0.562, 0], r * 0.863, depth * 0.207, ring, Mat.Brass, slices);
    if (!s.detail) return;
    s.cylinder([0, depth * 0.69, 0], r * 0.527, depth * 0.17, deep, Mat.Metal, slices);
    if (s.detail) s.cylinder([0, depth * 0.83, 0], r * 0.294, depth * 0.16, edge, Mat.Brass, 6);
  });
}
function gem(s: Sculpt, p: V, r: number, c: number, trim = brass) {
  s.group(T(...p, 0, PI / 2), () => {
    if (!s.detail) {
      s.crystal([0, 0.27 * r, 0], r * 0.8, r * 0.62, c, Mat.Light, 4);
      return;
    }
    s.cylinder(O, r, r * 0.154, trim, Mat.Brass, 4);
    s.cylinder([0, 0.114 * r, 0], r * 0.71, r * 0.154, ink, Mat.Metal, 4);
    s.crystal([0, 0.28 * r, 0], r * 0.566, r * 0.533, c, Mat.Light, 4);
  });
}

function squarePlate(s: Sculpt, m: Model, w: number, d: number) {
  s.box([0, 0.103, 0], [w, 0.197, d], iron, Mat.Metal, 0.045);
  s.box([0, 0.203, 0], [w * 0.881, 0.036, d * 0.875], deep, Mat.Metal);
  if (!s.detail) return;
  for (const x of sides)
    for (const z of sides) {
      s.group(T(x * w * 0.417, 0.115, z * d * 0.408), () => {
        s.box(O, [w * 0.184, 0.217, d * 0.211], brass, Mat.Brass, 0.027);
        if (s.detail) s.cylinder([0, 0.125, 0], 0.044, 0.027, steel, Mat.Metal, 6);
      });
    }
  if (m.tier >= 2)
    for (const n of sides) {
      s.box([n * w * 0.449, 0.229, 0], [w * 0.084, 0.077, d * 0.631], brass, Mat.Brass, 0.012);
      s.box([0, 0.229, n * d * 0.449], [w * 0.634, 0.077, d * 0.078], brass, Mat.Brass, 0.012);
    }
  if (m.tier >= 4)
    for (const n of sides) {
      s.box([n * w * 0.449, 0.274, 0], [w * 0.041, 0.019, d * 0.518], arc, Mat.Light);
    }
}
function battlement(s: Sculpt, m: Model) {
  for (const [i, d] of sides.entries()) s.bind(Arm + i, () => rampart(s, m.tier, d));
  const n = m.tier >= 4 ? 7 : 5;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) * 0.5) * (2.021 / (n - 1));
    const top = 1.344 + (i % 2 ? 0.057 : 0) + (m.tier >= 2 ? 0.131 : 0);
    const w = 2.14 / n;
    s.box([x, top * 0.52, 0], [w, top, 0.321], i % 2 ? wood : 0x684239, Mat.Wood, 0.041);
    s.box(
      [x, top - 0.074, 0],
      [w + 0.036, 0.204, 0.437],
      i === 0 || i === n - 1 ? brass : steel,
      Mat.Metal,
      0.034,
    );
    s.bind(Barrel, () => {
      s.cylinder([x, top - 0.073, 0], w * 0.26, 0.297, iron, Mat.Metal, 4);
      s.rod([x, top, 0], [x, top + (long(m) ? 0.53 : 0.282), 0.014], w * 0.37, steel, Mat.Metal, 0, 4);
    });
    if (s.detail) {
      for (const z of sides) {
        bolt(s, [x, top - 0.072, z * 0.219], 0.041);
        bolt(s, [x, 0.285, z * 0.228], 0.044, brass);
      }
    }
  }
  for (const y of [0.265, 1.12]) {
    s.box([0, y, 0], [2.355, 0.188, 0.397], iron, Mat.Metal, 0.021);
    if (m.tier >= 2)
      for (const d of sides) s.box([0, y + 0.024, d * 0.205], [2.214, 0.076, 0.042], brass, Mat.Brass);
  }
  for (const d of sides) {
    s.group(T(d * 0.866, 0.352, 0.289, 0, -0.53), () =>
      s.box(O, [0.224, 0.819, 0.289], iron, Mat.Metal, 0.033),
    );
    s.box([d * 0.866, 0.098, 0.396], [0.356, 0.186, 0.385], steel, Mat.Metal, 0.043);
    if (m.tier >= 2) s.box([d * 0.842, 0.735, 0.167], [0.169, 1.19, 0.18], steel, Mat.Metal, 0.023);
    if (twin(m))
      for (const y of [0.523, 0.897])
        s.rod([d * 0.628, y, 0.191], [d * 0.628, y + 0.116, 0.563], 0.106, edge, Mat.Metal, 0, 4);
  }
  for (const [i, d] of sides.entries())
    s.bind(Arm + i, () =>
      s.group(T(0, 0.816, d * 0.378, d < 0 ? PI : 0), () =>
        gem(s, O, m.tier >= 3 ? 0.257 : 0.142, m.tier >= 3 ? arc : steel),
      ),
    );
}
function spikes(s: Sculpt, m: Model) {
  squarePlate(s, m, 1.34, 1.06);
  channels(s, m, false);
}
const arrowPoint = 0.191;
function arrowSeat(m: Model, i: number, j: number): V {
  return [
    (i / (twin(m) ? 3 : 2) - 0.5) * 0.823,
    (long(m) ? 1.187 : 0.901) - ((i + j) % 2) * 0.131,
    (j - 1) * 0.39,
  ];
}
function channels(s: Sculpt, m: Model, hanging: boolean) {
  const count = twin(m) ? 4 : 3;

  for (let i = 0; i < count; i++)
    for (let j = 0; j < 3; j++) {
      const [x, h, z]: V = hanging
        ? arrowSeat(m, i, j)
        : [(i / (count - 1) - 0.5) * 0.756, 0, (j - 1) * 0.315];
      const radius = hanging ? 0.119 : twin(m) ? 0.122 : 0.146;
      sleeve(s, x, z, radius, hanging);
      if (hanging) {
        s.bind(rows[j], () => boltHead(s, [x, h, z], h - 0.192, m.tier >= 4));
      } else
        s.bind(rows[j], () => {
          const top = 0.631 + (long(m) ? 0.249 : 0) + ((i + j) % 2) * 0.074;
          if (s.detail) {
            s.cylinder([x, 0.334, z], radius * 0.84, 0.069, brass, Mat.Brass, 6);
            s.rod([x, 0.389, z], [x, top - 0.073, z + 0.03], 0.067, steel, Mat.Metal, 0.021, 5);
          }
          s.bind(Drone + j, () => s.cylinder([x, 0.5, z], radius * 0.549, 1, iron, Mat.Metal, 6));
          s.rod([x, 0.329, z], [x, top, z + 0.036], radius * 0.878, steel, Mat.Metal, 0, 4);
        });
    }
}

function supportPost(s: Sculpt, m: Model, c: number) {
  s.lathe(
    O,
    [
      [0.173, 0.389, 0.286],
      [0.386, 0.35, 0.3],
      [0.471, 0.229, 0.197],
      [0.907, 0.211, 0.163],
      [0.996, 0.294, 0.206],
    ],
    c,
    Mat.Metal,
    8,
  );
  if (!s.detail) return;
  for (const y of [0.47, 0.757]) s.cylinder([0, y, 0], 0.259, 0.067, brass, Mat.Brass, 8);
  if (m.tier >= 2)
    for (const d of sides) {
      s.rod([d * 0.474, 0.312, 0.046], [d * 0.206, 0.883, 0], 0.059, brass, Mat.Brass, 0.073, 6);
    }
}
function flag(s: Sculpt, m: Model) {
  ringBase(s, m, 0.624);
  s.cylinder([0, 1.154, 0], 0.068, 1.752, wood, Mat.Wood, 8);
  s.rod([-0.598, 1.751, 0], [0.598, 1.751, 0], 0.052, ink, Mat.Metal);
  s.crystal([0, 2.025, 0], 0.096, 0.312, edge, Mat.Brass);
  for (const d of sides) {
    s.rod([d * 0.594, 1.751, 0], [d * 0.775, 1.751, 0], 0.094, brass, Mat.Brass, 0, 6);
    s.rod([d * 0.284, 1.751, 0], [d * 0.386, 1.751, 0], 0.079, brass, Mat.Brass);
  }
  s.bind(Cloth, () => {
    pennants(s);
    for (const d of sides) {
      const z = 0.097 * d;
      s.group(T(0, 0, z, d < 0 ? PI : 0), () => {
        for (const n of sides) {
          s.quad(
            [0, 1.729, 0],
            [n * 0.483, 1.729, -0.02],
            [n * 0.512, 0.927, 0.058],
            [0, 0.642, 0.143],
            wine,
            Mat.Banner,
          );
          s.rod([0, 0.644, 0.144], [n * 0.513, 0.927, 0.059], 0.029, brass, Mat.Brass);
          s.rod([n * 0.481, 1.729, -0.019], [n * 0.514, 0.917, 0.056], 0.021, brass, Mat.Brass);
          for (let j = 0; j < 3; j++)
            s.tri(
              [0, 1.142 - j * 0.059, 0.136],
              [n * (0.379 - j * 0.067), 1.457 - j * 0.123, 0.079],
              [n * 0.139, 1.186 - j * 0.069, 0.142],
              edge,
              Mat.Brass,
            );
        }
        gem(s, [0, 1.197, 0.141], 0.197, scarlet);
      });
    }
    if (m.tier >= 3)
      for (const d of sides) {
        const x = d * (twin(m) ? 0.69 : 0.551);
        s.tri([x, 1.71, 0], [d * 0.457, 1.711, -0.079], [x, 0.647, 0.272], wine, Mat.Banner);
        if (s.detail) s.rod([x, 1.73, 0.014], [x, 0.648, 0.276], 0.018, edge, Mat.Brass);
      }
  });
}
function breech(s: Sculpt, m: Model) {
  s.bind(Barrel, () => drawBarrels(s, m));
  if (m.id === DefenseId.BoltTurret && s.detail) {
    // The brass collar indexes on the sight axis, independent of recoil.
    s.bind(Gear, () =>
      s.group(T(0, 1.304, 0.142, 0, PI / 2), () => {
        s.cylinder(O, 0.144, 0.052, brass, Mat.Brass, 10);
        radial(s, 5, () => s.box([0, 0, 0.145], [0.047, 0.068, 0.039], steel, Mat.Metal));
        s.box([0, 0.009, 0.173], [0.032, 0.061, 0.019], arc, Mat.Light);
      }),
    );
  }
}
function cannon(s: Sculpt, m: Model) {
  s.box([0, 0.301, 0], [1.065, 0.279, 1.234], wood, Mat.Wood, 0.041);
  s.box([0, 0.452, 0], [1.107, 0.113, 1.321], iron, Mat.Metal, 0.031);
  for (const x of sides)
    for (const z of sides) {
      s.group(T(x * 0.578, 0.342, z * 0.425, (x * PI) / 2), () => {
        drum(s, O, 0.341, 0.23, iron, brass);
        if (s.detail) {
          s.group(T(0, 0, 0.131, 0, PI / 2), () =>
            radial(s, 7, () => bolt(s, [0, 0.019, 0.239], 0.025, ink)),
          );
        }
        if (m.tier >= 2 && s.detail)
          s.group(T(0, 0, 0.047, 0, PI / 2), () => s.hoop(O, 0.336, 0.034, steel, Mat.Metal, 10, 4));
      });
    }
  s.bind(Aim, () => {
    mantlet(s, m);
    s.cylinder([0, 0.586, 0], 0.459, 0.137, brass, Mat.Brass, 10);
    for (const d of sides) {
      const x = d * (twin(m) ? 0.512 : 0.379);
      s.group(T(x, 0.754, -0.143, 0, 0.113), () => {
        s.box(O, [0.121, 0.565, 0.794], wine, Mat.Metal, 0.032);
        s.box([0, 0.291, 0], [0.166, 0.104, 0.699], copper, Mat.Brass, 0.025);
        s.group(T(d * 0.058, 0.083, 0, (d * PI) / 2), () => drum(s, O, 0.14, 0.118, brass, iron, 8));
      });
    }
    if (m.tier >= 4)
      for (const d of sides) {
        s.rod([d * 0.404, 0.753, -0.419], [d * 0.465, 1.433, -0.613], 0.089, brass, Mat.Brass, 0.033);
        s.crystal([d * 0.461, 1.354, -0.601], 0.081, 0.272, ember);
      }
  });
  breech(s, m);
}
function turret(s: Sculpt, m: Model) {
  const flame = m.id === DefenseId.FlameJet,
    mortar = m.id === DefenseId.Mortar;
  ringBase(s, m, mortar ? 0.811 : 0.654);
  if (!mortar) supportPost(s, m, flame ? wine : iron);
  s.bind(Aim, () => {
    mantlet(s, m);
    s.cylinder(
      [0, mortar ? 0.441 : 0.874, 0],
      mortar ? 0.443 : 0.317,
      0.163,
      mortar ? basalt : iron,
      Mat.Metal,
      10,
    );
    for (const d of sides) {
      const x = d * (mortar ? (twin(m) ? 0.521 : 0.424) : flame ? 0.378 : 0.268);
      if (mortar) {
        s.group(T(x, 0.503, 0.081, 0, 0, -0.27 * d), () => {
          s.box(O, [0.133, 0.613, 0.371], wine, Mat.Metal, 0.03);
          s.box([0, 0.251, 0], [0.159, 0.104, 0.403], brass, Mat.Brass, 0.021);
          s.group(T(d * 0.047, 0.069, 0, (d * PI) / 2), () => drum(s, O, 0.142, 0.094, steel, brass));
        });
      } else {
        s.box([x, 0.988, -0.128], [0.127, 0.329, 0.549], flame ? wine : brass, Mat.Metal, 0.031);
        s.group(T(x, 0.98, -0.074, (d * PI) / 2), () => drum(s, O, 0.152, 0.172, ink, brass));
      }
      if (flame) {
        const offset = d * 0.422;
        s.bind(Trigger, () => s.cylinder([offset, 0.555, -0.27], 0.168, 0.054, ember, Mat.Light, 9));
        s.cylinder([offset, 0.729, -0.27], 0.147, 0.559, wine, Mat.Metal, 9);
        for (const y of [0.496, 0.968]) s.cylinder([offset, y, -0.27], 0.164, 0.067, brass, Mat.Brass, 9);
        s.line(
          [
            [offset, 0.969, -0.27],
            [offset, 1.163, -0.291],
            [d * 0.225, 1.248, -0.309],
            [0, 1.172, -0.307],
          ],
          0.049,
          brass,
          Mat.Brass,
        );
        gem(s, [offset, 0.729, -0.109], 0.09, ember);
      }
      if (m.tier >= 4 && !flame) {
        s.rod([x, 0.567, -0.427], [x * 1.12, 1.361, -0.467], 0.051, steel, Mat.Metal, 0.042);
        s.crystal([x * 1.12, 1.398, -0.468], 0.088, 0.291, arc);
      }
    }
  });
  breech(s, m);
}
function nest(s: Sculpt, m: Model) {
  hangar(s);
  ringBase(s, m, 0.788);
  s.lathe(
    O,
    [
      [0.254, 0.561],
      [0.591, 0.551],
      [0.798, 0.443],
      [0.941, 0.226],
    ],
    iron,
    Mat.Metal,
    12,
    false,
    true,
    steel,
  );
  radial(s, 4, (n) => {
    s.box([0, 0.473, 0.522], [0.289, 0.292, 0.079], deep, Mat.Metal, 0.051);
    if (s.detail || n === 0) {
      s.line(
        [
          [-0.171, 0.363, 0.574],
          [-0.136, 0.613, 0.574],
          [0, 0.693, 0.512],
          [0.136, 0.613, 0.574],
          [0.171, 0.363, 0.574],
        ],
        0.052,
        n % 2 ? brass : cyan,
        n % 2 ? Mat.Brass : Mat.Light,
        5,
      );
    }
    if (s.detail) {
      s.rod([0.286, 0.321, 0.421], [0.191, 0.752, 0.361], 0.031, brass, Mat.Brass);
      s.rod([0.191, 0.752, 0.361], [0.101, 0.926, 0.194], 0.031, brass, Mat.Brass);
    }
  });
  s.bind(Trigger, () => {
    s.cylinder([0, 0.937, 0], 0.212, 0.079, brass, Mat.Brass, 12);
    s.cylinder([0, 0.973, 0], 0.151, 0.027, cyan, Mat.Light, 10);
  });
  const number = twin(m) ? 4 : m.tier >= 3 ? 3 : 2;
  for (let j = 0; j < number; j++)
    s.bind(Drone + j, () => {
      interceptor(s, m.tier >= 4);
    });
}
function repair(s: Sculpt, m: Model) {
  watchGlass(s);
  ringBase(s, m, 0.671);
  s.cylinder([0, 0.869, 0], 0.298, 0.908, 0x246963, Mat.Crystal, 12);
  for (const y of [0.519, 1.208]) s.cylinder([0, y, 0], 0.35, 0.122, brass, Mat.Brass, 12);
  s.bind(Orb, () => {
    s.lathe(
      O,
      [
        [1.266, 0.327],
        [1.391, 0.248],
        [1.453, 0.066],
      ],
      iron,
      Mat.Metal,
      10,
      false,
      true,
      steel,
    );
  });
  for (const d of sides)
    s.group(T(0, 0.866, d * 0.302, d < 0 ? PI : 0), () => {
      s.box(O, [0.318, 0.077, 0.036], aura, Mat.Light);
      s.box(O, [0.085, 0.316, 0.044], aura, Mat.Light);
    });
  for (const d of sides) {
    const x = d * 0.407;
    s.bind(Arm + (d > 0 ? 1 : 0), () => {
      s.cylinder([x, 0.721, 0], 0.113, 0.426, aura, Mat.Crystal, 9);
      s.cylinder([x, 0.693, 0], 0.122, 0.042, brass, Mat.Brass, 8);
    });
    for (const y of [0.553, 0.902]) s.cylinder([x, y, 0], 0.128, 0.074, copper, Mat.Brass, 9);
    s.line(
      [
        [x, 0.914, 0],
        [x, 1.144, 0],
        [d * 0.259, 1.271, 0],
      ],
      0.047,
      brass,
      Mat.Brass,
    );
    if (twin(m)) {
      s.line(
        [
          [x, 0.901, 0],
          [x * 1.35, 1.21, 0.081],
          [x * 1.35, 1.405, 0.106],
        ],
        0.046,
        steel,
        Mat.Metal,
      );
      s.crystal([x * 1.35, 1.412, 0.102], 0.073, 0.228, aura);
    }
  }
  if (long(m))
    s.line(
      [
        [0, 1.401, 0],
        [0, 1.608, 0],
        [0.216, 1.608, 0],
        [0.431, 1.403, 0],
        [0.431, 1.111, 0],
      ],
      0.053,
      brass,
      Mat.Brass,
    );
  if (s.detail)
    s.bind(Gear, () => s.group(T(0, 0.464, 0.42, 0, PI / 2), () => cog(s, O, 0.192, brass, 9, 0.087)));
}
function snowflake(s: Sculpt, p: V, r: number) {
  s.group(T(...p, 0, PI / 2), () => {
    radial(s, 6, () => {
      s.rod(O, [0, 0, r], r * 0.052, frost, Mat.Light);
      if (s.detail)
        for (const d of sides)
          s.rod([0, 0, r * 0.47], [d * r * 0.236, 0, r * 0.744], r * 0.039, frost, Mat.Light);
    });
  });
}
function glacier(s: Sculpt, m: Model) {
  reliquary(s, true);
  ringBase(s, m, 0.788);
  const l = long(m);
  s.bind(Trigger, () => {
    s.lathe(
      O,
      [
        [0.287, 0.293, 0.251],
        [0.681, 0.278, 0.171],
        [1.03, 0.187, 0.134],
        [l ? 1.513 : 1.291, 0.06, 0.053],
      ],
      0x235289,
      Mat.Crystal,
      7,
      false,
      true,
      0x79cfff,
    );
    for (const d of sides) {
      s.group(T(0, 0.691, d * 0.204, d < 0 ? PI : 0, -0.196), () => snowflake(s, O, 0.232));
      if (twin(m))
        s.group(T(d * 0.237, 0, -0.134, 0, 0, -d * 0.133), () =>
          s.crystal([0, 0.868, 0], 0.166, 1.203, blue),
        );
    }
  });
  radial(
    s,
    m.tier >= 3 ? 7 : 4,
    (n) => {
      s.group(T(0, 0.476, 0.442, 0, 0.261), () => {
        s.crystal(O, 0.126, 0.404 + (n % 2) * 0.253, n % 2 ? frost : blue);
        if (s.detail) s.oval([0, -0.183, 0], [0.197, 0.049, 0.189], 0xccecff, Mat.Snow, 7, 4, false);
      });
    },
    PI / 4,
  );
  s.bind(OrbitJoint, () =>
    radial(s, m.tier >= 4 ? 6 : 3, (n) => {
      s.crystal([0, 0.766 + (n % 2) * 0.272, 0.589], 0.041, 0.17, frost, Mat.Crystal);
    }),
  );
}
const OrbitJoint = Rotary;
function spire(s: Sculpt, m: Model) {
  crown(s);
  ringBase(s, m, 0.711);
  s.lathe(
    O,
    [
      [0.311, 0.308],
      [0.5, 0.278],
      [0.985, 0.162],
      [1.102, 0.202],
    ],
    0x362950,
    Mat.Metal,
    8,
    false,
    true,
    0x8946a4,
  );
  radial(s, 4, () => {
    s.rod([0, 0.351, 0.291], [0, 1.104, 0.16], 0.051, brass, Mat.Brass, 0.027);
    s.cylinder([0, 0.396, 0.489], 0.109, 0.141, brass, Mat.Brass, 6);
    s.crystal([0, 0.582, 0.488], 0.097, 0.323, purple);
  });
  for (const y of [0.377, 1.117]) s.cylinder([0, y, 0], y > 0.9 ? 0.235 : 0.339, 0.091, brass, Mat.Brass, 8);
  s.bind(Orb, () => {
    if (twin(m)) {
      for (const d of sides)
        s.group(T(0.127 * d, 1.441, 0, 0, 0, -d * 0.278), () => s.crystal(O, 0.147, 0.611, purple));
    } else s.crystal([0, 1.49, 0], 0.217, long(m) ? 0.849 : 0.65, purple);
  });
  s.bind(Rotary, () => {
    const count = m.tier >= 4 ? 5 : 3;
    radial(s, count, () => {
      s.group(T(0, 1.16, 0.268, 0, 0.168), () => {
        s.lathe(
          O,
          [
            [-0.128, 0.074],
            [0.046, 0.044],
            [0.264, 0],
          ],
          brass,
          Mat.Brass,
          6,
        );
        s.crystal([0, 0.221, 0], 0.039, 0.137, 0xd78dff, Mat.Light);
      });
    });
  });
}
function prism(s: Sculpt, m: Model) {
  ringBase(s, m, 0.635);
  s.cylinder([0, 0.513, 0], 0.214, 0.357, brass, Mat.Brass, 9, 0.163);
  s.bind(Aim, () => {
    for (const d of sides) {
      s.rod([d * 0.133, 0.464, 0], [d * 0.387, 1.011, 0], 0.079, brass, Mat.Brass, 0.059, 6);
      s.group(T(d * 0.364, 1.03, 0, (d * PI) / 2), () => drum(s, O, 0.131, 0.147, brass, ink));
    }
  });
  s.bind(Barrel, () => {
    s.lathe(
      [0, 1.03, 0],
      [
        [-0.486, 0.045],
        [-0.137, 0.343],
        [0.087, 0.335],
        [0.452, 0.031],
      ],
      0x4daafd,
      Mat.Crystal,
      6,
      false,
      true,
      0xe393ff,
    );
    s.cylinder([0, 0.928, 0], 0.351, 0.061, brass, Mat.Brass, 6);
    for (let i = 0; i < 6; i++)
      s.group(T(0, 1.03, 0, (i * TAU) / 6), () => {
        s.line(
          [
            [0, -0.46, 0.049],
            [0, -0.083, 0.347],
            [0, 0.08, 0.335],
            [0, 0.414, 0.061],
          ],
          0.026,
          brass,
          Mat.Brass,
          5,
        );
      });
    for (const d of twin(m) ? sides : [0]) {
      const x = d * 0.159;
      s.group(T(x, 1.037, 0.309, 0, PI / 2), () => {
        s.cylinder(O, 0.15, long(m) ? 0.298 : 0.142, brass, Mat.Brass, 6);
        iris(s, long(m));
      });
    }
  });
  if (m.tier >= 4) s.bind(Orb, () => s.crystal([0, 1.59, 0], 0.071, 0.227, ember));
}
function singularity(s: Sculpt, m: Model) {
  ringBase(s, m, 0.688);
  for (const d of sides) {
    s.rod([d * 0.319, 0.286, 0], [d * 0.521, 0.699, 0], 0.106, iron, Mat.Metal, 0.132, 6);
    gem(s, [d * 0.424, 0.457, 0.134], 0.093, purple);
  }
  s.bind(Rotary, () =>
    s.group(T(0, 1.021, 0, 0, PI / 2), () => {
      const n = twin(m) ? 6 : 4;
      for (let i = 0; i < n; i++)
        s.group(T(0, 0, 0, (TAU * i) / n), () => {
          s.box([0, 0, 0.489], [0.386, 0.187, 0.127], violet, Mat.Crystal, 0.028);
          for (const d of sides) s.box([d * 0.159, 0, 0.482], [0.069, 0.224, 0.181], brass, Mat.Brass, 0.021);
          if (s.detail) gem(s, [0, 0, 0.553], 0.083, arc);
        });
    }),
  );
  s.bind(Orb, () => {
    gravityRings(s);
    s.oval([0, 1.021, 0], [0.306, 0.306, 0.306], 0x21172e, Mat.Crystal, 10, 7);
    s.group(T(0, 1.021, 0, 0, PI / 2), () => {
      s.hoop(O, 0.285, 0.029, purple, Mat.Light, 18, 4);
      s.hoop(O, 0.359, 0.018, 0xec99ff, Mat.Light, 20, 4);
      for (let i = 0; i < 3; i++)
        s.group(T(0, 0, 0, (i * TAU) / 3), () => {
          s.crystal([0, 0, 0.361], 0.046, 0.169, frost, Mat.Light);
        });
    });
    if (long(m)) s.group(T(0, 1.021, 0, 0, 0.32), () => s.hoop(O, 0.421, 0.024, brass, Mat.Brass, 16, 4));
  });
}
function boltHead(s: Sculpt, p: V, shaft: number, flame = false) {
  s.group(T(...p), () => {
    s.cylinder([0, -shaft * 0.5, 0], 0.028, shaft, wood, Mat.Wood, 6);
    s.cylinder([0, -0.071, 0], 0.043, 0.051, brass, Mat.Brass, 6);
    s.rod(
      [0, -0.045, 0],
      [0, arrowPoint, 0],
      0.094,
      flame ? arc : steel,
      flame ? Mat.Crystal : Mat.Metal,
      0,
      4,
    );
    for (const d of sides) {
      s.quad(
        [0, -shaft, 0],
        [0, -shaft + 0.196, 0],
        [d * 0.081, -shaft + 0.091, 0],
        [d * 0.076, -shaft - 0.039, 0],
        wine,
        Mat.Cloth,
      );
    }
  });
}
function arbalest(s: Sculpt, m: Model) {
  ringBase(s, m, 0.744);
  supportPost(s, m, wood);
  s.bind(Aim, () => {
    windlass(s);
    s.box([0, 1.016, 0.031], [twin(m) ? 0.439 : 0.25, 0.174, 1.347], wood, Mat.Wood, 0.029);
    for (const z of [-0.478, 0.41]) {
      s.box([0, 1.013, z], [twin(m) ? 0.476 : 0.301, 0.222, 0.123], brass, Mat.Brass, 0.028);
    }
    for (const d of sides) {
      s.group(T(d * 0.267, 0.919, 0.051, (d * PI) / 2), () => drum(s, O, 0.105, 0.106, copper));
      s.rod([0, 0.956, -0.48], [d * 0.26, 0.928, 0], 0.057, wood, Mat.Wood, 0.036);
    }
    s.quad(
      [-0.093, 0.984, -0.621],
      [0.091, 0.984, -0.621],
      [0.091, 0.641, -0.665],
      [-0.093, 0.568, -0.664],
      wine,
      Mat.Banner,
    );
  });
  for (const [i, d] of sides.entries())
    s.bind(Arm + i, () => {
      const length = m.tier >= 4 ? 0.957 : 0.838;
      const p: V[] = [
        [0, 1.053, 0.513],
        [d * 0.287, 1.05, 0.482],
        [d * length * 0.672, 1.061, 0.355],
        [d * length * 0.919, 1.09, 0.176],
        bowTip(m.tier, d),
      ];
      limbTrim(s, p, d);
      for (let n = 1; n < p.length; n++)
        s.rod(p[n - 1], p[n], 0.096 - 0.007 * n, wood, Mat.Wood, 0.088 - 0.007 * n, 6);
      for (const n of [1, 3, 4]) s.box(p[n], [0.132, 0.158, 0.147], brass, Mat.Brass, 0.023);
      s.bind(bowstring + i, () => s.rod(O, [0, 1, 0], 0.014, cream, Mat.Cloth, 0.014, 4));
      if (m.tier >= 2) {
        s.rod([0, 0.963, 0.503], [d * 0.419, 0.966, 0.401], 0.045, iron, Mat.Metal);
        s.rod([d * 0.419, 0.966, 0.401], p[3], 0.043, iron, Mat.Metal);
      }
      if (m.tier >= 4) s.crystal([d * length, 1.326, -0.114], 0.053, 0.235, arc);
    });
  s.bind(Barrel, () => {
    for (const d of twin(m) ? sides : [0]) {
      s.group(T(d * 0.113, 1.167, long(m) ? 1.114 : 0.867, 0, PI / 2), () =>
        boltHead(s, O, long(m) ? 1.591 : 1.291, m.tier >= 4),
      );
    }
  });
}
function snare(s: Sculpt, m: Model) {
  jaws(s);
  s.cylinder([0, 0.081, 0], 0.642, 0.111, iron, Mat.Metal, 16);
  s.cylinder([0, 0.151, 0], 0.57, 0.083, deep, Mat.Metal, 16);
  s.rod([-0.714, 0.202, 0], [0.714, 0.202, 0], 0.074, copper, Mat.Brass, 0.074, 8);
  s.bind(Trigger, () => {
    s.cylinder([0, 0.213, 0], 0.237, 0.094, brass, Mat.Brass, 10);
    s.cylinder([0, 0.267, 0], 0.126, 0.03, wood, Mat.Wood, 7);
    if (s.detail)
      for (let j = -1; j <= 1; j++)
        s.oval([j * 0.102, 0.277, -0.127 + 0.02 * abs(j)], [0.038, 0.017, 0.044], wood, Mat.Wood, 6, 4);
  });
  for (const [i, d] of sides.entries())
    s.bind(Arm + i, () => {
      const count = twin(m) ? 10 : 7;
      for (let n = 0; n < count; n++) {
        const yaw = (n / (count - 1) - 0.5) * 2.814 + (d > 0 ? 0 : PI);
        s.group(T(0, 0, 0, yaw), () => {
          s.box([0, 0.196, 0.632], [0.296, 0.145, 0.089], m.tier >= 2 ? brass : iron, Mat.Metal);
          s.rod([0, 0.256, 0.638], [0, long(m) ? 0.755 : 0.565, 0.559], 0.131, steel, Mat.Metal, 0, 4);
          if (s.detail) bolt(s, [0, 0.212, 0.686], 0.039);
          if (m.tier >= 4) s.box([0, 0.136, 0.689], [0.183, 0.029, 0.019], arc, Mat.Light);
        });
      }
    });
}
function rain(s: Sculpt, m: Model) {
  squarePlate(s, m, 1.303, 1.161);
  channels(s, m, true);
}
function decoy(s: Sculpt, m: Model) {
  ringBase(s, m, 0.536);
  s.cylinder([0, 0.763, 0], 0.071, 1.336, wood, Mat.Wood, 8);
  s.bind(Aim, () => {
    harvest(s);
    s.rod([-0.718, 1.191, 0], [0.718, 1.191, 0], 0.062, wood, Mat.Wood);
    s.lathe(
      O,
      [
        [0.616, 0.269, 0.183],
        [0.813, 0.162, 0.116],
        [1.095, 0.272, 0.184],
        [1.314, 0.207, 0.159],
      ],
      0xae7641,
      Mat.Cloth,
      9,
    );
    s.cylinder([0, 0.811, 0], 0.19, 0.079, copper, Mat.Brass, 9);
    for (const d of sides) {
      s.rod([d * 0.195, 1.192, 0], [d * 0.557, 1.152, 0], 0.143, 0xb37c44, Mat.Cloth, 0.104, 7);
      for (let i = 0; i < 6; i++)
        s.rod(
          [d * 0.511, 1.15, 0],
          [d * (0.712 + (i % 2) * 0.076), 1.032 + 0.046 * i, 0.053 * sin(i)],
          0.039,
          straw,
          Mat.Fur,
          0.009,
          5,
        );
      if (m.tier >= 3) {
        s.rod([d * 0.539, 1.16, 0], [d * 0.64, 1.22, 0], 0.096, brass, Mat.Brass, 0.043);
        s.crystal([d * 0.697, 1.264, 0], 0.081, 0.224, twin(m) ? arc : edge);
      }
    }
    s.oval([0, 1.494, 0], [0.27, 0.271, 0.247], 0xf4c26c, Mat.Cloth, 10, 7);
    for (const d of sides)
      for (const n of sides)
        s.rod(
          [d * 0.096 - 0.043, 1.533 + n * 0.052, 0.229],
          [d * 0.096 + 0.043, 1.533 - n * 0.052, 0.229],
          0.017,
          coal,
          Mat.Cloth,
        );
    s.line(
      [
        [-0.144, 1.438, 0.211],
        [0, 1.384, 0.222],
        [0.148, 1.439, 0.207],
      ],
      0.013,
      wine,
      Mat.Cloth,
    );
    if (s.detail)
      for (let i = -2; i <= 2; i++)
        s.rod(
          [i * 0.048, 1.361 + 0.023 * abs(i), 0.222],
          [i * 0.047, 1.427 + 0.018 * abs(i), 0.229],
          0.008,
          coal,
          Mat.Cloth,
        );
    s.cylinder([0, 1.672, 0], 0.441, 0.067, straw, Mat.Wood, 14, 0.369);
    s.cylinder([0, 1.813, 0], 0.246, 0.244, straw, Mat.Wood, 12, 0.137);
    s.cylinder([0, 1.723, 0], 0.249, 0.063, wine, Mat.Cloth, 12, 0.232);
    s.cylinder([0, 1.281, 0], 0.224, 0.139, wine, Mat.Cloth, 10);
    s.tri([-0.253, 1.322, 0.207], [0.239, 1.312, 0.226], [0.15, 0.924, 0.231], scarlet, Mat.Banner);
    if (m.tier >= 4) gem(s, [0, 1.737, 0.223], 0.073, arc);
  });
}
function skull(s: Sculpt, p: V, size: number, c: number, boneColor = bone) {
  s.group(T(...p, 0, 0, 0, size), () => {
    s.oval([0, 0.021, 0], [0.234, 0.208, 0.186], boneColor, Mat.Stone, 10, 7, false);
    s.box([0, -0.099, 0.044], [0.237, 0.147, 0.194], boneColor, Mat.Stone, 0.038);
    for (const d of sides) {
      if (s.detail) s.oval([d * 0.092, 0.011, 0.147], [0.082, 0.071, 0.043], deep, Mat.Paint, 7, 5);
      s.oval([d * 0.098, 0.009, 0.184], [0.049, 0.034, 0.021], c, Mat.Light, 6, 4);
    }
    if (s.detail) {
      s.tri([-0.024, -0.095, 0.177], [0, -0.041, 0.198], [0.024, -0.095, 0.174], deep);
      for (let i = -2; i <= 2; i++)
        s.box([0.041 * i, -0.168, 0.109], [0.032, 0.101, 0.047], boneColor, Mat.Stone, 0.004);
    }
  });
}
function sabre(s: Sculpt, c: number) {
  s.rod([0, -0.131, 0], [0, 0.144, 0], 0.043, wood, Mat.Wood);
  s.rod([-0.15, 0.088, 0], [0.15, 0.088, 0], 0.036, brass, Mat.Brass);
  s.lathe(
    O,
    [
      [0.114, 0.061, 0.028],
      [0.217, 0.109, 0.047],
      [0.414, 0.078, 0.043],
      [0.721, 0.039, 0.017, 0.05],
      [0.874, 0, 0, 0.108],
    ],
    steel,
    Mat.Metal,
    4,
    false,
    true,
    c,
  );
  s.rod([0, 0.138, 0.049], [0.037, 0.645, 0.029], 0.023, c, Mat.Light, 0, 4);
  gem(s, [0, 0.111, 0.042], 0.063, c);
}
function sentinel(s: Sculpt, m: Model) {
  ringBase(s, m, 0.767);
  s.bind(Aim, () => {
    graveKnight(s);
    for (const d of sides) {
      const shift = d * 0.273;
      s.line(
        [
          [d * 0.138, 0.812, 0],
          [shift, 0.576, 0.117],
          [shift * 1.23, 0.369, d * 0.073],
        ],
        0.057,
        bone,
        Mat.Stone,
      );
      s.oval([shift * 1.23, 0.343, 0.126 + d * 0.096], [0.086, 0.072, 0.149], bone, Mat.Stone, 7, 4);
      s.oval([shift, 0.578, 0.119], [0.089, 0.093, 0.083], m.tier >= 2 ? brass : bone, Mat.Metal, 7, 4);
      if (s.detail)
        for (let i = 0; i < 4; i++) {
          const y = 1.254 - i * 0.076;
          const x = d * (0.271 - 0.027 * i);
          s.line(
            [
              [0, y + 0.031, -0.084],
              [x, y, 0.036],
              [x * 0.74, y - 0.021, 0.129],
              [0, y - 0.042, 0.141],
            ],
            0.028,
            bone,
            Mat.Stone,
            5,
          );
        }
      s.rod([0, 1.33, -0.073], [d * 0.346, 1.303, 0], 0.061, bone, Mat.Stone);
      s.oval([d * 0.328, 1.33, 0], [0.142, 0.121, 0.137], ink, Mat.Metal, 7, 5);
      s.cylinder([d * 0.329, 1.287, 0], 0.143, 0.047, brass, Mat.Brass, 8);
      if (m.tier >= 4) s.crystal([d * 0.331, 1.474, 0], 0.067, 0.203, arc);
    }
    s.rod([0, 0.712, -0.058], [0, 1.589, -0.062], 0.054, bone, Mat.Stone);
    s.cylinder([0, 0.831, 0], 0.208, 0.128, iron, Mat.Metal, 7, 0.173);
    gem(s, [0, 0.845, 0.182], 0.079, purple);
    skull(s, [0, 1.63, 0.042], 1, arc);
    if (m.tier >= 3) {
      s.cylinder([0, 1.759, 0], 0.233, 0.082, iron, Mat.Metal, 9);
      for (const d of sides)
        s.rod([d * 0.156, 1.771, 0], [d * 0.271, 1.994, 0], 0.076, brass, Mat.Brass, 0, 6);
    }
  });
  for (const [i, d] of sides.entries())
    s.bind(Arm + i, () => {
      s.line(
        [
          [d * 0.325, 1.31, 0],
          [d * 0.452, 1.076, 0.013],
          [d * 0.526, 1.036, 0.324],
        ],
        0.052,
        bone,
        Mat.Stone,
      );
      s.oval([d * 0.512, 1.038, 0.311], [0.081, 0.089, 0.073], brass, Mat.Brass, 7, 4);
      if (d > 0 || twin(m))
        s.group(T(d * 0.524, 1.04, 0.311, d * 0.192, -0.133, -d * 0.333), () => sabre(s, frost));
      else
        s.group(T(-0.487, 1.032, 0.389, -0.279), () => {
          drum(s, O, 0.412, 0.097, brass, steel, 12);
          gem(s, [0, 0, 0.077], 0.276, arc);
        });
    });
}
function lantern(s: Sculpt, m: Model) {
  ringBase(s, m, 0.58);
  const x = twin(m) ? 0 : -0.32;
  s.lathe(
    [x, 0, 0],
    [
      [0.258, 0.157],
      [0.378, 0.141],
      [0.452, 0.092],
      [1.381, 0.08],
      [1.495, 0.122],
      [1.721, 0.063],
    ],
    0x594871,
    Mat.Metal,
    8,
    false,
    true,
    iron,
  );
  for (const y of [0.468, 1.477]) s.cylinder([x, y, 0], 0.124, 0.083, brass, Mat.Brass, 8);
  const z = twin(m) ? 0.337 : 0.18;
  for (const d of twin(m) ? sides : [1]) {
    s.line(
      [
        [x, 1.456, 0],
        [x, 1.671, 0],
        [d * z * 0.44, 1.828, 0],
        [d * z, 1.828, 0],
        [d * z, 1.599, 0],
      ],
      0.057,
      brass,
      Mat.Brass,
      7,
    );
    s.bind(Arm + (d > 0 ? 1 : 0), () =>
      s.group(T(z * d, 1.149, 0, 0, 0, 0, twin(m) ? 0.754 : 1), () => {
        s.lathe(
          O,
          [
            [-0.359, 0.12],
            [-0.278, 0.22],
            [0.163, 0.28],
            [0.291, 0.159],
          ],
          0x7136a4,
          Mat.Crystal,
          8,
          false,
          true,
          purple,
        );
        for (const y of [-0.261, 0.186])
          s.cylinder([0, y, 0], y > 0 ? 0.307 : 0.248, 0.064, brass, Mat.Brass, 8);
        s.cylinder([0, 0.301, 0], 0.306, 0.174, iron, Mat.Metal, 8, 0.112);
        s.crystal([0, -0.36, 0], 0.098, 0.246, purple);
        const hook = (1.599 - 1.149) / (twin(m) ? 0.754 : 1);
        s.rod([0, 0.353, 0], [0, hook, 0], 0.033, brass, Mat.Brass, 0.031, 6);
        if (s.detail) s.group(T(0, hook, 0, 0, PI / 2), () => s.hoop(O, 0.053, 0.014, edge, Mat.Brass, 8, 4));
        soulGlass(s);
        skull(s, [0, -0.026, 0.256], 0.629, 0xffbbff, 0xd18aff);
        for (const d of sides)
          s.rod([d * 0.201, -0.25, 0.134], [d * 0.224, 0.208, 0.176], 0.024, brass, Mat.Brass);
        if (long(m))
          for (const d of sides)
            s.rod([d * 0.191, 0.231, 0], [d * 0.352, 0.498, 0], 0.069, brass, Mat.Brass, 0, 6);
      }),
    );
  }
}
function gate(s: Sculpt, m: Model) {
  gateWings(s);
  s.box([0, 0.11, 0], [1.779, 0.206, 0.774], basalt, Mat.Stone, 0.048);
  for (const d of sides) {
    const x = d * 0.674;
    s.box([x, 0.766, 0], [0.247, 1.316, 0.381], iron, Mat.Stone, 0.049);
    for (const y of [0.301, 0.839, 1.308]) s.box([x, y, 0], [0.327, 0.13, 0.48], ash, Mat.Stone, 0.036);
    s.crystal([x, 1.551, 0], 0.142, 0.427, purple);
    s.rod([x, 1.31, 0], [d * 0.304, 1.738, 0], 0.144, basalt, Mat.Stone, 0.157);
    s.rod([d * 0.346, 1.709, 0], [0, 1.791, 0], 0.164, ash, Mat.Stone, 0.144);
    if (m.tier >= 2) {
      s.box([x, 0.783, 0.234], [0.136, 1.114, 0.074], brass, Mat.Brass, 0.027);
      gem(s, [x, 0.832, 0.283], 0.163, purple);
    }
    if (m.tier >= 4) s.rod([x, 1.247, 0], [d * 0.918, 1.741, 0], 0.071, brass, Mat.Brass, 0, 5);
  }
  skull(s, [0, 1.716, 0.081], 1.076, purple);
  s.bind(Trigger, () => {
    const n = twin(m) ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const x = (i * 0.859) / (n - 1) - 0.429;
      const y = 1.213 - 0.236 * abs(x);
      s.rod([x, 0.203, 0], [x, y, 0], 0.032, steel, Mat.Metal);
      s.rod([x, y, 0], [x, y + (long(m) ? 0.345 : 0.186), 0], 0.078, edge, Mat.Metal, 0, 4);
    }
    for (const y of [0.427, 0.971]) s.rod([-0.491, y, 0], [0.491, y, 0], 0.043, brass, Mat.Brass);
  });
  s.bind(Orb, () => s.crystal([0, 0.896, 0.093], 0.123, 0.443, purple, Mat.Light));
}
function blades(s: Sculpt, m: Model) {
  reliquary(s, false);
  ringBase(s, m, 0.581);
  s.bind(Orb, () => s.crystal([0, 0.648, 0], 0.183, 0.693, purple));
  const n = twin(m) ? 6 : long(m) ? 4 : 3;
  for (let j = 0; j < n; j++)
    s.bind(Drone + j, () =>
      s.group(T(0, 0.761, 0, (TAU * j) / n), () => {
        s.group(T(0, (j % 2) * 0.289, 0.48, PI / 2, -1.099, 0.107, 1.066), () => sabre(s, cyan));
        if (m.tier >= 4) s.crystal([0, 0.557, 0.501], 0.065, 0.194, purple);
      }),
    );
}
function vent(s: Sculpt, m: Model) {
  conduit(s);
  squarePlate(s, m, 1.238, 1.113);
  s.box([0, 0.216, 0], [1.071, 0.024, 0.888], 0x36702a, Mat.Light);
  for (let i = -3; i <= 3; i++)
    s.bind(i + 4, () =>
      s.box([i * 0.147, 0.273, 0], [0.122, 0.064, 0.873], i % 2 ? steel : brass, Mat.Metal, 0.012),
    );
  if (m.tier >= 3) {
    for (const d of sides) {
      s.cylinder([d * 0.482, 0.389, 0], 0.097, twin(m) ? 0.417 : 0.308, iron, Mat.Metal, 7);
      s.cylinder([d * 0.482, twin(m) ? 0.569 : 0.511, 0], 0.124, 0.063, brass, Mat.Brass, 7);
      s.cylinder([d * 0.482, twin(m) ? 0.604 : 0.546, 0], 0.076, 0.013, acid, Mat.Light, 7);
    }
  }
  s.bind(Drone, () => {
    for (let n = 0; n < 3; n++)
      s.oval(
        [n * 0.213 - 0.187, 0.447 + (n % 2) * 0.173, n * 0.149 - 0.109],
        [0.094, 0.139, 0.106],
        acid,
        Mat.Crystal,
        7,
        4,
      );
  });
}
function cauldron(s: Sculpt, m: Model) {
  alembic(s);
  const n = 12;
  radial(s, n, (i) => {
    s.box([0, 0.234, 0.623], [0.336, 0.435, 0.169], i % 3 ? basalt : ash, Mat.Stone, 0.024);
    if (i % 3 === 0) {
      s.box([0, 0.447, 0.626], [0.259, 0.071, 0.214], brass, Mat.Brass, 0.013);
      bolt(s, [0, 0.273, 0.721], 0.047);
      if (m.tier >= 2) s.box([0, 0.254, 0.721], [0.141, 0.387, 0.063], brass, Mat.Brass, 0.019);
      if (m.tier >= 4) gem(s, [0, 0.237, 0.774], 0.088, acid);
    }
  });
  s.bind(Trigger, () => {
    s.cylinder([0, 0.281, 0], 0.573, 0.221, acid, Mat.Crystal, 14);
    s.cylinder([0, 0.393, 0], 0.556, 0.029, 0x71dd19, Mat.Light, 14);
  });
  for (const d of twin(m) ? sides : [1]) {
    const x = 0.097 * d;
    s.line(
      [
        [x, 0.397, 0.378],
        [x, 0.482, 0.641],
        [x, 0.447, 0.716],
        [x, long(m) ? 0.071 : 0.227, 0.768],
      ],
      0.066,
      acid,
      Mat.Crystal,
    );
  }
  s.bind(Orb, () =>
    radial(s, m.tier >= 3 ? 7 : 4, (n) => {
      const r = 0.068 + 0.024 * (n % 2);
      s.oval([0, 0.41 + (n % 3) * 0.131, 0.176 + (n % 2) * 0.165], [r, r, r], acid, Mat.Crystal, 7, 4);
    }),
  );
}
function mine(s: Sculpt, m: Model) {
  strikers(s);
  ringBase(s, m, 0.578);
  s.lathe(
    O,
    [
      [0.218, 0.61],
      [0.367, 0.581],
      [0.527, 0.411],
    ],
    wine,
    Mat.Metal,
    10,
    false,
    true,
    scarlet,
  );
  s.bind(Rotary, () => {
    radial(s, twin(m) ? 10 : 6, () => {
      s.group(T(0, 0.413, 0.493, 0, 0.619), () => {
        s.box(O, [0.103, 0.089, 0.403], iron, Mat.Metal, 0.012);
        s.rod([0, 0, 0.086], [0, 0, long(m) ? 0.411 : 0.26], 0.088, brass, Mat.Brass, 0, 5);
      });
    });
  });
  s.bind(Trigger, () => {
    s.cylinder([0, 0.533, 0], 0.284, 0.072, ink, Mat.Metal, 10);
    s.cylinder([0, 0.583, 0], 0.22, 0.052, brass, Mat.Brass);
    s.oval([0, 0.615, 0], [0.189, 0.109, 0.189], scarlet, Mat.Light, 9, 4);
  });
}
const catalog = [
  battlement,
  spikes,
  cannon,
  flag,
  glacier,
  spire,
  prism,
  singularity,
  turret,
  nest,
  turret,
  repair,
  arbalest,
  snare,
  rain,
  decoy,
  sentinel,
  lantern,
  gate,
  blades,
  vent,
  turret,
  cauldron,
  mine,
];
const sockets = [
  0.34, 0.14, 0.41, 0.337, 0.317, 0.348, 0.299, 0.293, 0.311, 0.313, 0.349, 0.315, 0.342, 0.123, 0.14, 0.292,
  0.317, 0.217, 0.227, 0.311, 0.14, 0.308, 0.21, 0.227,
];
const glowHeights = [
  0.807, 0.28, 0.91, 1.279, 0.73, 1.52, 1.04, 1.007, 1.21, 0.724, 0.792, 0.871, 1.073, 0.32, 0.563, 1.43,
  1.272, 1.13, 0.97, 0.844, 0.472, 0.971, 0.497, 0.58,
];
const colors = [
  arc,
  arc,
  ember,
  edge,
  frost,
  purple,
  cyan,
  purple,
  cyan,
  cyan,
  ember,
  aura,
  arc,
  edge,
  arc,
  edge,
  arc,
  purple,
  purple,
  cyan,
  acid,
  ember,
  acid,
  scarlet,
];
const upgrades = [0xffad43, 0x6dfadd, 0xc281ff, 0xfd653c];
function turretBody(s: Sculpt, m: Model) {
  catalog[m.id](s, m);
  if (m.tier === 1) return;
  const spec = defenses[m.id],
    r = spec.radius;
  const y = sockets[m.id];
  if (!s.detail) {
    if (m.tier >= 2)
      for (const d of sides) s.box([d * r * 0.739, y, 0], [0.166, 0.177, 0.333], brass, Mat.Brass);
    return;
  }
  // Chassis brackets mark reinforcement. The second blade of a fork is always
  // visible for multishot and extend, even when the weapon is hidden by smoke.
  for (const d of sides) {
    s.group(T(d * r * 0.75, y, 0, (d * PI) / 2), () => {
      s.box(O, [0.372, 0.144, 0.146], iron, Mat.Metal, 0.021);
      for (const z of sides) s.box([z * 0.131, 0, 0.074], [0.072, 0.174, 0.059], brass, Mat.Brass, 0.01);
      if (m.tier >= 3) {
        for (const j of twin(m) ? sides : [0]) {
          const tip = flat.has(m.id) ? 0.147 : 0.31;
          s.rod(
            [j * 0.061, 0.031, 0.011],
            [j * 0.141, j ? tip : tip * 1.41, 0.157],
            0.058,
            j ? steel : edge,
            Mat.Metal,
            0,
            4,
          );
        }
      }
      if (m.tier >= 4) gem(s, [0, 0, 0.091], 0.064, arc);
    });
  }
  if (m.tier >= 4 && s.detail) s.ring([0, 0.058, 0], r * 0.978, 0.024, arc, Mat.Light, 28);
  if (m.tier === 5) {
    for (const d of sides)
      s.rod(
        [d * 0.338, 0.163, -r * 0.441],
        [d * 0.604, y + 0.134, -r * 0.53],
        0.093,
        brass,
        Mat.Brass,
        0.046,
        6,
      );
  }
}
/** Tall models hide a seal at the usual height above their glow. */
const sealHeights: Readonly<Partial<Record<number, number>>> = {
  [DefenseId.IronWall]: 2.3,
  [DefenseId.RallyStandard]: 2.85,
  [DefenseId.DroneNest]: 1.95,
  [DefenseId.Decoy]: 2.4,
  [DefenseId.FrostAura]: 2.3,
  [DefenseId.GraveGate]: 2.6,
};
const uniqueLight = 0xff7ad1;
const sealColors = [0xff9a4d, 0x6fd3ff, uniqueLight];
/** A turning seal over a twisted defense: amber for its first twist, blue for its second and a crowned
 * rose one for a named core. */
function twistSeal(s: Sculpt, variant: number) {
  s.ring(O, 0.2, 0.026, brass, Mat.Brass, s.detail ? 20 : 8);
  s.crystal([0, -0.12, 0], 0.085, 0.24, sealColors[variant], Mat.Light, 4);
  if (!s.detail) return;
  radial(s, 4, () => {
    s.rod([0, 0, 0.2], [0, 0, 0.31], 0.032, edge, Mat.Brass, 0, 4);
  });
  if (variant < 2) return;
  s.ring([0, 0.13, 0], 0.13, 0.018, 0xffe3f5, Mat.Light, 20);
  radial(s, 6, () => {
    s.crystal([0, 0.02, 0.27], 0.036, 0.2, sealColors[variant], Mat.Light, 4);
  });
}
/** Light of each core grade, from Spark to Nova. */
const coreLights = [0xffc98a, 0xff9a4d, 0xff5a5f, 0xc06bff, 0x7df0ff];
/** Show what powers a defense: the seal of an equipped core, or the growing light of a working one. */
function drawPower(stage: Stage, lens: Director, tower: Tower, base: M, e: Environment, detail: number) {
  if (tower.twist === undefined) return;
  const time = e.still ? 0 : e.time;
  const unique = isUnique(tower.twist);
  const variant = unique ? 2 : tower.twist % 2;
  const down = tower.surface === 'ceiling' ? -1 : 1;
  const height = down * (sealHeights[tower.kind] ?? glowHeights[tower.kind] + 0.62);
  const working = tower.core !== undefined;
  const grade = working ? coreGrade(tower.core!) : 0;
  const size = working ? 1.5 + grade * 0.28 : tower.perfect || unique ? 1.9 : 1.35;
  stage.draw(
    'tower/twist/' + variant,
    (s) => twistSeal(s, variant),
    multiply(base, T(0, height, 0, time * (working ? 0.7 + grade * 0.35 : 0.7), 0, 0, size)),
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  if (!working && !tower.perfect && !unique) return;
  const color = working ? coreLights[grade - 1] : unique ? uniqueLight : 0x7df0ff;
  const p = at(base, [0, height, 0]);
  const foot = at(base, [0, 0.05, 0]);
  const reach = defenses[tower.kind].radius * 1.25;
  if (working) {
    const beat = 0.5 + 0.5 * sin(time * (1.6 + grade * 0.7));
    halo(stage, lens, p, 0.9 + grade * 0.3 + 0.15 * beat, color, 0.42 + 0.07 * grade);
    // The burning stone itself, and from Flame on a shaft of light that grows with it.
    stage.draw(
      'tower/core',
      (s) => s.crystal([0, -0.24, 0], 0.15, 0.48, 0xffffff, Mat.Light, 6),
      multiply(base, T(0, height, 0, -time * 1.4, 0, 0, 0.75 + grade * 0.16)),
      color,
    );
    if (grade >= 3 && down > 0)
      line(stage, p, [p[0], p[1] + grade, p[2]], 0.02 + grade * 0.016, color, 0.35 + 0.1 * beat);
    band(stage, foot, reach + 0.1 * beat, color, 0.6 + 0.08 * grade, true, grade >= 3);
    if (grade >= 4) band(stage, foot, reach * 1.18, color, 0.55, false);
  } else {
    // A perfect core wears a second, tilted ring and a pale crown.
    stage.draw(
      'tower/perfect',
      (s) => {
        s.ring(O, 0.5, 0.03, 0xf4fbff, Mat.Brass, 28);
        radial(s, 6, () => s.crystal([0, -0.07, 0.5], 0.045, 0.16, 0xbdf6ff, Mat.Light, 4));
      },
      multiply(base, T(0, height, 0, -time * 0.9, 0.42, 0)),
    );
    halo(stage, lens, p, 0.95, color, 0.34);
    band(stage, foot, reach, color, 0.6, true, true);
  }
  if (e.low || !detail) return;
  const count = working ? grade + 1 : 4;
  for (let i = 0; i < count; i++) {
    const k = (time * 0.35 + i / count) % 1;
    const a = (TAU * i) / count + time * 0.8;
    const r = reach * (1 - k * 0.8);
    mote(stage, at(base, [sin(a) * r, height * k, cos(a) * r]), 0.05, color, 1 - k * 0.6, 1.5);
  }
}
/** The pair of evolution tokens mounted on a tier five defense. */
function drawEvolution(
  stage: Stage,
  { kind, tier, evolution: evo }: Tower,
  root: M,
  hue: number,
  visible: number,
  layer: Layer,
  detail: number,
) {
  if (tier !== 5 || evo < 0) return;
  const { radius } = defenses[kind];
  for (const d of sides) {
    const offset = T(
      d * radius * 0.824,
      sockets[kind],
      0,
      (d * PI) / 2,
      0,
      -0.287 * d,
      flat.has(kind) ? 0.623 : 0.87,
    );
    stage.draw(
      'tower/evo/' + evo,
      (s) => evolution(s, evo),
      multiply(root, offset),
      hue,
      visible,
      layer,
      undefined,
      detail,
    );
  }
}
function evolution(s: Sculpt, id: number) {
  const color = upgrades[id];
  if (!s.detail) {
    s.crystal(
      [0, 0.241, 0],
      id === DefenseId.SpikeTrench ? 0.146 : 0.105,
      id === DefenseId.RallyStandard ? 0.534 : 0.36,
      color,
      Mat.Light,
      4,
    );
    return;
  }
  s.cylinder([0, 0.037, 0], 0.084, 0.082, iron, Mat.Metal, 8);
  if (id === DefenseId.IronWall) {
    s.cylinder([0, 0.152, 0], 0.114, 0.127, brass, Mat.Brass, 8, 0.162);
    radial(s, 5, () => {
      s.rod([0, 0.193, 0.109], [0, 0.409, 0.172], 0.066, edge, Mat.Brass, 0, 4);
    });
    s.crystal([0, 0.34, 0], 0.088, 0.173, color, Mat.Light);
  } else if (id === DefenseId.SpikeTrench) {
    for (let j = -1; j <= 1; j++) {
      s.group(T(0, 0.098, 0, 0, 0.566 * j, 0), () => {
        s.cylinder([0, 0.105, 0], 0.047, 0.25, brass, Mat.Brass, 6);
        s.crystal([0, 0.281, 0], 0.061, 0.144, color, Mat.Light, 4);
      });
    }
  } else if (id === DefenseId.SiegeCannon) {
    for (const d of sides) s.rod([0, 0, 0], [d * 0.112, 0.408, 0], 0.052, steel, Mat.Metal, 0.017, 5);
    s.crystal([0, 0.38, 0], 0.094, 0.409, color, Mat.Light);
  } else {
    s.lathe(
      O,
      [
        [0.064, 0.119],
        [0.26, 0.152],
        [0.368, 0.113],
        [0.588, 0.007],
      ],
      iron,
      Mat.Metal,
      5,
      false,
      true,
      edge,
    );
    for (let i = 0; i < 3; i++)
      s.cylinder([0, 0.126 + i * 0.069, 0], 0.128 + i * 0.008, 0.028, color, Mat.Light, 6);
  }
}
// At maximum extension a long bolt reaches 1.872 units below its mount.
const rackHeight = 1.94;
function hangingStand(s: Sculpt) {
  for (const d of sides) {
    s.box([d * 0.742, rackHeight / 2, 0], [0.083, rackHeight + 0.12, 0.142], wood, Mat.Wood, 0.017);
    for (const y of [0.123, rackHeight - 0.12])
      s.box([d * 0.741, y, 0], [0.153, 0.143, 0.172], brass, Mat.Brass, 0.022);
    s.box([d * 0.74, 0.068, 0], [0.233, 0.131, 0.483], iron, Mat.Metal, 0.029);
  }
  s.box([0, rackHeight + 0.06, 0], [1.618, 0.122, 0.412], wood, Mat.Wood, 0.014);
}
function bracket(s: Sculpt) {
  s.group(T(0, 0, 0, 0, PI / 2), () => {
    s.cylinder([0, 0.061, 0], 0.516, 0.121, iron, Mat.Metal, 8);
    s.cylinder([0, 0.126, 0], 0.374, 0.059, brass, Mat.Brass, 8);
  });
  for (const d of sides)
    s.rod([d * 0.257, -0.343, 0.02], [d * 0.291, -0.593, 0.769], 0.077, steel, Mat.Metal, 0.037, 6);
  s.box([0, -0.619, 0.477], [0.712, 0.084, 0.886], iron, Mat.Metal, 0.011);
}
/** Current world-space sockets for direct, confirmed tower attacks. Composed
 * with the same mount, scale and recoil poses as the mesh, even at low LOD. */
export interface TowerSockets {
  kind: number;
  exits: V[];
  next: number;
  owner: string;
}
function shotSockets(tower: Tower, joints: (M | undefined)[], root: M): TowerSockets | undefined {
  const { kind: id, tier, branch, owner } = tower;
  const model = { id, tier, branch };
  const muzzle = joints[Barrel] ?? root;
  const barrels = twin(model) ? sides : [0];
  let exits: V[];
  if (barrelWeapons.includes(id)) exits = barrels.map((side) => at(muzzle, borePoint(model, side)));
  else if (id === DefenseId.PrismBeam)
    exits = barrels.map((side) => at(muzzle, [side * 0.159, 1.037, long(model) ? 0.564 : 0.485]));
  else if (id === DefenseId.Ballista)
    exits = barrels.map((side) => at(muzzle, [side * 0.113, 1.167, long(model) ? 1.114 : 0.867]));
  else if (id === DefenseId.CeilingVolley) {
    exits = [];
    // Match the server's maximum of six arrows to the actual launcher rows.
    for (const j of [1, 0, 2])
      for (const i of [0, twin(model) ? 3 : 2]) {
        const head = arrowSeat(model, i, j);
        head[1] += arrowPoint;
        exits.push(at(joints[rows[j]] ?? root, head));
      }
  } else if (id === DefenseId.SoulLantern) {
    const pair = twin(model);
    exits = (pair ? sides : [1]).map((d) =>
      at(joints[Arm + (d > 0 ? 1 : 0)] ?? root, [pair ? d * 0.337 : 0.18, 1.149, 0.256 * (pair ? 0.754 : 1)]),
    );
  } else if (id === DefenseId.LightningSpire) exits = [at(joints[Orb] ?? root, [0, 1.49, 0])];
  else if (id === DefenseId.DroneNest)
    exits = Array.from({ length: twin(model) ? 4 : tier >= 3 ? 3 : 2 }, (_, i) =>
      at(joints[Drone + i] ?? root, [0, 0, 0.19]),
    );
  else return;
  return { kind: id, exits, next: 0, owner };
}
