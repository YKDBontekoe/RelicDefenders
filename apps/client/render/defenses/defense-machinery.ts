import { Mat, O, PI, T, TAU, sides, type Sculpt, type V } from '../core/sculpt';
import { arc, brass, cream, edge, ember, ink, iron, steel } from '../actors/weapons';
const patina = 0x25687a,
  bronze = 0xad6236,
  raven = 0x13182c,
  jade = 0x2caf83,
  acid = 0xb6fc41;

function each(s: Sculpt, n: number, fn: () => void, phase = 0) {
  for (let i = 0; i < n; i++) s.group(T(0, 0, 0, phase + (i * TAU) / n), fn);
}

/** Housing fragments are shaded inside the aperture. No alpha overdraw is
 * needed for the dark cavity at gameplay scale. */
export function hangar(s: Sculpt) {
  s.cylinder([0, 0.868, 0], 0.348, 0.073, bronze, Mat.Brass, 12, 0.314);
  s.cylinder([0, 0.945, 0], 0.234, 0.053, raven, Mat.Metal, 12);
  each(s, 4, () => {
    s.group(T(0, 0.676, 0.492, 0, -0.469), () => {
      s.box(O, [0.274, 0.183, 0.076], patina, Mat.Metal, 0.027);
      if (s.detail) {
        s.box([0, -0.052, 0.044], [0.173, 0.029, 0.018], arc, Mat.Light);
        s.box([0, 0.014, 0.042], [0.219, 0.026, 0.014], raven, Mat.Metal);
      }
    });
    if (!s.detail) return;
    for (const d of sides) s.box([d * 0.082, 0.486, 0.564], [0.018, 0.166, 0.019], steel, Mat.Metal);
    s.rod([0.284, 0.469, 0.472], [0.314, 0.861, 0.246], 0.04, raven, Mat.Metal, 0.027, 5);
    s.rod([0.313, 0.832, 0.26], [0.293, 1.008, 0.198], 0.022, brass, Mat.Brass, 0.01, 5);
    s.crystal([0.293, 1.008, 0.198], 0.03, 0.099, arc, Mat.Light);
  });
  if (s.detail) s.ring([0, 0.996, 0], 0.189, 0.022, arc, Mat.Light, 18);
}

export function interceptor(s: Sculpt, charged: boolean) {
  s.lathe(
    O,
    [
      [-0.092, 0.047, 0.107],
      [-0.021, 0.127, 0.19],
      [0.065, 0.104, 0.164],
      [0.108, 0.049, 0.097],
    ],
    ink,
    Mat.Metal,
    7,
    false,
    true,
    brass,
  );
  s.rod([0, 0, 0.112], [0, 0, 0.187], 0.091, raven, Mat.Metal, 0.078, 6);
  s.oval([0, 0, 0.19], [0.06, 0.057, 0.032], arc, Mat.Light, 6, 4);
  for (const d of sides) {
    // Swept blade and a smaller copper blade give the wing a split tip.
    s.quad(
      [d * 0.06, 0.051, 0.098],
      [d * 0.307, 0.102, 0.016],
      [d * 0.375, 0.131, -0.139],
      [d * 0.085, 0.027, -0.058],
      edge,
      Mat.Metal,
      undefined,
      patina,
    );
    s.tri([d * 0.083, 0.048, -0.03], [d * 0.269, 0.061, -0.133], [d * 0.14, 0.009, -0.168], brass, Mat.Brass);
    if (!s.detail) continue;
    s.rod([d * 0.061, 0.052, 0.098], [d * 0.31, 0.104, 0.015], 0.022, bronze, Mat.Brass, 0.009, 4);
    s.rod([d * 0.305, 0.102, 0.017], [d * 0.38, 0.136, -0.139], 0.018, arc, Mat.Light, 0.006, 4);
    s.rod([d * 0.096, 0, -0.079], [d * 0.118, 0.006, -0.213], 0.042, iron, Mat.Metal, 0.033, 5);
    s.rod([d * 0.118, 0.006, -0.211], [d * 0.131, 0.024, -0.318], 0.031, arc, Mat.Light, 0.002, 5);
  }
  if (charged) s.crystal([0, 0.109, -0.081], 0.048, 0.159, arc);
}

