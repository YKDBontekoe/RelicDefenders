import type { View, Projection, AimHit } from './api';
import type { CameraFrame } from './pipeline';
import { type Point, type Solid, type Layout, layout } from '../../../packages/content/layout';
import { enemies, maps, weapons } from '../../../packages/content';
import { defaultAppearance } from '../../../packages/progression/catalog';
import { bodyScale } from './costumes';
import { eyeHeight } from './portraits';
import {
  type V,
  unit,
  dot,
  sub,
  sum,
  scale,
  mix,
  clamp,
  cross,
  lerp,
  point,
  sin,
  cos,
  atan2,
  PI,
  abs,
  max,
  min,
  hypot,
} from './sculpt';

const toPoint = ([x, y, z]: V): Point => ({ x, y, z });
const direction = (yaw: number, pitch: number): V => [
  sin(yaw) * cos(pitch),
  sin(pitch),
  cos(yaw) * cos(pitch),
];
type Hit = { time: number; surface: AimHit['surface'] };
const EPS = 1e-6;
/** Clip a ray against the same six half-spaces used to draw each solid.
 * For a ramp the upper face slopes in +Z. Positive pad sweeps the camera. */
export function castSolid(o: V, d: V, s: Solid, pad = 0): Hit | null {
  let near = -Infinity,
    far = Infinity;
  let face: AimHit['surface'] = 'wall';
  const x = o[0] - s.x,
    y = o[1] - s.y,
    z = o[2] - s.z;
  const slope = s.kind === 'ramp' ? s.h / s.d : 0;
  const top = s.h - (slope ? s.h / 2 : 0) + slope * z;
  const plane = (a: number, b: number, surface: AimHit['surface']) => {
    if (abs(b) < EPS) return a >= 0;
    const t = a / b;
    if (b < 0) {
      if (t > near) {
        near = t;
        face = surface;
      }
    } else far = min(far, t);
    return far >= near;
  };
  if (
    !plane(s.w * 0.5 - x + pad, d[0], 'wall') ||
    !plane(s.w * 0.5 + x + pad, -d[0], 'wall') ||
    !plane(s.d * 0.5 - z + pad, d[2], 'wall') ||
    !plane(s.d * 0.5 + z + pad, -d[2], 'wall') ||
    !plane(y + pad, -d[1], 'ceiling') ||
    !plane(top - y + pad, d[1] - d[2] * slope, 'ground')
  )
    return null;
  return near >= 0 ? { time: near, surface: face } : null;
}
function castLevel(o: V, d: V, scene: Layout, pad = 0): Hit | null {
  let hit: Hit | null = null;
  if (d[1] < -EPS) {
    const t = (pad - o[1]) / d[1];
    if (t > 0 && max(abs(o[0] + t * d[0]), abs(o[2] + t * d[2])) <= scene.bounds + pad)
      hit = { time: t, surface: 'ground' };
  }
  for (const s of scene.solids) {
    const other = castSolid(o, d, s, pad);
    if (other && (!hit || other.time < hit.time)) hit = other;
  }
  return hit;
}
function boundary(o: V, d: V, extent: number) {
  const tx = abs(d[0]) < EPS ? Infinity : (extent * Math.sign(d[0]) - o[0]) / d[0];
  const tz = abs(d[2]) < EPS ? Infinity : (extent * Math.sign(d[2]) - o[2]) / d[2];
  return min(tx, tz);
}
export const campSlots: V[] = [
  [-0.69, 0, 0.25],
  [0.69, 0, 0.25],
  [-1.95, 0, -0.17],
  [1.95, 0, -0.17],
];
export const atlas: V[] = [
  [-1.12, 0.8, -5.7],
  [-4.8, 1, -3.66],
  [3.14, 0.9, -4.28],
  [-5.62, 1.3, 1.01],
  [1.16, 1.45, -0.58],
  [5.65, 1.4, -0.54],
  [-3.88, 1.25, 4.35],
  [-0.2, 1.3, 5.98],
  [4.3, 1.16, 4.12],
  [-2.15, 1.31, 0.84],
];

