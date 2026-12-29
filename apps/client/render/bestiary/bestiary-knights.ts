import { plume, setting } from '../core/relief';
import { EnemyId, BossId } from '../../../../packages/content/ids';
import {
  type Sculpt,
  type V,
  T,
  O,
  PI,
  TAU,
  Mat,
  sides,
  sin,
  cos,
  abs,
  tint,
  blend,
  lerp,
} from '../core/sculpt';
import {
  Joint as J,
  black,
  leather,
  bronze,
  gold,
  steel,
  edge,
  iron,
  ember,
  fire,
  sweep,
  form,
  rag,
  fang,
  fieryEye,
  stud,
  belt,
  sliver,
  ironBuckle,
} from './bestiary-sculpt';
import { limb, marchLegs } from './bestiary-raiders';

export const armored = (kind: number, boss: number) =>
  kind === EnemyId.Shieldbearer ||
  kind === EnemyId.FrostHerald ||
  kind === EnemyId.BannerCarrier ||
  boss === BossId.CinderMarshal ||
  boss === BossId.ChainSovereign;
type Regiment = 'guard' | 'frost' | 'standard' | 'marshal' | 'king';
type Uniform = { shell: number; trim: number; field: number; eye: number };
const uniforms: Record<Regiment, Uniform> = {
  guard: { shell: 0x435769, trim: 0xba813d, field: 0x86232b, eye: 0xff7c28 },
  standard: { shell: 0x882328, trim: bronze, field: 0xb02a23, eye: fire },
  frost: { shell: 0x326989, trim: 0xb3d6e8, field: 0x204371, eye: 0x79f6ff },
  marshal: { shell: 0x3c2934, trim: 0xcb6633, field: 0x85202a, eye: 0xff6623 },
  king: { shell: 0x3f334f, trim: 0xddad66, field: 0x613467, eye: 0xe375ff },
};
const leader = (role: Regiment) => role === 'marshal' || role === 'king';

