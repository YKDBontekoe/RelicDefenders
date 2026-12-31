import { DecorationId } from '../../../../packages/content/props';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  sin,
  cos,
  hypot,
  sides,
  at,
  multiply,
  sum,
  sub,
  tint,
  blend,
} from '../core/sculpt';
import { arc, brass, edge, ink, wood, iron, weaponModel, elements } from '../actors/weapons';
import { contact, fire, band, halo, mote, line, lantern } from './ambient';
import { oak, tuft, banner } from './landscape';
import { chest } from './shrines';
import { ogee } from './architecture';
import { drawEnemy } from '../bestiary/bestiary';
import { actor } from '../actors/actors';
import { exhibitEnemy } from './exhibits';
import { maps } from '../../../../packages/content';
import { flute } from '../actors/tailor';

const glaze = [0xffae41, 0x55caff, 0x68fba9, 0xc489ff];
const dye = [0xaf4926, 0x235285, 0x317961, 0x6a4691];
const leaves = [0xdb812d, 0x48a8d7, 0x58ab47, 0xbb68a1];
const plinth = 0x5b5869;
const stone = 0xbeb6ae;
export function gemStand(s: Sculpt, c: number) {
  s.lathe(
    O,
    [
      [0, 0.646],
      [0.121, 0.629],
      [0.16, 0.517],
      [0.503, 0.436],
      [0.563, 0.487],
      [0.611, 0.491],
      [0.683, 0.522],
    ],
    plinth,
    Mat.Stone,
    8,
    false,
    true,
    stone,
  );
  for (const [y, r] of [
    [0.08, 0.634],
    [0.185, 0.514],
    [0.451, 0.457],
    [0.601, 0.524],
  ]) {
    s.cylinder([0, y, 0], r, 0.039, brass, Mat.Brass, 8, r + 0.018);
  }
  for (let i = 0; i < 8; i++) {
    const a = (TAU * (i + 0.5)) / 8;
    s.group(T(0, 0.334, 0, a, 0.13), () => {
      s.box([0, 0.058, 0.452], [0.294, 0.213, 0.049], iron, Mat.Metal, 0.024);
      s.crystal([0, 0.066, 0.489], 0.067, 0.169, c, Mat.Crystal, 4);
    });
  }
  s.ring([0, 0.69, 0], 0.462, 0.048, c, Mat.Light, 28);
}
function reliquary(s: Sculpt, c: number) {
  s.group(T(0, 0, 0, 0, 0, 0, 0.821, 1, 0.821), () => gemStand(s, c));
  for (let k = 0; k < 4; k++) {
    const a = ((k + 0.5) * PI) / 2;
    s.group(T(0, 0, 0, a), () => {
      const path: V[] = [
        [0, 0.56, 0.331],
        [0, 0.93, 0.482],
        [0, 1.132, 0.448],
        [0, 1.226, 0.414],
      ];
      flute(s, path, (t) => 0.065 * (1 - 0.989 * t), brass, Mat.Brass);
      s.crystal([0, 1.145, 0.453], 0.054, 0.182, c, Mat.Light);
    });
  }
}
export function brazier(s: Sculpt, c: number) {
  s.lathe(
    O,
    [
      [0, 0.444],
      [0.11, 0.437],
      [0.18, 0.341],
      [0.23, 0.261],
      [0.673, 0.164],
      [0.786, 0.198],
      [0.931, 0.328],
      [1.062, 0.423],
      [1.093, 0.413],
    ],
    0x32304c,
    Mat.Metal,
    10,
    false,
    true,
    0x7793a9,
  );
  for (const [y, r] of [
    [0.103, 0.454],
    [0.216, 0.308],
    [0.339, 0.261],
    [0.684, 0.219],
    [0.768, 0.224],
    [0.998, 0.397],
    [1.075, 0.445],
  ]) {
    s.cylinder([0, y, 0], r, 0.051, brass, Mat.Brass, 10, r - 0.008);
  }
  s.cylinder([0, 1.108, 0], 0.363, 0.017, c, Mat.Hot, 16);
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5;
    s.group(T(0, 0, 0, a), () => {
      s.rod([0, 0.251, 0.242], [0, 0.767, 0.197], 0.028, brass, Mat.Brass, 0.031, 5);
      s.crystal([0, 0.611, 0.211], 0.048, 0.207, c, Mat.Crystal, 4);
      s.rod([0, 0.847, 0.278], [0, 1.197, 0.427], 0.065, brass, Mat.Brass, 0.013, 6);
    });
  }
}
export function bench(s: Sculpt, c: number) {
  for (const d of sides) {
    s.box([d * 0.678, 0.218, 0], [0.159, 0.436, 0.504], wood, Mat.Wood, 0.029);
    s.rod([d * 0.684, 0.113, -0.23], [d * 0.684, 0.985, -0.299], 0.064, iron, Mat.Metal, 0.059);
    s.rod([d * 0.711, 0.422, 0.183], [d * 0.711, 0.687, 0.183], 0.037, brass, Mat.Brass, 0.043);
    s.box([d * 0.708, 0.714, 0.031], [0.105, 0.084, 0.496], wood, Mat.Wood, 0.024);
    s.rod([d * 0.71, 0.691, 0.247], [d * 0.71, 0.718, 0.348], 0.05, brass, Mat.Brass, 0.019);
    s.crystal([d * 0.684, 1.028, -0.307], 0.068, 0.194, c, Mat.Crystal);
  }
  for (let i = 0; i < 3; i++)
    s.box([0, 0.437, (i - 1) * 0.201], [1.723, 0.124, 0.189], tint(wood, 1 - 0.08 * i), Mat.Wood, 0.023);
  for (let i = 0; i < 2; i++)
    s.box([0, 0.66 + i * 0.187, -0.241 - i * 0.022], [1.739, 0.174, 0.103], wood, Mat.Wood, 0.026);
  s.box([0, 0.56, 0.043], [1.281, 0.123, 0.418], c, Mat.Cloth, 0.059);
  s.box([0, 0.561, 0.244], [1.169, 0.016, 0.024], edge, Mat.Brass, 0.008);
}
export function runeCircle(s: Sculpt, c: number, r = 1.28) {
  s.group(T(0, 0.035, 0, 0, 0, 0, r), () => {
    s.cylinder([0, -0.021, 0], 1.022, 0.032, 0x282944, Mat.Stone, 36, 1.009);
    for (const [rad, w] of [
      [0.992, 0.024],
      [0.844, 0.019],
      [0.81, 0.009],
      [0.488, 0.014],
      [0.27, 0.017],
    ]) {
      s.ring([0, 0, 0], rad, w, c, Mat.Light, 56);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      s.group(T(0, 0, 0, a), () => {
        s.crystal([0, 0.015, 0.943], 0.042, 0.131, c, Mat.Crystal, 4);
        s.rod([0, 0, 0.478], [0, 0, 0.793], 0.015, brass, Mat.Brass, 0.013, 5);
        for (const d of sides) {
          s.rod([0, 0.006, 0.79], [d * 0.206, 0.006, 0.189], 0.011, c, Mat.Light, 0.008, 4);
          s.rod([0, 0.002, 0.615], [d * 0.119, 0.002, 0.472], 0.009, c, Mat.Light, 0.013, 4);
        }
        for (let k = 1; k < 5; k++)
          s.group(T(0, 0, 0, (k * TAU) / 60), () =>
            s.box([0, 0.003, 0.917], [0.021, 0.01, k % 2 ? 0.039 : 0.077], i % 2 ? edge : c, Mat.Light),
          );
      });
    }
  });
}
function decorModel(s: Sculpt, kind: number, variant: number) {
  const c = glaze[variant] ?? glaze[0],
    cloth = dye[variant] ?? dye[0];
  switch (kind) {
    case DecorationId.Brazier:
      brazier(s, c);
      break;
    case DecorationId.Banner: {
      s.lathe(
        O,
        [
          [0, 0.296],
          [0.146, 0.279],
          [0.247, 0.157],
          [0.364, 0.086],
        ],
        plinth,
        Mat.Stone,
        8,
      );
      s.cylinder([0, 1.466, 0], 0.043, 2.414, wood, Mat.Wood, 8, 0.037);
      for (const y of [0.463, 1.084, 1.759, 2.439, 2.587])
        s.cylinder([0, y, 0], 0.064, 0.051, brass, Mat.Brass, 8);
      banner(s, [0, 2.384, 0.081], 0, cloth, 1.886, 1.02, edge);
      s.crystal([0, 2.677, 0], 0.083, 0.277, c);
      break;
    }
    case DecorationId.Oak: {
      s.lathe(
        O,
        [
          [0, 0.642],
          [0.163, 0.561],
          [0.269, 0.614],
          [0.361, 0.606],
        ],
        plinth,
        Mat.Stone,
        9,
      );
      s.hoop([0, 0.344, 0], 0.598, 0.042, brass, Mat.Brass, 9);
      s.group(T(0, 0.278, 0), () => oak(s, 2.976, leaves[variant] ?? leaves[0], 20, !s.detail));
      for (let i = 0; i < 8; i++) {
        const a = (TAU * i) / 8;
        tuft(s, [0.423 * sin(a), 0.341, 0.423 * cos(a)], leaves[variant] ?? leaves[0], 0.23, i);
      }
      for (let i = 0; i < 3; i++) {
        const a = (i * TAU) / 3 + 0.292,
          x = sin(a) * 0.973,
          z = cos(a) * 0.973;
        s.rod([x, 1.571, z], [x, 2.243, z], 0.007, ink, Mat.Cloth);
        lantern(s, [x, 1.375, z], c, 0.675);
      }
      break;
    }
    case DecorationId.Spire: {
      s.group(T(0, 0, 0, 0, 0, 0, 1, 0.61, 1), () => gemStand(s, c));
      s.lathe(
        O,
        [
          [0.411, 0.412],
          [0.768, 0.403],
          [2.034, 0.219],
          [2.061, 0.274],
          [2.314, 0.317],
          [2.547, 0.18],
        ],
        tint(cloth, 0.61),
        Mat.Stone,
        6,
        false,
        true,
        cloth,
      );
      for (let i = 0; i < 6; i++)
        s.group(T(0, 0, 0, (i * TAU) / 6), () => {
          s.rod([0, 0.662, 0.412], [0, 2.096, 0.227], 0.036, brass, Mat.Brass, 0.02);
          s.rod([0, 0.844, 0.398], [0, 1.926, 0.266], 0.019, c, Mat.Light, 0.01);
          s.crystal([0, 2.246, 0.307], 0.06, 0.269, c);
        });
      s.cylinder([0, 2.51, 0], 0.248, 0.124, brass, Mat.Brass, 6, 0.274);
      s.crystal([0, 2.787, 0], 0.161, 0.562, c);
      break;
    }
    case DecorationId.Statue:
    case DecorationId.Trophy:
      gemStand(s, c);
      break;
    case DecorationId.Bench:
      bench(s, cloth);
      break;
    case DecorationId.Chest:
      chest(s, cloth, brass, c);
      break;
    case DecorationId.Crystal:
      reliquary(s, c);
      break;
    case DecorationId.WeaponStand: {
      gemStand(s, arc);
      const id = variant,
        gun = id < 5 || id === 6 || id === 14;
      const tall = id === 7 || id === 9 || id === 11 || id === 13;
      s.cylinder([0, 1.074, -0.173], 0.056, 0.82, iron, Mat.Metal, 8);
      s.box([0, 1.356, -0.061], [0.451, 0.144, 0.237], wood, Mat.Wood, 0.03);
      s.hoop([0, 1.038, -0.172], 0.063, 0.028, brass);
      for (const d of sides)
        s.rod([d * 0.214, 1.354, -0.133], [d * 0.214, 1.494, 0.084], 0.033, brass, Mat.Brass, 0.027);
      s.group(
        T(
          gun ? 0.228 : 0,
          tall ? 1.163 : 1.482,
          0.108,
          gun ? PI / 2 : 0,
          gun ? -0.235 : 0,
          gun ? 0 : -0.319,
          1.06,
        ),
        () => weaponModel(s, id),
      );
      break;
    }
    case DecorationId.RuneCircle:
      runeCircle(s, c);
      break;
    case DecorationId.Archway: {
      ogee(s, 2.53, 1.017, 0.584, stone, brass);
      for (const d of sides) {
        s.box([d * 1.163, 0.314, 0], [0.579, 0.628, 0.742], plinth, Mat.Stone, 0.042);
        s.box([d * 1.163, 0.611, 0], [0.591, 0.089, 0.784], brass, Mat.Brass, 0.021);
        s.box([d * 1.163, 1.013, 0.301], [0.114, 0.721, 0.052], cloth, Mat.Banner, 0.012);
        lantern(s, [d * 1.204, 1.559, 0.461], c, 1.175);
        s.rod([d * 1.204, 1.64, 0.261], [d * 1.204, 1.935, 0.461], 0.028, brass, Mat.Brass, 0.051);
      }
      s.crystal([0, 2.636, 0.383], 0.142, 0.374, c, Mat.Light, 4);
      break;
    }
  }
}
function castStage(target: Stage, c: number, gem: number, floor: boolean): Stage {
  const key0 = 'statue/' + c + '/' + gem + '/';
  return {
    light() {},
    draw(key, model, root, _, opacity = 1, layer, joints, detail) {
      if (typeof model !== 'function') return;
      target.draw(
        key0 + key,
        (s) => s.cast(c, floor ? Mat.Stone : Mat.Brass, gem, () => model(s)),
        root,
        0xffffff,
        opacity,
        layer,
        joints,
        detail,
      );
    },
  };
}
/** Cast the existing boss model in brass at its true foot position, independent of combat. */
export function bossTrophy(
  stage: Stage,
  lens: Director,
  e: Environment,
  boss: number,
  pos: V,
  yaw: number,
  height: number,
) {
  const trophy = castStage(stage, 0xd78f43, 0xffdb94, false);
  const mob = exhibitEnemy(boss, true, yaw);
  [mob.x, mob.y, mob.z] = pos;
  drawEnemy(trophy, mob, { ...e, still: true, time: 0 }, lens, {
    inspect: true,
    scale: height / (maps[boss]?.height ?? 4),
  });
}