export class Director implements CameraFrame {
  campSlots = campSlots;
  solo = false;
  private titleTime = 0;
  speaker = -1;
  dialogueBlend = 0;
  dialogueDepth = 0;
  width = 1;
  height = 1;
  eye: V = [0, 0, -5];
  forward: V = [0, 0, 1];
  up: V = [0, 1, 0];
  right: V = [1, 0, 0];
  fov = 1;
  shadowOrigin: V = [0, 0, 0];
  shadowExtent = 20;
  layout = layout(0);
  layoutKey = '';
  localOpacity = 1;
  private mode = '';
  private view?: View;
  private recoil = 0;
  private follow = 3.35;
  private lens = 0;
  private offset = 0.86;
  private rise = 0.22;
  private pivot: V = [0, 1.4, 0];
  private cameraDistance = 4;
  private pitchAdjust = 0;
  private previousShot = false;
  private direction(yaw: number, pitch: number) {
    this.forward = direction(yaw, pitch);
    this.right = [cos(yaw), 0, -sin(yaw)];
    this.up = cross(this.forward, this.right);
  }
  private orbit(focus: V, yaw: number, pitch: number, distance: number, fov: number, center: number) {
    this.direction(yaw, pitch);
    this.fov = fov;
    const w = ((0.5 - center) * 2 * Math.tan(fov * 0.5) * distance * this.width) / this.height;
    this.eye = sum(sum(focus, scale(this.forward, -distance)), scale(this.right, w));
  }
  update(view: View, w: number, h: number, dt: number) {
    this.view = view;
    this.width = max(w, 1);
    this.height = max(h, 1);
    const aspect = this.width / this.height;
    const { mode } = view;
    if (mode !== 'mission') {
      this.dialogueBlend = 0;
      this.dialogueDepth = 0;
      this.speaker = -1;
    }
    const key =
      mode === 'mission'
        ? [mode, view.snapshot.config.runId, view.snapshot.map, view.overhead ? 'map' : 'hero', view.me].join(
            '/',
          )
        : mode;
    const instant = key !== this.mode;
    this.mode = key;
    this.localOpacity = 1;
    this.shadowOrigin = [0, 0, 0];
    const yaw = view.yaw ?? 0;
    const center = clamp(view.center ?? (mode === 'world' ? 0.415 : 0.5), 0.05, 0.95);
    if (view.mode === 'world') {
      const fov = 0.61;
      const distance = 24 * max(1.0, 2.1 / aspect) + 3;
      this.orbit([0, 0.52, 0], yaw, clamp(-1.0 + (view.pitch ?? 0), -1.34, -0.67), distance, fov, center);
      this.shadowExtent = 11;
    } else if (view.mode === 'title') {
      if (!view.reducedMotion) this.titleTime += dt;
      const shift = view.reducedMotion ? 0 : 0.011 * sin(this.titleTime * 0.274);
      const roll = view.reducedMotion ? 0 : 0.037 * cos(this.titleTime * 0.338);
      this.solo = false;
      const pan = clamp((1.6 - aspect) * 0.184, -0.237, 0.132);
      this.orbit(
        [0, 1.012, -0.08],
        -0.279 + pan + shift,
        -0.107 + shift * 0.517,
        max(4.843, 7.621 / aspect) + roll,
        0.656,
        view.center ?? 0.731,
      );
      this.shadowOrigin = [0, 1.01, 0];
      this.shadowExtent = 6.9;
    } else if (view.mode === 'camp') {
      const single = view.heroes.filter(Boolean).length === 1 ? view.heroes.findIndex(Boolean) : -1;
      this.solo = single >= 0;
      this.campSlots = this.solo
        ? campSlots.map((p, i): V => (i === single ? [-0.274, 0, 0.069] : p))
        : campSlots;
      this.orbit(
        [0, this.solo ? 1.023 : 0.94, -0.05],
        0.032 * sin(yaw),
        -0.105,
        this.solo ? max(6.368, 10.87 / aspect) : max(7.25, 12.6 / aspect),
        0.69,
        center,
      );
      this.shadowExtent = 9;
    } else if (view.mode === 'inspect' || view.mode === 'hero') {
      if (view.mode === 'hero' && view.closeup) {
        const hero = view.hero;
        const spec = { ...defaultAppearance(hero.classId), ...hero.appearance };
        const { height, head } = bodyScale(spec, hero.classId);
        const focus: V = [0, height * (hero.classId === 4 ? 1.507 : 1.55), -0.021];
        this.orbit(
          focus,
          0,
          clamp((view.pitch ?? 0) - 0.027, -0.921, 0.493),
          1.694 * max(1, 1.52 / aspect) * (0.71 + 0.29 * head),
          0.578,
          center,
        );
        this.shadowOrigin = focus;
        this.shadowExtent = 2.264;
        return;
      }
      const isCharacter = view.mode === 'hero' || view.kind === 'hero' || view.kind === 'armor';
      const fov = 0.63;
      this.orbit(
        [0, isCharacter ? 1.07 : 1.04, 0],
        0,
        clamp((view.pitch ?? 0) + (isCharacter ? -0.076 : -0.208), -1.2, 0.56),
        (isCharacter ? 4.7 : 5.25) * max(1, 1.52 / aspect),
        fov,
        center,
      );
      this.shadowExtent = 6;
    } else {
      const snap = view.snapshot;
      const layoutKey = [snap.map, snap.config.seed, snap.state].join('/');
      if (this.layoutKey !== layoutKey) {
        this.layoutKey = layoutKey;
        this.layout = layout(snap.map, snap.config.seed, snap.state);
      }
      const player = snap.players.find((p) => p.id === view.me) ?? snap.players[0];
      const hero = player?.deck[player.active];
      const at = player ? point(player) : point(this.layout.spawn);
      const pYaw = view.yaw ?? player?.yaw ?? 0;
      const pPitch = view.pitch ?? player?.pitch ?? -0.15;
      const b = this.layout.bounds;
      if (view.overhead || !player) {
        this.dialogueBlend = 0;
        this.dialogueDepth = 0;
        this.speaker = -1;
        this.orbit([0, 0, 0], 0, -PI * 0.5 + 0.0001, b * 3.1 * max(1, 1.08 / aspect), 0.81, 0.5);
        this.shadowExtent = b * 1.35;
        return;
      }
      const boss = snap.enemies.find((e) => e.boss >= 0);
      const melee = !!weapons[hero?.weapons[hero.weapon]]?.melee;
      const build = !!view.building,
        aim = !!view.aiming && !melee && !build;
      const motion = !view.fixed && !view.reducedMotion;
      const base = clamp(view.distance ?? 3.08, 1.8, 9.5);
      const dist = view.fixed
        ? base
        : build
          ? base + 1.12
          : aim
            ? base * 0.512
            : melee
              ? base + 0.85
              : base + (boss?.hp ? 0.42 : 0);
      const rise = view.fixed ? 0.2 : build ? 0.79 : aim ? 0.174 : melee ? 0.43 : 0.22;
      const shoulder =
        (view.shoulder ?? 1) * (view.fixed ? 0.88 : build ? 0.56 : aim ? 0.787 : melee ? 0.12 : 0.87);
      const fov = (clamp(view.fov ?? 64, 60, 120) * PI) / 180;
      const run = hypot(player.vx, player.vz) > 7.1;
      const lens = fov * (!motion ? 1 : aim ? 0.81 : run ? 1.045 : 1);
      const speed = clamp(view.smoothing ?? 0.36);
      const k = instant || !speed || view.reducedMotion ? 1 : 1 - Math.exp(-dt * (32 - 24 * speed));
      this.follow = mix(this.follow, dist, k);
      this.rise = mix(this.rise, rise, k);
      this.offset = mix(this.offset, shoulder, k);
      this.pitchAdjust = mix(this.pitchAdjust, build && !view.fixed ? -0.24 : 0, k);
      this.lens = mix(this.lens, lens, k);
      this.fov = this.lens;
      if (view.firing && !this.previousShot && motion && !view.steady) this.recoil = aim ? 0.007 : 0.011;
      this.previousShot = !!view.firing;
      this.recoil *= Math.exp(-dt * 12);
      this.direction(pYaw, clamp(pPitch + this.pitchAdjust + this.recoil, -1.54, 1.54));
      const target: V = [
        at[0],
        at[1] + (player.slideTicks > 0 || player.state === 'down' ? 0.86 : 1.42),
        at[2],
      ];
      // Height damping handles tiny stair corrections. Horizontal input remains immediate.
      const ky =
        instant || !motion || abs(target[1] - this.pivot[1]) > 1.3
          ? 1
          : 1 - Math.exp(-dt * (55 - 30 * speed));
      this.pivot = [target[0], mix(this.pivot[1], target[1], ky), target[2]];
      const offset = sum(scale(this.right, this.offset), scale(this.up, this.rise));
      const boom = sub(offset, scale(this.forward, this.follow));
      const dir = unit(boom),
        distance = hypot(...boom);
      const collision = castLevel(this.pivot, dir, this.layout, 0.2);
      const limit = max(
        0.135,
        min(distance, (collision?.time ?? Infinity) - 0.05, boundary(this.pivot, dir, b + 0.15)),
      );
      this.cameraDistance = min(limit, mix(this.cameraDistance, limit, k));
      this.eye = sum(this.pivot, scale(dir, this.cameraDistance));
      this.localOpacity = clamp((this.cameraDistance - 0.42) / 0.88);
      this.shadowExtent = view.lowEffects ? 18 : 23;
      this.shadowOrigin = sum(this.pivot, scale(direction(pYaw, 0), min(10, this.shadowExtent * 0.47)));
      if (snap.bossIntro > 0 && boss && !view.fixed && !view.reducedMotion) {
        const focus: V = [boss.x, boss.y + (maps[boss.boss]?.height ?? 3.6) * 0.52, boss.z];
        const action = clamp(snap.bossIntro * 0.09);
        const side = direction(boss.yaw + 0.42, 0.03);
        const start = sum(focus, scale(side, 7.8 + min(2, snap.bossIntro * 0.038)));
        this.eye = lerp(this.eye, start, action);
        const look = unit(lerp(this.forward, unit(sub(focus, start)), action));
        this.direction(atan2(look[0], look[2]), Math.asin(look[1]));
        this.shadowOrigin = focus;
      }
      const talking = view.talkingTo ?? -1;
      if (this.layout.npcs[talking]) this.speaker = talking;
      const speaker = this.layout.npcs[this.speaker];
      if (!speaker) {
        this.dialogueBlend = 0;
        this.dialogueDepth = 0;
        this.speaker = -1;
        return;
      }
      const targetBlend = talking >= 0 ? 1 : 0;
      this.dialogueBlend =
        instant || view.reducedMotion
          ? targetBlend
          : mix(this.dialogueBlend, targetBlend, 1 - Math.exp(-dt * 12.49));
      if (this.dialogueBlend < 0.005) {
        this.dialogueBlend = 0;
        this.dialogueDepth = 0;
        this.speaker = -1;
      } else {
        const k = this.dialogueBlend ** 2 * (3 - 2 * this.dialogueBlend);
        const distance = 1.858 * max(1, 1.516 / aspect),
          fov = 0.629;
        const focus: V = [
          speaker.x,
          speaker.y + eyeHeight(this.speaker) - 0.352 * distance * Math.tan(fov * 0.5),
          speaker.z,
        ];
        const eye = this.eye,
          forward = this.forward,
          glass = this.fov;
        this.orbit(focus, speaker.yaw + PI + 0.169, -0.078, distance, fov, 0.368);
        this.eye = lerp(eye, this.eye, k);
        const angle = atan2(forward[0], forward[2]);
        const turn = speaker.yaw + PI + 0.169 - angle;
        this.direction(angle + k * atan2(sin(turn), cos(turn)), mix(Math.asin(forward[1]), -0.078, k));
        this.fov = mix(glass, fov, k);
        this.shadowOrigin = lerp(this.shadowOrigin, focus, k);
        this.shadowExtent = mix(this.shadowExtent, 3.124, k);
        this.dialogueDepth = mix(13, distance, k);
      }
    }
  }
  project(x: number, y: number, z: number): Projection {
    const p: V = [x - this.eye[0], y - this.eye[1], z - this.eye[2]];
    const depth = dot(this.forward, p);
    const mult = (0.5 * this.height) / (Math.tan(this.fov * 0.5) * max(EPS, depth));
    const ax = this.width * 0.5 + dot(p, this.right) * mult,
      ay = this.height * 0.5 - dot(p, this.up) * mult;
    return {
      x: ax,
      y: ay,
      depth,
      visible: depth > 0.045 && ax >= 0 && ax <= this.width && ay >= 0 && ay <= this.height,
    };
  }
  private facing(x = this.width * 0.5, y = this.height * 0.5): V {
    const d = (2 * Math.tan(this.fov * 0.5)) / this.height;
    return unit(
      sum(
        sum(this.forward, scale(this.right, (x - this.width * 0.5) * d)),
        scale(this.up, (this.height * 0.5 - y) * d),
      ),
    );
  }
  ray(x?: number, y?: number) {
    return { origin: toPoint(this.eye), direction: toPoint(this.facing(x, y)) };
  }
  aim(x?: number, y?: number): AimHit | null {
    const d = this.facing(x, y);
    const hit = castLevel(this.eye, d, this.layout);
    return hit ? { ...toPoint(sum(this.eye, scale(d, hit.time))), surface: hit.surface } : null;
  }
  fireAim() {
    const view = this.view;
    const fallback = { yaw: view?.yaw ?? 0, pitch: view?.pitch ?? 0 };
    if (view?.mode !== 'mission' || view.overhead || view.building) return fallback;
    const me = view.snapshot.players.find((p) => p.id === view.me);
    if (!me) return fallback;
    const origin: V = [me.x, me.y + 1.35, me.z],
      ray = this.forward;
    let t = castLevel(this.eye, ray, this.layout)?.time ?? 80;
    for (const enemy of view.snapshot.enemies) {
      if (enemy.hidden) continue;
      const shape = enemy.boss >= 0 ? maps[enemy.boss] : enemies[enemy.kind];
      const h = shape?.height ?? 1.8,
        r = shape?.radius ?? 0.5;
      // Select depth along the actual crosshair ray, preserving headshots.
      const target: V = [enemy.x, enemy.y + h * 0.5, enemy.z];
      const d = dot(sub(target, this.eye), ray);
      if (d < 0.1 || d > t) continue;
      const p = sum(this.eye, scale(ray, d));
      if (hypot(p[0] - enemy.x, p[2] - enemy.z) < r && p[1] >= enemy.y && p[1] <= enemy.y + h) t = d;
    }
    const v = sub(sum(this.eye, scale(ray, max(t, dot(sub(origin, this.eye), ray) + 0.8))), origin);
    return { yaw: atan2(v[0], v[2]), pitch: clamp(atan2(v[1], hypot(v[0], v[2])), -1.56, 1.56) };
  }
}