function helm(s: Sculpt, role: Regiment) {
  const { shell, trim, eye, field } = uniforms[role],
    large = leader(role);
  const pale = blend(shell, edge, 0.49);
  s.bind(J.head, () =>
    s.group(T(0, 1.676, 0.108, 0, 0, 0, large ? 1.121 : 1), () => {
      form(
        s,
        [
          [-0.215, 0.067, 0.082, 0, 0.022],
          [-0.172, 0.119, 0.13, 0, 0.026],
          [-0.053, 0.161, 0.167, 0, 0.013],
          [0.048, 0.178, 0.174],
          [0.139, 0.131, 0.123, 0, -0.013],
          [0.173, 0.029, 0.052],
        ],
        black,
        Mat.Metal,
        14,
        iron,
      );
      if (role === 'marshal') furnaceMask(s);
      else if (role === 'king') crownedDead(s);
      else {
        // Overhanging brow ends just above the ember slits.
        form(
          s,
          [
            [0.012, 0.186, 0.204],
            [0.068, 0.183, 0.199],
            [0.136, 0.151, 0.146, 0, -0.007],
            [0.196, 0.069, 0.089, 0, -0.009],
            [0.199, 0.003, 0.003],
          ],
          shell,
          Mat.Metal,
          14,
          pale,
          ([x, y, z], a, t) => [x, y + abs(sin(a)) * ((1 - t) * 0.066) - 0.034 * (1 - cos(a)), z],
        );
        for (const d of sides) {
          fieryEye(s, [d * 0.082, -0.008, 0.161], 0.062, 0.018, d, eye, 0.284, 0.317);
          form(
            s,
            [
              [-0.193, 0.014, 0.021, d * 0.049, 0.167],
              [-0.151, 0.066, 0.054, d * 0.076, 0.147],
              [-0.051, 0.078, 0.073, d * 0.089, 0.134],
              [-0.025, 0.064, 0.043, d * 0.099, 0.146],
            ],
            tint(shell, 0.63),
            Mat.Metal,
            9,
            pale,
            ([x, y, z]) => [x, y + 0.199 * abs(x), z - 0.207 * abs(x)],
          );
          sweep(
            s,
            [
              [d * 0.022, 0.019, 0.204, 0.016],
              [d * 0.081, 0.046, 0.183, 0.021],
              [d * 0.167, 0.082, 0.103, 0.015],
              [d * 0.172, 0.059, -0.039, 0.021],
            ],
            trim,
            Mat.Brass,
            7,
            pale,
          );
          if (s.detail) {
            sweep(
              s,
              [
                [d * 0.164, 0.078, 0.074, 0.025],
                [d * 0.167, -0.009, 0.122, 0.028],
                [d * 0.121, -0.124, 0.142, 0.023],
                [d * 0.076, -0.206, 0.134, 0],
              ],
              pale,
              Mat.Metal,
              7,
              iron,
            );
            stud(s, [d * 0.156, 0.014, 0.147], 0.022, trim);
            // Narrow breaths of furnace light behind the visor.
            for (let j = 0; j < 3; j++) {
              const x = d * (0.049 + j * 0.032),
                y = -0.046 + j * 0.008,
                z = 0.202 - j * 0.009;
              s.rod([x, y, z], [x * 0.75, y - 0.105, z - 0.012], 0.011, black, Mat.Paint, 0.007, 6);
              if (large)
                s.rod(
                  [x, y - 0.026, z + 0.01],
                  [x * 0.82, y - 0.077, z - 0.002],
                  0.004,
                  eye,
                  Mat.Light,
                  0.002,
                  4,
                );
            }
            s.tri(
              [d * 0.121, 0.089, 0.147],
              [d * 0.135, 0.069, 0.154],
              [d * 0.057, 0.127, 0.129],
              pale,
              Mat.Metal,
            );
          }
        }
      }
      for (const d of sides) {
        if (role === 'marshal') {
          sweep(
            s,
            [
              [0.123 * d, 0.084, 0.013, 0.087],
              [0.239 * d, 0.11, -0.063, 0.093],
              [0.312 * d, 0.143, -0.047, 0.082],
              [0.35 * d, 0.197, 0.038, 0.061],
              [0.322 * d, 0.293, 0.143, 0.044],
              [0.245 * d, 0.34, 0.184, 0.023],
              [0.179 * d, 0.309, 0.22, 0],
            ],
            0x542a24,
            Mat.Metal,
            12,
            0xffbb60,
          );
          if (s.detail) {
            s.rod(
              [d * 0.201, 0.108, -0.052],
              [d * 0.243, 0.119, -0.057],
              0.098,
              trim,
              Mat.Brass,
              0.091,
              10,
              true,
            );
            for (let j = 0; j < 3; j++)
              fang(
                s,
                [d * (0.235 + j * 0.035), 0.149, -0.068],
                [d * (0.275 + j * 0.04), 0.19, -0.09],
                [d * (0.31 + j * 0.052), 0.251 + 0.06 * j, -0.131],
                0.027,
                trim,
                shell,
              );
          }
        }
        if (role === 'frost') {
          for (let j = 0; j < 3; j++) {
            s.group(
              T(
                d * (0.11 + 0.048 * j),
                0.124 - 0.046 * j,
                -0.036,
                0,
                -0.11 - j * 0.139,
                -d * (0.304 + 0.306 * j),
              ),
              () => s.crystal([0, 0.058, 0], 0.061, 0.356 - 0.044 * j, j % 2 ? edge : eye, Mat.Crystal),
            );
          }
        }
      }
      if (!large)
        sweep(
          s,
          [
            [0, -0.103, 0.218, 0],
            [0, -0.061, 0.224, 0.023],
            [0, 0.068, 0.207, 0.034],
            [0, 0.141, 0.129, 0.03],
            [0, 0.203, 0.042, 0.019],
            [0, 0.177, -0.108, 0],
          ],
          trim,
          Mat.Brass,
          7,
          pale,
        );
      if (role === 'king') {
        belt(s, [0, 0.106, 0], 0.197, 0.205, 0.083, trim, Mat.Brass);
        for (let j = 0; j < 9; j++) {
          const a = (TAU * j) / 9;
          s.group(T(0, 0.122, 0, a, 0.265), () => {
            s.lathe(
              O,
              [
                [0, 0.07, 0.022, 0, 0.182],
                [0.108, 0.049, 0.034, 0, 0.187],
                [0.214 + 0.065 * cos(a * 3), 0, 0, 0, 0.202],
              ],
              trim,
              Mat.Brass,
              5,
              false,
              false,
              gold,
            );
            if (s.detail) s.crystal([0, 0.051, 0.222], 0.016, 0.071, eye, Mat.Light, 4);
          });
        }
      }
      if (role === 'guard' || role === 'standard') {
        const n = s.detail ? 12 : 5;
        for (let i = 0; i < n; i++) {
          const u = i / n;
          const h = role === 'standard' ? 0.111 : 0.093;
          sweep(
            s,
            [
              [0, 0.17, 0.029 - 0.123 * u, 0.041, 0.046],
              [0.016 * sin(i), 0.21 + h * u, -0.011 - 0.183 * u, 0.063, 0.053],
              [0.02 * cos(i), 0.231 + h - 0.284 * u * u, -0.071 - 0.264 * u, 0.041, 0.05],
              [0, 0.257 + h - 0.341 * u * u, -0.13 - 0.308 * u, 0],
            ],
            tint(field, 0.43),
            Mat.Hair,
            7,
            0xe64c34,
          );
        }
      }
    }),
  );
}

