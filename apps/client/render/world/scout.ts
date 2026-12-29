import { approachHeight, waterAt, type Layout, type Point } from '../../../../packages/content/layout';
import type { Director } from '../core/camera';
import type { Scout } from '../core/api';
import type { Environment, Stage } from '../core/pipeline';
import { type V, type Sculpt, Mat, O, T, TAU, sin, cos, multiply, point, scale, blend } from '../core/sculpt';
import { coverage } from '../core/indicators';
import { drawTower } from '../defenses/fortifications';
import { chamber } from './chamber';
import { indoorStyles, regions } from './regions';
import { courtyard } from './roads';
import { boundary, structures, gateYaw } from './architecture';
import { canals } from './crossings';
import { spawnVortex } from './portals';
import { machines } from './machinery';
import { band, halo } from './ambient';

// Keep physical metres, mesh keys and shaders shared with the playable scene.
// Only transforms and light radii change when placing the region on the table.
function miniature(stage: Stage, factor: number): Stage {
  const root = T(0, 0, 0, 0, 0, 0, factor);
  return {
    draw(key, recipe, world, tint, opacity, layer, joints, ...args) {
      // Articulated parts carry absolute transforms in the instance buffer.
      const pose = joints?.map((joint) => joint && multiply(root, joint));
      stage.draw(key, recipe, world ? multiply(root, world) : root, tint, opacity, layer, pose, ...args);
    },
    field(p, radius, yaw, arc, color, strength, progress, inner = 0) {
      return (
        stage.field?.(
          scale(p, factor),
          radius * factor,
          yaw,
          arc,
          color,
          strength,
          progress,
          inner * factor,
        ) ?? false
      );
    },
    light(p, color, radius, brightness) {
      stage.light(scale(p, factor), color, radius * factor, brightness);
    },
  };
}

/** The chart rotates with the miniature. Recess it far enough that a
 * low viewing angle still shows the edge of every bridge and gate. */
function chartTable(s: Sculpt) {
  const rim = 0xa5794d;
  s.lathe(
    O,
    [
      [-0.427, 10.316],
      [-0.335, 10.614],
      [-0.181, 10.617],
      [-0.089, 10.493],
      [-0.047, 10.464],
    ],
    0x182137,
    Mat.Metal,
    144,
    false,
    false,
    0x3e3951,
  );
  s.cylinder([0, -0.095, 0], 10.491, 0.079, 0x182d46, Mat.Cloth, 144);
  s.hoop([0, -0.176, 0], 10.613, 0.042, rim, Mat.Brass, 144, 4);
  s.hoop([0, -0.051, 0], 10.494, 0.041, rim, Mat.Brass, 144, 4);
  // Concentric ranges cross the points of the wind rose.
  for (const r of [2.4, 4.8, 7.2, 9.6]) s.ring([0, -0.043, 0], r, 0.024, 0x2d5366, Mat.Paint, 144);
  for (let i = 0; i < 16; i++) {
    s.group(T(0, 0, 0, (TAU * i) / 16), () => {
      const cardinal = i % 4 === 0;
      const extent = cardinal ? 9.206 : i % 2 ? 6.542 : 8.722;
      const tip: V = [0, -0.036, extent];
      const root: V = [0, -0.036, 0];
      s.tri(root, [-0.56, -0.036, 3.064], tip, 0x23445b, Mat.Cloth);
      s.tri(tip, [0.56, -0.036, 3.064], root, 0x1e394c, Mat.Cloth);
      if (i % 2 || !i) return;
      const length = cardinal ? 0.432 : 0.282;
      s.group(T(0, 0, 9.677, 0, 0, 0, length), () => {
        s.tri([0, 0, -1.192], [-0.466, 0, 0], [0, 0, 1], 0x7d6146, Mat.Brass);
        s.tri([0, 0, 1], [0.466, 0, 0], [0, 0, -1.192], 0xe7bd87, Mat.Brass);
      });
    });
  }
}

