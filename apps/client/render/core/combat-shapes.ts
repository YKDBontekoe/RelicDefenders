import { registerContacts } from './contact-forms';
import { registerSpells } from './spell-forms';
import type { Form } from './combat-budget';
import { Mat, O, PI, T, TAU, type V, type Recipe, build, sin, cos, blend, tint, random } from './sculpt';

// All instances of a silhouette share a mesh, pipeline and pose stream.
// A unit spire, spark, flame or beam points up from y=0 to y=1.
export const forms: Form[] = [];
function form(
  name: string,
  draw: Recipe,
  fill: number,
  layer: Form['layer'] = 'add',
  role: Form['role'] = 'body',
  key = 'vfx/' + name,
) {
  const shape = { key, mesh: build(draw), layer, role, fill };
  forms.push(shape);
  return shape;
}

const white = 0xffffff;
export const smoke = form(
  'billow',
  (s) => s.ring(O, 1, 1, white, Mat.Smoke, 10),
  0.77,
  'translucent',
  'particle',
);
export const radiance = form(
  'radiance',
  (s) => s.ring(O, 1, 1, white, Mat.Halo, 10),
  0.77,
  'add',
  'particle',
);
export const spark = form(
  'spark',
  (s) => {
    s.lathe(
      O,
      [
        [0, 0.06],
        [0.69, 1],
        [1, 0.04],
      ],
      0x787878,
      Mat.Mark,
      4,
      false,
      false,
      white,
    );
  },
  0.31,
  'add',
  'particle',
);
export const ray = form(
  'arc',
  (s) => {
    s.lathe(
      O,
      [
        [0, 1],
        [1, 0.79],
      ],
      white,
      Mat.Mark,
      4,
      false,
      false,
    );
  },
  0.47,
);
// One bent strip per secondary discharge when many strikes overlap.
// The ends stay on the same axis as a full chain of individually posed arcs.
export const shortArc = form(
  'short-arc',
  (s) =>
    s.lathe(
      O,
      [
        [0, 1.06],
        [0.2, 0.99, 0.95, 4.1, -2.52],
        [0.41, 1.04, 1, -1.86, 2.15],
        [0.63, 1, 0.96, 3.08, 3.48],
        [0.79, 0.82, 0.88, -3.27, -2.17],
        [1, 0.61],
      ],
      white,
      Mat.Mark,
      3,
      false,
      false,
    ),
  0.47,
);
export const gleam = form(
  'glint',
  (s) => {
    for (let i = 0; i < 4; i++) {
      s.group(T(0, 0, 0, (i * PI) / 2), () => {
        s.tri([-0.098, 0, 0], [0.098, 0, 0], [0, 0, i % 2 ? 0.63 : 1], white, Mat.Hot);
      });
    }
  },
  0.09,
  'add',
  'particle',
);

export const rubble = form(
  'rubble',
  (s) => {
    s.lathe(
      O,
      [
        [-0.77, 0.46, 0.66, -0.23],
        [0.22, 1, 0.89],
        [0.79, 0.54, 0.5, 0.2],
      ],
      0x88868b,
      Mat.Stone,
      5,
      false,
      true,
      white,
    );
  },
  0.48,
  'translucent',
  'debris',
);
export const sliver = form(
  'splinter',
  (s) => {
    s.lathe(
      O,
      [
        [-1, 0.042, 0.1, -0.46],
        [-0.49, 0.88, 0.69],
        [0.4, 1, 0.62, 0.14],
        [1, 0.05, 0.05, 0.59],
      ],
      0x837678,
      Mat.Paint,
      4,
      false,
      true,
      white,
    );
  },
  0.49,
  'translucent',
  'debris',
);
export const leaf = form(
  'leaf',
  (s) => {
    for (const sign of [-1, 1]) {
      s.quad(
        [0, -1, 0],
        [sign * 0.94, -0.17, 0.02],
        [sign * 0.53, 0.61, 0.15],
        [0, 1.1, 0.74],
        0x819567,
        Mat.Leaf,
        undefined,
        white,
      );
      s.tri([0, -1, 0], [sign * 0.53, 0.61, 0.15], [0, 1.1, 0.74], 0xabba81, Mat.Leaf);
    }
  },
  0.37,
  'translucent',
  'debris',
);