function heraldry(s: Sculpt, role: Regiment) {
  const { shell, trim, eye, field } = uniforms[role];
  const big = leader(role);
  const frost = role === 'frost';
  const arms = role === 'king' ? 5 : 3;
  for (const d of sides) {
    for (let i = 0; i < arms; i++) {
      const t = i / (arms - 1);
      const a: V = [d * (0.026 + 0.029 * t), 1.127 + 0.099 * t, 0.278 + 0.009 * t];
      const b: V = [d * (0.133 + 0.029 * t), 1.109 + 0.157 * t, 0.294 - 0.007 * t];
      const tip: V = [d * (0.208 + 0.106 * t), 1.174 + 0.209 * t, 0.223 - 0.085 * t];
      plume(
        s,
        a,
        b,
        tip,
        0.029,
        [d * 0.5, 0.102, 1],
        shell,
        i === 0 || i === arms - 1 ? trim : role === 'marshal' ? eye : edge,
        frost ? Mat.Scale : Mat.Gilt,
      );
    }
  }
  if (big) {
    // The full-length pleats spread away from the backs of the boots.
    const hem = (u: number, t: number): V => {
      const x = 2 * u - 1;
      const pleat = cos(16 * PI * u + 0.622 * t);
      return [
        x * (0.388 - 0.186 * t),
        1.414 * t + (0.236 + 0.132 * x * x + 0.03 * pleat) * (1 - t),
        -0.216 - 0.257 * (1 - t) ** 0.78 + 0.062 * x * x + (0.013 + 0.032 * (1 - t)) * pleat,
      ];
    };
    s.patch(
      48,
      10,
      hem,
      (u, t) => tint(field, 0.72 + 0.163 * cos(16 * PI * u + 0.622 * t) + 0.146 * t),
      Mat.Cloth,
    );
    s.patch(
      48,
      1,
      (u, v) => {
        const q = hem(u, 0.019 + 0.021 * v);
        q[2] -= 0.005;
        return q;
      },
      (_u, v) => (v === 0 ? trim : gold),
      Mat.Gilt,
    );
    for (const d of sides) setting(s, [d * 0.173, 1.306, 0.263], 0.035, trim, eye, 5);
  }
  if (role !== 'king') setting(s, [0, 1.196, 0.306], 0.087, trim, eye, 4);
}