function tableCompass(s: Sculpt) {
  const ink = 0x746e64;
  s.ring(O, 10.48, 0.016, ink, Mat.Mark, 224);
  s.ring(O, 10.24, 0.027, ink, Mat.Mark, 224);
  for (let i = 0; i < 120; i++) {
    const angle = (TAU * i) / 120;
    const length = i % 30 === 0 ? 0.65 : i % 5 === 0 ? 0.27 : 0.11;
    const radius = 10.14;
    const x = sin(angle),
      z = cos(angle);
    s.rod(
      [x * radius, 0, z * radius],
      [x * (radius - length), 0, z * (radius - length)],
      i % 5 ? 0.009 : 0.02,
      ink,
      Mat.Mark,
      0.008,
      4,
    );
  }
  for (const sign of [-1, 1]) {
    s.tri([0, 0, 10.99], [sign * 0.215, 0, 10.254], [0, 0, 10.407], 0xf3da9f, Mat.Mark);
    s.tri([0, 0, 9.86], [sign * 0.215, 0, 10.254], [0, 0, 10.407], 0xaa8d60, Mat.Mark);
  }
}

function waystone(s: Sculpt) {
  s.ring(O, 1.016, 0.15, 0x93f6fb, Mat.Mark);
  s.ring(O, 1.36, 0.035, 0x93f6fb, Mat.Mark);
  s.crystal([0, 1.372, 0], 0.799, 1.89, 0x34e6f4, Mat.Crystal, 6);
  s.group(T(0, 1.392, 0, 0, 0.783, 0.417), () => s.hoop(O, 1.062, 0.065, 0xecc379, Mat.Brass, 18));
}

function surface(scene: Layout, x: number, z: number) {
  return Math.max(waterAt(scene, x, z)?.y ?? 0, approachHeight(scene, x, z));
}

// A short ribbon follows the actual height of every landing, stair and crossing.
// Fixed topology is cached. Only the leading glints need a per-frame transform.
function trace(s: Sculpt, scene: Layout, lane: Point[]) {
  const radius = scene.bounds * 0.0048;
  for (let i = 1; i < lane.length; i++) {
    const a = lane[i - 1],
      b = lane[i];
    const count = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.6);
    let from: V = [a.x, surface(scene, a.x, a.z) + 0.155, a.z];
    for (let n = 1; n <= count; n++) {
      const x = a.x + ((b.x - a.x) * n) / count,
        z = a.z + ((b.z - a.z) * n) / count;
      const to: V = [x, surface(scene, x, z) + 0.155, z];
      s.rod(from, to, radius, 0xffffff, Mat.Mark, radius, 4);
      from = to;
    }
  }
}
function drawTrail(stage: Stage, scene: Layout, lane: Point[], t: number, bright: boolean) {
  let offset = 0;
  const size = scene.bounds / 30;
  for (let i = 1; i < lane.length; i++) {
    const a = lane[i - 1],
      b = lane[i];
    const len = Math.hypot(a.x - b.x, a.z - b.z);
    const gap = size * 6.2;
    const first = (((t * size * 2.9 - offset) % gap) + gap) % gap;
    for (let d = first; d < len; d += gap) {
      const x = a.x + ((b.x - a.x) * d) / len,
        z = a.z + ((b.z - a.z) * d) / len;
      const y = surface(scene, x, z) + 0.39 * size;
      stage.draw(
        'scout-chevron',
        (s) => {
          for (const dir of [-1, 1])
            s.rod([dir * 0.49, 0, -0.36], [0, 0, 0.21], 0.158, 0xfff0cc, Mat.Light, 0.148, 5);
        },
        T(x, y, z, Math.atan2(b.x - a.x, b.z - a.z), 0, 0, size * (bright ? 1.36 : 1)),
      );
    }
    offset += len;
  }
}

function debrief(table: Stage, camera: Director, e: Environment, report: NonNullable<Scout['report']>) {
  for (const t of report.towers) {
    drawTower(table, t, e, camera);
    if (report.coverage.includes(t.id)) coverage(table, camera, t, true);
  }
  const { heat } = report;
  if (!heat) return;
  const peak = Math.max(1, ...heat);
  const scene = camera.layout;
  // The server counts kills in a 16 by 16 grid, increasing along +X and +Z.
  const cell = scene.bounds / 8;
  for (let i = 0; i < heat.length; i++) {
    if (!heat[i]) continue;
    const power = Math.sqrt(heat[i] / peak);
    const x = ((i % 16) - 7.5) * cell;
    const z = (Math.floor(i / 16) - 7.5) * cell;
    const center: V = [x, surface(scene, x, z) + cell * 0.53, z];
    halo(
      table,
      camera,
      center,
      cell * (0.95 + power * 0.75),
      blend(0xea3016, 0xff9a22, power),
      0.35 + power * 0.63,
    );
  }
}