export function watchGlass(s: Sculpt) {
  // A needle gauge and engraved fill scale read from both approaches.
  for (const d of sides) {
    s.group(T(0, 1.322, d * 0.286, d > 0 ? 0 : PI), () => {
      s.cylinder([0, -0.078, 0], 0.061, 0.193, iron, Mat.Metal, 6);
      s.group(T(0, 0, 0, 0, PI / 2), () => {
        s.cylinder(O, 0.129, 0.072, bronze, Mat.Brass, 10);
        if (!s.detail) return;
        s.cylinder([0, 0.038, 0], 0.104, 0.021, raven, Mat.Metal, 12);
        s.ring([0, 0.051, 0], 0.091, 0.027, arc, Mat.Light, 8, -2.16, -0.17);
        s.ring([0, 0.051, 0], 0.091, 0.027, ember, Mat.Light, 5, -0.096, 1.087);
        s.rod([0, 0.055, 0], [-0.039, 0.056, -0.071], 0.013, cream, Mat.Metal, 0.005, 4);
        s.cylinder([0, 0.057, 0], 0.02, 0.013, edge, Mat.Brass, 6);
      });
    });
    if (!s.detail) continue;
    for (const a of [-0.77, 0.77])
      s.group(T(0, 0, 0, a + (d < 0 ? PI : 0)), () => {
        s.box([0, 0.862, 0.292], [0.044, 0.602, 0.044], ink, Mat.Metal, 0.008);
        for (let j = 0; j < 7; j++)
          s.box(
            [0, 0.644 + j * 0.072, 0.317],
            [0.033, 0.048, 0.009],
            j < 5 ? arc : jade,
            j < 5 ? Mat.Light : Mat.Metal,
          );
      });
  }
  s.cylinder([0, 1.466, 0], 0.098, 0.091, bronze, Mat.Brass, 8);
  s.crystal([0, 1.551, 0], 0.062, 0.172, 0x71ffb4, Mat.Light);
}

export function crown(s: Sculpt) {
  // Two offset rows of interrupted coils wrap the conductor and meet the forks.
  for (let j = 0; j < (s.detail ? 7 : 3); j++) {
    const f = j / (s.detail ? 6 : 2);
    s.cylinder([0, 0.538 + f * 0.43, 0], 0.305 - 0.097 * f, 0.038, j % 2 ? 0xa574cc : bronze, Mat.Metal, 10);
  }
  each(
    s,
    3,
    () => {
      s.rod([0, 0.392, 0.371], [0, 0.766, 0.453], 0.046, ink, Mat.Metal, 0.062, 5);
      s.rod([0, 0.76, 0.454], [0, 1.094, 0.343], 0.065, brass, Mat.Brass, 0.02, 5);
      if (s.detail) {
        s.rod([0, 0.777, 0.512], [0, 1.107, 0.354], 0.023, 0xd78dff, Mat.Light, 0.007, 4);
        s.cylinder([0, 0.765, 0.455], 0.087, 0.052, edge, Mat.Brass, 6);
        s.crystal([0, 1.096, 0.343], 0.041, 0.116, 0xf5c1ff, Mat.Light);
      }
    },
    PI / 3,
  );
}

export function iris(s: Sculpt, extended: boolean) {
  const end = extended ? 0.149 : 0.07;
  s.cylinder([0, end + 0.027, 0], 0.133, 0.033, raven, Mat.Metal, 10);
  s.oval([0, end + 0.046, 0], [0.083, 0.062, 0.083], 0xff7c46, Mat.Crystal, 8, 4, true, 0xffdbac);
  if (!s.detail) return;
  s.ring([0, end + 0.051, 0], 0.11, 0.013, edge, Mat.Light, 16);
  each(s, 6, () => s.rod([0, -0.044, 0.138], [0, end + 0.092, 0.126], 0.026, brass, Mat.Brass, 0.008, 4));
  s.cylinder([0, end + 0.106, 0], 0.035, 0.013, cream, Mat.Light, 7);
}

export function gravityRings(s: Sculpt) {
  s.group(T(0, 1.021, 0, 0.42, 0.51, -0.273), () => {
    s.hoop(O, 0.434, 0.019, 0x8048ff, Mat.Light, 20, 4);
    if (!s.detail) return;
    each(s, 4, () => {
      s.ring(O, 0.494, 0.057, brass, Mat.Brass, 12, -0.17, 0.82);
      s.ring([0, 0.004, 0], 0.557, 0.014, arc, Mat.Light, 8, -0.165, 0.432);
      s.crystal([0, 0, 0.519], 0.033, 0.15, arc, Mat.Light);
    });
  });
}

/** Seat moving spike and bolt stems in stationary sockets. */
export function sleeve(s: Sculpt, x: number, z: number, radius: number, ceiling = false) {
  if (!s.detail) return;
  s.cylinder([x, 0.234, z], radius, 0.054, bronze, Mat.Brass, 8, radius * 0.92);
  s.cylinder([x, 0.272, z], radius * 0.781, 0.035, raven, Mat.Metal, 8);
  if (ceiling) {
    s.cylinder([x, 0.333, z], radius * 0.637, 0.113, steel, Mat.Metal, 6);
    s.cylinder([x, 0.391, z], radius * 0.694, 0.031, brass, Mat.Brass, 6);
    s.cylinder([x, 0.41, z], radius * 0.477, 0.013, ink, Mat.Metal, 6);
  } else s.ring([x, 0.294, z], radius * 0.862, 0.017, ember, Mat.Light, 8);
}

