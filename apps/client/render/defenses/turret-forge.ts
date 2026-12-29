import { DefenseId } from '../../../../packages/content/ids';
import { Mat, O, PI, T, TAU, sides, tint, type Sculpt, type V } from '../core/sculpt';
import { arc, brass, edge, ember, ink, iron, steel } from '../actors/weapons';

/** The barrel is authored along local +Y. Rotation and recoil belong to its
 * joint. The lip is the socket for both the flash and the outgoing bolt. */
export type Chassis = { id: number; tier: number; branch: number };
const black = 0x141526,
  bronze = 0xaf6134,
  blued = 0x224960,
  red = 0x9e2635;

export function gunSettings(m: Chassis) {
  const cannon = m.id === DefenseId.SiegeCannon,
    bolt = m.id === DefenseId.BoltTurret,
    mortar = m.id === DefenseId.Mortar;
  const split = m.tier >= 3 && m.branch === 1;
  const long = m.tier >= 3 && m.branch === 0;
  const height = cannon ? 0.889 : mortar ? 0.622 : bolt ? 1.013 : 0.948;
  const angle = cannon ? 0.154 : mortar ? 1.047 : 0.013;
  const radius = (cannon ? 0.259 : mortar ? 0.31 : bolt ? 0.117 : 0.181) * (split ? 0.734 : 1);
  const length = (cannon ? 1.148 : mortar ? 0.948 : bolt ? 0.968 : 0.82) + (long ? 0.254 : 0);
  const spacing = split ? radius * 1.36 : 0;
  return { height, angle, radius, length, spacing };
}

export function borePoint(m: Chassis, side: number): V {
  const { height, angle, length, spacing } = gunSettings(m);
  return [spacing * side, height + Math.sin(angle) * length, -0.134 + Math.cos(angle) * length];
}