function breastplate(s: Sculpt, role: Regiment) {
  const { shell, trim, field } = uniforms[role],
    big = leader(role),
    scale = big ? 1.184 : 1;
  const pale = blend(shell, edge, 0.59);
  marchLegs(s, 0, 0x2a2331, field, true);
  s.bind(J.chest, () =>
    s.group(T(0, 0, 0, 0, 0, 0, scale, 1, big ? 1.118 : 1), () => {
      form(
        s,
        [
          [0.604, 0.168, 0.132, 0, -0.069],
          [0.772, 0.219, 0.177, 0, -0.058],
          [0.963, 0.218, 0.173, 0, -0.032],
          [1.149, 0.276, 0.201],
          [1.365, 0.298, 0.188],
          [1.42, 0.19, 0.15],
          [1.543, 0.137, 0.129, 0, 0.036],
        ],
        black,
        Mat.Cloth,
        11,
        shell,
      );
      for (let i = 0; i < (s.detail ? 3 : 1); i++) {
        const y = 0.891 + 0.094 * i,
          w = 0.233 + i * 0.021;
        form(
          s,
          [
            [y - 0.092, w, 0.182 + i * 0.021, 0, -0.02],
            [y - 0.061, w + 0.019, 0.206 + i * 0.021, 0, -0.01],
            [y + 0.062, w + 0.01, 0.192 + i * 0.021, 0, -0.01],
          ],
          shell,
          Mat.Metal,
          12,
          tint(shell, 1.32),
          ([x, y, z], a) => [x, y + 0.071 * abs(sin(a)), z],
        );
      }
      form(
        s,
        [
          [1.026, 0.226, 0.221],
          [1.113, 0.296, 0.247],
          [1.244, 0.349, 0.251],
          [1.347, 0.361, 0.196],
          [1.441, 0.183, 0.145],
        ],
        tint(shell, 0.84),
        Mat.Metal,
        16,
        pale,
        ([x, y, z], a, t) => [x, y + 0.087 * abs(sin(a)) * (1 - t), z + 0.043 * sin(a * 3) ** 2 * cos(a)],
      );
      if (s.detail) {
        for (const d of sides) {
          sweep(
            s,
            [
              [0, 1.058, 0.237, 0.023],
              [d * 0.146, 1.147, 0.253, 0.023],
              [d * 0.278, 1.256, 0.196, 0.025],
              [d * 0.346, 1.372, 0.084, 0.017],
            ],
            trim,
            Mat.Brass,
            6,
            gold,
          );
          for (let i = 0; i < 3; i++) {
            const x = 0.119 + i * 0.041;
            s.tri(
              [d * x, 1.256, 0.281 - i * 0.015],
              [d * (x + 0.021), 1.252, 0.276 - i * 0.019],
              [d * (x + 0.086), 1.361, 0.193 - i * 0.032],
              pale,
              Mat.Metal,
            );
          }
          rag(s, [d * 0.184, 0.789, 0.068], 0.139, 0.267, tint(shell, 1.25), 0.082, d * 0.18, d * 0.804);
        }
        sweep(
          s,
          [
            [0, 1.379, 0.224, 0],
            [0, 1.29, 0.288, 0.034],
            [0, 1.133, 0.263, 0.024],
            [0, 0.971, 0.199, 0],
          ],
          pale,
          Mat.Metal,
          6,
          iron,
        );
        heraldry(s, role);
        belt(s, [0, 0.791, -0.046], 0.257, 0.206, 0.107, leather, Mat.Cloth, -0.038);
        for (const d of sides)
          belt(s, [0, 0.791 + d * 0.047, -0.044], 0.267, 0.212, 0.018, trim, Mat.Brass, -0.038);
        ironBuckle(s, [0, 0.797, 0.187], 0.087);
      }
      rag(s, [0, 0.789, 0.162], 0.153, big ? 0.608 : 0.475, field, 0.151, 0.028);
      belt(s, [0, 1.415, 0.019], 0.237, 0.226, 0.072, field, Mat.Cloth);
    }),
  );
}
function armorArms(s: Sculpt, role: Regiment) {
  const { shell, trim, eye } = uniforms[role],
    big = leader(role);
  const pale = blend(shell, edge, 0.48);
  for (const [i, d] of sides.entries()) {
    const { shoulder, elbow, hand } = limb(0, d);
    const mid = lerp(shoulder, elbow, 0.51);
    s.bind(J.arm + i, () => {
      sweep(
        s,
        [
          [...shoulder, 0.14],
          [...mid, 0.119],
          [...elbow, 0.102],
          [elbow[0], 0.927, elbow[2], 0.067],
        ],
        shell,
        Mat.Metal,
        10,
        iron,
      );
      s.group(
        T(shoulder[0] + d * (big ? 0.098 : 0.038), 1.341, 0.021, 0, 0, -d * 0.376, big ? 1.22 : 1),
        () => {
          const r = (a: number) => 0.048 * sin(a * d) + 0.029 * cos(a * 4 - 0.285);
          for (let j = s.detail ? 1 : 0; j >= 0; j--) {
            const y = j * -0.086;
            form(
              s,
              [
                [y - 0.054, 0.221, 0.214],
                [y - 0.029, 0.233, 0.229],
                [y + 0.098, 0.193, 0.198],
                [y + 0.163, 0.118, 0.128],
                [y + 0.179, 0.003, 0.003],
              ],
              shell,
              Mat.Metal,
              12,
              pale,
              ([x, y, z], a, t) => [x, y - r(a) * (1 - t), z],
            );
            if (s.detail) {
              form(
                s,
                [
                  [y - 0.047, 0.23, 0.224],
                  [y - 0.019, 0.239, 0.237],
                ],
                trim,
                Mat.Brass,
                12,
                gold,
                ([x, y, z], a) => [x, y - r(a), z],
              );
              for (let k = -2; k < 3; k++) {
                const a = k * 0.733;
                stud(s, [0.231 * sin(a), y + 0.011 - r(a), 0.232 * cos(a)], 0.016, trim);
              }
            }
          }
          if (s.detail) {
            for (let j = 0; j < 3; j++) {
              const x = d * (j - 1) * 0.103;
              plume(
                s,
                [0.44 * x, 0.174, 0.083],
                [x, 0.149, 0.212],
                [1.44 * x, 0.032, 0.253 - 0.039 * Math.abs(j - 1)],
                0.064,
                [0, 0.36, 1],
                shell,
                j === 1 ? trim : pale,
                Mat.Metal,
              );
            }
            setting(s, [0, 0.085, 0.244], 0.044, trim, eye, big ? 6 : 4);
          }
          if (big || role === 'frost') {
            for (let j = 0; j < 3; j++) {
              const x = d * (j - 0.71) * 0.12;
              if (role === 'frost') s.crystal([x, 0.143, 0], 0.074, 0.44 - j * 0.069, eye, Mat.Crystal);
              else
                fang(
                  s,
                  [x, 0.109, 0.024],
                  [x + d * 0.04, 0.217, 0.024],
                  [x + d * 0.173, 0.399 - j * 0.067, -0.084],
                  0.079,
                  trim,
                  iron,
                );
            }
          }
        },
      );
    });
    gauntlet(s, i, d, role, pale, elbow, hand);
  }
}
/** The shield is built in a separate joint, so magnetic attacks and
 * shattered parts expose the same fully sculpted anatomy underneath. */