export function jaws(s: Sculpt) {
  for (const d of sides) {
    const x = d * 0.631;
    s.rod([x - 0.087, 0.217, 0], [x + 0.087, 0.217, 0], 0.126, ink, Mat.Metal, 0.126, 8);
    s.rod([x + d * 0.081, 0.217, 0], [x + d * 0.128, 0.217, 0], 0.097, brass, Mat.Brass, 0.083, 6);
    if (!s.detail) continue;
    for (const offset of [0.122, 0.191, 0.26])
      s.rod([d * offset, 0.21, 0], [d * (offset + 0.036), 0.21, 0], 0.089, steel, Mat.Metal, 0.089, 8);
    s.rod([x, 0.246, 0], [x + d * 0.084, 0.328, 0.021], 0.033, bronze, Mat.Brass, 0.023, 5);
  }
  if (s.detail) {
    s.ring([0, 0.205, 0], 0.478, 0.027, brass, Mat.Brass, 20);
    s.ring([0, 0.206, 0], 0.388, 0.011, ember, Mat.Light, 24);
    each(s, 8, () => s.rod([0, 0.186, 0.328], [0, 0.213, 0.512], 0.026, steel, Mat.Metal, 0.02, 4), PI / 8);
  }
}

export function conduit(s: Sculpt) {
  for (const d of sides) {
    const x = d * 0.533;
    const pipe: V[] = [
      [x, 0.189, -0.39],
      [x, 0.386, -0.32],
      [x, 0.39, -0.164],
      [x, 0.334, -0.112],
    ];
    s.line(pipe, 0.058, bronze, Mat.Brass, 5);
    s.cylinder([x, 0.342, -0.318], 0.074, 0.042, acid, Mat.Light, 6);
    if (!s.detail) continue;
    for (const z of [-0.35, 0.35]) s.box([d * 0.407, 0.328, z], [0.213, 0.023, 0.032], ink, Mat.Metal);
    for (const z of [-0.499, 0.499]) s.box([d * 0.171, 0.147, z], [0.244, 0.031, 0.062], acid, Mat.Light);
  }
}

export function alembic(s: Sculpt) {
  s.cylinder([0, 0.079, 0], 0.743, 0.106, iron, Mat.Metal, 14);
  s.cylinder([0, 0.171, 0], 0.724, 0.037, bronze, Mat.Brass, 14);
  s.ring([0, 0.456, 0], 0.69, 0.062, bronze, Mat.Brass, 24);
  for (const d of sides)
    s.group(T(0.629 * d, 0.43, 0.042, (d * PI) / 2), () => {
      s.rod([0, 0, -0.137], [0, 0.393, 0.049], 0.094, ink, Mat.Metal, 0.116, 7);
      s.cylinder([0, 0.374, 0.043], 0.126, 0.074, bronze, Mat.Brass, 8);
      s.cylinder([0, 0.427, 0.043], 0.09, 0.056, acid, Mat.Light, 8);
      s.rod([0, 0.381, -0.013], [0, 0.314, -0.251], 0.06, bronze, Mat.Brass, 0.053, 6);
      if (!s.detail) return;
      s.rod([0, 0.321, -0.247], [0, 0.064, -0.302], 0.035, acid, Mat.Crystal, 0.014, 5);
      s.hoop([0, 0.461, 0.043], 0.113, 0.016, brass, Mat.Brass, 10, 4);
      s.cylinder([0, 0.466, 0.043], 0.079, 0.024, ink, Mat.Metal, 8);
    });
}

export function strikers(s: Sculpt) {
  each(
    s,
    4,
    () => {
      s.rod([0, 0.321, 0.421], [0, 0.438, 0.671], 0.065, ink, Mat.Metal, 0.069, 5);
      s.rod([0, 0.438, 0.671], [0, 0.126, 0.762], 0.072, brass, Mat.Brass, 0.021, 5);
      if (!s.detail) return;
      s.cylinder([0, 0.432, 0.671], 0.082, 0.071, bronze, Mat.Brass, 7);
      s.cylinder([0, 0.479, 0.671], 0.044, 0.031, ember, Mat.Light, 6);
      s.box([0, 0.359, 0.553], [0.093, 0.054, 0.226], iron, Mat.Metal, 0.017);
    },
    PI / 4,
  );
  if (s.detail) {
    s.cylinder([0, 0.377, 0], 0.587, 0.032, raven, Mat.Metal, 10);
    s.cylinder([0, 0.401, 0], 0.564, 0.016, ember, Mat.Light, 10);
  }
}
