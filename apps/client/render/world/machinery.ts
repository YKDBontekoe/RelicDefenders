import { RegionId } from '../../../../packages/content/ids';
import type { Director } from '../core/camera';
import type { Region } from './regions';
import type { Stage, Environment } from '../core/pipeline';
import type { Snapshot } from '../../../../packages/sim/types';
import {
  type V,
  type Sculpt,
  multiply,
  Mat,
  T,
  PI,
  TAU,
  O,
  sin,
  cos,
  max,
  abs,
  hypot,
  sides,
  scale,
  sum,
  sub,
  random,
  lerp,
  clamp,
  tint,
  atan2,
} from '../core/sculpt';
import { arc, brass, edge, wood, steel, iron, cog, bolt, ember } from '../actors/weapons';
import { halo, mote, lantern } from './ambient';
import { turret, parapet, pine, oak, boulder, rockSpire } from './landscape';
import { ogee } from './architecture';
import { drawHoist } from './hoist';
import { gulls } from './coast';
import { millChannels } from './mill';
import { approachHeight, innerBounds } from '../../../../packages/content/layout';

/** Cogs are modelled on the Y axis. Pitch the axle into its socket
 * before applying the spin, so the teeth stay in one plane. */
export function gearFrame(p: V, yaw: number, turn: number) {
  return multiply(T(...p, yaw, 0, turn), T(0, 0, 0, 0, PI / 2));
}