interface Options {
  scale?: number;
  ghost?: boolean;
  valid?: boolean;
  inspect?: boolean;
}
export function decorate(
  stage: Stage,
  lens: Director,
  e: Environment,
  kind: number,
  variant: number,
  pos: V,
  yaw: number,
  opts: Options = {},
) {
  const size = opts.scale ?? 1,
    ghost = !!opts.ghost;
  const hue = opts.valid === false ? 0xff5441 : 0x61ffdc;
  const c = glaze[variant] ?? glaze[0];
  const d = opts.inspect ? 0 : hypot(...sub(lens.eye, pos)),
    detail = Number((d < 16 && !e.low) || opts.inspect);
  const root = T(...pos, yaw, 0, 0, size);
  const paint: Stage = ghost
    ? {
        light() {},
        draw(key, model, world, _, _a, _b, joints, detail) {
          stage.draw(key, model, world, hue, 0.432, 'translucent', joints, detail);
        },
      }
    : stage;
  paint.draw(
    'decor/' + kind + '/' + variant,
    (s) => decorModel(s, kind, variant),
    root,
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  if (kind === DecorationId.Statue) {
    const statue = castStage(paint, [0xbf8761, 0xa9d2ec, 0x6ba798, 0xb5a6bf][variant], c, true);
    actor(statue, multiply(root, T(0, 0.691, 0, 0, 0, 0, 0.771)), { classId: 0 }, { time: 0, detail });
  }
  if (kind === DecorationId.Trophy) {
    bossTrophy(paint, lens, e, variant, [pos[0], pos[1] + 0.697 * size, pos[2]], yaw, 1.048 * size);
  }
  if (kind === DecorationId.Crystal) {
    const p = at(root, [0, 1.432 + 0.116 * sin(e.time * 2), 0]);
    paint.draw(
      'display-crystal',
      (s) => {
        s.crystal(O, 0.366, 0.992, 0xffffff);
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5;
          s.crystal([sin(a) * 0.45, 0.024 * sin(i), cos(a) * 0.45], 0.043, 0.18, 0xffffff, Mat.Light);
        }
      },
      T(...p, e.time * 0.512, 0, 0, size),
      c,
    );
    if (!ghost) halo(stage, lens, p, size * 0.897, c, 0.36);
  }
  if (ghost) {
    const p = at(root, [0, 0.09, 0]);
    band(stage, p, 0.784, hue, 0.886, true);
    line(stage, p, at(root, [0, 0.095, 1.196]), 0.039, hue, 0.96);
  } else {
    if (kind === DecorationId.Brazier && d < 27) {
      const p = at(root, [0, 1.118, 0]);
      // Painted flame volume is tinted only for ornamental braziers.
      if (!variant) fire(stage, lens, p, e.time, size * 0.694, e.low || d > 9);
      else {
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5;
          const h = size * (0.537 + 0.114 * sin(e.time * 5 + i) + 0.17 * Number(i === 2));
          const glow = sum(p, [size * sin(a) * 0.142, 0, size * cos(a) * 0.142]);
          stage.draw(
            'decor-fire',
            (s) =>
              s.lathe(
                O,
                [
                  [0, 0.092],
                  [0.107, 0.145],
                  [0.423, 0.112, 0.128, 0.057],
                  [0.721, 0.056, 0.084, -0.016],
                  [1, 0.005, 0.009, 0.05],
                ],
                0xffffff,
                Mat.Fire,
                7,
                false,
                false,
              ),
            T(...glow, a, 0, 0.126 * sin(e.time * 4.9 + i), size, h, size),
            c,
          );
        }
        halo(stage, lens, p, size * 0.943, c, 0.447);
      }
      if (d < 9) stage.light(p, c, 4, 1.64 + 0.251 * sin(e.time * 4));
    }
    if (kind === DecorationId.RuneCircle) {
      for (let i = 0; i < (e.low ? 6 : 23); i++) {
        const a = i * 2.841 + e.time * 0.491,
          t = (i * 0.2481 + e.time * 0.426) % 1;
        mote(stage, at(root, [sin(a), 0.195 + t * 0.394, cos(a)]), size * 0.025, c, 1 - t, 2);
      }
    }
    if (kind !== DecorationId.RuneCircle) {
      const foot = at(root, [0, 0.041, 0]);
      contact(stage, foot, size * (kind === DecorationId.Banner ? 0.469 : 0.79), 0.631, 0.598 * size);
    }
  }
}