// A cluster of lit bubbles stays recognizable above an ignitable pocket
// when smaller drops and the low, coloured mist have been turned off.
export const bubbles = form(
  'bubbles',
  (s) => {
    s.oval(O, [0.95, 1, 0.95], 0x57b81b, Mat.Glass, 7, 5, true, 0xeeff71);
    s.oval([-1, -0.91, 0.13], [0.48, 0.55, 0.48], 0xb0f659, Mat.Glass, 5, 3);
    s.oval([0.72, -1.62, 0], [0.32, 0.38, 0.31], 0xe9ff78, Mat.Glass, 5, 3);
  },
  1.24,
  'translucent',
);
export const vapour = form(
  'vapour',
  (s) => s.ring(O, 1, 1, white, Mat.Plume, 10),
  0.66,
  'translucent',
  'particle',
);
export const droplet = form(
  'drop',
  (s) => {
    s.lathe(
      O,
      [
        [-1, 0.13],
        [-0.74, 0.75],
        [-0.18, 1],
        [0.41, 0.88],
        [0.81, 0.5],
        [1, 0.08],
      ],
      0x84b7cf,
      Mat.Liquid,
      8,
      true,
      true,
      white,
    );
  },
  0.62,
  'translucent',
  'particle',
);
// Unit-length curved jet. When placed between two points, its negative
// local Z axis bows upward. The neck thins just behind the leading drop.
export const splash = form(
  'splash',
  (s) => {
    s.lathe(
      O,
      [
        [0, 0.77],
        [0.18, 0.91, 0.81, 0.14, -0.59],
        [0.45, 0.59, 0.49, -0.18, -1.02],
        [0.72, 0.31, 0.32, 0.13, -0.89],
        [0.86, 0.46, 0.53, 0.08, -0.38],
        [1, 0.21],
      ],
      0x629a77,
      Mat.Liquid,
      7,
      true,
      true,
      white,
    );
  },
  0.35,
  'translucent',
);
export const foam = form(
  'foam',
  (s) => {
    for (let i = 0; i < 7; i++) {
      const a = (TAU * i) / 7;
      s.ring(O, 1, 0.034, white, Mat.Mark, 6, a, a + 0.63);
      s.ring(O, 0.89, 0.012, white, Mat.Mark, 4, a + 0.33, a + 0.82);
    }
  },
  0.053,
);
// Asymmetric rolling lobes with a warm underside. The pose controls rise,
// spin and expansion. Silhouette noise is baked once for every instance.
export const plume = form(
  'plume',
  (s) => {
    const seed = random(964);
    s.patch(
      9,
      7,
      (u, v) => {
        const a = TAU * u,
          b = (v - 0.5) * PI;
        const bulge = 0.82 + 0.12 * cos(3 * a + 5 * b) + 0.13 * seed();
        const r = cos(b) * bulge;
        return [sin(a) * r + 0.12 * v, sin(b) * 0.81, cos(a) * r];
      },
      white,
      Mat.BlastSmoke,
      true,
    );
  },
  0.55,
  'translucent',
);
export const flame = form(
  'flame',
  (s) => {
    // A curling base with two torn edges. Bonfire's displacement and gradient
    // are local to the flame, including when a tongue trails a moving rock.
    s.lathe(
      O,
      [
        [0, 0.38],
        [0.16, 0.91, 0.8, 0.07],
        [0.32, 0.85, 0.64, -0.16],
        [0.61, 0.39, 0.45, 0.21],
        [0.79, 0.19, 0.21, 0.08, -0.17],
        [1, 0.018, 0.018, -0.22, 0.19],
      ],
      white,
      Mat.BlastFire,
      7,
      true,
      false,
    );
    s.lathe(
      O,
      [
        [0.17, 0.32, 0.19, -0.61],
        [0.39, 0.25, 0.14, -0.89],
        [0.73, 0.019, 0.036, -0.42],
      ],
      0xffe6dc,
      Mat.BlastFire,
      5,
      true,
      false,
    );
  },
  0.37,
  'translucent',
);

