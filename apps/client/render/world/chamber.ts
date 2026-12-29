import { RegionId } from '../../../../packages/content/ids';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { Region } from './regions';
import { type Layout, type Solid } from '../../../../packages/content/layout';
import { indoorSites } from '../../../../packages/content/indoor';
import { gateYaw, structures } from './architecture';
import { gateMount, portalChamber } from './portals';
import { arch } from './gatehouse';
import { type Sculpt, Mat, T, PI, sides, point, tint } from '../core/sculpt';
import { crownHall, cloister, blossom } from './cloister';
import { cistern, crypt, flywheels, geode } from './underground';

const ironwork = 0x383045;

/** Interior shells admit the key light through their panes. Piers, canopy,
 * partition walls, doors and all actors still cast directional shadows. */
function shell(s: Sculpt, scene: Layout, r: Region, map: number, cut: boolean) {
  for (const q of scene.solids) {
    if (q.indoor === 'ceiling' && !cut) {
      s.box([q.x, q.y + q.h / 2, q.z], [q.w, q.h, q.d], tint(r.roof, 0.79), Mat.Tile);
      if (map === RegionId.VerdantRuins)
        s.box([0, q.y - 0.029, 0], [q.w - 0.26, 0.048, q.d - 0.26], 0x70bdac, Mat.Window);
    }
    if (q.indoor !== 'wall') continue;
    const h = cut ? 0.65 : q.h;
    s.box([q.x, h / 2, q.z], [q.w, h, q.d], r.stone, Mat.Masonry);
    const yaw = q.z ? (q.z < 0 ? 0 : PI) : (-Math.sign(q.x) * PI) / 2;
    const length = q.z ? q.w : q.d;
    s.group(T(q.x, 0, q.z, yaw), () => {
      s.box([0, 0.29, 0.49], [length, 0.56, 0.142], r.roof, Mat.Stone);
      s.box([0, 0.58, 0.5], [length, 0.082, 0.164], r.metal, Mat.Brass);
      if (cut) {
        // A stepped plinth below the miniature, outside the playable
        // rectangle. Leave the sluice beds and bridge undersides open.
        s.box([0, -0.626, 0], [length, 1.262, 1], r.roof, Mat.Masonry);
        s.box([0, -1.237, 0], [length, 0.208, 1.127], r.metal, Mat.Brass);
        s.box([0, 0.662, 0], [length, 0.086, 1.06], r.trim, Mat.Stone);
        s.box([0, 0.718, 0], [length, 0.041, 0.313], r.roof, Mat.Metal);
        if (q.z)
          for (const sign of sides) {
            const x = sign * (length / 2 - 0.503);
            s.box([x, -0.21, 0], [1.32, 2.26, 1.32], r.roof, Mat.Metal, 0.092);
            s.box([x, 0.91, 0], [1.408, 0.182, 1.408], r.metal, Mat.Brass);
            s.crystal([x, 1.192, 0], 0.374, 0.71, r.light, Mat.Crystal);
          }
        return;
      }
      s.box([0, h - 0.45, 0.5], [length, 0.9, 0.61], r.roof, Mat.Stone);
      s.box([0, h - 0.86, 0.796], [length, 0.126, 0.14], r.metal, Mat.Brass);
      if (map === RegionId.BrasswaterMill) {
        for (const dy of [1.71, 2.38])
          s.rod(
            [-length / 2, h - dy, 0.756],
            [length / 2, h - dy, 0.756],
            0.297,
            r.metal,
            Mat.Metal,
            0.297,
            10,
          );
      }
    });
  }
}

function door(s: Sculpt, r: Region) {
  portalChamber(s, r);
  s.group(T(0, 2.427, 0), () => arch(s, 2.073, 2.073, 0.531, 0.219, r.trim));
  for (const d of sides) {
    s.box([d * 2.345, 1.186, 0], [0.546, 2.46, 0.392], r.trim, Mat.Stone, 0.044);
    s.box([d * 2.345, 1.234, 0.219], [0.176, 2.38, 0.074], r.roof, Mat.Stone);
    for (const y of [0.24, 2.36]) {
      s.box([d * 2.345, y, 0.013], [0.708, 0.31, 0.443], r.stone, Mat.Stone, 0.031);
      s.box([d * 2.345, y + 0.151, 0.017], [0.743, 0.067, 0.488], r.metal, Mat.Brass);
    }
  }
  s.group(T(0, 4.747, 0.25, 0, 0, PI / 4), () => {
    s.box([0, 0, 0], [0.762, 0.762, 0.175], r.metal, Mat.Brass, 0.066);
    s.box([0, 0, 0.104], [0.589, 0.589, 0.091], ironwork, Mat.Metal);
    s.box([0, 0, 0.151], [0.302, 0.302, 0.04], 0xff6929, Mat.Light);
  });
}

/** In cutaway, retain the exact collision footprint, including the
 * split between lanes under a lintel. The roof itself is never a floor. */