/** Glyph strokes on the front and back faces of a carved focus. */
function glyph(s: Sculpt, id: number, c: number) {
  const stroke = (...points: [number, number][]) => {
    const path = points.map(([x, y]): V => [x, y, 0]);
    s.line(path, 0.031, c, Mat.Light, 6);
    for (const a of path) s.oval(a, [0.032, 0.032, 0.024], c, Mat.Light, 7, 4);
  };
  switch (id) {
    case 0:
      stroke(
        [-0.171, -0.219],
        [-0.261, 0.041],
        [-0.181, 0.242],
        [-0.093, 0.146],
        [0.042, 0.351],
        [0.252, 0.014],
        [0.181, -0.219],
        [0, -0.335],
        [-0.171, -0.219],
      );
      stroke([0, -0.233], [-0.066, -0.071], [0.041, 0.083], [0.068, -0.101], [0, -0.233]);
      break;
    case 1:
      for (let i = 0; i < 6; i++)
        s.group(T(0, 0, 0, 0, 0, (i * TAU) / 6), () => {
          stroke([0, 0], [0, 0.352]);
          stroke([-0.094, 0.28], [0, 0.157], [0.094, 0.28]);
        });
      break;
    case 2:
      stroke(
        [0.053, 0.348],
        [-0.212, -0.018],
        [0, 0],
        [-0.086, -0.348],
        [0.212, 0.068],
        [0.031, 0.057],
        [0.053, 0.348],
      );
      break;
    case 3:
      stroke(
        [0, 0.333],
        [-0.229, 0.029],
        [-0.228, -0.149],
        [-0.096, -0.261],
        [0.096, -0.261],
        [0.228, -0.149],
        [0.229, 0.029],
        [0, 0.333],
      );
      for (const d of sides) stroke([d * 0.046, -0.024], [d * 0.091, -0.084], [d * 0.137, -0.017]);
      break;
    case 4:
      for (let i = -1; i <= 1; i++)
        s.group(T(0, -0.27, 0, 0, 0, 0.532 * i), () => {
          stroke([0, 0], [0, 0.548]);
          stroke([-0.081, 0.443], [0, 0.554], [0.083, 0.442]);
        });
      break;
    case 5:
      stroke([-0.267, 0.23], [0, -0.251], [0.27, 0.23], [0.087, 0.152]);
      stroke([0.27, 0.23], [0.243, 0.046]);
      stroke([-0.259, -0.329], [0.259, -0.329]);
      break;
    case 6:
      for (let i = 0; i < 4; i++)
        s.group(T(0, 0, 0, 0, 0, (i * PI) / 2), () => stroke([-0.061, 0.084], [0, 0.342], [0.067, 0.084]));
      break;
    case 7:
      stroke([-0.228, -0.228], [0.241, 0.241], [0.146, -0.001]);
      stroke([0.241, 0.241], [0, 0.124]);
      stroke([-0.161, -0.242], [-0.262, -0.14]);
      break;
    case 8:
      for (const d of sides) stroke([0, -0.316], [0.292 * d, 0.082], [0.157 * d, 0.273], [0, 0.129]);
      stroke([-0.138, -0.008], [0.136, -0.008]);
      stroke([0, -0.157], [0, 0.11]);
      break;
    case 9:
      for (const d of sides) stroke([0, 0.0], [0.212 * d, 0.181], [0.212 * d, 0.294]);
      stroke([0, -0.303], [0, 0.037]);
      break;
    default:
      for (let i = 0; i < 8; i++)
        s.group(T(0, 0, 0, 0, 0, (i * PI) / 4), () => stroke([0, 0.126], [0, i % 2 ? 0.227 : 0.352]));
      s.crystal(O, 0.068, 0.186, c, Mat.Light, 4);
  }
}
export function runeModel(s: Sculpt, element: number, id: number) {
  const c = elements[element] ?? arc;
  const stone = blend(0x171731, c, 0.156);
  s.group(T(0, 0, 0, 0, PI / 2), () => {
    s.lathe(
      O,
      [
        [-0.174, 0.432],
        [-0.119, 0.556],
        [-0.07, 0.604],
        [0.07, 0.604],
        [0.119, 0.556],
        [0.174, 0.432],
      ],
      stone,
      Mat.Stone,
      8,
    );
    s.cylinder(O, 0.628, 0.057, brass, Mat.Brass, 8);
    for (const d of sides) {
      s.hoop([0, d * 0.093, 0], 0.588, 0.021, brass, Mat.Brass, 8);
      s.hoop([0, d * 0.179, 0], 0.418, 0.016, brass, Mat.Brass, 16);
      s.hoop([0, d * 0.123, 0], 0.533, 0.006, c, Mat.Light, 24);
      for (let i = 0; i < 8; i++) {
        s.group(T(0, d * 0.119, 0, ((i + 0.5) * PI) / 4), () => {
          s.rod([0, 0, 0.479], [0, d * 0.014, 0.574], 0.031, brass, Mat.Brass, 0.01, 4);
          for (const side of sides)
            s.crystal([side * 0.077, d * 0.025, 0.482], 0.029, 0.073, c, Mat.Crystal, 4);
        });
      }
    }
  });
  for (const d of sides) s.group(T(0, 0, d * 0.181, d < 0 ? PI : 0), () => glyph(s, id, c));
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    s.group(T(0, 0, 0, 0, 0, a), () => {
      s.rod([0, 0.549, 0], [0, 0.788, 0], 0.104, brass, Mat.Brass, 0.008, 4);
      s.crystal([0, 0.626, 0.074], 0.041, 0.155, c, Mat.Light, 4);
      s.crystal([0, 0.626, -0.074], 0.041, 0.155, c, Mat.Light, 4);
    });
  }
}
export function showRune(
  stage: Stage,
  lens: Director,
  e: Environment,
  element: number,
  id: number,
  yaw: number,
) {
  const c = elements[element] ?? arc;
  const p: V = [0, 1.119 + 0.074 * sin(e.time * 2), 0];
  stage.draw(
    'focus/' + element + '/' + id,
    (s) => runeModel(s, element, id),
    T(...p, yaw, 0, 0.071 * sin(e.time * 1.479), 1.138),
  );
  halo(stage, lens, p, 1.489, c, 0.432);
  stage.light([0, 1.681, -0.677], c, 3, 0.6);
  for (let i = 0; i < 22; i++) {
    const a = (i * TAU) / 22 + e.time * 0.386,
      q = (e.time * 0.498 + i * 0.3749) % 1;
    const r = 0.839 + 0.198 * q;
    mote(stage, sum(p, [sin(a) * r, cos(a) * r, 0.401 * sin(3 * a)]), 0.034, c, sin(PI * q), 1.433);
  }
  contact(stage, [0, 0.019, 0], 0.77, 0.494, 0.32);
}