function shield(s: Sculpt) {
  const { shell, trim, eye } = uniforms.guard;
  const points: V[] = [
    [0, -0.739, 0.132],
    [0.324, -0.484, 0.044],
    [0.417, -0.251, 0.009],
    [0.465, 0.234, -0.025],
    [0.461, 0.46, -0.023],
    [0.311, 0.41, 0.026],
    [0, 0.577, 0.131],
    [-0.311, 0.41, 0.026],
    [-0.461, 0.46, -0.023],
    [-0.465, 0.234, -0.025],
    [-0.417, -0.251, 0.009],
    [-0.324, -0.484, 0.044],
  ];
  s.bind(J.guard, () =>
    s.group(T(-0.183, 0.978, 0.451), () => {
      s.loft([points.map(([x, y, z]) => [x, y, z - 0.098]), points], iron, Mat.Metal);
      const ring = (k: number, h: number): V[] =>
        points.map(([x, y, z]) => [x * k, y * k, z * k + 0.164 * (1 - k) + h]);
      const far = ring(1, 0.018),
        mid = ring(0.967, 0.049),
        near = ring(0.881, 0.045),
        inner = ring(0.812, 0.023);
      const center: V = [0, 0.006, 0.252];
      for (let i = 0; i < points.length; i++) {
        const j = (i + 1) % points.length;
        s.quad(points[i], points[j], mid[j], mid[i], steel, Mat.Metal);
        s.quad(mid[i], mid[j], near[j], near[i], trim, Mat.Brass);
        s.quad(near[i], near[j], inner[j], inner[i], iron, Mat.Metal);
        s.tri(inner[i], inner[j], center, shell, Mat.Metal);
        if (s.detail) {
          const n = lerp(far[i], near[i], 0.545);
          n[2] += 0.022;
          stud(s, n, 0.022, trim);
        }
      }
      for (const d of sides) {
        const c = edge;
        sweep(
          s,
          [
            [0, -0.456, 0.202, 0],
            [d * 0.083, -0.111, 0.233, 0.046, 0.021],
            [d * 0.236, 0.036, 0.16, 0.058, 0.018],
            [d * 0.348, 0.294, 0.089, 0],
          ],
          steel,
          Mat.Metal,
          7,
          c,
        );
        if (s.detail) {
          for (let i = 0; i < 3; i++) {
            sliver(
              s,
              [d * (0.031 + i * 0.043), 0.121 + i * 0.028, 0.248 - i * 0.014],
              [d * (0.196 + i * 0.079), 0.33, 0.183 - i * 0.051],
              d * 0.049,
              c,
            );
            sliver(
              s,
              [d * (0.194 + i * 0.012), -0.181 - i * 0.024, 0.144],
              [d * (0.295 + i * 0.019), -0.137 - i * 0.028, 0.101],
              d * 0.021,
              edge,
            );
          }
        }
      }
      s.oval([0, 0.025, 0.237], [0.146, 0.177, 0.066], iron, Mat.Metal, 12, 7, true, steel);
      s.crystal([0, 0.025, 0.31], 0.058, 0.252, eye, Mat.Light, 5);
      if (s.detail)
        s.group(T(0, 0.022, 0.251, 0, PI / 2, 0, 1, 1, 1.29), () =>
          s.hoop(O, 0.131, 0.022, trim, Mat.Brass, 12, 4),
        );
    }),
  );
}
function sword(s: Sculpt) {
  const { trim, eye } = uniforms.guard;
  s.bind(J.palm + 1, () =>
    s.group(T(...limb(0, 1).hand, 0.23, 0.482, -0.514, 0.885), () => {
      s.rod([0, -0.292, 0], [0, 0.231, 0], 0.048, leather, Mat.Cloth, 0.046, 9);
      for (const d of sides) {
        sweep(
          s,
          [
            [0, 0.139, 0.014, 0.052],
            [d * 0.16, 0.178, 0.018, 0.037],
            [d * 0.269, 0.271, 0.016, 0],
          ],
          trim,
          Mat.Metal,
          7,
          gold,
        );
        if (s.detail) {
          s.rod([0, -0.231, 0], [0, -0.203, 0], 0.059, trim, Mat.Brass, 0.059, 8);
          s.crystal([0, 0.164, d * 0.069], 0.038, 0.204, eye, Mat.Light);
        }
      }
      const rings: [[number, number], ...[number, number][]] = [
        [0.154, 0.066],
        [0.264, 0.122],
        [0.378, 0.083],
        [0.484, 0.133],
        [0.764, 0.093],
        [1.056, 0.077],
        [1.334, 0],
      ];
      for (let i = 1; i < rings.length; i++)
        for (const d of sides)
          for (const z of sides) {
            const [y0, r0] = rings[i - 1],
              [y1, r1] = rings[i];
            s.quad(
              [0, y0, r0 * 0.573 * z],
              [d * r0 * 0.721, y0, r0 * 0.289 * z],
              [d * r1 * 0.721, y1, r1 * 0.289 * z],
              [0, y1, r1 * 0.573 * z],
              steel,
              Mat.Metal,
            );
            s.quad(
              [d * r0 * 0.721, y0, r0 * 0.289 * z],
              [d * r0, y0, 0],
              [d * r1, y1, 0],
              [d * r1 * 0.721, y1, r1 * 0.289 * z],
              edge,
              Mat.Metal,
            );
          }
    }),
  );
}
function standard(s: Sculpt) {
  s.bind(J.chest, () => {
    s.rod([-0.284, 0.65, -0.253], [-0.371, 2.44, -0.299], 0.037, leather, Mat.Wood, 0.041);
    s.rod([-0.476, 2.348, -0.303], [0.462, 2.348, -0.303], 0.033, bronze, Mat.Brass, 0.034);
    rag(s, [0, 2.341, -0.318], 0.486, 0.813, 0xc6201c, 0.166, 0.134, PI, Mat.Banner);
    s.crystal([-0.371, 2.46, -0.301], 0.074, 0.262, fire, Mat.Light);
    for (const d of sides) {
      s.group(T(0.022, 2.123, -0.359 + d * 0.076, d > 0 ? 0 : PI), () => {
        for (const k of sides)
          s.tri([k * 0.219, 0.124, 0.019], [k * 0.051, -0.071, 0.029], [0, -0.013, 0.051], gold, Mat.Brass);
        s.crystal(O, 0.059, 0.241, fire, Mat.Light, 5);
      });
    }
  });
  s.bind(J.palm + 1, () =>
    s.group(T(...limb(0, 1).hand, 0.038, 0.053, -0.27), () => {
      s.rod([0, -0.756, 0], [0, 1.031, 0], 0.031, leather, Mat.Wood, 0.036);
      s.crystal([0, 1.087, 0], 0.078, 0.522, steel, Mat.Metal, 5);
      for (const d of sides)
        fang(s, [0, 0.85, 0], [d * 0.107, 0.953, 0], [d * 0.107, 1.053, 0], 0.044, bronze, iron);
    }),
  );
}
export function knight(s: Sculpt, role: Regiment) {
  breastplate(s, role);
  armorArms(s, role);
  helm(s, role);
  if (role === 'guard') {
    shield(s);
    sword(s);
  } else if (role === 'marshal') {
    furnaceShield(s);
    siegeAxe(s);
  }
  if (role === 'standard') standard(s);
  if (role === 'frost') {
    s.bind(J.palm + 1, () =>
      s.group(T(...limb(0, 1).hand, 0, 0.162, -0.31), () => {
        s.rod([0, -0.786, 0], [0, 0.884, 0], 0.043, 0x234166, Mat.Metal, 0.061);
        for (const d of sides) {
          sweep(
            s,
            [
              [0, 0.621, 0, 0.053],
              [d * 0.151, 0.816, 0, 0.039],
              [d * 0.134, 1.017, 0.015, 0],
            ],
            steel,
            Mat.Metal,
            7,
            edge,
          );
        }
        s.crystal([0, 0.926, 0], 0.081, 0.343, 0x77f9ff, Mat.Crystal);
      }),
    );
  }
}