function bore(s: Sculpt, m: Chassis) {
  const { radius: r, length: l, spacing } = gunSettings(m);
  const bolt = m.id === DefenseId.BoltTurret,
    flame = m.id === DefenseId.FlameJet,
    mortar = m.id === DefenseId.Mortar;
  const tone = bolt ? 0x5cd9ff : flame ? 0xff963a : ember;
  const body = bolt ? blued : flame ? red : iron;
  const n = bolt || flame ? 10 : 14;
  const lip = flame ? 1.303 : r > 0.22 ? 1.092 : 1.168;
  const mouth = bolt ? 0.584 : flame ? 0.858 : 0.711;
  const recessed = l - Math.min(0.21, r * 0.79);
  if (!s.detail) {
    s.lathe(
      O,
      [
        [-0.33, r * 0.75],
        [-0.16, r * 1.25],
        [0.16, r * 1.16],
        [l - 0.1, r * 0.817],
      ],
      body,
      Mat.Metal,
      8,
    );
    s.cylinder([0, l - 0.067, 0], r * lip, 0.13, brass, Mat.Brass, 8);
    s.cylinder([0, l, 0], r * mouth, 0.013, black, Mat.Metal, 8);
    s.cylinder([0, l + 0.009, 0], r * 0.4, 0.011, tone, Mat.Light, 6);
    return;
  }
  // The barrel ends behind the bore. An annular bevel and an inward-facing
  // wall leave a real opening when viewed from above or off-axis.
  s.lathe(
    O,
    [
      [-0.338, r * 0.54],
      [-0.25, 1.08 * r],
      [-0.18, 1.21 * r],
      [0.069, r * 1.21],
      [0.145, r * 1.056],
      [l * 0.5, 0.92 * r],
      [recessed - 0.007, 0.746 * r],
    ],
    ink,
    Mat.Metal,
    n,
    true,
    true,
    body,
  );
  const neck = l - Math.max(0.158, r * 0.867);
  s.lathe(
    O,
    [
      [recessed - 0.018, r * 0.82],
      [neck, r * 0.89],
      [l - 0.064, r * lip],
      [l - 0.028, r * lip],
      [l, r * (lip - 0.104)],
      [l, r * mouth],
    ],
    bronze,
    Mat.Brass,
    n,
    false,
    false,
    edge,
  );
  s.lathe(
    O,
    [
      [l, r * mouth],
      [l - 0.029, r * (mouth - 0.079)],
      [recessed, r * mouth * 0.843],
    ],
    ink,
    Mat.Metal,
    n,
    false,
    false,
    black,
  );
  s.cylinder([0, recessed - 0.004, 0], r * mouth * 0.87, 0.011, black, Mat.Metal, n);
  s.ring([0, recessed + 0.006, 0], r * mouth * 0.729, r * 0.12, tone, Mat.Light, n);
  if (bolt || flame) s.crystal([0, recessed + 0.018, 0], r * 0.319, r * 0.93, tone, Mat.Light, 6);
  s.cylinder([0, 0.057, 0], r * 1.264, 0.086, brass, Mat.Brass, n);
  s.cylinder([0, -0.17, 0], r * 1.232, 0.057, bronze, Mat.Brass, n);
  s.cylinder([0, neck - 0.018, 0], r * 1.004, 0.046, steel, Mat.Metal, n);
  if (flame) {
    // Swept copper vanes guard the flame nozzle and frame the hot core.
    for (let i = 0; i < 5; i++)
      s.group(T(0, 0, 0, (i * TAU) / 5), () => {
        s.rod([0, 0.153, r], [0, l - 0.016, r * 1.23], 0.038, bronze, Mat.Brass, 0.026, 4);
        s.rod([0, l - 0.064, r * 1.18], [0, l + 0.113, r * 1.1], 0.044, brass, Mat.Brass, 0.006, 4);
        s.box([0, 0.424, r * 0.963], [0.024, 0.31, 0.017], tone, Mat.Light);
      });
  } else if (bolt) {
    for (let i = 0; i < 4; i++)
      s.group(T(0, 0, 0, (i * PI) / 2 + PI / 4), () => {
        s.box([0, l * 0.476, r * 0.966], [r * 0.593, l * 0.602, r * 0.221], steel, Mat.Metal);
        s.box([0, l * 0.486, r * 1.095], [r * 0.227, l * 0.443, 0.008], arc, Mat.Light);
        s.rod([0, neck - 0.048, r * 0.934], [0, l + 0.091, r * 0.91], r * 0.312, brass, Mat.Brass, 0.008, 4);
      });
    for (const y of [0.22, 0.278, 0.336]) s.cylinder([0, y, 0], r * 1.183, 0.029, bronze, Mat.Brass, 10);
  } else {
    // Raised bands and a long brass sight keep a cannon distinct from the
    // short, heat-shielded mortar. Fewer ribs fit alongside a second tube.
    const count = mortar ? 6 : 4;
    for (let i = 0; i < count; i++)
      s.group(T(0, 0, 0, (i * TAU) / count), () => {
        s.rod(
          [0, 0.101, r * 1.071],
          [0, neck - 0.021, r * 0.92],
          r * 0.119,
          mortar ? steel : brass,
          Mat.Metal,
          0.019,
          4,
        );
        if (!spacing) s.box([0, l - 0.036, r * lip], [0.027, 0.049, 0.015], ink, Mat.Metal);
      });
    if (mortar) for (const y of [0.338, 0.396]) s.cylinder([0, y, 0], r * 1.058, 0.031, bronze, Mat.Brass, n);
    else s.box([0, l - 0.112, -r * 1.047], [0.038, 0.081, 0.114], brass, Mat.Brass, 0.012);
  }
  if (m.tier >= 2) s.cylinder([0, l * 0.51, 0], r * 1.091, 0.081, bronze, Mat.Brass, n);
  if (m.tier >= 3 && !spacing)
    for (const h of [0.598, 0.676]) s.cylinder([0, l * h, 0], r * 1.134, 0.043, edge, Mat.Brass, n);
  if (m.tier >= 4) s.cylinder([0, l * 0.445, 0], r * 1.091, 0.036, tone, Mat.Light, n);
}

function scope(s: Sculpt, m: Chassis) {
  s.box([0, 1.136, -0.124], [0.276, 0.176, 0.432], blued, Mat.Metal, 0.032);
  s.group(T(0, 1.304, -0.032, 0, PI / 2), () => {
    s.cylinder(O, 0.103, 0.514, ink, Mat.Metal, 10);
    for (const d of sides) s.cylinder([0, d * 0.224, 0], 0.136, 0.09, brass, Mat.Brass, 10);
    s.oval([0, 0.269, 0], [0.103, 0.035, 0.103], 0x36c8fb, Mat.Crystal, 9, 4, true, 0xb6ffff);
    if (!s.detail) return;
    s.oval([0, -0.272, 0], [0.087, 0.014, 0.087], 0x0b4161, Mat.Crystal, 9, 4);
    for (const y of [-0.08, 0.08]) s.cylinder([0, y, 0], 0.11, 0.031, bronze, Mat.Brass, 10);
    s.box([0, 0.121, -0.113], [0.051, 0.15, 0.043], iron, Mat.Metal, 0.007);
    if (m.tier >= 3) s.box([0, 0.157, -0.139], [0.027, 0.061, 0.012], arc, Mat.Light);
  });
}