function meteorShell(s: Parameters<Recipe>[0], molten: boolean) {
  // A cooled shell split into raised plates with a continuous molten interior.
  const roll = random(5931);
  const pos = (i: number, j: number): V => {
    const a = (i * TAU) / 8 + j * 0.37 + (roll() - 0.5) * 0.41;
    const b = (j / 5 - 0.5) * PI + (j === 0 || j === 5 ? 0 : 0.26 * (roll() - 0.5));
    const r = 0.84 + roll() * 0.23;
    return [sin(a) * cos(b) * r, sin(b) * r, cos(a) * cos(b) * r];
  };
  const rows = Array.from({ length: 6 }, (_, j) => Array.from({ length: 8 }, (_, i) => pos(i, j)));
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) % 8;
      const face = [rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]];
      s.quad(face[0], face[1], face[2], face[3], 0xff701b, molten ? Mat.Cinder : Mat.Hot);
      const mid: V = [0, 0, 0];
      for (const v of face) for (let d = 0; d < 3; d++) mid[d] += v[d] / 4;
      const fissure = 0.041 + roll() * 0.124;
      const plate = face.map((v) => v.map((n, d) => 1.08 * (n + (mid[d] - n) * fissure)) as V);
      const color = tint(0x512833, 0.37 + roll() * 0.78);
      s.quad(plate[0], plate[1], plate[2], plate[3], color, Mat.Stone);
    }
}
export const coal = form('cinder', (s) => meteorShell(s, false), 0.81, 'translucent', 'debris');
export const fallingStar = form(
  'meteor',
  (s) => meteorShell(s, true),
  0.81,
  'translucent',
  'body',
  'falling star',
);

export const shard = form(
  'frost',
  (s) => {
    // Uneven bevel heights prevent a crown of equally pointed cones. Put the
    // seam and tip highlights in the mesh so distant shards retain their cut.
    const ring = (y: number, r: number, lean: number): V[] =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i * PI) / 3;
        return [sin(a) * r + lean, y + (i % 2 ? -0.07 : 0) * y, cos(a) * r * 0.79];
      });
    const a = ring(0, 0.58, 0),
      b = ring(0.23, 1, -0.05),
      c = ring(0.74, 0.64, 0.27);
    const tip: V = [0.58, 1, -0.21];
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      const light = i % 2 ? 0x80eaff : 0x5ca7ee;
      s.quad(a[i], a[j], b[j], b[i], 0x243785, Mat.Glass, undefined, i % 2 ? 0x328dcf : 0x3268b8);
      s.quad(b[i], b[j], c[j], c[i], i % 2 ? 0x348cc9 : 0x3d63b1, Mat.Glass, undefined, light);
      s.tri(c[i], c[j], tip, i % 2 ? 0xb3fbff : 0x72ccff, Mat.Glass);
      if (!(i % 2)) {
        s.rod(b[i], c[i], 0.017, 0x93f6ff, Mat.Hot, 0.029, 3);
        s.rod(c[i], tip, 0.037, white, Mat.Hot, 0.009, 3);
      }
    }
  },
  0.37,
  'translucent',
);
export const prism = form(
  'sunstone',
  (s) => {
    s.lathe(
      O,
      [
        [-1, 0.013],
        [-0.28, 0.94],
        [0.27, 0.94],
        [1, 0.013],
      ],
      0xf47816,
      Mat.Glass,
      4,
      false,
      true,
      0xfff9ae,
    );
    for (let i = 0; i < 4; i++) {
      const a = (PI * i) / 2;
      const p: V = [sin(a), 0, cos(a)];
      for (const sign of [-1, 1]) {
        s.rod([0, sign * 1.12, 0], [p[0], sign * 0.24, p[2]], 0.052, 0xffda73, Mat.Hot, 0.023, 4);
      }
    }
    s.ring(O, 1.28, 0.119, 0xffc647, Mat.Hot, 4);
  },
  0.52,
  'translucent',
);
export const voidHeart = form(
  'eclipse',
  (s) => {
    s.oval(O, [1, 1, 1], white, Mat.Eclipse, 12, 8, false);
  },
  0.78,
  'translucent',
);
export const eddy = form(
  'vortex',
  (s) => {
    // Opposite edges of a twisted sash have different radii AND heights.
    // Looking horizontally across it should still show the inward curl.
    s.patch(
      32,
      3,
      (u, v) => {
        const taper = sin(PI * u);
        const a = TAU * (u * 0.9 + u * u * 0.54);
        const r = 0.1 + 0.89 * u * u + (v - 0.5) * 0.084 * taper;
        return [sin(a) * r, 0.77 * (1 - u) + sin(a) * 0.23 + (v - 0.5) * 0.46 * taper, cos(a) * r];
      },
      (u, v) => tint(blend(white, 0x854fd9, u), (1 - 0.74 * u) * (v > 0.6 ? 1 : 0.48)),
      Mat.Mark,
    );
  },
  0.12,
);
export const arcaneRune = form(
  'rune',
  (s) => {
    // Nested, incomplete diamonds, open on one side.
    for (const sign of [-1, 1]) {
      s.rod([0, 1, 0], [sign * 0.62, 0, 0], 0.043, white, Mat.Mark, 0.086, 3);
      s.rod([0, -1, 0], [sign * 0.49, -0.23, 0], 0.043, white, Mat.Mark, 0.068, 3);
      s.rod([0, -0.41, 0], [sign * 0.24, 0, 0], 0.027, white, Mat.Hot, 0.05, 3);
    }
  },
  0.15,
);