function crownedDead(s: Sculpt) {
  const purple = 0xe57dff;
  form(
    s,
    [
      [-0.183, 0.041, 0.046, 0, 0.136],
      [-0.139, 0.091, 0.069, 0, 0.13],
      [-0.058, 0.113, 0.091, 0, 0.116],
      [0.006, 0.161, 0.129, 0, 0.069],
      [0.112, 0.158, 0.138, 0, 0.048],
      [0.173, 0.042, 0.062, 0, 0.041],
    ],
    0x625364,
    Mat.Stone,
    15,
    0xc0ad9b,
  );
  for (const d of sides) {
    s.oval([d * 0.077, 0.016, 0.184], [0.061, 0.051, 0.041], black, Mat.Paint, 10, 6);
    fieryEye(s, [d * 0.074, 0.018, 0.219], 0.041, 0.019, d, purple, 0.236, 0.253);
    sweep(
      s,
      [
        [d * 0.019, 0.043, 0.203, 0.013],
        [d * 0.081, 0.064, 0.186, 0.033],
        [d * 0.141, 0.099, 0.149, 0.019],
      ],
      bronze,
      Mat.Brass,
      8,
      gold,
    );
    sweep(
      s,
      [
        [d * 0.114, 0.002, 0.166, 0.019],
        [d * 0.129, -0.042, 0.149, 0.034],
        [d * 0.073, -0.089, 0.179, 0.018],
      ],
      0xbdac9d,
      Mat.Stone,
      7,
      0x928787,
    );
    // A falling chain curtain replaces a knight's cheek plates.
    for (let k = 0; k < 3; k++) {
      const x = d * (0.146 + 0.027 * k),
        z = 0.093 - 0.049 * k;
      sweep(
        s,
        [
          [x, 0.097, z, 0.021],
          [x * 1.16, -0.041, z + 0.024, 0.017],
          [x * 1.342, -0.198, z + 0.011, 0.019],
          [x * 1.207, -0.256 - 0.031 * k, z - 0.014, 0],
        ],
        steel,
        Mat.Metal,
        6,
        iron,
      );
      if (s.detail)
        for (let j = 0; j < 4; j++)
          s.group(T(x * (1.12 + 0.05 * j), 0.017 - j * 0.065, z + 0.027, 0, PI / 2, 0.137 * j), () =>
            s.hoop(O, 0.03, 0.008, j % 2 ? edge : bronze, Mat.Brass, 7, 4),
          );
    }
  }
  s.tri([-0.024, -0.067, 0.216], [0, 0.008, 0.221], [0.024, -0.067, 0.216], black);
  s.oval([0, -0.116, 0.201], [0.076, 0.042, 0.017], black, Mat.Paint, 9, 5);
  for (let j = -3; j <= 3; j++) {
    const x = 0.021 * j;
    s.rod(
      [x, -0.087, 0.214 - (0.026 * abs(j)) / 3],
      [x * 0.91, -0.129, 0.223 - (0.024 * abs(j)) / 3],
      0.009,
      0xcdbea6,
      Mat.Stone,
      0.006,
      5,
    );
    s.rod(
      [x, -0.17, 0.198 - (0.019 * abs(j)) / 3],
      [x * 0.97, -0.137, 0.212 - (0.023 * abs(j)) / 3],
      0.009,
      0xae9c8b,
      Mat.Stone,
      0.006,
      5,
    );
  }
  s.crystal([0, 0.102, 0.196], 0.022, 0.093, purple, Mat.Light);
}
function furnaceMask(s: Sculpt) {
  form(
    s,
    [
      [-0.197, 0.029, 0.047, 0, 0.159],
      [-0.143, 0.144, 0.085, 0, 0.103],
      [-0.039, 0.186, 0.121, 0, 0.089],
      [0.061, 0.214, 0.142, 0, 0.078],
      [0.123, 0.164, 0.107, 0, 0.056],
    ],
    0x221829,
    Mat.Metal,
    14,
    0x643a36,
  );
  for (const d of sides) {
    sweep(
      s,
      [
        [d * 0.013, 0.002, 0.239, 0.014],
        [d * 0.091, 0.033, 0.211, 0.024],
        [d * 0.167, 0.06, 0.153, 0.008],
      ],
      ember,
      Mat.Light,
      6,
      fire,
    );
    sweep(
      s,
      [
        [d * 0.011, 0.029, 0.239, 0.027],
        [d * 0.106, 0.064, 0.202, 0.036],
        [d * 0.211, 0.106, 0.133, 0.029],
        [d * 0.312, 0.153, -0.016, 0],
      ],
      0x844022,
      Mat.Brass,
      9,
      gold,
    );
    sweep(
      s,
      [
        [d * 0.032, -0.212, 0.189, 0.009],
        [d * 0.116, -0.151, 0.166, 0.041],
        [d * 0.174, -0.046, 0.164, 0.033],
        [d * 0.207, 0.11, 0.099, 0],
      ],
      bronze,
      Mat.Brass,
      9,
      iron,
    );
    for (let k = 0; k < 3; k++) {
      const x = d * (0.023 + 0.043 * k);
      sweep(
        s,
        [
          [x, 0.017 + 0.009 * k, 0.234 - 0.021 * k, 0.01],
          [x, -0.058, 0.241 - 0.022 * k, 0.014],
          [x * 0.767, -0.136 + 0.011 * k, 0.23 - 0.016 * k, 0.005],
          [x * 0.562, -0.175 + 0.023 * k, 0.218 - 0.009 * k, 0],
        ],
        fire,
        Mat.Light,
        6,
        ember,
      );
    }
  }
  for (let j = -3; j <= 3; j++) {
    const x = 0.044 * j,
      z = 0.138 - 0.013 * abs(j),
      h = 0.328 - 0.034 * abs(j);
    sweep(
      s,
      [
        [x, 0.068, z, 0.046],
        [x, 0.18, z - 0.011, 0.038],
        [x * 1.29, h - 0.037, z - 0.074, 0.021],
        [x * 1.41, h, z - 0.102, 0],
      ],
      0x291e2a,
      Mat.Metal,
      8,
      bronze,
    );
    sweep(
      s,
      [
        [x, 0.101, z + 0.041, 0.009],
        [x, 0.164, z + 0.034, 0.011],
        [x * 1.217, h - 0.046, z - 0.035, 0],
      ],
      ember,
      Mat.Light,
      6,
      fire,
    );
  }
}
function siegeAxe(s: Sculpt) {
  s.bind(J.palm + 1, () =>
    s.group(T(...limb(0, 1).hand, 0.198, 0.266, -0.497), () => {
      s.rod([0, -0.422, 0], [0, 1.034, 0], 0.047, iron, Mat.Metal, 0.051, 11, true);
      for (const y of [-0.375, -0.139, 0.136, 0.477, 0.702, 0.958])
        s.cylinder([0, y, 0], 0.073, 0.043, bronze, Mat.Brass, 10);
      const blade: V[] = [
        [0.038, 0.681, 0],
        [0.14, 0.582, 0],
        [0.182, 0.548, 0],
        [0.33, 0.372, 0],
        [0.403, 0.589, 0],
        [0.366, 0.678, 0],
        [0.428, 0.671, 0],
        [0.442, 0.863, 0],
        [0.311, 1.148, 0],
        [0.217, 1.04, 0],
        [0.034, 0.945, 0],
      ];
      for (const d of sides) {
        const inner: V[] = blade.map(([x, y]) => [
          0.201 + (x - 0.201) * 0.732,
          0.811 + (y - 0.811) * 0.821,
          0.052 * d,
        ]);
        for (let j = 0; j < blade.length; j++) {
          const i = (j + 1) % blade.length;
          s.quad(blade[j], blade[i], inner[i], inner[j], j > 1 && j < 9 ? edge : bronze, Mat.Metal);
          s.tri(inner[j], inner[i], [0.203, 0.8, 0.099 * d], j > 1 && j < 9 ? 0x4e2a31 : iron, Mat.Metal);
        }
        sweep(
          s,
          [
            [0.281, 0.544, 0.069 * d, 0.006],
            [0.334, 0.771, 0.079 * d, 0.022],
            [0.291, 0.806, 0.088 * d, 0.011],
            [0.343, 0.894, 0.071 * d, 0.014],
            [0.289, 1.076, 0.047 * d, 0],
          ],
          ember,
          Mat.Light,
          6,
          fire,
        );
        stud(s, [0.218, 0.784, 0.091 * d], 0.038, bronze);
      }
      sweep(
        s,
        [
          [-0.013, 0.813, 0, 0.086],
          [-0.138, 0.803, 0.02, 0.093],
          [-0.243, 0.742, 0.018, 0.059],
          [-0.26, 0.604, 0, 0],
        ],
        iron,
        Mat.Metal,
        8,
        edge,
      );
      fang(s, [0, 0.961, 0], [0.024, 1.083, 0], [0.079, 1.233, -0.034], 0.076, bronze, iron);
    }),
  );
}
function furnaceShield(s: Sculpt) {
  s.bind(J.guard, () =>
    s.group(T(-0.233, 0.953, 0.512, -0.14, -0.041, 0.092), () => {
      // The missing right corner exposes metal ribs under the enamel.
      const shape: V[] = [
        [-0.392, -0.527, 0.041],
        [-0.148, -0.681, 0.148],
        [0.216, -0.619, 0.11],
        [0.349, -0.441, 0.024],
        [0.369, 0.004, 0.013],
        [0.226, 0.084, 0.093],
        [0.302, 0.204, 0.039],
        [0.199, 0.263, 0.105],
        [0.262, 0.418, 0.069],
        [0.043, 0.493, 0.149],
        [-0.089, 0.651, 0.154],
        [-0.231, 0.483, 0.097],
        [-0.412, 0.612, 0.038],
        [-0.399, 0.286, 0.041],
        [-0.523, 0.421, -0.084],
        [-0.46, -0.261, 0.009],
      ];
      const ring = (t: number, z: number): V[] =>
        shape.map(([x, y, p]) => [x * t, y * t, p * t + (1 - t) * 0.161 + z]);
      const a = ring(1, -0.091),
        b = ring(0.962, 0.044),
        c = ring(0.831, 0.051);
      for (const [j, v] of shape.entries()) {
        const k = (j + 1) % shape.length;
        s.quad(a[j], a[k], shape[k], v, iron, Mat.Metal);
        s.quad(v, shape[k], b[k], b[j], steel, Mat.Metal);
        s.quad(b[j], b[k], c[k], c[j], bronze, Mat.Brass);
        s.tri(c[j], c[k], [0, 0, 0.249], 0x592632, Mat.Metal);
        s.tri(a[k], a[j], [0, 0, -0.074], iron, Mat.Metal);
        stud(s, c[j], 0.017, edge);
      }
      s.group(T(-0.061, 0.024, 0.237, 0, PI / 2), () => {
        s.oval(O, [0.286, 0.106, 0.338], iron, Mat.Metal, 16, 8, true, black);
        s.hoop([0, 0.063, 0], 0.262, 0.041, bronze, Mat.Brass, 16, 5);
      });
      for (let j = -2; j <= 2; j++) {
        const x = -0.061 + 0.079 * j;
        const h = 0.216 - 0.024 * j * j;
        sweep(
          s,
          [
            [x, 0.031 - h, 0.348 - 0.006 * j * j, 0.009],
            [x, 0.031, 0.363 - 0.006 * j * j, 0.023],
            [x, 0.031 + h, 0.342 - 0.006 * j * j, 0.009],
          ],
          ember,
          Mat.Light,
          8,
          fire,
        );
      }
      for (const d of sides) {
        const x = -0.068 + d * 0.16;
        fang(
          s,
          [x, -0.132, 0.306],
          [x + d * 0.081, -0.239, 0.391],
          [x + d * 0.061, -0.399, 0.423],
          0.071,
          bronze,
          iron,
        );
        fang(
          s,
          [x, 0.163, 0.321],
          [x + d * 0.069, 0.312, 0.362],
          [x + d * 0.043, 0.497, 0.381],
          0.063,
          bronze,
          iron,
        );
      }
    }),
  );
}

