import { DefenseId } from '../../../../packages/content/ids';
import { Mat, O, PI, T, TAU, sides, tint, type Sculpt } from '../core/sculpt';
import { arc, brass, edge, ember, ink, iron, steel, wood } from '../actors/weapons';
import type { Chassis } from '../defenses/turret-forge';

const copper = 0xad6039,
  dark = 0x14182b,
  chalk = 0xe6ca96,
  jade = 0x1d7061,
  rune = 0xb15bff;
function feet(s: Sculpt, n: number, fn: (index: number) => void, start = PI / 4) {
  for (let i = 0; i < n; i++) s.group(T(0, 0, 0, start + (i * TAU) / n), () => fn(i));
}

/** The outboard legs take the load. The rotating socket above is a separate
 * part so a barrel can track its target without turning the feet. */
function carriage(s: Sculpt, m: Chassis, r: number) {
  const heat = m.id === DefenseId.FlameJet || m.id === DefenseId.VolatileMine;
  const glow = heat
    ? ember
    : m.id === DefenseId.RepairStation
      ? 0x4eff99
      : m.id === DefenseId.Mortar
        ? 0xffab42
        : arc;
  const enamel = heat
    ? 0x8e2533
    : m.id === DefenseId.RepairStation
      ? jade
      : m.id === DefenseId.Mortar
        ? 0x48516a
        : 0x22536a;
  const lip = m.tier >= 2 ? brass : copper;
  s.lathe(
    O,
    [
      [0.023, 0.712 * r],
      [0.079, 0.807 * r],
      [0.187, 0.789 * r],
      [0.251, 0.663 * r],
      [0.353, 0.618 * r],
    ],
    dark,
    Mat.Metal,
    12,
    false,
    true,
    enamel,
  );
  s.cylinder([0, 0.253, 0], 0.73 * r, 0.051, lip, Mat.Brass, 12);
  s.cylinder([0, 0.174, 0], r * 0.806, m.tier >= 4 ? 0.075 : 0.037, glow, Mat.Light, 12);
  if (s.detail) {
    s.cylinder([0, 0.309, 0], 0.676 * r, 0.048, dark, Mat.Metal, 12);
    s.cylinder([0, 0.356, 0], 0.624 * r, 0.031, brass, Mat.Brass, 12);
    feet(s, 12, (i) => {
      if (i % 3 === 0) return;
      s.box([0, 0.163, r * 0.786], [0.035, 0.13, 0.048], iron, Mat.Metal);
    });
  }
  feet(s, 4, () => {
    // Offset rings form a cast foot that flares away from the hull.
    s.lathe(
      [0, 0, 0.798 * r],
      [
        [0.007, 0.179, 0.231],
        [0.089, 0.179, 0.217],
        [0.284, 0.128, 0.148, 0, -0.093],
        [0.346, 0.089, 0.133, 0, -0.163],
      ],
      ink,
      Mat.Metal,
      6,
      false,
      true,
      steel,
    );
    s.box([0, 0.072, r * 0.929], [0.229, 0.083, 0.167], lip, Mat.Brass, 0.014);
    if (!s.detail) return;
    s.rod([0, 0.128, 0.959 * r], [0, 0.363, 0.579 * r], 0.073, enamel, Mat.Metal, 0.089, 6);
    s.rod([0, 0.141, 0.976 * r], [0, 0.238, 0.858 * r], 0.049, steel, Mat.Metal, 0.041, 6);
    s.cylinder([0, 0.119, 0.973 * r], 0.044, 0.02, dark, Mat.Metal, 6);
    if (m.tier >= 2) {
      s.box([0, 0.282, 0.782 * r], [0.211, 0.064, 0.148], lip, Mat.Brass, 0.016);
      if (m.tier >= 4) s.box([0, 0.318, 0.807 * r], [0.093, 0.011, 0.078], glow, Mat.Light);
    }
  });
}

function dais(s: Sculpt, m: Chassis, r: number) {
  const ice = m.id === DefenseId.FrostAura;
  const metal = ice ? 0xafdcff : brass;
  const stone = ice ? 0x385d8e : m.id === DefenseId.PrismBeam ? 0x374177 : 0x493568;
  const glow = ice ? 0x76ecff : m.id === DefenseId.PrismBeam ? 0xff957c : rune;
  s.lathe(
    O,
    [
      [0.007, r * 0.874],
      [0.083, r],
      [0.149, r * 0.863],
      [0.248, r * 0.757],
      [0.317, r * 0.836],
    ],
    tint(stone, 0.59),
    Mat.Stone,
    8,
    false,
    true,
    stone,
  );
  s.cylinder([0, 0.331, 0], r * 0.843, 0.046, metal, Mat.Brass, 8, r * 0.774);
  s.cylinder([0, 0.186, 0], r * 0.859, 0.039, glow, Mat.Light, 8);
  feet(
    s,
    4,
    () => {
      s.lathe(
        [0, 0, r * 0.764],
        [
          [0.016, 0.134, 0.167],
          [0.169, 0.145, 0.143],
          [0.379, 0.071, 0.113, 0, 0.048],
          [0.414, 0.053, 0.077, 0, 0.061],
        ],
        stone,
        Mat.Stone,
        5,
        false,
        true,
        metal,
      );
      if (!s.detail) return;
      s.group(T(0, 0.202, r * 0.774 + 0.14, 0, 0.083, PI / 4), () => {
        s.box(O, [0.128, 0.128, 0.021], metal, Mat.Brass, 0.009);
        s.box([0, 0, 0.017], [0.078, 0.078, 0.018], glow, Mat.Light);
      });
      if (m.tier >= 2) {
        s.cylinder([0, 0.379, 0.764 * r + 0.054], 0.089, 0.056, metal, Mat.Brass, 6);
        if (m.tier >= 4) s.crystal([0, 0.451, 0.764 * r + 0.056], 0.064, 0.213, glow);
      }
    },
    PI / 4,
  );
  if (s.detail) {
    s.cylinder([0, 0.088, 0], 1.006 * r, 0.027, metal, Mat.Brass, 8);
    s.ring([0, 0.358, 0], 0.7 * r, 0.024, glow, Mat.Light, 24);
    feet(
      s,
      4,
      () => {
        for (const d of sides)
          s.rod([0, 0.099, r * 0.995], [d * 0.173, 0.299, r * 0.742], 0.02, metal, Mat.Brass, 0.011, 4);
      },
      0,
    );
  }
}

