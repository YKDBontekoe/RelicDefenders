import { tales } from '../../../../packages/content/frontier/tales';
import type { Stage } from '../core/pipeline';
import { type M, type V, type Sculpt, T, O, Mat, PI, TAU, sin, cos, multiply, sides } from '../core/sculpt';
import { lantern } from './ambient';
import { leaf, lily } from './gardens';

const bronze = 0xcc8d39,
  cream = 0xffe6aa,
  oak = 0x714225;

/** Above the western street the warden's ornaments echo the local keepsake. */
function pendant(s: Sculpt, biome: number) {
  const { relic, hue } = tales[biome];
  s.rod(O, [0, -0.332, 0], 0.023, bronze, Mat.Brass, 0.015, 6);
  switch (relic) {
    case 'bell':
      s.lathe(
        [0, -0.38, 0],
        [
          [-0.228, 0.253],
          [-0.105, 0.171],
          [0.108, 0.146],
          [0.169, 0.062],
        ],
        bronze,
        Mat.Brass,
        10,
      );
      s.oval([0, -0.619, 0], [0.081, 0.105, 0.081], hue, Mat.Metal, 7, 4);
      break;
    case 'tree':
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5;
        leaf(s, [0, -0.226, 0], [0.156 * sin(a), -0.684, 0.153 * cos(a)], 0.151, 0.169, 0x83a533);
      }
      s.oval([0, -0.573, 0], [0.151, 0.23, 0.151], 0xffc143, Mat.Hot, 7, 5);
      break;
    case 'hart':
      for (const dir of sides) {
        s.rod([0, -0.529, 0], [dir * 0.261, -0.196, 0], 0.034, cream, Mat.Stone, 0.009);
        s.rod([dir * 0.12, -0.374, 0], [dir * 0.094, -0.107, 0], 0.024, cream, Mat.Stone, 0.006);
      }
      s.crystal([0, -0.512, 0], 0.117, 0.516, 0x96edff, Mat.Crystal, 5);
      break;
    case 'phoenix':
      s.crystal([0, -0.463, 0], 0.115, 0.549, 0xff9832, Mat.Hot, 6);
      for (const dir of sides)
        s.tri([0, -0.566, 0], [dir * 0.406, -0.162, 0], [dir * 0.283, -0.502, 0], hue, Mat.Silk, [0, 0, -1]);
      break;
    case 'vane':
      s.group(T(0, -0.472, 0, 0, PI / 2), () => s.hoop(O, 0.235, 0.022, bronze, Mat.Brass, 12, 4));
      for (let i = 0; i < 4; i++)
        s.group(T(0, -0.472, 0, 0, 0, (i * PI) / 2), () =>
          s.crystal([0, 0.109, 0], 0.051, 0.353, cream, Mat.Light, 4),
        );
      break;
    case 'lotus':
      lily(s, [0, -0.46, 0], 0.319, 0xff7c9f, 8);
      s.crystal([0, -0.374, 0], 0.111, 0.311, cream, Mat.Light, 5);
  }
}

// Keep both sockets on the existing board and merchant posts. The lowest light
// clears a rider and the diagonal leaves the notice board visible on approach.
function wire(t: number): V {
  return [-9.545 + 7.315 * t, 5.086 - 0.679 * sin(PI * t), -5.24 + 6.023 * t];
}
function garland(s: Sculpt, biome: number) {
  for (const end of [0, 1]) {
    const [x, y, z] = wire(end);
    s.rod([x, 0.069, z], [x, y + 0.096, z], 0.062, oak, Mat.Wood, 0.047, 7);
    s.crystal([x, y + 0.127, z], 0.099, 0.264, bronze, Mat.Brass);
  }
  for (let i = 0; i < 20; i++) s.rod(wire(i / 20), wire((i + 1) / 20), 0.022, oak, Mat.Wood, 0.022, 5);
  for (let i = 1; i <= 9; i++) {
    if (i % 2) s.bind((i + 1) / 2, () => pendant(s, biome));
    else {
      const [x, y, z] = wire(i / 10);
      s.rod([x, y, z], [x, y - 0.189, z], 0.012, bronze, Mat.Brass);
      lantern(s, [x, y - 0.565, z], biome === 2 ? 0xa9e2ff : 0xffbf55, 1.197);
    }
  }
}

export function marketLights(stage: Stage, root: M, biome: number, time: number) {
  const rig = [root];
  for (let i = 1; i <= 9; i += 2)
    rig.push(
      multiply(
        root,
        T(...wire(i / 10), -0.632 + 0.289 * sin(time * 1.479 + i), 0.166 * sin(time * 1.976 + i * 0.268)),
      ),
    );
  stage.draw('village/garland/' + biome, (s) => garland(s, biome), root, 0xffffff, 1, 'opaque', rig);
}
