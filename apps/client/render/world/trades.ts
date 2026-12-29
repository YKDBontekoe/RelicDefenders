import { SpeciesId } from '../../../../packages/progression/catalog';
import { type Sculpt, color, Mat, O, PI, T, TAU, sin, cos, sides, tint } from '../core/sculpt';
import { type CastMember, staff } from '../actors/portraits';
import { visitors, type Trade } from './square';
import { staffModel } from '../actors/uniforms';
import { setting, plume } from '../core/relief';
import { J } from '../actors/costumes';
import { lantern } from './ambient';
import { ink, arc, wood, steel, brass, cream, shield } from '../actors/weapons';
import { handwork } from './instruments';

const hair = ['#ba7547', '#311b20', '#e6cd98', '#884025', '#524156', '#311c28', '#bbb0a5', '#9d6448'];
const skin = ['#a76743', '#ebaf85', '#894935', '#c58455', '#894c35', '#b9774e', '#79452f', '#e3ad7a'];
// Keep the familiar silhouettes of each guild but vary fabric, proportions,
// complexion and hair. Visitors never carry a resident’s service equipment.
export const cast: CastMember[] = visitors.map(({ coat, color, trade }, i) => {
  const member = staff[coat];
  const v = member.appearance;
  const isFolk = v.species < SpeciesId.Beastfolk;
  return {
    ...member,
    width: member.width * (0.951 + 0.047 * sin(i * 2.7)),
    height: member.height * (trade === 'pupil' ? 0.915 : 0.952 + 0.051 * sin(i * 2.32)),
    appearance: {
      ...v,
      face: trade === 'runner' ? 3 + (i % 5) : (i * 5 + 2) % 13,
      hair: isFolk ? (i * 3 + 2) % 8 : v.hair,
      skin: isFolk ? skin[(i * 3 + 1) % skin.length] : v.skin,
      dye: color,
      hairColor: hair[(i * 7 + 1) % hair.length],
      mark: 0,
      trim: i % 2 ? '#e7b565' : '#f2d89a',
    },
  };
});
function basket(s: Sculpt, flowers: boolean) {
  const reed = 0xb06d34;
  s.lathe(
    O,
    [
      [-0.124, 0.144, 0.113],
      [-0.062, 0.21, 0.158],
      [0.061, 0.235, 0.177],
      [0.092, 0.231, 0.179],
    ],
    reed,
    Mat.Wood,
    14,
    true,
  );
  s.group(T(0, 0, 0, 0, 0, 0, 1, 1, 0.76), () => {
    for (let j = 0; j < 7; j++) {
      const h = j * 0.032 - 0.108;
      s.hoop(
        [0, h, 0],
        0.178 + 0.056 * sin((j + 0.4) * 0.22),
        0.012,
        j % 2 ? 0xb2723e : 0xd19b56,
        Mat.Wood,
        16,
        5,
      );
    }
    for (let j = 0; j < 16; j++) {
      const a = (j * TAU) / 16;
      s.rod(
        [0.153 * sin(a), -0.117, 0.153 * cos(a)],
        [0.239 * sin(a), 0.092, 0.239 * cos(a)],
        0.009,
        0x85421e,
        Mat.Wood,
      );
    }
  });
  s.oval([0, 0.076, 0], [0.223, 0.047, 0.164], flowers ? 0x224e43 : 0xb33b34, Mat.Cloth);
  if (flowers) {
    for (let i = 0; i < 17; i++) {
      const a = i * 2.399,
        r = 0.058 + 0.172 * Math.sqrt(i / 17),
        x = r * sin(a),
        z = r * 0.74 * cos(a),
        h = 0.205 + 0.068 * sin(i * 8);
      s.rod([x * 0.44, 0.087, z * 0.41], [x, h, z], 0.009, 0x4b7931, Mat.Leaf);
      s.group(T(x, h, z, a, 0.77), () => {
        s.oval(
          O,
          [0.048, 0.033, 0.048],
          [0xed6937, 0xf6af30, 0xed6087, 0x9468d7, 0xffcfab][i % 5],
          Mat.Cloth,
          7,
          5,
        );
        s.oval([0, 0.028, 0], [0.023, 0.014, 0.023], 0xffda73, Mat.Brass, 6, 4);
        s.oval([0, -0.01, 0.046], [0.041, 0.018, 0.072], i % 2 ? 0x345f32 : 0x729e43, Mat.Leaf, 7, 4);
      });
    }
  } else
    for (let i = 0; i < 5; i++) {
      s.group(
        T((i - 2) * 0.074, 0.133 + 0.025 * cos(i * 3), 0.016, sin(i * 3) * 0.32, -0.35 + 0.18 * sin(i), 0.07),
        () => {
          s.oval(O, [0.062, 0.064, 0.155], 0xb25121, Mat.Wood, 10, 7, true, 0xfab354);
          for (let j = -1; j < 2; j++)
            s.rod(
              [-0.031, 0.053, 0.067 * j - 0.02],
              [0.031, 0.053, 0.067 * j + 0.019],
              0.009,
              0xffdc92,
              Mat.Cloth,
            );
        },
      );
    }
}
function book(s: Sculpt) {
  for (const d of sides) {
    s.group(T(0, 0, 0, 0, 0, 0.24 * d), () => {
      s.box([d * 0.103, -0.015, 0], [0.21, 0.029, 0.296], 0x773727, Mat.Wood, 0.008);
      s.box([d * 0.1, 0.006, 0], [0.196, 0.034, 0.278], 0xf2daac, Mat.Cloth, 0.005);
      for (let i = 0; i < 8; i++)
        s.box([d * 0.106, 0.024, 0.114 - i * 0.028], [0.121 + 0.024 * sin(i * 2.4), 0.002, 0.005], 0x725046);
      for (const k of sides) s.box([d * 0.191, 0, k * 0.137], [0.037, 0.037, 0.023], brass, Mat.Brass);
    });
  }
  s.rod([0, 0, -0.154], [0, 0, 0.154], 0.018, 0x522822, Mat.Wood);
  s.box([0.024, 0.024, 0], [0.019, 0.004, 0.354], 0xd5462a, Mat.Cloth);
}
function lance(s: Sculpt) {
  s.rod([0, -0.94, 0], [0, 1.18, 0], 0.027, 0x63302a, Mat.Wood, 0.023, 9);
  for (const y of [-0.94, -0.12, 0.11, 0.91, 1.02, 1.15])
    s.cylinder([0, y, 0], 0.035, 0.039, brass, Mat.Brass, 10);
  s.crystal([0, 1.274, 0], 0.073, 0.477, steel, Mat.Metal, 4);
  s.crystal([0, 1.22, 0], 0.044, 0.202, arc, Mat.Light, 5);
  s.rod([0, 0.986, -0.012], [0, 0.986, -0.364], 0.012, brass, Mat.Brass);
  for (const d of sides)
    s.patch(
      8,
      3,
      (u, v) => [d * 0.004 + 0.041 * sin(3 * u + v * 5), 0.985 - v * (0.348 - 0.177 * u), -0.024 - 0.292 * u],
      0xc33f36,
      Mat.Banner,
    );
}
function crate(s: Sculpt) {
  for (let i = 0; i < 4; i++) {
    s.box(
      [0, (i - 1.5) * 0.075, 0],
      [0.479, 0.071, 0.376],
      tint(wood, 0.88 + 0.11 * sin(i * 4)),
      Mat.Wood,
      0.006,
    );
  }
  for (const d of sides)
    for (const e of sides) {
      s.box([d * 0.207, 0, e * 0.193], [0.051, 0.323, 0.026], 0xb37145, Mat.Wood, 0.005);
      s.box([d * 0.123, e * 0.156, 0], [0.031, 0.014, 0.39], ink, Mat.Metal);
      s.box([d * 0.123, 0, e * 0.189], [0.031, 0.319, 0.015], ink, Mat.Metal);
      s.box([d * 0.122, 0.03, e * 0.201], [0.049, 0.059, 0.012], brass, Mat.Brass, 0.007);
    }
  s.group(T(0, 0, 0.195, 0, 0, PI * 0.25), () => s.box(O, [0.097, 0.097, 0.011], cream, Mat.Paint));
}
function tools(s: Sculpt, job: Trade) {
  switch (job) {
    case 'herbalist':
    case 'baker':
      basket(s, job === 'herbalist');
      break;
    case 'porter':
      crate(s);
      break;
    case 'runner':
      s.cylinder(O, 0.041, 0.325, cream, Mat.Cloth, 10);
      for (const d of sides) s.cylinder([0, 0.153 * d, 0], 0.044, 0.018, brass, Mat.Brass);
      s.cylinder(O, 0.044, 0.046, 0xd54732, Mat.Cloth);
      s.crystal([0, 0, 0.044], 0.033, 0.069, brass, Mat.Brass);
      break;
    case 'guard':
      lance(s);
      break;
    case 'scholar':
      book(s);
      break;
    case 'acolyte':
      for (const d of sides) s.rod([0, 0, 0], [d * 0.075, -0.18, 0], 0.008, brass, Mat.Brass);
      lantern(s, [0, -0.312, 0], 0xffbe55, 0.71);
      break;
  }
}
export function visitorModel(s: Sculpt, id: number) {
  const person = visitors[id];
  staffModel(s, cast[id], false);
  s.bind(handwork.main, () => tools(s, person.trade));
  if (person.trade === 'guard') {
    // The wrist is a rigid frame. A stretched forearm segment can
    // pivot almost flat as the guard steps forward.
    const inset = [arc, 0xdd6047, 0x7dcd96, 0xe7be56][id % 4];
    s.bind(J.handL, () => {
      s.rod([0, -0.072, 0.042], [0, 0.074, 0.042], 0.014, wood, Mat.Wood);
      s.group(T(-0.037, 0.047, 0.124, -0.488, -0.546, 0.13), () => {
        shield(s, color(person.color), brass, inset, 0.61, true);
        if (s.detail)
          for (let i = 0; i < 8; i++) {
            const a = (i * PI) / 4;
            s.group(T(0, 0, 0, 0, 0, a), () =>
              plume(
                s,
                [0, 0.098, 0.083],
                [0, 0.127, 0.088],
                [0, 0.182, 0.061],
                0.021,
                [0, 0, 1],
                brass,
                cream,
                Mat.Gilt,
              ),
            );
          }
      });
    });
    s.bind(J.torso, () => setting(s, [0.089, 0.318, 0.188], 0.027, brass, inset, 4));
  }
  if (person.trade === 'runner')
    s.bind(J.torso, () => {
      s.box([0, -0.032, -0.179], [0.381, 0.239, 0.13], 0x6d3625, Mat.Wood, 0.031);
      s.box([0, 0.045, -0.24], [0.346, 0.132, 0.029], 0xac572e, Mat.Wood, 0.018);
      s.box([0, 0.001, -0.264], [0.071, 0.056, 0.021], brass, Mat.Brass, 0.01);
      s.rod([-0.158, 0.38, 0.097], [0.173, -0.056, 0.145], 0.029, 0x7d4426, Mat.Wood);
    });
}