/** Woodwork, end grain and wraps for the banner, ballista and field dummy. */
function trestle(s: Sculpt, m: Chassis, r: number) {
  const paint = m.id === DefenseId.RallyStandard ? 0x9b2b36 : jade;
  s.cylinder([0, 0.117, 0], 0.692 * r, 0.213, ink, Mat.Metal, 8);
  s.cylinder([0, 0.26, 0], 0.723 * r, 0.166, wood, Mat.Wood, 8, r * 0.589);
  s.cylinder([0, 0.34, 0], 0.628 * r, 0.041, brass, Mat.Brass, 8);
  feet(s, 4, () => {
    s.group(T(0, 0.147, r * 0.629, 0, 0.229), () => {
      s.box(O, [0.248, 0.186, 0.629 * r], wood, Mat.Wood, 0.029);
      s.box([0, 0.014, r * 0.213], [0.264, 0.202, 0.084], m.tier >= 2 ? brass : iron, Mat.Metal, 0.012);
      if (!s.detail) return;
      s.box([0, 0.012, r * 0.326], [0.178, 0.128, 0.013], 0xb87642, Mat.Wood);
      s.cylinder([0, 0.124, r * 0.21], 0.039, 0.021, edge, Mat.Brass, 6);
    });
    s.rod([0, 0.13, r * 0.789], [0, 0.368, r * 0.372], 0.061, paint, Mat.Metal, 0.092, 5);
    if (!s.detail) return;
    for (const z of [0.075, 0.117])
      s.box([0, 0.253, r * 0.468 + z], [0.253, 0.031, 0.028], chalk, Mat.Banner);
    if (m.tier >= 4) s.rod([0, 0.211, r * 0.861], [0, 0.524, r * 0.702], 0.059, brass, Mat.Brass, 0.007, 4);
  });
  if (s.detail) {
    s.cylinder([0, 0.25, 0], 0.717 * r, 0.055, paint, Mat.Metal, 8);
    s.cylinder([0, 0.108, 0], 0.719 * r, 0.042, copper, Mat.Brass, 8);
  }
}

function ossuary(s: Sculpt, m: Chassis, r: number) {
  const stone = 0x534663;
  s.lathe(
    O,
    [
      [0.006, r * 0.851],
      [0.067, r * 0.93],
      [0.125, r * 0.818],
      [0.274, r * 0.7],
      [0.334, r * 0.826],
    ],
    dark,
    Mat.Stone,
    10,
    false,
    true,
    stone,
  );
  s.cylinder([0, 0.342, 0], r * 0.803, 0.039, 0x92778d, Mat.Stone, 10, r * 0.719);
  s.cylinder([0, 0.159, 0], r * 0.812, 0.061, rune, Mat.Light, 10);
  feet(
    s,
    6,
    () => {
      s.rod([0, 0.047, r * 0.788], [0, 0.227, 0.871 * r], 0.073, 0xa78579, Mat.Stone, 0.069, 5);
      s.rod(
        [0, 0.227, 0.871 * r],
        [0, m.tier >= 2 ? 0.477 : 0.363, 0.71 * r],
        0.079,
        chalk,
        Mat.Stone,
        0.024,
        5,
      );
      if (!s.detail) return;
      s.cylinder([0, 0.218, r * 0.884], 0.086, 0.047, copper, Mat.Brass, 6);
      if (m.tier >= 4) s.crystal([0, 0.251, r * 0.938], 0.041, 0.121, arc);
    },
    PI / 6,
  );
  if (s.detail)
    feet(
      s,
      6,
      () => {
        s.box([0, 0.156, r * 0.809], [0.117, 0.18, 0.061], ink, Mat.Metal, 0.013);
        s.box([0, 0.168, r * 0.857], [0.028, 0.105, 0.017], arc, Mat.Light);
      },
      0,
    );
}

export function ringBase(s: Sculpt, m: Chassis, r: number) {
  if (m.id >= DefenseId.PoisonVent || (m.id >= DefenseId.BoltTurret && m.id <= DefenseId.RepairStation))
    carriage(s, m, r);
  else if (m.id >= DefenseId.BoneGuard) ossuary(s, m, r);
  else if (m.id >= DefenseId.FrostAura && m.id <= DefenseId.GravityWell) dais(s, m, r);
  else trestle(s, m, r);
}