export function wheel(s: Sculpt, c = wood, metal = brass, detail = true) {
  for (const d of sides) {
    s.group(T(0, 0, d * 0.383, 0, PI * 0.5), () => {
      s.hoop(O, 2.739, 0.151, c, Mat.Wood, 24, 6);
      s.hoop([0, d * 0.112, 0], 2.667, 0.062, metal, Mat.Brass, 24, 5);
      if (detail) s.hoop(O, 2.1, 0.053, c, Mat.Wood, 24, 5);
    });
  }
  s.rod([0, 0, -0.96], [0, 0, 0.842], 0.289, iron, Mat.Metal, 0.291, 12);
  s.group(T(0, 0, 0.618, 0, PI * 0.5), () => cog(s, O, 0.686, metal, 11, 0.176));
  for (let k = 0; k < 24; k++) {
    const a = (k * TAU) / 24;
    s.group(T(0, 0, 0, 0, 0, a), () => {
      if (k % 2 === 0)
        for (const d of sides) {
          s.box([0, 1.52, d * 0.332], [0.206, 2.518, 0.149], c, Mat.Wood, 0.029);
          if (detail) bolt(s, [0, 2.621, d * 0.524], 0.099, metal);
        }
      s.box([0, 2.826, 0], [0.158, 0.587, 1.043], tint(c, 0.871 + 0.167 * cos(k)), Mat.Wood, 0.037);
      if (detail) s.box([0, 3.019, 0], [0.203, 0.091, 1.081], iron, Mat.Metal, 0.024);
    });
  }
}
function cart(s: Sculpt) {
  s.box([0, 0.561, 0], [1.632, 0.374, 2.052], iron, Mat.Metal, 0.084);
  for (const d of sides)
    for (const side of sides) {
      s.rod(
        [d * 0.628, 0.34, 0.621 * side],
        [d * 0.875, 0.34, 0.621 * side],
        0.341,
        steel,
        Mat.Metal,
        0.341,
        10,
      );
      s.rod(
        [d * 0.846, 0.34, 0.621 * side],
        [d * 0.923, 0.34, 0.621 * side],
        0.127,
        brass,
        Mat.Brass,
        0.127,
        8,
      );
    }
  s.lathe(
    [0, 0.616, 0],
    [
      [0, 0.771, 0.913],
      [0.834, 0.961, 1.127],
    ],
    wood,
    Mat.Wood,
    8,
    false,
    true,
    0xbd8753,
  );
  for (const y of [0.737, 1.419]) s.cylinder([0, y, 0], 0.868 + y * 0.164, 0.108, brass, Mat.Brass, 8);
  for (let i = 0; i < 7; i++) {
    const k = (TAU * i) / 7;
    s.group(T(0.518 * sin(k), 1.552, 0.528 * cos(k), k, 0.221 + i * 0.046), () =>
      s.crystal(O, 0.206, 1.368 + 0.283 * sin(k * 7.7), 0xff8a66),
    );
  }
  lantern(s, [0, 1.14, 1.143], 0xffb459, 1.435);
}
export function armillary(s: Sculpt, detail = true, c = 0xa79dff) {
  s.oval(O, [0.937, 0.937, 0.937], c, Mat.Crystal, 16, 10, false, 0xeee3ff);
  for (let i = 0; i < 4; i++) {
    const k = i * 0.921;
    s.group(T(0, 0, 0, k, 0.483 + i * 0.526), () => {
      const r = 1.714 + i * 0.455;
      s.hoop(O, r, 0.078, brass, Mat.Brass, 32, 6);
      if (detail) {
        s.hoop(O, r + 0.091, 0.027, c, Mat.Light, 32, 4);
        for (let j = 0; j < 20; j++) {
          const a = (TAU * j) / 20;
          s.group(T(r * sin(a), 0, r * cos(a), a), () =>
            s.box(O, [0.042, 0.157, 0.344], i % 2 ? edge : brass, Mat.Metal),
          );
        }
      }
      s.oval([0, 0, r], [0.264, 0.264, 0.264], i % 2 ? arc : 0xffae53, Mat.Crystal, 8, 7);
    });
  }
}
export function furnace(s: Sculpt, _r: Region, detail = true) {
  s.lathe(
    O,
    [
      [-0.38, 1.893],
      [1.433, 1.762],
      [2.774, 1.593],
      [3.449, 1.921],
      [4.29, 1.13],
      [8.49, 0.852],
      [8.815, 1],
    ],
    0x39293b,
    Mat.Stone,
    12,
    false,
    true,
    0x734541,
  );
  for (const [y, r] of [
    [0.393, 1.981],
    [2.861, 1.93],
    [3.436, 2.071],
    [5.342, 1.27],
    [7.83, 1.167],
    [8.659, 1.233],
  ]) {
    s.cylinder([0, y, 0], r, 0.238, iron, Mat.Metal, 12);
    s.cylinder([0, y + 0.021, 0], r + 0.043, 0.059, 0xd18a43, Mat.Brass, 12);
  }
  for (let i = 0; i < 8; i++) {
    const k = (i * TAU) / 8;
    s.group(T(0, 0, 0, k), () => {
      s.box([0, 1.643, 1.723], [0.426, 1.741, 0.223], 0xff511f, Mat.Hot, 0.034);
      if (detail) s.rod([0, 3.763, 1.614], [0, 7.879, 0.929], 0.083, steel, Mat.Metal, 0.074);
    });
  }
  s.cylinder([0, 8.872, 0], 0.904, 0.13, ember, Mat.Hot, 12);
  s.lathe(
    [0, 8.892, 0],
    [
      [0, 0.719],
      [0.793, 0.511],
      [1.859, 0.063],
    ],
    0xffbc2f,
    Mat.Fire,
    7,
    false,
    true,
    ember,
  );
}
export function windmill(s: Sculpt, c = 0xf5c775) {
  for (let i = 0; i < 4; i++) {
    s.group(T(0, 0, 0, 0, 0, i * PI * 0.5), () => {
      s.rod(O, [0, 3.385, 0], 0.098, wood, Mat.Wood, 0.06, 7);
      // Keep every hem, seam and compass rose on the same bowed sail.
      const sheet = (u: number, v: number): V => [
        0.051 + u * (0.532 + 0.657 * v),
        0.716 + 2.598 * v + u * (0.184 - 0.315 * v),
        u * 0.184 + 0.133 * sin(PI * u) * (0.843 + 0.142 * sin(3 * TAU * v)),
      ];
      const ink = 0x116c85,
        coral = 0xe15033;
      const band = (a: number, b: number, color: number) => {
        s.patch(
          s.detail ? 6 : 4,
          Math.ceil((b - a) * 12),
          (u, v) => sheet(u, a + (b - a) * v),
          (u) => tint(color, 1.034 - 0.141 * u),
          Mat.Canvas,
        );
      };
      band(0, 0.1, coral);
      band(0.1, 0.73, c);
      band(0.73, 0.822, ink);
      band(0.822, 0.9, c);
      band(0.9, 1, coral);
      const mark = (u: number, v: number, depth: number): V => sum(sheet(u, v), [0, 0, depth]);
      const center = mark(0.52, 0.501, 0.027);
      const star = (j: number) => {
        const a = (PI * j) / 4,
          reach = j % 2 ? 0.377 : 1;
        return mark(0.52 + 0.358 * cos(a) * reach, 0.501 + 0.151 * sin(a) * reach, 0.026);
      };
      for (let j = 0; j < 8; j++) s.tri(center, star(j), star(j + 1), ink, Mat.Canvas);
      for (const v of [0, 1 / 3, 2 / 3, 1]) {
        const end = sheet(1, v);
        s.rod([0, sheet(0, v)[1], -0.035], end, v === 1 ? 0.053 : 0.034, wood, Mat.Wood, 0.028, 5);
        if (s.detail)
          s.line(
            Array.from({ length: 5 }, (_, k) => mark(k * 0.25, v, 0.018)),
            0.016,
            0xe5ac5c,
            Mat.Wood,
            4,
          );
      }
      s.rod(sheet(1, 0), sheet(1, 1), 0.027, brass, Mat.Brass, 0.033, 5);
      for (const y of [0.301, 0.663, 3.257]) s.cylinder([0, y, 0], 0.106, 0.084, brass, Mat.Brass, 7);
    });
  }
  s.rod([0, 0, -0.64], [0, 0, 0.317], 0.238, brass, Mat.Brass, 0.213, 10);
  s.rod([0, 0, 0.187], [0, 0, 0.276], 0.423, 0x27656a, Mat.Metal, 0.38, 12);
  s.rod([0, 0, 0.26], [0, 0, 0.34], 0.372, brass, Mat.Brass, 0.298, 12);
  s.oval([0, 0, 0.356], [0.231, 0.231, 0.177], arc, Mat.Crystal, 8, 6);
}
export function chain(s: Sculpt, a: V, b: V, width: number, c = steel, links = 0) {
  const n = links || Math.max(4, Math.floor(hypot(...sub(a, b)) / (width * 2.941)));
  const delta = scale(sub(b, a), 1 / n);
  const len = hypot(...delta);
  const yaw = atan2(delta[0], delta[2]),
    pitch = -atan2(delta[1], hypot(delta[0], delta[2]));
  for (let i = 0; i < n; i++) {
    const q = sum(a, scale(delta, i + 0.5));
    s.group(T(...q, yaw, pitch, i % 2 ? PI * 0.5 : 0, width, width, len * 0.747), () => {
      s.hoop(O, 1, 0.247, i % 2 ? c : tint(c, 1.21), Mat.Metal, 9, 5);
    });
  }
}
export function isle(s: Sculpt, r: Region, size: number, detail = false) {
  s.group(T(0, 0, 0, 0, 0, 0, size), () => {
    s.lathe(
      O,
      [
        [-1.537, 0.043],
        [-0.882, 0.421],
        [-0.276, 0.945],
        [-0.072, 1.032],
        [0, 0.971],
      ],
      0x30374f,
      Mat.Stone,
      11,
      false,
      true,
      r.stone,
    );
    s.cylinder([0, 0.038, 0], 0.954, 0.117, r.turf, Mat.Floor, 11, 0.936);
    s.group(T(0.27, 0, 0.19, 1.87), () => turret(s, r, 1.096, 0.263, detail));
    s.group(T(-0.485, 0, 0.469, 1.175), () => turret(s, r, 0.78, 0.214, detail));
    for (let i = 0; i < 8; i++) {
      const k = (i * TAU) / 8;
      if (i % 2)
        s.group(T(0.733 * sin(k), 0.074, 0.678 * cos(k)), () =>
          pine(s, 0.457 + 0.264 * sin(7 * k), r.tree, false, i, true),
        );
      s.crystal([0.95 * sin(k), -0.31, 0.95 * cos(k)], 0.057, 0.487, r.light, Mat.Crystal);
    }
  });
}
export function dais(s: Sculpt, r: Region) {
  s.lathe(
    O,
    [
      [-0.95, 2.443],
      [0.279, 2.4],
      [0.435, 1.763],
      [0.683, 1.737],
      [0.721, 1.433],
      [1.992, 1.145],
      [2.338, 1.449],
    ],
    r.stone,
    Mat.Stone,
    16,
    false,
    true,
    r.trim,
  );
  s.hoop([0, 0.649, 0], 1.713, 0.122, r.metal, Mat.Brass, 24, 6);
  s.hoop([0, 2.36, 0], 1.491, 0.082, r.metal, Mat.Brass, 24, 6);
  for (let i = 0; i < 5; i++) {
    const k = (i * TAU) / 5;
    s.group(T(1.479 * sin(k), 1.746, 1.479 * cos(k), k, -0.314), () => {
      s.cylinder(O, 0.273, 2.651, r.trim, Mat.Stone, 6, 0.192);
      s.cylinder([0, 1.249, 0], 0.298, 0.122, r.metal, Mat.Brass, 6);
      s.crystal([0, 1.644, 0], 0.197, 0.879, r.light, Mat.Crystal);
    });
  }
}

