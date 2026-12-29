import type { Stage, Environment } from '../core/pipeline';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  T,
  O,
  Mat,
  PI,
  TAU,
  at,
  sin,
  cos,
  sides,
  blend,
  tint,
  multiply,
} from '../core/sculpt';
import { iron, ink, ember, brass } from '../actors/weapons';
import { mote } from './ambient';

// The shoulder camera can extend 0.15 m beyond the playable edge. Keep
// the gate's lanterns (1.181 m from the mount) and embers behind it.
export const gateRecess = 1.72;

/** Positive local Z always faces the lane. The stonework, the recessed
 * portal and all escaping sparks use this frame, including on high sills. */
export function gateMount([x, y, z]: V, yaw: number) {
  return T(x - gateRecess * sin(yaw), y - 0.052, z - gateRecess * cos(yaw), yaw);
}

const axis = 2.06,
  aperture = 1.48;
const faceDepth = (r: number) => 0.024 + 0.246 * Math.sqrt(r / aperture);

/** A solid fan closes the entire arch. Fitting the glow into this recess
 * avoids a camera-facing disk intersecting the lintel or the foot of the gate. */
export function portalChamber(s: Sculpt, r: Region) {
  const lip = blend(0xd76b46, r.metal, 0.32);
  const jamb = 2.067,
    spring = 2.4;
  const atRim = (a: number): V => [jamb * sin(a), spring + jamb * cos(a), -0.063];
  const pupil: V = [0, axis, -0.063];
  const a: V = [-jamb, 0, -0.063],
    b: V = [jamb, 0, -0.063];
  const shade = blend(0x39263b, r.roof, 0.36);
  s.tri(a, b, pupil, shade, Mat.Flat);
  s.tri(atRim(-PI / 2), a, pupil, shade, Mat.Flat);
  s.tri(b, atRim(PI / 2), pupil, shade, Mat.Flat);
  for (let i = 0; i < 19; i++)
    s.tri(pupil, atRim(PI * (i / 19 - 0.5)), atRim(PI * ((i + 1) / 19 - 0.5)), shade, Mat.Flat);
  const n = s.detail ? 48 : 30;
  // A continuous deep-red bowl, rimmed with molten metal. Its vertex colours
  // follow the spiral into the dark centre, in the same space as the wisps.
  const bowl = (u: number, v: number): V => {
    const rad = 0.053 + (aperture - 0.053) * v;
    return [rad * sin(TAU * u), axis + rad * cos(TAU * u), faceDepth(rad)];
  };
  s.patch(
    n,
    s.detail ? 6 : 3,
    bowl,
    (u, v) => {
      const heat = 0.16 + 0.76 * v * v + 0.072 * sin(u * TAU * 5 + v * 7) + 0.051 * cos(u * TAU * 3 - v * 5);
      return blend(shade, 0xb44737, heat);
    },
    Mat.Flat,
    true,
  );
  s.group(T(0, axis, 0, 0, PI / 2), () => {
    s.ring([0, 0.057, 0], 0.065, 0.065, 0x0d0a21, Mat.Flat, 12);
    s.lathe(
      O,
      [
        [-0.084, 1.836],
        [0.222, 1.843],
        [0.339, 1.74],
        [0.355, 1.603],
        [0.261, 1.456],
      ],
      ink,
      Mat.Metal,
      s.detail ? 40 : 24,
      false,
      false,
      0x864238,
    );
    s.ring([0, 0.327, 0], 1.542, 0.062, lip, Mat.Flat, n);
    s.ring([0, 0.365, 0], 1.713, 0.044, r.metal, Mat.Brass, n);
    // The eight clasp stones point down the throat of the portal.
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      s.group(T(0, 0, 0, a), () => {
        s.loft(
          [
            [
              [0, 0.234, 1.396],
              [0.131, 0.234, 1.712],
              [0, 0.234, 1.9],
              [-0.131, 0.234, 1.712],
            ],
            [
              [0, 0.418, 1.393],
              [0.11, 0.431, 1.696],
              [0, 0.461, 1.858],
              [-0.11, 0.431, 1.696],
            ],
          ],
          iron,
          Mat.Metal,
          false,
          true,
          r.metal,
        );
        s.tri([-0.073, 0.443, 1.691], [0.073, 0.443, 1.691], [0, 0.454, 1.498], lip, Mat.Light);
        if (!s.detail) return;
        // Interrupted gilding and red runes are flush with the outer collar.
        for (const d of sides) {
          s.ring([0, 0.367, 0], 1.661, 0.021, brass, Mat.Brass, 3, d * 0.127, d * 0.254);
          s.ring([0, 0.368, 0], 1.657, 0.043, ember, Mat.Light, 2, d * 0.279, d * 0.313);
        }
      });
    }
  });
  const truss = blend(r.roof, 0x321f38, 0.43);
  for (const d of sides) {
    const x = d * 2.568;
    s.box([x, 1.709, 0.721], [0.366, 2.067, 0.073], truss, Mat.Metal);
    s.box([x, 0.851, 0.724], [0.685, 0.115, 0.209], r.metal, Mat.Brass, 0.022);
    s.box([x, 3.825, 0.804], [0.467, 0.061, 0.123], r.metal, Mat.Brass);
    // A red enamel standard below each lamp, with the same split-point
    // emblem as the collar. Keep these out of the walkable opening.
    const tip: V = [x, 1.062, 0.802],
      left: V = [x - 0.213, 2.286, 0.802],
      right: V = [x + 0.213, 2.286, 0.802];
    s.tri(left, right, tip, 0x97263b, Mat.Cloth);
    s.tri([x, 1.514, 0.811], [x - 0.093, 2.124, 0.811], [x + 0.093, 2.124, 0.811], lip, Mat.Light);
    if (!s.detail) continue;
    s.rod(left, right, 0.035, r.metal, Mat.Brass, 0.035, 5);
    for (const side of sides) {
      s.rod(side < 0 ? left : right, tip, 0.023, r.metal, Mat.Brass, 0.009, 4);
      const z = x + side * 0.193;
      s.box([z, 1.659, 0.77], [0.033, 1.441, 0.072], r.metal, Mat.Brass);
    }
    // A fan of swept fins crowns each turret, leaving the keystone clear.
    for (let i = 0; i < 3; i++) {
      const h = 4.041 + i * 0.118;
      const foot: V = [x - d * 0.168, h - 0.369, 0.503];
      const spike: V = [x - d * (0.181 + i * 0.347), 5.547 - i * 0.269, 0.411];
      s.rod(foot, spike, 0.181, truss, Mat.Metal, 0.004, 4);
      s.rod([foot[0], foot[1] + 0.067, 0.665], spike, 0.038, tint(r.metal, 1.38), Mat.Brass, 0.002, 4);
    }
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.91) * PI) / 10;
      s.group(T(d * 2.219 * sin(a), spring + 2.219 * cos(a), 0.679, 0, 0, -d * a), () => {
        s.box(O, [0.093, 0.326, 0.087], r.metal, Mat.Brass);
        s.box([0, 0.052, 0.054], [0.053, 0.13, 0.021], ember, Mat.Light);
      });
    }
  }
}

