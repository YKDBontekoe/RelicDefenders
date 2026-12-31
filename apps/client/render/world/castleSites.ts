import { FacilityId } from '../../../../packages/content/facilities';
import type { VisiblePart } from '../../../../packages/content/frontier/estate';
import { type V, type M, type Sculpt, at, T, Mat, sin, cos, clamp, sides } from '../core/sculpt';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import { staff } from '../actors/portraits';
import { staffModel } from '../actors/uniforms';
import { handwork } from './instruments';
import { staffPose, walkStaff } from './people';
import { contact, mote, halo } from './ambient';

const frame = 0x87512c,
  rope = 0xe0b57c;
export function scaffold(s: Sculpt, w: number, h: number, d: number) {
  s.box([0, 0.07, 0], [w + 0.12, 0.14, d + 0.12], frame, Mat.DeckX, 0.035);
  const x = w * 0.5 + 0.1,
    z = d * 0.5 + 0.1;
  for (const a of sides) {
    for (const b of sides) {
      s.cylinder([a * x, h / 2, b * z], 0.057, h, frame, Mat.Wood, 6);
      if (s.detail)
        for (const y of [0.19, h - 0.18]) s.cylinder([a * x, y, b * z], 0.074, 0.096, rope, Mat.Cloth, 6);
    }
    s.rod([a * x, 0.24, -z], [a * x, h - 0.2, z], 0.038, frame, Mat.Wood);
    s.rod([-x, 0.24, a * z], [x, h - 0.2, a * z], 0.041, frame, Mat.Wood);
    s.box([0, h - 0.219, a * z], [2 * x + 0.22, 0.084, 0.312], rope, Mat.Wood);
  }
}
const smith = staff[FacilityId.Blacksmith];
const builder = {
  ...smith,
  appearance: { ...smith.appearance, hairColor: '#564237', dye: '#177067', trim: '#ffe1a0' },
};
function body(s: Sculpt) {
  staffModel(s, builder, false);
  s.bind(handwork.main, () => {
    s.rod([0, -0.13, 0], [0, 0.318, 0], 0.026, frame, Mat.Wood);
    s.box([0, 0.313, 0], [0.124, 0.132, 0.261], 0x526372, Mat.Metal, 0.024);
    s.box([0, 0.313, 0], [0.13, 0.138, 0.04], 0xe9b449, Mat.Brass, 0.01);
  });
}
export function builderAt(
  stage: Stage,
  lens: Director,
  e: Environment,
  local: M,
  d: number,
  p: VisiblePart,
  now: number,
) {
  if (!p.worker || !p.start || !p.finish) return;
  const elapsed = (now - p.start) / 1000;
  const approach = e.still ? 1 : clamp(elapsed / Math.min(1.33, (p.finish - p.start) / 3400));
  const atSite: V = at(local, [0, 0.045, -d / 2 - 0.68 - (1 - approach) * 2.19]);
  const root = T(...atSite, p.yaw, 0, 0, 1.065, 0.846, 0.939);
  const time = e.still ? 1.13 : Math.max(0, elapsed - 1.23) * 1.69 + p.worker * 0.163;
  const { matrices, impact } = staffPose(root, builder, time, approach === 1 ? 0 : 0.66, e.still);
  if (approach < 1) walkStaff(matrices, root, elapsed * 11);
  stage.draw('castle/worker', body, root, 0xffffff, 1, 'opaque', matrices, e.low ? 0 : 1);
  contact(stage, atSite, 0.517, 0.52);
  if (impact == null || e.still || approach < 1) return;
  const hit = at(root, [0.274, 0.958, 0.567]);
  halo(stage, lens, hit, 0.639, 0xffcb77, 0.91 * (1 - impact));
  for (let i = 0; i < 6; i++)
    mote(
      stage,
      [
        hit[0] + sin(i * 2.39) * impact * 0.39,
        hit[1] + impact * (1 - impact) * 1.38,
        hit[2] + cos(i * 2.39) * impact * 0.42,
      ],
      0.027,
      0xffcb73,
      1 - impact,
      2.1,
    );
}
