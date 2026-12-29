import { WeaponId } from '../../../../packages/content/ids';
import { SlotId } from '../../../../packages/progression/catalog';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import {
  type V,
  type Sculpt,
  type M,
  Mat,
  O,
  PI,
  TAU,
  at,
  cos,
  multiply,
  sides,
  sin,
  T,
} from '../core/sculpt';
import { equipment } from '../actors/equipment';
import { haze } from '../actors/arms';
import { brass, cream, flask } from '../actors/weapons';
import { band, halo, mote } from './ambient';

const walnut = 0x422235,
  iron = 0x241d37,
  wine = 0x781c46,
  iris = 0xc559fa,
  flame = 0xff4c70;
function manuscript(s: Sculpt, x: number, y: number, z: number, yaw: number, cover: number) {
  s.group(T(x, y, z, yaw), () => {
    s.box(O, [0.284, 0.058, 0.353], 0xefd095, Mat.Cloth, 0.012);
    for (const d of sides) s.box([0, d * 0.034, 0], [0.314, 0.014, 0.377], cover, Mat.Leather, 0.006);
    s.box([-0.145, 0, 0], [0.037, 0.078, 0.379], cover, Mat.Leather, 0.014);
    for (const d of sides) s.box([-0.146, 0, 0.128 * d], [0.04, 0.082, 0.022], brass, Mat.Brass);
    s.hoop([0, 0.045, 0], 0.07, 0.006, brass, Mat.Brass, 8, 4);
    s.crystal([0, 0.048, 0], 0.028, 0.051, iris, Mat.Crystal);
  });
}
function candles(s: Sculpt, x: number, y: number, z: number) {
  for (let i = 0; i < 3; i++) {
    const h = 0.143 + 0.078 * i,
      q: V = [x + 0.069 * i, y, z - 0.063 * (i % 2)];
    s.cylinder(q, 0.076, 0.031, brass, Mat.Brass, 8);
    s.cylinder([q[0], y + h * 0.5, q[2]], 0.036, h, cream, Mat.Paint, 8, 0.032);
    s.oval([q[0], y + h + 0.029, q[2]], [0.018, 0.051, 0.017], 0xffb452, Mat.Fire, 6, 4);
  }
}

/** Carved shelves on either side leave the resident and the approach clear. */
function cursedStall(s: Sculpt) {
  s.box([0, 0.043, 1.523], [1.458, 0.03, 2.886], wine, Mat.Cloth, 0.012);
  for (const d of sides) s.box([0.664 * d, 0.06, 1.523], [0.028, 0.005, 2.836], brass, Mat.Brass);
  s.cylinder([0, 0.026, 0], 1.382, 0.023, wine, Mat.Cloth, 20);
  s.ring([0, 0.043, 0], 1.324, 0.026, brass, Mat.Brass, 20);
  s.box([0, 1.583, -0.437], [3.79, 3.126, 0.11], walnut, Mat.Wood, 0.057);
  for (const d of sides) {
    for (let i = 0; i < 6; i++) {
      const x = d * (0.779 + 0.193 * i);
      s.rod(
        [x, 0.124, -0.294],
        [x, 3.56 - 0.154 * i, -0.31],
        0.146,
        i % 2 ? wine : 0x4c1a39,
        Mat.Cloth,
        0.12,
        7,
      );
    }
    const a = 1.177 * d;
    s.box([a, 0.406, 0.106], [1.098, 0.81, 0.801], walnut, Mat.Wood, 0.079);
    for (const x of [-0.451, 0.451])
      s.box([a + x, 0.421, 0.523], [0.073, 0.777, 0.073], brass, Mat.Brass, 0.01);
    s.box([a, 0.867, 0.109], [1.194, 0.127, 0.885], iron, Mat.Stone, 0.047);
    s.box([a, 0.602, 0.56], [0.52, 0.604, 0.042], wine, Mat.Cloth, 0.012);
    s.group(T(a, 0.613, 0.595, 0, PI / 2), () => {
      s.hoop(O, 0.164, 0.015, brass, Mat.Brass, 4, 5);
      s.hoop(O, 0.095, 0.011, iris, Mat.Light, 6, 4);
    });
    s.cylinder([1.778 * d, 1.799, -0.315], 0.078, 3.531, iron, Mat.Metal, 8);
    s.crystal([1.778 * d, 3.566, -0.315], 0.091, 0.39, iris, Mat.Crystal);
    for (let i = 0; i < 3; i++) {
      const y = 1.323 + i * 0.547;
      s.box([1.233 * d, y, -0.158], [1, 0.077, 0.466], walnut, Mat.Wood, 0.019);
      flask(s, [1.488 * d, y + 0.164, -0.1], 0.216, i % 2 ? iris : flame);
      manuscript(s, 1.016 * d, y + 0.079, -0.15, 0.297 * i, iron);
      manuscript(s, 1.041 * d, y + 0.16, -0.15, -0.218 * i, wine);
    }
    candles(s, a - 0.082, 0.94, 0.331);
    flask(s, [1.43 * d, 1.103, 0.042], 0.31, d === 1 ? flame : iris);
    s.crystal([0.783 * d, 1.087, 0.226], 0.089, 0.338, iris, Mat.Crystal);
  }
  s.group(T(-0.571, 1.673, -0.207, 0, 0, 0.69, 1.84), () =>
    equipment(s, SlotId.MainHand, WeaponId.Greatsword),
  );
  s.group(T(0.581, 1.804, -0.187, 0, 0, -0.946, 1.83), () => equipment(s, SlotId.MainHand, WeaponId.Scythe));
  s.group(T(0, 2.127, -0.355, 0, PI / 2), () => {
    s.hoop(O, 0.804, 0.038, brass, Mat.Brass, 16, 5);
    s.hoop(O, 0.641, 0.025, wine, Mat.Metal, 12, 5);
  });
}