export const fissure = form(
  'fracture',
  (s) => {
    // A branching taper along local +Z, on the plane of the surface.
    const path: V[] = [
      [0, 0, 0],
      [-0.19, 0, 0.34],
      [0.11, 0, 0.49],
      [-0.15, 0, 0.76],
      [0.39, 0, 1],
    ];
    for (let i = 0; i < 4; i++) {
      const a = path[i],
        b = path[i + 1];
      const start = (4 - i) * 0.052,
        end = (3 - i) * 0.052;
      s.quad(
        [a[0] - start, 0, a[2]],
        [a[0] + start, 0, a[2]],
        [b[0] + end, 0, b[2]],
        [b[0] - end, 0, b[2]],
        white,
        Mat.Mark,
        undefined,
        i === 3 ? 0x696969 : white,
      );
    }
    s.tri([0, 0, 0.48], [0.77, 0, 0.59], [0.09, 0, 0.54], white, Mat.Mark);
    s.tri([-0.16, 0, 0.78], [-0.71, 0, 0.92], [-0.11, 0, 0.68], white, Mat.Mark);
  },
  0.12,
);
export const scar = form(
  'scorch',
  (s) => {
    const roll = random(197);
    for (let i = 0; i < 17; i++) {
      const a = (TAU * i) / 17,
        w = 0.13 + roll() * 0.39,
        d = 0.49 + roll() * 0.51;
      s.tri(
        [0, 0, 0],
        [sin(a) * 0.48, 0, cos(a) * 0.48],
        [sin(a + w) * 0.48, 0, cos(a + w) * 0.48],
        0x281d1f,
        Mat.Mark,
      );
      s.tri(
        [sin(a - 0.31) * 0.35, 0, cos(a - 0.31) * 0.35],
        [sin(a) * d, 0, cos(a) * d],
        [sin(a + 0.21) * 0.27, 0, cos(a + 0.21) * 0.27],
        0x413039,
        Mat.Mark,
      );
    }
  },
  0.36,
  'translucent',
  'mark',
);
export const dash = form(
  'boundary',
  (s) => {
    // A single short range tick, tangent to the edge of a gameplay region.
    s.quad([-1, 0, -0.51], [-0.81, 0, 0.42], [0.82, 0, 0.42], [1, 0, -0.51], white, Mat.Mark);
  },
  0.43,
);

export const spells = registerSpells(form);
export const contactMarks = registerContacts(form);
export const formBytes = forms.reduce(
  (sum, f) => sum + f.mesh.vertices.byteLength + f.mesh.indices.byteLength,
  0,
);
export function reservedInstances(form: Form) {
  return form.role === 'particle' || form === ray || form === dash ? 128 : 32;
}
export const prewarmedBytes = forms.reduce((sum, f) => sum + reservedInstances(f) * 64, 0);