function pier(s: Sculpt, q: Solid, r: Region, cut: boolean) {
  const { w, d } = q;
  const h = cut ? 1.32 : q.h;
  if (w > 2) {
    s.box([0, h / 2, 0], [w, h, d], r.stone, Mat.Masonry, 0.061);
    for (const y of [0.28, h - 0.27]) s.box([0, y, 0], [w + 0.04, 0.259, d + 0.041], r.trim, Mat.Stone);
    if (cut) {
      const a = Math.min(w, d);
      s.group(T(0, h, 0, PI / 4), () => {
        s.box([0, 0.04, 0], [a * 0.597, 0.142, a * 0.597], r.metal, Mat.Brass);
        s.box([0, 0.13, 0], [a * 0.434, 0.086, a * 0.434], r.roof, Mat.Metal);
        s.crystal([0, 0.218, 0], a * 0.185, 0.597, r.light, Mat.Crystal);
      });
    }
    return;
  }
  const radius = w * 0.49;
  s.box([0, 0.344, 0], [w, 0.694, d], r.trim, Mat.Stone, 0.067);
  s.cylinder([0, h / 2, 0], radius * 0.887, h, r.stone, Mat.Stone, 10, radius * 0.762);
  for (const y of cut ? [0.719, 1.207] : [0.104, 0.752, 1.13, 5.723, 6.178, h - 0.541]) {
    s.cylinder([0, y, 0], radius, 0.139, r.roof, Mat.Stone, 10);
    s.cylinder([0, y + 0.089, 0], radius * 1.03, 0.066, r.metal, Mat.Brass, 10);
  }
  if (cut) return;
  for (let i = 0; i < 8; i++) {
    s.group(T(0, 0, 0, (PI * i) / 4), () => {
      s.box([0, 3.456, radius * 0.821], [0.204, 4.509, 0.092], r.roof, Mat.Stone);
      s.box([0, 3.454, radius * 0.895], [0.04, 4.495, 0.035], r.metal, Mat.Brass);
    });
  }
}

const scenery = [crownHall, cloister, cistern, crypt];
export function chamber(
  stage: Stage,
  camera: Director,
  r: Region,
  snap: { map: number; state: number },
  e: Environment,
  cut: boolean,
) {
  const { map, state } = snap;
  const scene = camera.layout;
  const detail = e.low ? 0 : 1;
  const key = 'indoor/' + map + '/' + cut;
  stage.draw(
    key + '/shell',
    (s) => s.terrain(() => shell(s, scene, r, map, cut)),
    undefined,
    0xffffff,
    1,
    'backdrop',
    undefined,
    detail,
  );
  stage.draw(
    key + '/interior',
    (s) => {
      s.terrain(() => {
        // A room may have only interior pieces. Keep shared stair and
        // bridge models in this same batch so it is never empty.
        structures(s, scene, r, map, cut);
        for (const q of scene.solids) {
          if (q.indoor === 'pier') s.group(T(q.x, 0, q.z), () => pier(s, q, r, cut));
          if (q.indoor === 'arch' && !cut)
            s.box([q.x, q.y + q.h / 2, q.z], [q.w, q.h, q.d], r.stone, Mat.Masonry);
        }
      });
      scenery[map](s, scene, r, cut);
    },
    undefined,
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  for (const [gate] of scene.lanes) {
    const p = point(gate);
    stage.draw(
      'indoor/gate/' + map,
      (s) => door(s, r),
      gateMount(p, gateYaw(p)),
      0xffffff,
      1,
      'opaque',
      undefined,
      detail,
    );
  }
  // Wayfinding emblems over the junction turn along with the dial.
  if (map <= RegionId.VerdantRuins) {
    const sign = state & 1 ? 1 : -1;
    const x = map === RegionId.EmberfallKeep ? -9.5 : 0,
      z = map === RegionId.EmberfallKeep ? 2.5 : 11;
    const turn = map === RegionId.EmberfallKeep ? (sign === 1 ? PI / 2 : PI) : (sign * PI) / 2;
    stage.draw(
      'indoor/turn',
      (s) => {
        s.ring([0, 0, 0], 1.21, 0.064, 0xffdb7a, Mat.Light, 24);
        for (const d of sides)
          s.rod([0, 0.049, 0.611], [d * 0.566, 0.049, -0.097], 0.082, 0xffeb9b, Mat.Light, 0.082, 5);
        s.rod([0, 0.049, 0.606], [0, 0.049, -0.612], 0.074, 0xffeb9b, Mat.Light);
      },
      T(x, 0.052, z, turn),
    );
  }
  if (cut) return;
  const { halfDepth } = indoorSites[map];
  if (map === RegionId.EmberfallKeep) {
    for (const side of sides) {
      stage.light([side * 4.68, 3.974, -2], 0xffb468, 7.53, 2.18);
      stage.light([side * 4.68, 4.542, 7], 0xffb468, 8.17, 2.24);
    }
    stage.light([0, 7.637, halfDepth - 4.917], 0x7bbaff, 10.48, 1.751);
  } else if (map === RegionId.VerdantRuins) blossom(stage, camera, e, state);
  else if (map === RegionId.BrasswaterMill) flywheels(stage, scene, r, e, state);
  else geode(stage, e);
}