export function drawBarrels(s: Sculpt, m: Chassis) {
  const { height, angle, spacing } = gunSettings(m);
  for (const d of spacing ? sides : [0])
    s.group(T(d * spacing, height, -0.134, 0, PI / 2 - angle), () => bore(s, m));
  if (m.id === DefenseId.BoltTurret) scope(s, m);
}

/** Angular flared mantlets and charged ammunition cradles turn with the
 * carriage. Keep the recessed sights and barrel bores unobstructed. */
export function mantlet(s: Sculpt, m: Chassis) {
  const mortar = m.id === DefenseId.Mortar,
    cannon = m.id === DefenseId.SiegeCannon,
    flame = m.id === DefenseId.FlameJet;
  const { height, spacing } = gunSettings(m);
  if (flame) {
    if (s.detail)
      for (const d of sides) {
        const x = d * 0.422;
        s.cylinder([x, 0.747, -0.27], 0.155, 0.054, bronze, Mat.Brass, 9);
        s.cylinder([x, 1.026, -0.27], 0.079, 0.077, steel, Mat.Metal, 8);
        s.box([x, 0.718, -0.421], [0.053, 0.327, 0.019], ember, Mat.Light);
      }
    return;
  }
  const shade = cannon ? red : mortar ? 0x425475 : blued;
  for (const d of sides) {
    const x = d * (mortar ? (spacing ? 0.562 : 0.469) : cannon ? (spacing ? 0.553 : 0.426) : 0.347);
    const y = height + (mortar ? 0.047 : 0.018);
    const z = mortar ? -0.132 : -0.291;
    s.group(T(x, y, z, -d * 0.083, 0, -d * 0.212), () => {
      // Tapered rear counterweight with an inset charge gauge.
      s.lathe(
        O,
        [
          [-0.242, 0.062, 0.157],
          [-0.104, 0.126, 0.181],
          [0.207, 0.128, 0.202],
          [0.279, 0.055, 0.134],
        ],
        ink,
        Mat.Metal,
        6,
        false,
        true,
        shade,
      );
      s.cylinder([0, 0.239, 0], 0.112, 0.047, brass, Mat.Brass, 6, 0.086);
      if (!s.detail) return;
      s.box([0, 0.018, -0.179], [0.089, 0.284, 0.041], black, Mat.Metal, 0.014);
      for (let j = 0; j < 3; j++)
        s.box([0, -0.047 + j * 0.073, -0.207], [0.064, 0.038, 0.011], mortar ? ember : arc, Mat.Light);
      s.rod([0, -0.065, 0.164], [d * 0.013, 0.317, 0.231], 0.042, brass, Mat.Brass, 0.013, 5);
      if (m.tier >= 3) s.crystal([0, 0.328, 0], 0.054, 0.182, mortar ? ember : arc);
    });
    if (!s.detail) continue;
    s.group(T(x, y + 0.046, -0.034, d * 0.211, -0.074, -d * 0.33), () => {
      s.lathe(
        O,
        [
          [-0.196, 0.036, 0.204],
          [-0.094, 0.076, 0.301],
          [0.141, 0.088, 0.273],
          [0.216, 0.058, 0.164],
          [0.253, 0.031, 0.067],
        ],
        tint(shade, 0.74),
        Mat.Metal,
        5,
        false,
        true,
        tint(shade, 1.44),
      );
      s.rod([0, -0.174, 0.2], [0, 0.144, 0.271], 0.027, brass, Mat.Brass, 0.025, 4);
      s.rod([0, 0.144, 0.271], [0, 0.254, 0.067], 0.026, brass, Mat.Brass, 0.018, 4);
      s.rod([0, 0.144, 0.271], [0, 0.079, 0.304], 0.043, brass, Mat.Brass, 0, 4);
    });
  }
}