/** Keep every ridge and tilted shard outside the gate sockets. The map is
 * square, so the distance to its rim depends on the individual bearing. */
export function frostRidge(s: Sculpt, b: number) {
  const rng = random(77);
  const radius = (angle: number, clearance: number) =>
    (b + clearance) / max(abs(sin(angle)), abs(cos(angle)));
  for (let j = 0; j < 36; j++) {
    const k = (TAU * (j + 0.1)) / 36;
    const h = 8.657 + 13.977 * rng();
    const w = 4.292 + rng() * 3.876;
    // The base of a sculpted peak can reach 1.43 times its nominal width.
    const q = radius(k, 2.45 + 1.44 * w);
    rockSpire(s, [q * sin(k), -1.885, q * cos(k)], w, h, 0x6799ba, true, j);
    for (let i = 0; i < 4; i++) {
      const t = k + 0.281 * rng();
      const tilt = (rng() - 0.5) * 0.527;
      const thickness = 0.792 + rng() * 0.66;
      const height = 6.3 + 6.851 * rng();
      const reach = radius(t, 2.7 + thickness + 0.5 * height * abs(sin(tilt)));
      s.group(T(reach * sin(t), 0.553, reach * cos(t), t, tilt), () =>
        s.crystal(O, thickness, height, 0x6bb2da, Mat.Crystal),
      );
    }
  }
}

// Painted steel lips distinguish the foundry channels from ordinary plate
// seams, even after the flood has turned the molten side blue.
function furnaceLip(s: Sculpt) {
  s.box([0, 0.027, 0], [4.12, 0.024, 0.354], 0x29354a, Mat.Metal);
  for (let i = 0; i < 7; i++) {
    const x = i * 0.527 - 1.583;
    s.quad(
      [x - 0.238, 0.044, -0.131],
      [x - 0.027, 0.044, 0.131],
      [x + 0.238, 0.044, 0.131],
      [x + 0.027, 0.044, -0.131],
      0xffb33e,
      Mat.Paint,
    );
  }
  for (const d of sides) s.cylinder([d * 1.939, 0.043, 0], 0.066, 0.018, steel, Mat.Metal, 6);
}

/** Map-specific backdrop and animated mechanics use the simulation state bits.
 * Nothing here is an extra solid inside the build volume. */
export function machines(
  stage: Stage,
  camera: Director,
  e: Environment,
  r: Region,
  snap: Pick<Snapshot, 'map' | 'state' | 'tick' | 'effects'>,
  overhead: boolean,
  closure = snap.state & 1,
) {
  const map = snap.map,
    layout = camera.layout,
    b = layout.bounds,
    t = e.time;
  const state = snap.state,
    side = state & 1 ? 1 : -1;
  // Prism Crypt uses the regional cart tracks without the open-pit rig.
  if (map === RegionId.Headquarters || (layout.indoor && map !== RegionId.LanternQuarry)) return;
  const key = 'mechanic/' + map + '/' + state;
  const fixed = 'mechanic/' + map;
  const low = e.low ? 0 : 1;

  if (map === RegionId.EmberfallKeep)
    return drawEmberfallKeep(stage, camera, r, overhead, closure, layout, b, key, fixed, low);

  if (map === RegionId.VerdantRuins) return drawVerdantRuins(stage, r, overhead, b, side, key, fixed, low);

  // Coverage and warnings project through the channels, sleepers and vent
  // plates. Mark only floor geometry. Cart bodies and moving parts stay clear.
  const floorMechanism = (model: (s: Sculpt) => void) =>
    stage.draw(key, (s) => s.terrain(() => model(s)), undefined, 0xffffff, 1, 'opaque', undefined, low);

  if (map === RegionId.BrasswaterMill)
    return drawBrasswaterMill(stage, r, overhead, map, b, t, state, fixed, low, floorMechanism);

  if (map === RegionId.LanternQuarry)
    return drawLanternQuarry(stage, r, snap, overhead, layout, b, side, fixed, low, floorMechanism);

  if (map === RegionId.FrostveilPass)
    return drawFrostveilPass(stage, camera, overhead, b, t, side, fixed, floorMechanism);

  if (map === RegionId.AshenFoundry)
    return drawAshenFoundry(stage, camera, e, r, overhead, map, b, t, side, fixed, low, floorMechanism);

  if (map === RegionId.GalehookIsles)
    return drawGalehookIsles(stage, e, r, overhead, layout, b, t, side, floorMechanism);

  if (map === RegionId.HollowObservatory)
    return drawHollowObservatory(stage, camera, e, r, overhead, layout, b, t, side, low, floorMechanism);

  if (map === RegionId.CrownOfChains) return drawCrownOfChains(stage, r, overhead, layout, b, low);

  if (map === RegionId.RiftNexus)
    return drawRiftNexus(stage, r, overhead, layout, b, t, state, low, floorMechanism);
}

