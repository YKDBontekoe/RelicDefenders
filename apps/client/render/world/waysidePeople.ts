import { FacilityId } from '../../../../packages/content/facilities';
import { tales } from '../../../../packages/content/frontier/tales';
import { J } from '../actors/costumes';
import { staff } from '../actors/portraits';
import { staffModel } from '../actors/uniforms';
import { Mat, type Sculpt, T, O, sin, cos, clamp, position, at } from '../core/sculpt';
import { handwork } from './instruments';
import { staffPose } from './people';
import { contact, mote } from './ambient';
import { type Verge, rooted, visible } from './waysideGround';

const trades = [
  FacilityId.Marketplace,
  FacilityId.ArcaneLibrary,
  FacilityId.DefenseWorkshop,
  FacilityId.Blacksmith,
  FacilityId.Outskirts,
  FacilityId.PetSanctuary,
  FacilityId.GreatHall,
].map((id, i) => {
  const p = staff[id];
  const dye = tales[i]?.hue ?? 0xb83d25;
  return {
    ...p,
    appearance: {
      ...p.appearance,
      trim: '#ffce73',
      dye: '#' + dye.toString(16).padStart(6, '0'),
      hairColor: ['#763e1c', '#37184a', '#9d4534', '#d4c686', '#b14b2b', '#774443', '#ead9ba'][i],
    },
  };
});

function shepherd(s: Sculpt) {
  s.bind(J.head, () => {
    s.lathe(
      O,
      [
        [0.09, 0.308],
        [0.138, 0.334],
        [0.149, 0.172],
        [0.223, 0.156],
        [0.257, 0.097],
      ],
      0xeaba61,
      Mat.Leaf,
      14,
    );
    s.cylinder([0, 0.17, 0], 0.176, 0.041, 0xc3432c, Mat.Cloth, 14, 0.169);
  });
  s.bind(handwork.main, () => {
    s.rod([0, -1.166, 0], [0, 0.833, 0], 0.034, 0x793f2a, Mat.Wood, 0.041);
    for (let i = 0; i < 8; i++) {
      const point = (k: number): [number, number, number] => [
        0.153 * (1 - cos(0.528 * k)),
        0.833 + 0.153 * sin(0.528 * k),
        0,
      ];
      s.rod(point(i), point(i + 1), 0.041, 0x793f2a, Mat.Wood, 0.041, 6);
    }
    s.cylinder([0, 0.631, 0], 0.049, 0.108, 0xe09535, Mat.Brass, 8);
  });
}

export function countryfolk(v: Verge) {
  if (v.range > 48) return;
  const farm = v.q.kind === 'fold';
  const i = farm ? 6 : v.q.biome;
  const person = trades[i];
  const m = farm ? rooted(v, 0.81, 1.016, 2.552) : rooted(v, -0.311, 0.439, 0.239);
  const mask = visible(v, m, 0.736, 2.07);
  if (!mask) return;
  const foot = position(m);
  const guest = { angle: 0.573 * sin(v.time * 0.461), near: clamp((8 - v.range) * 0.22) };
  const pose = staffPose(m, person, v.time, 0.0, v.e.still, guest);
  if (farm) {
    const hand = pose.matrices[handwork.main];
    pose.matrices[handwork.main] = T(
      ...position(hand),
      2.552,
      0,
      0.048 * sin(v.time * 1.03),
      1,
      (hand[7] - m[7]) / 1.166,
      1,
    );
  }
  v.stage.draw(
    'wayside/worker/' + i,
    (s) => {
      staffModel(s, person, !farm);
      if (farm) shepherd(s);
    },
    m,
    0xffffff,
    1,
    'opaque',
    pose.matrices,
    Number(v.range < 16 && !v.e.low),
    undefined,
    mask,
  );
  contact(v.stage, foot, 0.432, 0.5 * mask, 0.313);
  if (pose.impact != null && !v.e.still) {
    const t = pose.impact;
    for (let i = 0; i < 6; i++)
      mote(
        v.stage,
        at(m, [
          0.231 + t * 0.48 * sin(i * 3.823),
          0.953 + t * (1 - t) * 1.32,
          0.56 + t * 0.491 * cos(i * 3.823),
        ]),
        0.034,
        0xffac41,
        1 - t,
      );
  }
}
