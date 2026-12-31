import { FacilityId } from '../../../../packages/content/facilities';
import type { Site } from '../../../../packages/content/frontier/land';
import { tales } from '../../../../packages/content/frontier/tales';
import { staff } from '../actors/portraits';
import { staffModel } from '../actors/uniforms';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import { type V, T, at, point, sin, cos } from '../core/sculpt';
import { contact, halo, mote } from './ambient';
import { visitorPose } from './errands';
import { staffPose } from './people';
import { visitors, type Trade } from './square';
import { cast, visitorModel } from './trades';
import { marketCloth, craftDisplay } from './villageCrafts';
import { marketLights } from './villageGarlands';
import { villageBench } from './villageBench';

function corner(id: number, helper: Trade, hairColor: string) {
  const member = staff[id];
  return {
    artisan: {
      ...member,
      appearance: {
        ...member.appearance,
        hairColor,
        trim: '#edc26f',
        face: (member.appearance.face + 3) % 13,
      },
    },
    helper: visitors.findIndex((v) => v.trade === helper),
  };
}
const workshops = [
  corner(FacilityId.Marketplace, 'baker', '#ca7b42'),
  corner(FacilityId.PetSanctuary, 'herbalist', '#63351c'),
  corner(FacilityId.RuneLaboratory, 'acolyte', '#c4e6f4'),
  corner(FacilityId.Blacksmith, 'guard', '#3c241d'),
  corner(FacilityId.PortalChamber, 'scholar', '#e3b688'),
  corner(FacilityId.ArcaneLibrary, 'herbalist', '#7a3149'),
];
for (const [i, workshop] of workshops.entries())
  workshop.artisan.appearance.dye = '#' + tales[i].hue.toString(16).padStart(6, '0');

/** Place the work and both sets of boots in the same frame so the hands face each other. */
export function marketCorner(seed: number, q: Site) {
  const { artisan, helper } = workshops[q.biome];
  const p = villageBench(seed, q);
  const yaw = p.yaw;
  const root = T(...point(p), yaw);
  return {
    root,
    artisan,
    helper,
    worker: at(root, [0.514, 0.029, 0.216]),
    guest: at(root, [-0.969, 0.029, -0.563]),
    towardGuest: yaw - 2.273,
    towardWorker: yaw + 1.18,
  };
}
type Corner = ReturnType<typeof marketCorner>;

function smithSparks(stage: Stage, lens: Director, p: V, impact: number, low: boolean) {
  const glow = 1 - impact;
  halo(stage, lens, p, 0.735 * glow, 0xffaa44, 0.883 * glow);
  stage.light(p, 0xffae51, 2.2, 1.68 * glow);
  for (let i = 0; i < (low ? 5 : 12); i++) {
    const a = i * 2.39;
    const r = impact * (0.532 + 0.28 * sin(i * 5));
    const h = 4 * glow * impact * (0.464 + 0.227 * cos(i * 7));
    mote(stage, [p[0] + r * cos(a), p[1] + h, p[2] + r * sin(a)], 0.028, 0xffb451, glow, 1.64);
  }
}

function maker(stage: Stage, lens: Director, e: Environment, shop: Corner, biome: number) {
  const { worker: p, artisan: a, towardGuest } = shop;
  const alpha = lens.foreground(p, 0.52, a.height * 2, 'peer');
  if (!alpha) return;
  const root = T(...p, towardGuest, 0, 0, a.width, a.height, a.depth);
  const t = e.still ? 0 : e.time + 0.671 * biome;
  const { matrices, impact, accent } = staffPose(root, a, t, 0, e.still);
  const d = Math.hypot(lens.eye[0] - p[0], lens.eye[2] - p[2]);
  stage.draw(
    'village/artisan/' + biome,
    (s) => staffModel(s, a),
    root,
    0xffffff,
    alpha,
    'opaque',
    matrices,
    Number(d < (e.low ? 9 : 16)),
  );
  contact(stage, p, 0.431 * a.width, 0.537 * alpha, 0.296, towardGuest);
  if (alpha < 0.9 || d > 27) return;
  if (a.id === FacilityId.Blacksmith && impact !== undefined && !e.still)
    smithSparks(stage, lens, at(root, [0.276, 0.958, 0.567]), impact, !!e.low);
  if (accent && (a.id === FacilityId.RuneLaboratory || a.id === FacilityId.PortalChamber))
    halo(stage, lens, accent, 0.68 + 0.078 * sin(t * 2.62), 0x7adfff, 0.65);
}

function helper(stage: Stage, lens: Director, e: Environment, shop: Corner) {
  const { helper: id, guest: p, towardWorker: yaw } = shop;
  const a = cast[id];
  const alpha = lens.foreground(p, 0.473, a.height * 2, 'peer');
  if (!alpha) return;
  const root = T(...p, yaw, 0, 0, a.width, a.height, a.depth);
  const character = { id, x: p[0], z: p[2], yaw, speed: 0, distance: 0, rest: 1 };
  const joints = visitorPose(character, root, e.time, undefined, e.still);
  const d = Math.hypot(lens.eye[0] - p[0], lens.eye[2] - p[2]);
  stage.draw(
    'visitor/' + id,
    (s) => visitorModel(s, id),
    root,
    0xffffff,
    alpha,
    'opaque',
    joints,
    Number(d < (e.low ? 7 : 12)),
  );
  contact(stage, p, 0.422 * a.width, 0.57 * alpha, 0.291, yaw);
}

export function marketDay(stage: Stage, lens: Director, e: Environment, q: Site, seed: number) {
  marketLights(stage, T(...point(q)), q.biome, e.still ? 0 : e.time);
  const shop = marketCorner(seed, q);
  const { root } = shop;
  const d = Math.hypot(lens.eye[0] - root[3], lens.eye[2] - root[11]);
  const detail = Number(d < (e.low ? 13 : 26));
  stage.draw(
    'village/woven/' + q.biome,
    (s) => marketCloth(s, q.biome),
    root,
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  const alpha = lens.foreground(at(root, [0, 0, 1.04]), 1.37, 3.5, 'peer');
  if (alpha)
    stage.draw(
      'village/display/' + q.biome,
      (s) => craftDisplay(s, q.biome),
      root,
      0xffffff,
      alpha,
      'opaque',
      undefined,
      detail,
    );
  if (d < 43) {
    maker(stage, lens, e, shop, q.biome);
    helper(stage, lens, e, shop);
  }
}