function drawTable(stage: Stage, compact: boolean) {
  const frame = T(0, -0.86, 0, 0, 0, 0, compact ? 0.735 : 1);
  stage.draw('scout-table', chartTable, frame, compact ? 0x9ca9b9 : 0xffffff, 1, 'backdrop');
  stage.draw('scout-compass', tableCompass, frame, 0xffffff, compact ? 0.38 : 0.683, 'translucent');
}

export function scoutMap(
  stage: Stage,
  camera: Director,
  e: Environment,
  map: number,
  { gate, state, survival, report }: Scout,
) {
  const scene = camera.layout;
  const table = miniature(stage, camera.tableScale);
  const r = scene.indoor ? indoorStyles[map] : regions[map],
    key = camera.layoutKey + '/' + r.roof;
  const chosen = scene.lanes[gate] ? gate : -1;
  const overhead = chosen >= 0 && !survival;
  const detail = e.low ? 0 : 1;
  drawTable(stage, !!report);
  table.draw(
    'court/' + key,
    (s) => s.terrain(() => courtyard(s, r, scene, map)),
    undefined,
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  if (!scene.indoor)
    table.draw(
      'walls/' + key + '/' + overhead,
      (s) => s.terrain(() => structures(s, scene, r, map, overhead)),
      undefined,
      0xffffff,
      1,
      'opaque',
      undefined,
      detail,
    );
  if (scene.indoor) chamber(table, camera, r, { map, state }, e, true);
  else boundary(table, r, scene, map, e.low, true);
  canals(table, camera, r, { map, players: [], enemies: [] }, e, true);
  machines(table, camera, e, r, { map, state, tick: 0, effects: [] }, true);
  if (report) debrief(table, camera, e, report);
  for (const [i, lane] of scene.lanes.entries()) {
    const portal = point(lane[0]);
    spawnVortex(table, portal, gateYaw(portal), i, e);
    if ((report && !report.routes) || (chosen >= 0 && i !== chosen)) continue;
    if (survival) {
      // Survival enemies hunt a moving player, so only show the entry point.
      const k = camera.tableScale;
      const p: V = [portal[0] * k, portal[1] * k + 0.057, portal[2] * k];
      band(stage, p, (chosen < 0 ? 0.53 : 0.88) + 0.08 * sin(e.time * 2), 0xff8a66, 0.86, true);
      continue;
    }
    table.draw(
      'scout-trace/' + key + '/' + i,
      (s) => trace(s, scene, lane),
      undefined,
      chosen < 0 ? 0xf9ae57 : 0xffcc48,
      chosen < 0 ? 0.68 : 1,
      'translucent',
    );
    drawTrail(table, scene, lane, e.time, chosen >= 0);
  }
  for (const [i, p] of scene.switches.entries()) {
    const k = camera.tableScale;
    const active = (state >> i) & 1;
    const spot: V = [p.x * k, p.y * k + 0.082, p.z * k];
    stage.draw(
      'scout-console',
      (s) => {
        s.ring(O, 0.239, 0.044, 0xffffff, Mat.Mark, 8);
        s.box([0, 0.065, 0], [0.12, 0.125, 0.12], 0xffffff, Mat.Mark);
      },
      T(...spot, Math.PI / 4),
      active ? 0xe7a6ff : 0xffc15e,
    );
  }
  if (survival || (report && !report.hearts)) return;
  drawHeartstones(stage, camera, e, chosen);
}

function drawHeartstones(stage: Stage, camera: Director, e: Environment, chosen: number) {
  const scene = camera.layout;
  for (const [i, p] of scene.objectives.entries()) {
    const k = camera.tableScale,
      lit = chosen < 0 || scene.routes[chosen] === i;
    const loc: V = [p.x * k, p.y * k + 0.052, p.z * k];
    const glow = lit ? 0x61f5ff : 0x507477;
    stage.draw(
      'scout-core',
      waystone,
      T(...loc, 0.22 + e.time * 0.33, 0, 0, lit ? 0.403 : 0.277),
      lit ? 0xffffff : 0x527878,
    );
    if (!lit) continue;
    stage.light([loc[0], loc[1] + 0.62, loc[2]], glow, 1.91, 2.1);
    band(stage, loc, 0.65 + 0.119 * cos(e.time * 2), glow, 0.57, true);
    halo(stage, camera, [loc[0], loc[1] + 0.53, loc[2]], 0.965, glow, 0.35);
  }
}