/** Slow orbiting sigils are also used by the sealed item display. */
export function inscription(s: Sculpt) {
  s.ring(O, 1, 0.028, 0xffffff, Mat.Rune, 48);
  for (let i = 0; i < 12; i++)
    s.group(T(0, 0, 0, (i * TAU) / 12), () => {
      const r = i % 2 ? 0.756 : 0.699;
      s.rod([-0.077, 0, 0.9], [0, 0, r], 0.013, 0xffffff, Mat.Light);
      s.rod([0, 0, r], [0.077, 0, 0.9], 0.013, 0xffffff, Mat.Light);
      if (i % 3 === 0) s.rod([0, 0, 0.961], [0, 0, 0.608], 0.012, 0xffffff, Mat.Light);
    });
}

export function forbiddenSmoke(stage: Stage, lens: Director, root: M, t: number, low: boolean) {
  for (let i = 0; i < (low ? 4 : 11); i++) {
    const angle = t * 0.867 + i * 2.39;
    const k = (i * 0.382 + t * 0.412) % 1,
      r = 0.587 + 0.25 * k;
    const p = at(root, [r * cos(angle), 0.171 + k * 1.72, r * sin(angle)]);
    haze(stage, lens, p, 0.248 + 0.237 * k, 0x231336, 0.414 * sin(PI * k));
    mote(
      stage,
      at(root, [0.509 * cos(angle), k * 1.986, 0.509 * sin(angle)]),
      0.031,
      iris,
      sin(PI * k),
      1.69,
      angle,
    );
  }
}

export function stallScene(stage: Stage, lens: Director, e: Environment, root: M, near: boolean) {
  stage.draw('vesper/stall', cursedStall, root, 0xffffff, 1, 'opaque', undefined, near && !e.low ? 1 : 0);
  const t = e.still ? 0 : e.time;
  stage.draw(
    'vesper/runes',
    inscription,
    multiply(root, T(0, 2.127, -0.309, 0, PI / 2, 0.196 * t, 0.784)),
    iris,
    0.812,
    'add',
  );
  if (!near) return;
  band(stage, at(root, [0, 0.06, 0]), 1.22, iris, 0.783, true, true);
  for (const d of sides) {
    const tone = d === 1 ? iris : flame;
    const p = at(root, [1.177 * d, 1.211, 0.286]);
    stage.light(p, tone, 2.71, 1.43 + 0.139 * cos(t * 3.1));
    halo(stage, lens, p, 0.645, tone, 0.529);
    const y = 1.589 + 0.081 * cos(t * 1.76 + d);
    stage.draw(
      'vesper/relic',
      (s) => equipment(s, SlotId.RelicI),
      multiply(root, T(1.121 * d, y, 0.223, t * 0.613 * d, 0, 0.142 * d, 0.846)),
    );
    halo(stage, lens, at(root, [1.121 * d, y, 0.223]), 0.447, iris, 0.535);
  }
  forbiddenSmoke(stage, lens, root, t, e.low);
}