function gauntlet(s: Sculpt, i: number, d: number, role: Regiment, pale: number, elbow: V, hand: V) {
  const { shell, trim } = uniforms[role];
  s.bind(J.elbow + i, () => {
    const a = lerp(elbow, hand, 0.166);
    s.rod(elbow, hand, 0.101, black, Mat.Cloth, 0.08);
    s.rod(a, lerp(elbow, hand, 0.827), 0.144, pale, Mat.Metal, 0.092, 10, true);
    if (s.detail) {
      for (const j of [0.103, 0.27, 0.745]) {
        const r = 0.161 - 0.067 * j;
        s.rod(
          lerp(elbow, hand, j),
          lerp(elbow, hand, j + 0.11),
          r,
          j === 0.27 ? shell : trim,
          Mat.Brass,
          r * 0.949,
          10,
          true,
        );
      }
    }
  });
  s.bind(J.palm + i, () =>
    s.group(T(...hand), () => {
      s.oval(O, [0.108, 0.112, 0.096], iron, Mat.Metal, 8, 6, true, shell);
      if (s.detail)
        for (let k = 0; k < 4; k++) {
          const h = 0.063 - k * 0.041;
          sweep(
            s,
            [
              [d * 0.082, h, 0.004, 0.024],
              [d * 0.068, h, 0.064, 0.027],
              [d * 0.004, h, 0.096, 0.027],
              [-d * 0.036, h, 0.057, 0.024],
            ],
            shell,
            Mat.Metal,
            6,
            pale,
          );
        }
    }),
  );
}