function drawEmberfallKeep(
  stage: Stage,
  camera: Director,
  r: Region,
  overhead: boolean,
  closure: number,
  layout: Director['layout'],
  b: Director['layout']['bounds'],
  key: string,
  fixed: string,
  low: 0 | 1,
) {
  // The western portcullis is suspended from the keep, just over the lane.
  // Show dropping teeth at the turn when diverted, fading as players approach.
  if (overhead) return;
  const deck = approachHeight(layout, -8.5, 11.77);
  const gate: V = [-8.5, deck + 3.568 - 2.897 * closure, 11.77];
  const distance = hypot(camera.eye[0] - gate[0], camera.eye[2] - gate[2]);
  const alpha = clamp((distance - 1.189) / 2.561, 0.079, 1);
  stage.draw(
    fixed + 'portcullis',
    (s) => {
      for (let j = 0; j < 7; j++) {
        const x = (j - 3) * 0.569;
        s.box([x, 1.572, 0], [0.133, 3.124, 0.197], iron, Mat.Metal, 0.021);
        s.rod([x, 0.11, 0], [x, -0.531, 0], 0.172, r.metal, Mat.Metal, 0.013, 4);
        for (const y of [0.544, 1.69, 2.822]) bolt(s, [x, y, -0.132], 0.078, r.metal);
      }
      for (const y of [0.542, 1.69, 2.822]) s.box([0, y, 0], [3.854, 0.137, 0.231], iron, Mat.Metal, 0.03);
    },
    T(...gate, PI),
    0xffffff,
    alpha,
    alpha < 1 ? 'translucent' : 'opaque',
  );
  // Each fixed-size link emerges from the axle at the speed of the
  // grating. The hidden tail stays inside the housing at both stops.
  for (const d of sides) {
    const x = gate[0] + 1.632 * d;
    const anchor = gate[1] + 2.983;
    const length = deck + 6.664 - anchor;
    const pitch = 0.189;
    for (let i = 0; i * pitch < length; i++) {
      stage.draw(
        'drawbridge link',
        (s) => s.hoop(O, 0.066, 0.019, iron, Mat.Metal, 9, 5),
        T(x, anchor + (i + 0.5) * pitch, gate[2], i % 2 ? PI / 2 : 0, PI / 2, 0, 1, 1, 1.88),
      );
    }
    stage.draw(
      'gate drum',
      (s) => cog(s, O, 0.364, r.metal, 10, 0.147),
      multiply(T(x + d * 0.215, deck + 6.693, gate[2], 0, 0, PI / 2), T(0, 0, 0, closure * 8.342)),
    );
  }
  if (!overhead)
    stage.draw(
      key + 'keep',
      (s) => {
        for (const x of sides) {
          s.group(T(x * 6.272, -0.612, b + 4.873), () => turret(s, r, 8.769, 1.914, true));
          s.group(T(x * 17.606, -0.614, b + 4.371), () => turret(s, r, 6.875, 1.694, true));
        }
        s.group(T(0, 0.962, b + 5.712, PI), () => parapet(s, r, 12.113, 5.092, 2.72));
        // The west hoist is braced against the keep. Both chains are
        // anchored to its axle and reach the raised or dropped portcullis.
        s.group(T(gate[0], deck + 6.891, gate[2], PI), () => {
          s.box(O, [4.829, 0.347, 0.671], wood, Mat.Wood, 0.041);
          for (const d of sides) {
            const x = 1.632 * d;
            s.box([x, 0, 0], [0.261, 0.463, 0.779], iron, Mat.Metal, 0.032);
            s.rod([x - 0.279, -0.198, 0], [x + 0.312, -0.198, 0], 0.204, r.metal, Mat.Metal, 0.205);
            s.rod([x, 0, 0], [x, -1.774, -5.13], 0.131, r.metal, Mat.Metal, 0.131);
            s.rod([x, 0, 0.146], [x, -0.448, -5.13], 0.159, wood, Mat.Wood, 0.161);
            s.rod([x, -0.389, -5.13], [x, -2.588, -5.13], 0.171, wood, Mat.Wood, 0.17);
            lantern(s, [d * 2.206, -0.519, 0], 0xffbd5f, 1.173);
          }
        });
        const angle = 2.52;
        for (const d of sides) {
          const post: V = [-16.66 + 1.612 * cos(angle) * d, 4.489 + deck, 14.412 - 1.612 * sin(angle) * d];
          const x = gate[0] + 1.632 * d;
          s.rod(post, [x, deck + 4.303, gate[2] + 5.13], 0.208, wood, Mat.Wood, 0.198, 8);
          s.rod(post, [x, deck + 6.502, gate[2] + 5.13], 0.103, r.metal, Mat.Metal, 0.11);
        }
        s.group(T(-16.66, deck + 4.489, 14.412, angle), () => {
          s.box(O, [4.176, 0.762, 1.276], r.stone, Mat.Masonry, 0.086);
          // Anchor both pulleys to the roof of the western barracks.
          // Their shafts stay over masonry, clear of the market road.
          for (const d of sides) {
            const x = 1.612 * d;
            const length = 7.65;
            s.group(T(x, 7.7 - 4.49 - deck, -length), () =>
              turret(s, r, 8.861 + deck - 7.7, 0.743, false, false),
            );
            // Rise over the whole passage before meeting the roof.
            const arm = (depth: number): V => [x, depth * 0.259, -depth];
            const line = (depth: number): V => [x, 0.458 + depth * 0.307, -depth];
            s.rod(arm(0), arm(length), 0.337, r.stone, Mat.Stone, 0.42);
            s.rod([x, 0.282, 0], [x, 0.542, 0], 0.109, r.metal, Mat.Metal, 0.102, 6);
            chain(s, line(0), line(length), 0.061, iron);
            for (let i = 0; i < 5; i++) {
              const depth = (length * (i + 0.5)) / 5;
              s.rod(arm(depth), line(depth), 0.061, iron, Mat.Metal, 0.071);
            }
          }
        });
      },
      undefined,
      0xffffff,
      1,
      'opaque',
      undefined,
      low,
    );
}
function drawVerdantRuins(
  stage: Stage,
  r: Region,
  overhead: boolean,
  b: Director['layout']['bounds'],
  side: number,
  key: string,
  fixed: string,
  low: 0 | 1,
) {
  if (!overhead)
    stage.draw(
      fixed + 'temple',
      (s) => {
        const rng = random(261);
        for (const sign of sides) {
          s.group(T(sign * 13, -0.65, b + 5), () => oak(s, 18.769, r.leaves, 332));
          s.group(T(sign * 8, 0.0, b + 2.112, -0.23 * sign, 0, 0, 1.94), () =>
            ogee(s, 3.881, 1.786, 0.98, r.stone, r.trim),
          );
          for (let i = 0; i < 7; i++) {
            const x = sign * (6 + i * 2.761);
            s.group(T(x, -1, -b - 1.871, rng() * TAU, rng() * 0.16), () => {
              const h = 4.713 + rng() * 4.21;
              s.cylinder([0, h * 0.5, 0], 0.981, h, r.stone, 8 === i ? Mat.Tile : Mat.Stone, 8, 0.694);
              s.cylinder([0, h - 0.215, 0], 1.173, 0.627, r.trim, Mat.Stone, 8);
              boulder(s, [0, h + 0.104, 0], 1.06, r.tree, i);
              if (i % 3 === 0) oak(s, 5.423, r.leaves, i, true);
            });
          }
        }
      },
      undefined,
      0xffffff,
      1,
      'backdrop',
      undefined,
      low,
    );
  stage.draw(key, (s) => {
    const rng = random(172);
    for (let i = 0; i < 7; i++) {
      const p: V = [-8 + i * 0.223, 0.051, 9.362 + 0.163 * rng()];
      const path: V[] = [];
      for (let k = 0; k < 11; k++) {
        const u = k / 10;
        path.push([
          p[0] - (4.72 + 6.142 * Number(side > 0)) * u,
          p[1] + 0.077 * cos(k * 2.157 + i) + 0.263 * sin(PI * u) + 3.916 * u * u,
          p[2] + 0.187 * sin(9 * u + i),
        ]);
      }
      s.line(path, 0.128 + 0.071 * rng(), i % 2 ? r.tree : 0x62412d, Mat.Wood, 6);
      for (let j = 0; j < 5; j++)
        s.oval(path[2 * j], [0.299, 0.174, 0.231], i % 3 ? r.tree : r.leaves, Mat.Leaf, 7, 5, false);
    }
  });
}
function drawBrasswaterMill(
  stage: Stage,
  r: Region,
  overhead: boolean,
  map: number,
  b: Director['layout']['bounds'],
  t: number,
  state: number,
  fixed: string,
  low: 0 | 1,
  floorMechanism: (model: (s: Sculpt) => void) => void,
) {
  floorMechanism((s) => millChannels(s, innerBounds(map), Boolean(state & 1), r));
  if (!overhead)
    for (const d of sides) {
      const z = b + 1.732;
      stage.draw(
        fixed + 'millhouse',
        (s) => {
          s.box([0, 2.771, 1.99], [6.861, 6.472, 4.12], r.trim, Mat.Stone, 0.071);
          for (let i = 0; i < 5; i++) {
            const x = (i - 2) * 1.59;
            s.box([x, 2.825, -0.095], [0.209, 6.419, 0.194], wood, Mat.Wood, 0.023);
            if (i !== 4) {
              s.box([x + 0.797, 4.951, -0.169], [1.177, 1.034, 0.095], r.roof, Mat.Stone, 0.063);
              s.box([x + 0.797, 4.951, -0.237], [0.947, 0.819, 0.088], 0xffb054, Mat.Light, 0.047);
              s.box([x + 0.798, 4.951, -0.298], [0.09, 1, 0.088], wood, Mat.Wood);
            }
          }
          for (const y of [1.029, 3.984, 5.825])
            s.box([0, y, -0.178], [6.896, 0.168, 0.193], wood, Mat.Wood, 0.014);
          for (const dir of sides)
            s.group(T(dir * 1.86, 7.221, 1.821, 0, 0, -dir * 0.599), () =>
              s.box(O, [4.793, 0.313, 5.58], r.roof, Mat.Tile, 0.034),
            );
          s.group(T(-2.828, -0.615, 3.551), () => turret(s, r, 8.185, 1.138));
        },
        T(d * 7, 0, z),
        0xffffff,
        1,
        'backdrop',
        undefined,
        low,
      );
      stage.draw(
        'watermill',
        (s) => wheel(s, wood, r.metal, Boolean(s.detail)),
        T(d * 7, 3.481, b + 0.847, 0, 0, t * (state ? 0.886 : 0.412) * d),
        0xffffff,
        1,
        'opaque',
        undefined,
        low,
      );
      const a: V = [d * 2.49, 2.43, 7.055];
      stage.draw(
        'watermill',
        (s) => wheel(s, wood, r.metal, Boolean(s.detail)),
        T(...a, PI, 0, t * (state ? 0.966 : 0.743) * d, 0.731),
        0xffffff,
        1,
        'opaque',
        undefined,
        low,
      );
    }
}
function drawLanternQuarry(
  stage: Stage,
  r: Region,
  snap: Pick<Snapshot, 'map' | 'state' | 'tick' | 'effects'>,
  overhead: boolean,
  layout: Director['layout'],
  b: Director['layout']['bounds'],
  side: number,
  fixed: string,
  low: 0 | 1,
  floorMechanism: (model: (s: Sculpt) => void) => void,
) {
  if (!overhead && !layout.indoor)
    stage.draw(
      'ore crane',
      (s) => {
        // The forward timbers straddle the cache, with the pulley above the lane.
        for (const d of sides) {
          for (const z of sides)
            s.rod([d * 2.479, 0, z * 2.1], [d * 0.966, 8.5, z * 0.887], 0.268, wood, Mat.Wood, 0.182, 7);
          for (let i = 0; i < 5; i++) {
            const y = i * 1.77;
            const x = d * (2.479 - y * 0.176);
            const z = 2.1 - y * 0.137;
            s.box([x, y, 0], [0.361, 0.297, z * 2 + 0.57], iron, Mat.Metal);
            s.rod([x, y, z * d], [x - d * 0.337, y + 1.81, -d * (z - 0.25)], 0.154, wood, Mat.Wood, 0.131);
          }
        }
        s.box([0, 8.39, -1.351], [5.143, 0.717, 3.546], wood, Mat.Wood, 0.117);
        for (const d of sides) {
          s.rod([d * 1.028, 8.786, 0.941], [d * 1.028, 8.786, -6.233], 0.149, r.metal, Mat.Metal);
          s.rod([d * 1.028, 5.621, -1.431], [d * 1.028, 8.786, -5.932], 0.128, iron, Mat.Metal);
          s.rod([d * 1.028, 8.786, -6.233], [d * 1.028, 6.115, -6.233], 0.043, iron, Mat.Metal);
          lantern(s, [d * 1.028, 5.882, -6.233], 0xffb33e, 2.4);
        }
        s.group(T(0, 9.182, -2.962, 0, PI / 2), () => cog(s, O, 1.426, r.metal, 18, 0.388));
      },
      T(-2, 4.85, 10),
    );
  floorMechanism((s) => {
    for (const d of sides) {
      const x = d * 10;
      for (let j = 0; j < 43; j++)
        s.box([x, 0.021, -11.825 + j * 0.791], [2.015, 0.064, 0.196], wood, Mat.Wood, 0.026);
      for (const k of sides) {
        s.box([x + 0.727 * k, 0.067, 4.236], [0.108, 0.118, 32.822], steel, Mat.Metal, 0.022);
        if (d === side) s.box([x + 0.723 * k, 0.131, 4.236], [0.049, 0.015, 32.822], 0xffb764, Mat.Light);
      }
      s.box([x, 0.074, 20.795], [2.319, 0.153, 0.351], brass, Mat.Brass, 0.066);
    }
  });
  if (!overhead && !layout.indoor)
    stage.draw(
      fixed + 'quarry',
      (s) => {
        for (let j = 0; j < 12; j++) {
          const a = (TAU * (j + 0.144)) / 12,
            q = b * 1.364;
          const p: V = [sin(a) * q, -0.537, cos(a) * q];
          s.group(T(...p, PI + a), () => {
            for (const side of sides) {
              s.rod([side * 1.732, 0, 0], [0, 8.86, 0], 0.168, wood, Mat.Wood, 0.183, 6);
              s.rod([side * 2.613, 6.041, 0], [0, 8.477, 0], 0.136, wood, Mat.Wood, 0.134);
            }
            s.box([0, 7.287, 0], [6.142, 0.232, 0.311], wood, Mat.Wood, 0.047);
            for (const d of sides) {
              s.rod([d * 2.511, 7.239, 0], [d * 2.511, 5.982, 0], 0.033, iron, Mat.Metal);
              lantern(s, [d * 2.511, 5.266, 0], 0xff9135, 2.47);
            }
          });
          const target: V = [sin(a + TAU / 12) * q, 7.968, cos(a + TAU / 12) * q];
          const start: V = [p[0], 7.968, p[2]];
          const path: V[] = [];
          for (let k = 0; k < 13; k++) {
            const pt = sum(lerp(start, target, k / 12), [0, -2.889 * sin((PI * k) / 12), 0]);
            path.push(pt);
            if (k % 2 === 1) lantern(s, sum(pt, [0, -0.46, 0]), k % 4 === 1 ? 0xff844a : 0xffbd63, 1.55);
          }
          s.line(path, 0.037, wood, Mat.Wood);
        }
      },
      undefined,
      0xffffff,
      1,
      'backdrop',
      undefined,
      low,
    );
  const event = snap.effects.find(
    (f) => f.kind === 'strike' && f.to && abs(abs(f.x) - 10) < 0.11 && f.to.z === -12,
  );
  for (const d of sides) {
    if (layout.indoor && (!event || d !== Math.sign(event.x))) continue;
    const fraction =
      event && d === Math.sign(event.x)
        ? clamp((snap.tick - event.start) / max(1, event.end - event.start))
        : 0;
    stage.draw('minecart', cart, T(d * 10, 0.126, 20 - 32 * fraction, PI));
  }
}
function drawFrostveilPass(
  stage: Stage,
  camera: Director,
  overhead: boolean,
  b: Director['layout']['bounds'],
  t: number,
  side: number,
  fixed: string,
  floorMechanism: (model: (s: Sculpt) => void) => void,
) {
  floorMechanism((s) => {
    for (const d of sides) {
      const p: V = [10 * d, 0.008, 6];
      s.group(T(...p), () => {
        for (const z of [-1.6, 1.6]) {
          s.box([0, 0.014, z], [6.625, 0.063, 0.323], iron, Mat.Metal, 0.054);
          for (let j = 0; j < 16; j++)
            s.box([(j - 7.5) * 0.406, 0.052, z], [0.227, 0.023, 0.274], side > 0 ? ember : arc, Mat.Light);
        }
        if (side > 0) s.box([0, 0.018, 0], [6.665, 0.008, 2.882], 0x71b9d1, Mat.Water);
      });
    }
  });
  if (!overhead) stage.draw(fixed + 'pass', (s) => frostRidge(s, b), T(0, -24, 0), 0xffffff, 1, 'backdrop');
  if (side > 0)
    for (const d of sides) {
      halo(stage, camera, [10 * d, 0.271, 6], 1.917, 0xff9637, 0.542);
      for (let i = 0; i < 16; i++) {
        const q = (t * 0.492 + i * 0.317) % 1;
        mote(
          stage,
          [10 * d + cos(i * 3.12) * 2.527, q * 1.764, 6 + sin(i * 2.139)],
          0.058,
          0xc3eeff,
          1 - q,
          1.741,
        );
      }
    }
}
function drawAshenFoundry(
  stage: Stage,
  camera: Director,
  e: Environment,
  r: Region,
  overhead: boolean,
  map: number,
  b: Director['layout']['bounds'],
  t: number,
  side: number,
  fixed: string,
  low: 0 | 1,
  floorMechanism: (model: (s: Sculpt) => void) => void,
) {
  if (!overhead) {
    stage.draw(
      'smelter cogs',
      (s) => cog(s, O, 1.52, r.metal, 20, 0.41),
      gearFrame([0, 6.596, 4.76], 0, t * 0.272),
    );
    for (const k of sides) {
      stage.draw(
        'smelter valve',
        (s) => cog(s, O, 0.692, r.trim, 9, 0.339),
        gearFrame([k * 2.01, 6.748, 4.791], 0, (-t * 0.272 * 20) / 9),
      );
      halo(stage, camera, [k * 2.26, 2.64, 4.731], 3.71, 0xff6826, 0.272);
    }
  }
  floorMechanism((s) => {
    for (const d of sides) {
      const cooled = d === side;
      const c = cooled ? 0x368ea8 : 0xff491a;
      const heat = cooled ? Mat.Water : Mat.Lava;
      for (const z of [-8.79, 4.889]) {
        s.box([d * 18.876, 0.018, z], [28.351, 0.013, 0.969], c, heat);
        for (const x of [6.821, 15.032, 23.243, 30.923])
          s.group(T(d * x, 0, z + Math.sign(z) * 0.746, d > 0 ? 0 : PI), () => furnaceLip(s));
        for (const q of sides)
          s.box([d * 18.876, 0.025, z + q * 0.501], [28.431, 0.079, 0.119], iron, Mat.Metal, 0.021);
        for (let i = 0; i < 31; i++) {
          const x = d * (4.976 + i * 0.913);
          s.box([x, 0.048, z], [0.084, 0.038, 1.228], iron, Mat.Metal);
        }
      }
      s.box([d * 5.172, 0.017, 2], [0.668, 0.011, 21.426], c, heat);
      for (const z of [-6.171, 1.959, 9.725]) {
        s.group(T(d * 4.653, 0, z, (d * PI) / 2), () => furnaceLip(s));
        for (let j = 0; j < 4; j++)
          s.box([d * 5.172, 0.043, z - 1.369 + j * 0.913], [0.786, 0.041, 0.088], iron, Mat.Metal);
      }
      s.box([d * 31.37, 0.018, 0], [0.445, 0.019, 29.469], c, heat);
    }
  });
  // A single film shows the slowed area (|x| >= 4, |z| < 10) without
  // burying the road, directional markers or a tower's range preview.
  stage.draw(
    'foundry-coolant',
    (s) =>
      s.quad(
        [4, 0.016, -10],
        [4, 0.016, 10],
        [innerBounds(map), 0.016, 10],
        [innerBounds(map), 0.016, -10],
        0x277094,
        Mat.Water,
      ),
    T(0, 0, 0, 0, 0, 0, side, 1, 1),
    0xffffff,
    overhead ? 0.135 : 0.313,
    'translucent',
  );
  if (!overhead)
    for (const d of sides) {
      for (let j = 0; j < 4; j++) {
        const x = (j % 2 ? 7.247 : 22.246) * d;
        const z = (j < 2 ? 1 : -1) * (b + 3.517);
        stage.draw(
          'foundry-kiln',
          (s) => furnace(s, r, !e.low),
          T(x, 0, z, 0, 0, 0, j % 2 ? 1.194 : 1.593),
          0xffffff,
          1,
          'backdrop',
          undefined,
          low,
        );
        halo(stage, camera, [x, j % 2 ? 10.583 : 14.882, z], 4.943, 0xff5d23, 0.579);
        if (!e.low)
          for (let k = 0; k < 8; k++) {
            const a = (t * 0.194 + k * 0.624) % 1;
            const p: V = [
              x + sin(k * 1.7 + t + a) * 1.549,
              (j % 2 ? 10.3 : 14.753) + a * 8.227,
              z + cos(3 * k + t) * 1.448,
            ];
            mote(stage, p, 0.131, 0xff7022, 1 - a, 1.667);
          }
      }
      stage.draw(
        fixed + 'pylon',
        (s) => {
          for (const dir of sides) {
            s.rod([dir * 2.18, -0.828, 0], [dir * 1.275, 8.05, 0], 0.766, iron, Mat.Metal, 0.457, 8);
            for (let j = 0; j < 4; j++) {
              const y = 1.913 * j;
              const x = dir * (2.08 - 0.199 * j);
              s.cylinder([x, y, 0], 1.041 - 0.077 * j, 0.217, brass, Mat.Brass, 10);
              s.cylinder([x, y + 0.188, 0], 0.842 - 0.082 * j, 0.136, ember, Mat.Light, 10);
            }
          }
          s.box([0, 8.231, 0], [6.369, 1.094, 1.454], iron, Mat.Metal, 0.134);
        },
        T(d * (b + 2.023), 0.21, -0.982, (d * PI) / 2),
      );
      stage.draw(
        'foundry-gear',
        (s) => cog(s, O, 2.54, r.metal, 24, 0.602),
        T((b + 1.451) * d, 5.351, -0.21, PI * 0.5, PI * 0.5, 0),
      );
    }
}
function drawGalehookIsles(
  stage: Stage,
  e: Environment,
  r: Region,
  overhead: boolean,
  layout: Director['layout'],
  b: Director['layout']['bounds'],
  t: number,
  side: number,
  floorMechanism: (model: (s: Sculpt) => void) => void,
) {
  if (!overhead) gulls(stage, e.still ? 0 : t, e.low);
  if (!overhead)
    for (const mast of layout.solids) {
      if (mast.landmark !== 'mast') continue;
      const scale = mast.x === 0 ? 1.241 : 0.928;
      stage.draw(
        'crown sails',
        (s) => windmill(s, 0xfff0cc),
        T(mast.x, mast.h - 1.15, mast.z - mast.d * 0.5 - 0.349, PI, 0, t * 0.811 + mast.x + 0.471, scale),
      );
    }
  if (!overhead)
    for (let i = 0; i < 7; i++) {
      const k = (TAU * (i + 0.411)) / 7,
        q = b + 17.672 + 11.636 * sin(i * 0.88);
      const p: V = [sin(k) * q, 3.951 + 5.046 * sin(i + 1.171) + 0.531 * cos(t * 0.27 + i * 3), cos(k) * q];
      const scale = 3.639 + 1.815 * sin(i * 3.761);
      stage.draw('isles', (s) => isle(s, r, 1), T(...p, k, 0, 0, scale), 0xffffff, 1, 'backdrop');
      if (i % 3 === 0)
        stage.draw(
          'isle blades',
          (s) => windmill(s),
          T(p[0], p[1] + scale * 0.817, p[2] - scale * 0.297, PI - 0.582, 0, t * 0.918, scale * 0.124),
        );
    }
  floorMechanism((s) => {
    for (const d of sides) {
      s.group(T(d * 14, 0.03, 4), () => {
        for (const q of [4, 5.216]) {
          s.ring(O, q, 0.112, r.metal, Mat.Brass, 36);
          for (let j = 0; j < 24; j++) {
            const a = (j * TAU) / 24;
            s.group(T(q * sin(a), 0, q * cos(a), a), () =>
              s.box(O, [0.085, 0.024, 0.313], d === side ? arc : r.trim, d === side ? Mat.Light : Mat.Stone),
            );
          }
        }
      });
    }
  });
}
function drawHollowObservatory(
  stage: Stage,
  camera: Director,
  e: Environment,
  r: Region,
  overhead: boolean,
  layout: Director['layout'],
  b: Director['layout']['bounds'],
  t: number,
  side: number,
  low: 0 | 1,
  floorMechanism: (model: (s: Sculpt) => void) => void,
) {
  if (!overhead) {
    stage.draw(
      'aperture',
      (s) => armillary(s, Boolean(s.detail), 0x92beff),
      T(0, 8.617, 0, t * 0.323, 0.28, 0, 0.977),
      0xffffff,
      1,
      'opaque',
      undefined,
      low,
    );
    halo(stage, camera, [0, 8.617, 0], 4.351, 0x849bff, 0.553);
    stage.draw(
      'grand armillary',
      (s) => armillary(s, !e.low),
      T(28.482, 10.063, b + 8.41, t * 0.38, 0.326, 0, 2.166),
      0xffffff,
      1,
      'backdrop',
      undefined,
      low,
    );
    stage.draw(
      'grand armillary base',
      (s) => dais(s, r),
      T(28.482, -0.118, b + 8.41, 0, 0, 0, 2.78),
      0xffffff,
      1,
      'backdrop',
    );
    for (const d of sides) {
      stage.draw(
        'armillary',
        (s) => armillary(s, false),
        T(d * 18.142, 8.871, -b - 8.351, t * 0.18, 0.67, 0, 1.505),
        0xffffff,
        1,
        'backdrop',
      );
    }
  }
  floorMechanism((s) => {
    // Stagger the inlaid dials at the intersections, between the
    // highest paving curb and the animated lane arrows.
    const dials = [[0, 0, 18.442], ...layout.objectives.map(({ x, z }) => [x, z, 11.337])];
    for (const [index, [x, z, radius]] of dials.entries()) {
      const hot = Math.sign(x) === side;
      const y = 0.03 + index * 0.004;
      const p: V = [x, y, z];
      for (const q of [0, 0.522])
        s.ring(p, radius + q, 0.091, hot ? 0x8e92ff : r.metal, hot ? Mat.Light : Mat.Brass, 72);
      for (let i = 0; i < 48; i++) {
        const k = (TAU * i) / 48;
        const q = radius + 0.197;
        s.group(T(x + q * sin(k), y + 0.003, z + q * cos(k), k), () =>
          s.box(O, [0.081, 0.006, i % 6 ? 0.417 : 1.153], r.metal, Mat.Brass),
        );
      }
    }
  });
  const focus = layout.switches[0];
  stage.draw(
    'focus lens',
    (s) => armillary(s, false),
    T(focus.x + side * 0.731, focus.y + 1.537, focus.z - 0.041, t * 0.7, 0.34, 0, 0.112),
  );
}
function drawCrownOfChains(
  stage: Stage,
  r: Region,
  overhead: boolean,
  layout: Director['layout'],
  b: Director['layout']['bounds'],
  low: 0 | 1,
) {
  for (const q of layout.solids) {
    if (q.kind !== 'lift') continue;
    drawHoist(stage, q, r, overhead, low);
    if (overhead) continue;
    const d = Math.sign(q.x);
    for (let j = 0; j < 4; j++) {
      const q = d * (b + 3.87),
        z = (j < 2 ? 1 : -1) * (j % 2 ? 27.842 : 8.812);
      const scale = 1.127 + 0.068 * j;
      stage.draw(
        'chain pylon',
        (s) => {
          turret(s, r, 9.467, 2.836, true, false);
          for (let k = 0; k < 4; k++) s.cylinder([0, 4.6 + k, 0], 2.837, 0.437, iron, Mat.Metal, 12);
          for (const sign of sides) {
            s.rod([0, 8.869, 0], [sign * 4.178, 10.217, 0], 0.269, iron, Mat.Metal, 0.232);
            s.crystal([sign * 4.178, 10.284, 0], 0.313, 1.181, r.light, Mat.Crystal);
          }
        },
        T(q, -0.624, z, PI * 0.5, 0, 0, scale),
        0xffffff,
        1,
        'backdrop',
        undefined,
        low,
      );
    }
    stage.draw(
      'great chains/' + d,
      (s) => {
        const nodes: V[] = [
          [10 * d, 0, 0.412],
          [10 * d, 11.13, 0.412],
          [d * (b + 3.87), 8.888, 8.812],
          [d * (b + 3.87), 9.134, 27.842],
          [d * 26, 6.136, b + 4.255],
          [0, 13.251, b + 8.42],
        ];
        for (let j = 2; j < nodes.length; j++) {
          const a = nodes[j - 1],
            v = nodes[j],
            m = lerp(a, v, 0.5);
          m[1] -= 1.981;
          chain(s, a, m, 0.283, iron);
          chain(s, m, v, 0.283, iron);
        }
        for (const x of sides)
          for (const z of sides) {
            const u = d * 10 + x * 2.809;
            chain(s, [u, 9.348, z * 3.159], [u, 0.25, z * 3.159], 0.164, steel);
          }
      },
      undefined,
      0xffffff,
      1,
      'backdrop',
      undefined,
      low,
    );
  }
}
function drawRiftNexus(
  stage: Stage,
  r: Region,
  overhead: boolean,
  layout: Director['layout'],
  b: Director['layout']['bounds'],
  t: number,
  state: number,
  low: 0 | 1,
  floorMechanism: (model: (s: Sculpt) => void) => void,
) {
  const closed = state === 0 || state === 3;
  const energy = closed ? arc : 0xe262ff;
  if (!overhead) {
    for (const q of layout.solids) {
      if (q.landmark !== 'rift') continue;
      const angle = t * 0.641 + q.x;
      const size = q.z === 0 ? 1.51 : 1;
      const y = q.h + 4.41 + sin(angle) * 0.223;
      stage.draw(
        'anchor shard',
        (s) => s.crystal(O, 0.961, 4.073, 0xf3dbff, Mat.Crystal, 5),
        T(q.x, y, q.z, angle, 0.179, 0, size),
        energy,
      );
      stage.draw(
        'anchor rings',
        (s) => {
          for (const d of sides) {
            s.hoop([0, d * 0.827, 0], 1.479, 0.064, r.metal, Mat.Brass, 24, 5);
            s.hoop([0, d * 0.712, 0], 1.306, 0.024, 0xef96ff, Mat.Light, 24, 4);
          }
        },
        T(q.x, y, q.z, -angle, 0.438, 0, size),
      );
    }
    stage.draw(
      'rift vault',
      (s) => {
        for (let i = 0; i < 14; i++) {
          const k = (TAU * i) / 14,
            d = b + 21 + 5 * cos(17 * k);
          const x = sin(k) * d,
            z = cos(k) * d;
          s.group(T(x, -3.654, z, k, 0.184, 0, 3.947), () => dais(s, r));
          s.group(T(x, 13.659, z, k, PI / 2), () => {
            s.hoop(O, 5.661, 0.665, r.stone, Mat.Stone, 24, 7);
            s.hoop(O, 4.976, 0.181, r.light, Mat.Light, 24);
          });
        }
      },
      undefined,
      0xffffff,
      1,
      'backdrop',
      undefined,
      low,
    );
    for (let i = 0; i < 14; i++) {
      const k = (TAU * i) / 14,
        d = b + 21 + 5 * cos(17 * k);
      stage.draw(
        'rift shards',
        (s) => s.crystal(O, 1.525, 8.226, 0xffffff, Mat.Crystal),
        T(sin(k) * d, 13.963 + 0.801 * sin(t * 0.891 + i), cos(k) * d, t * 0.693, 0.287),
        energy,
        1,
        'backdrop',
      );
    }
  }
  floorMechanism((s) => {
    for (const [index, { x, y, z }] of layout.switches.entries()) {
      const c = state & (1 << index) ? 0xab5ffa : 0xff864a;
      for (const q of [1.315, 1.871, 2.673]) s.ring([x, y + 0.032, z], q, 0.062, c, Mat.Light, 36);
      s.box([x * 0.5, y + 0.031, z], [abs(x) - 0.211, 0.015, 0.075], c, Mat.Light);
    }
    for (const { x, y, z } of layout.objectives) {
      s.ring([x, y + 0.033, z], 6.324, 0.08, energy, Mat.Crystal, 32);
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        s.group(T(x + 6.315 * sin(a), y + 0.024, z + 6.315 * cos(a), a), () =>
          s.box(O, [0.456, 0.048, 0.623], r.metal, Mat.Brass, 0.02),
        );
      }
    }
  });
}