/** Draw the ribbons just above the bowl, with cooler tails and a fine hot
 * edge. Their width tapers into the centre and the outer rim independently. */
function streamers(s: Sculpt) {
  for (let i = 0; i < 4; i++) {
    const initial = (TAU * i) / 4;
    const wide = i % 2 === 0;
    s.patch(
      s.detail ? 24 : 15,
      2,
      (u, v) => {
        const r = 0.139 + 1.317 * u;
        const width = (0.033 + sin(PI * u) ** 0.802) * (wide ? 0.52 : 0.31);
        const a = initial + 4.14 * Math.sqrt(u + 0.091) + 0.081 * sin(9 * u + i) + v * width;
        return [r * cos(a), r * sin(a), faceDepth(r) + 0.042 + 0.011 * sin(v * PI)];
      },
      (u, v) => {
        if (v === 0.5) return blend(0xcb5035, 0xffac69, sin(u * PI));
        return v === 0 ? 0xad3833 : 0x702637;
      },
      Mat.Flat,
    );
    if (!s.detail) continue;
    s.patch(
      19,
      1,
      (u, v) => {
        const r = 0.373 + 1.04 * u,
          a = initial + 4.14 * Math.sqrt(0.271 + u * 0.785) - 0.171 + v * (0.01 + 0.045 * sin(u * PI));
        return [r * cos(a), r * sin(a), faceDepth(r) + 0.067];
      },
      (u) => blend(0x933335, 0xee8550, sin(PI * u)),
      Mat.Flat,
    );
  }
  s.group(T(0, 0, 0.129, 0, PI / 2), () => {
    s.ring(O, 0.195, 0.037, 0xe87548, Mat.Light, 24);
    s.ring([0, 0.01, 0], 0.161, 0.161, 0x100b24, Mat.Flat, 24);
  });
}

export function spawnVortex(stage: Stage, atGate: V, yaw: number, index: number, e: Environment) {
  const mount = gateMount(atGate, yaw);
  const t = e.still ? 0 : e.time;
  stage.draw(
    'spawn vortex',
    streamers,
    multiply(mount, T(0, axis, 0, 0, 0, t * 0.42 + index)),
    0xffffff,
    1,
    'opaque',
    undefined,
    e.low ? 0 : 1,
  );
  if (e.low || e.still) return;
  for (let i = 0; i < 4; i++) {
    const q = (i * 0.27 + t * 0.31) % 1;
    const a = TAU * q + t * 0.361 + i * 0.118;
    const rad = 1.194 - q * 0.768;
    mote(
      stage,
      at(mount, [rad * sin(a), axis + rad * cos(a), 0.408 + q]),
      0.036,
      ember,
      0.7 * (1 - q),
      1.227,
    );
  }
}
