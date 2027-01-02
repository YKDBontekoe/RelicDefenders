import { occupy } from '../../../../packages/content/frontier/solids';
import { terrainSeed, landRay, field } from '../../../../packages/content/frontier/land';
import { ClassId, WeaponId, DefenseId, RegionId } from '../../../../packages/content/ids';
import { indoorSites } from '../../../../packages/content/indoor';
import { castle } from '../../../../packages/content/castle';
import { liftStop, positionLifts } from '../../../../packages/content/lifts';
import { inField } from '../../../../packages/content/footprint';
import type { View, Projection, AimHit } from './api';
import type { CameraFrame } from './pipeline';
import {
  type Point,
  type Solid,
  type Layout,
  layout,
  gradient,
  approachHeight,
} from '../../../../packages/content/layout';
import { classes, enemyShape, maps, weapons } from '../../../../packages/content';
import { defaultAppearance } from '../../../../packages/progression/catalog';
import { bodyScale } from '../actors/costumes';
import { eyeHeight } from '../actors/portraits';
import { Discharge } from '../defenses/discharge';
import { Traversal, travelResetDistance } from '../actors/locomotion';
import { ImpactRoll, steady } from './combat-feedback';
import { HitStop } from './heavyHit';
import { SpeedLens } from './speedLens';
import { Showcase } from './showcase';
import { glide, planSweep, sweepPose, type Sweep } from './arrival';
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

const groundTraps: readonly number[] = [
  DefenseId.SpikeTrench,
  DefenseId.Snare,
  DefenseId.PoisonVent,
  DefenseId.AcidBath,
  DefenseId.VolatileMine,
];
const toPoint = ([x, y, z]: V): Point => ({ x, y, z });
const direction = (yaw: number, pitch: number): V => [
  sin(yaw) * cos(pitch),
  sin(pitch),
  cos(yaw) * cos(pitch),
];
type Hit = { time: number; surface: AimHit['surface'] };
const EPS = 1e-6;
// Horizontal reach in body heights from the reveal angle. These include the
// moving shield, weapon, antlers and wings outside the collision radius.
const revealHalfSpan = [0.734, 0.61, 0.728, 1.057, 0.45, 0.679, 1.79, 0.47, 0.858, 0.665];
/** Clip a ray against the same half-spaces used to draw each solid.
 * Use the signed grade of the top face. Positive pad sweeps the camera. */
export function castSolid(o: V, d: V, s: Solid, pad = 0): Hit | null {
  let near = -Infinity,
    far = Infinity;
  let face: AimHit['surface'] = 'wall';
  const x = o[0] - s.x,
    y = o[1] - s.y,
    z = o[2] - s.z;
  const slope = gradient(s);
  const across = s.grade?.axis === 'x';
  // Extend the top plane through the origin before clipping it to its four
  // side faces. A clamped point sample would be wrong outside the ramp.
  const middle = s.grade ? (s.grade.low + s.grade.high) * 0.5 : s.kind === 'ramp' ? s.h * 0.5 : s.h;
  const top = middle + slope * (across ? x : z);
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
    !plane(top - y + pad, d[1] - d[across ? 0 : 2] * slope, 'ground')
  )
    return null;
  if (s.crest) {
    const c = s.crest;
    const shoulder = (inset: number, distance: number, direction: number) =>
      !inset ||
      plane(
        (s.h - c.rise - y) * inset + distance * c.rise + pad * hypot(inset, c.rise),
        d[1] * inset + direction * c.rise,
        'ground',
      );
    if (
      !shoulder(c.west, s.w * 0.5 + x, -d[0]) ||
      !shoulder(c.east, s.w * 0.5 - x, d[0]) ||
      !shoulder(c.north, s.d * 0.5 - z, d[2]) ||
      !shoulder(c.south, s.d * 0.5 + z, -d[2])
    )
      return null;
  }
  return near >= 0 ? { time: near, surface: face } : null;
}
function castLevel(o: V, d: V, scene: Layout, pad = 0, cutaway = false, reach = Infinity): Hit | null {
  let hit: Hit | null = null;
  if (scene.land) {
    const t = landRay(
      scene.land.seed,
      { x: o[0], y: o[1], z: o[2] },
      { x: d[0], y: d[1], z: d[2] },
      Math.min(field.view, reach),
      pad,
    );
    if (Number.isFinite(t)) hit = { time: t, surface: 'ground' };
  } else if (d[1] < -EPS) {
    const t = (pad - o[1]) / d[1];
    if (t > 0 && inField(scene, o[0] + t * d[0], o[2] + t * d[2], -pad)) hit = { time: t, surface: 'ground' };
  }
  // Water does not stop a shot or change a mount point. Do sweep a
  // camera against it, including when its boom enters from a dry bank.
  if (pad > 0 && d[1] < -EPS) {
    for (const pool of scene.water) {
      const other = castSolid(o, d, { ...pool, kind: 'wall', y: 0, h: pool.y }, pad);
      if (other && (!hit || other.time < hit.time)) hit = other;
    }
  }
  const solids =
    scene.spatial && reach < field.view
      ? scene.spatial.unique(
          { x: o[0] + d[0] * reach * 0.5, z: o[2] + d[2] * reach * 0.5 },
          reach * 0.5 + pad,
        )
      : scene.solids;
  for (const s of solids) {
    // The tactical view removes the vault, balcony and chamber lintels.
    // Aim through those cutaways, but keep the underside pickable from below.
    if (cutaway && s.kind === 'roof' && (s.indoor || scene.facilities.length)) continue;
    const other = castSolid(o, d, s, pad);
    if (other && (!hit || other.time < hit.time)) hit = other;
  }
  return hit;
}
/** Limit the boom to the same outline used by movement. Looking out is
 * unrestricted. Looking in from a cliff must not put the lens inside a
 * mountain, inside wall dressing or behind a second disconnected bank. */
export function cameraReach(o: V, d: V, scene: Layout, clearance: number) {
  const extent = scene.bounds - clearance;
  const tx = abs(d[0]) < EPS ? Infinity : (extent * Math.sign(d[0]) - o[0]) / d[0];
  const tz = abs(d[2]) < EPS ? Infinity : (extent * Math.sign(d[2]) - o[2]) / d[2];
  let reach = min(tx, tz);
  for (const q of scene.cutouts) {
    const x = q.x - o[0],
      z = q.z - o[2];
    const w = q.w * 0.5 + clearance,
      h = q.d * 0.5 + clearance;
    let near = -Infinity,
      far = Infinity;
    if (abs(d[0]) < EPS) {
      if (abs(x) >= w) continue;
    } else {
      const t = x / d[0],
        span = w / abs(d[0]);
      near = t - span;
      far = t + span;
    }
    if (abs(d[2]) < EPS) {
      if (abs(z) >= h) continue;
    } else {
      const t = z / d[2],
        span = h / abs(d[2]);
      near = max(near, t - span);
      far = min(far, t + span);
    }
    if (near >= 0 && near < far) reach = min(reach, near);
  }
  return reach;
}
const campSlots: V[] = [
  [-0.67, 0, 0.2],
  [0.67, 0, 0.2],
  [-1.733, 0, 1.172],
  [1.733, 0, 1.172],
];
const pairSlots: V[] = [
  [-0.778, 0, 0.07],
  [0.778, 0, 0.07],
];
const trioSlots: V[] = [
  [0, 0, 1.128],
  [1.227, 0, -0.062],
  [-1.227, 0, -0.062],
];
// Compact previews reserve width for pets and weapons. On desktop the side
// panels limit how far the camera can move for each formation.
const campFraming = [
  { width: 1, zoom: 0, pan: 0 },
  { width: 0.94, zoom: 0, pan: 0 },
  { width: 1.27, zoom: 0.1, pan: 0.34 },
  { width: 1.6, zoom: 0.075, pan: 0.14 },
  { width: 1.67, zoom: 0.04, pan: 0.05 },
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

type Mission = Extract<View, { mode: 'mission' }>;
type MissionPlayer = Mission['snapshot']['players'][number];
type MissionEnemy = Mission['snapshot']['enemies'][number];

export class Director implements CameraFrame {
  readonly showcase = new Showcase();
  private face?: V;
  /** Keep a slowly moving portrait target independent of blinking and breathing. */
  followFace(p: V, dt: number) {
    this.face = this.face ? lerp(this.face, p, 1 - Math.exp(-dt * 5)) : p;
  }
  campSlots = campSlots;
  solo = false;
  private campChoice = -1;
  private campZoom = 0;
  private campPan = 0;
  private titleTime = 0;
  private landscapePan = 0;
  private landscapeTilt = 0;
  speaker = -1;
  dialogueBlend = 0;
  dialogueDepth = 0;
  entrance?: { id: number; height: number; radius: number; distance: number };
  /** The opening sweep is flying this camera down to the hero. */
  arriving = false;
  private sweep?: { key: string; path?: Sweep };
  private shotId = -1;
  private shotOffset = 0;
  private shotTime = 0;
  width = 1;
  height = 1;
  eye: V = [0, 0, -5];
  forward: V = [0, 0, 1];
  up: V = [0, 1, 0];
  right: V = [1, 0, 0];
  fov = 1;
  private mapHeight = 0;
  // A portrait map may need an eye higher than the normal far plane.
  // Its nearest geometry is well below the eye, so keep the depth range
  // tight enough to distinguish lane markings from the floor underneath.
  get nearPlane() {
    return this.mapHeight ? this.mapHeight * 0.25 : 0.045;
  }
  get farPlane() {
    return max(480, this.mapHeight + 64);
  }
  shadowOrigin: V = [0, 0, 0];
  shadowExtent = 20;
  layout = layout(0);
  layoutKey = '';
  localOpacity = 1;
  private mode = '';
  private overhead = false;
  private view?: View;
  private dialogueBounds?: View['preview'];
  release = new Discharge();
  private readonly hitStop = new HitStop();
  private readonly impactRoll = new ImpactRoll();
  travel = new Traversal();
  private speedLens = new SpeedLens();
  private follow = 3.35;
  private saddle = 0;
  private lens = 0;
  private offset = 0.86;
  private rise = 0.22;
  private pivot: V = [0, 1.4, 0];
  private cameraDistance = 4;
  private pitchAdjust = 0;
  /** Does a floating object actually cross the line from this shoulder
   * camera to the player? Leave objectives ahead of the hero visible. */
  obscuresHero(center: V, radius: number) {
    if (this.view?.mode !== 'mission' || this.view.overhead || this.entrance || this.arriving) return false;
    const reach = sub(this.pivot, this.eye);
    const to = sub(center, this.eye);
    const t = dot(to, reach) / max(0.001, dot(reach, reach));
    if (t <= 0 || t >= 1) return false;
    const gap = sub(to, scale(reach, t));
    return dot(gap, gap) < radius * radius;
  }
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
  /** Fit the same pose into a compact menu's open area. Tilt the lens instead
   * of sliding the camera below the ground to put a hero above a bottom sheet. */
  private frameMenu(
    focus: V,
    yaw: number,
    pitch: number,
    distance: number,
    fov: number,
    center: number,
    widthRatio: number,
    box = this.view?.preview,
  ) {
    if (!box || box.width < 1 || box.height < 1) {
      this.orbit(focus, yaw, pitch, distance, fov, center);
      return;
    }
    const fit = this.height / Math.min(box.height, box.width / widthRatio);
    const half = Math.min(0.65, Math.tan(fov / 2) * Math.sqrt(fit));
    const x = ((2 * box.x + box.width - this.width) / this.height) * half;
    const y = ((this.height - 2 * box.y - box.height) / this.height) * half;
    const radius = Math.sqrt(1 + x * x + y * y);
    const depth = (distance * Math.tan(fov / 2) * fit) / half;
    const tilt = clamp(
      Math.asin(clamp((sin(pitch) * radius) / Math.sqrt(1 + y * y), -1, 1)) - Math.atan(y),
      -1.52,
      1.52,
    );
    this.direction(yaw - atan2(x, cos(tilt) - y * sin(tilt)), tilt);
    const ray = sum(this.forward, sum(scale(this.right, x), scale(this.up, y)));
    this.eye = sub(focus, scale(ray, depth));
    this.fov = 2 * Math.atan(half);
  }
  /** Normalize the scouting table without changing any mission coordinates. */
  get tableScale() {
    return 6.2 / this.layout.bounds;
  }
  worldPins() {
    if (this.view?.mode === 'world' && this.view.scout !== undefined) {
      const k = this.tableScale;
      const pins = this.layout.lanes.map(([p]) => this.project(p.x * k, (p.y + 5.25) * k, p.z * k));
      const report = this.view.scout.report;
      if (report) {
        for (const t of report.towers) pins.push(this.project(t.x * k, (t.y + 1.65) * k, t.z * k));
        if (report.hearts)
          for (const p of this.layout.objectives) pins.push(this.project(p.x * k, p.y * k + 0.53, p.z * k));
      }
      return pins;
    }
    return atlas.map(([x, y, z]) => this.project(x, y + 0.31, z));
  }
  /** Convert the miniature back to mission metres before casting. This keeps
   * inspection on the correct stair, bridge or landing at oblique angles. */
  reportSpot(target: number | { x: number; y: number }) {
    const heat = this.view?.mode === 'world' ? this.view.scout?.report?.heat : undefined;
    if (!heat) return;
    const k = this.tableScale,
      step = this.layout.bounds / 8;
    let cell: number;
    if (typeof target === 'number') cell = target;
    else {
      const origin = scale(this.eye, 1 / k);
      const direction = this.facing(target.x, target.y);
      if (direction[1] >= -EPS) return;
      // The report cuts away the perimeter, ceiling and overhead scenery.
      // Test walkable approaches only, matching the route heights below.
      let reach = -origin[1] / direction[1];
      for (const solid of this.layout.solids) {
        if (!solid.approach) continue;
        // A sample can land exactly on the seam between a ramp and its shelf.
        const hit = castSolid(origin, direction, solid, EPS);
        if (hit?.surface === 'ground') reach = min(reach, hit.time);
      }
      const [x, , z] = sum(origin, scale(direction, reach));
      const col = Math.floor(x / step + 8),
        row = Math.floor(z / step + 8);
      if (col < 0 || col >= 16 || row < 0 || row >= 16) return;
      cell = row * 16 + col;
    }
    if (!heat[cell]) return;
    const x = ((cell % 16) - 7.5) * step,
      z = (Math.floor(cell / 16) - 7.5) * step;
    const p = this.project(x * k, approachHeight(this.layout, x, z) * k, z * k);
    return { cell, x: p.x, y: p.y };
  }
  /** Fit the rotating field into a pane anywhere on the results screen.
   * A long lens keeps near and far gates close to the same scale. */
  private frameReport(box: NonNullable<View['preview']>, yaw: number, pitch: number, zoom: number) {
    this.direction(yaw, clamp(-1.04 + pitch, -1.42, -0.52));
    // Keep a constant scale while rotating so a change of heading never zooms.
    const pixels = min(box.width / 14, box.height / 13) * zoom;
    const depth = 110;
    this.mapHeight = depth;
    this.fov = 2 * Math.atan(this.height / (2 * depth * pixels));
    const x = (this.width / 2 - box.x - box.width / 2) / pixels;
    const y = (box.y + box.height / 2 - this.height / 2) / pixels;
    this.eye = sum(
      sub([0, 0.46, 0], scale(this.forward, depth)),
      sum(scale(this.right, x), scale(this.up, y)),
    );
  }
  private frameWorld(view: Extract<View, { mode: 'world' }>, aspect: number, yaw: number, center: number) {
    if (view.scout !== undefined) {
      const report = view.scout.report;
      const seed = report?.seed ?? 0;
      const mapKey = [view.selected, view.scout.activity ?? 0, seed, view.scout.state].join('/');
      if (mapKey !== this.layoutKey) {
        this.layoutKey = mapKey;
        this.layout = layout(view.selected, seed, view.scout.state, view.scout.activity);
      }
      if (view.selected === RegionId.CrownOfChains)
        positionLifts(this.layout, report?.liftStep ?? liftStop(view.scout.state));
      this.shadowExtent = 10;
      if (report && view.preview) return this.frameReport(view.preview, yaw, view.pitch ?? 0, report.zoom);
      const turn = yaw - 0.215;
      const span = abs(cos(turn)) + abs(sin(turn));
      const distance = (20.7 + 7.9 * span) * (view.preview ? 1 : max(1, 1.9 / aspect));
      this.frameMenu(
        [0, 0.065, 0],
        turn,
        clamp(-0.962 + (view.pitch ?? 0), -1.42, -0.52),
        distance,
        0.61,
        center,
        1.05,
      );
    } else {
      const fov = 0.61;
      const distance = view.preview ? 23.8 : 24 * max(1.0, 2.1 / aspect) + 3;
      this.frameMenu(
        [0, 0.52, 0],
        yaw,
        clamp(-1.0 + (view.pitch ?? 0), -1.34, -0.67),
        distance,
        fov,
        center,
        1.15,
      );
      this.shadowExtent = 11;
    }
  }

  private frameTitle(view: Extract<View, { mode: 'title' }>, aspect: number, dt: number) {
    if (!view.reducedMotion) this.titleTime += dt;
    const shift = view.reducedMotion ? 0 : 0.011 * sin(this.titleTime * 0.274);
    const roll = view.reducedMotion ? 0 : 0.037 * cos(this.titleTime * 0.338);
    this.solo = false;
    const pan = clamp((1.6 - aspect) * 0.184, -0.237, 0.132);
    this.frameMenu(
      [0, 1.161, -0.08],
      -0.279 + pan + shift + this.landscapePan,
      -0.107 + shift * 0.517 + this.landscapeTilt,
      (view.preview ? 5.19 : max(5.362, 7.621 / aspect)) + roll + 0.165 * this.showcase.entrance,
      0.656,
      view.center ?? 0.731,
      1.09,
    );
    this.shadowOrigin = [0, 1.01, 0];
    this.shadowExtent = 6.9;
  }

  private frameCamp(
    view: Extract<View, { mode: 'camp' }>,
    aspect: number,
    yaw: number,
    center: number,
    dt: number,
    instant: boolean,
  ) {
    const count = view.heroes.filter(Boolean).length;
    const single = count === 1 ? view.heroes.findIndex(Boolean) : -1;
    this.solo = single >= 0;
    // Stagger the back row so the wings can frame the party without
    // intercepting the outer heroes' projected click targets.
    this.campSlots = this.solo
      ? campSlots.map((p, i): V => (i === single ? [-0.274, 0, 0.069] : p))
      : view.heroes.slice(0, count).every(Boolean) && count === 2
        ? pairSlots
        : view.heroes.slice(0, count).every(Boolean) && count === 3
          ? trioSlots
          : campSlots;
    // Enter camp on the group shot. Only a change of selection moves the
    // camera, and a second choice continues from the current framing.
    const slot = view.selected ?? -1;
    const target = count > 1 && view.heroes[slot] && this.campSlots[slot];
    if (instant || !target) {
      this.campZoom = this.campPan = 0;
    } else if (slot !== this.campChoice || this.campZoom > 0) {
      const k = view.reducedMotion ? 1 : 1 - Math.exp(-dt * 9);
      // Ease back slightly as the old spotlight fades, then follow the new one in.
      this.campZoom = mix(this.campZoom, this.showcase.weight(slot), k);
      this.campPan = mix(this.campPan, target[0], k);
    }
    this.campChoice = slot;
    const framing = campFraming[count > 1 ? this.campSlots.length : count];
    const zoom = this.campZoom * (view.preview ? 0.06 : framing.zoom);
    const pan = this.campPan * (view.preview ? 0.12 : framing.pan);
    const distance = view.preview
      ? 4.16
      : this.solo
        ? max(6.14, 10.87 / aspect)
        : max(7.25, (count === 4 ? 13 : 12.6) / aspect);
    this.frameMenu(
      [view.preview && this.solo ? -0.23 : pan, this.solo ? 1.083 : 0.984 + (view.preview ? zoom : 0), -0.05],
      0.032 * sin(yaw) + this.landscapePan,
      -0.105 + this.landscapeTilt,
      distance * (1 - zoom),
      0.69,
      center,
      framing.width,
    );
    this.shadowExtent = 9;
  }

  private panLandscape(view: View, dt: number) {
    const realm = view.mode === 'title' || view.mode === 'camp' ? view.realm : undefined;
    if (!realm || view.reducedMotion) {
      this.landscapePan = this.landscapeTilt = 0;
      return;
    }
    const blend = 1 - Math.exp(-dt * 12);
    this.landscapePan = mix(this.landscapePan, 0.017 * realm.x + 0.052 * sin(PI * realm.slide), blend);
    this.landscapeTilt = mix(this.landscapeTilt, -0.009 * realm.y, blend);
  }
  update(view: View, w: number, h: number, dt: number) {
    this.view = view;
    this.mapHeight = 0;
    this.width = max(w, 1);
    this.height = max(h, 1);
    const aspect = this.width / this.height;
    const { mode } = view;
    this.showcase.update(view, dt);
    this.panLandscape(view, dt);
    if (mode !== 'hero') this.face = undefined;
    if (mode !== 'mission') {
      this.dialogueBlend = 0;
      this.dialogueDepth = 0;
      this.speaker = -1;
    }
    const key =
      mode === 'mission'
        ? [mode, view.snapshot.config.runId, view.snapshot.map, view.me, view.watching?.key].join('/')
        : mode;
    // A cut to the map resets the camera springs, but the same hero's
    // attack is still playing when we return to the shoulder.
    const overhead = mode === 'mission' && !!view.overhead;
    const switched = key !== this.mode;
    const instant = switched || overhead !== this.overhead;
    this.overhead = overhead;
    this.mode = key;
    this.entrance = undefined;
    this.arriving = false;
    if (instant || view.mode !== 'mission' || !view.snapshot.bossIntro) this.shotId = -1;
    this.localOpacity = 1;
    this.shadowOrigin = [0, 0, 0];
    const yaw = view.yaw ?? 0;
    const center = clamp(view.center ?? (mode === 'world' ? 0.415 : 0.5), 0.05, 0.95);
    if (view.mode === 'world') {
      this.frameWorld(view, aspect, yaw, center);
    } else if (view.mode === 'title') {
      this.frameTitle(view, aspect, dt);
    } else if (view.mode === 'camp') {
      this.frameCamp(view, aspect, yaw, center, dt, instant);
    } else if (view.mode === 'inspect' || view.mode === 'hero') {
      this.framePreview(view, w, aspect, center);
    } else {
      this.frameMission(view, dt, aspect, switched, instant, overhead);
    }
  }
  private framePreview(
    view: Extract<View, { mode: 'hero' | 'inspect' }>,
    w: number,
    aspect: number,
    center: number,
  ) {
    if (view.mode === 'inspect' && view.kind === 'defense' && view.preview) {
      return this.frameDefense(view, w, center, view.preview);
    }
    const close = this.showcase.portrait;
    const staff =
      view.mode === 'hero' && (view.hero.weapon ?? classes[view.hero.classId]?.weapons[0]) === WeaponId.Staff;
    const centerY = staff ? 1.132 : 1.07;
    if (view.mode === 'hero' && close > 0) {
      return this.framePortrait(view, close, centerY, center, aspect);
    }
    const isCharacter = view.mode === 'hero' || view.kind === 'hero' || view.kind === 'armor';
    const item = view.mode === 'inspect' && (view.kind === 'weapon' || view.kind === 'equipment');
    const fov = 0.63;
    this.frameMenu(
      [0, isCharacter ? centerY : item ? 1.18 : 1.04, 0],
      0,
      clamp((view.pitch ?? 0) + (isCharacter ? -0.076 : -0.208), -1.2, 0.56),
      (isCharacter ? 4.7 : item ? 4.12 : 5.25) * (view.preview ? 0.94 : max(1, 1.52 / aspect)),
      fov,
      center,
      isCharacter ? 0.85 : 1.0,
    );
    this.shadowExtent = 6;
  }
  private frameDefense(
    view: Extract<View, { mode: 'inspect' }>,
    w: number,
    center: number,
    preview: NonNullable<View['preview']>,
  ) {
    // Keep the entire firing envelope above the selectors. Look down at
    // ground traps so all rows can be seen as they rise or close.
    const trap = groundTraps.includes(view.id);
    const arbalest = view.id === DefenseId.Ballista;
    const tall = view.id === DefenseId.RallyStandard || view.id === DefenseId.LightningSpire;
    // An extended bolt can point sideways on a phone with an offset lens.
    const sideView = abs(preview.x + preview.width / 2 - w / 2) > w * 0.12;
    const span = arbalest ? (sideView ? 1.82 : 1.46) : trap ? 0.98 : 0.93;
    this.frameMenu(
      [0, trap ? 0.625 : arbalest ? 0.89 : tall ? 1.178 : 1.084, 0],
      0,
      clamp((view.pitch ?? 0) + (trap ? -0.547 : -0.212), -1.2, 0.56),
      trap ? 4.38 : 4.985,
      0.63,
      center,
      span,
    );
    this.shadowExtent = 6;
  }
  private framePortrait(
    view: Extract<View, { mode: 'hero' }>,
    close: number,
    centerY: number,
    center: number,
    aspect: number,
  ) {
    const { classId, appearance } = view.hero;
    const spec = { ...defaultAppearance(classId), ...appearance };
    const { height, head } = bodyScale(spec, classId);
    const [x, y, z] = this.face ?? [0, height * (classId === ClassId.Reaper ? 1.598 : 1.64), -0.021];
    const focus: V = lerp([0, centerY, 0], [x * 0.83, y - 0.079 * head, z], close);
    // Equal ratios of magnification per step keep the last third of a
    // close-up from accelerating abruptly towards the face.
    const near = 1.565 * (0.71 + 0.29 * head);
    const distance = 4.7 * (near / 4.7) ** close;
    this.frameMenu(
      focus,
      0,
      clamp(
        (view.pitch ?? 0) + mix(-0.076, -0.027, close),
        mix(-1.2, -0.921, close),
        mix(0.56, 0.493, close),
      ),
      distance * (view.preview ? 0.94 : max(1, 1.52 / aspect)),
      mix(0.63, 0.578, close),
      center,
      0.85,
    );
    this.shadowOrigin = lerp([0, 0, 0], focus, close);
    this.shadowExtent = mix(6, 2.264, close);
  }
  private updateMissionLayout(snap: Mission['snapshot']) {
    const seed = snap.frontier ? terrainSeed(snap.frontier.land) : snap.config.seed;
    const layoutKey = [
      snap.map,
      snap.config.mode,
      seed,
      snap.map === RegionId.CrownOfChains ? 0 : snap.state,
    ].join('/');
    if (this.layoutKey !== layoutKey) {
      this.layoutKey = layoutKey;
      this.layout = layout(snap.map, seed, snap.state, snap.config.mode);
    }
    if (snap.frontier) occupy(this.layout, snap.frontier.holdings, snap.frontier.sites);
    if (snap.map === RegionId.CrownOfChains)
      positionLifts(this.layout, snap.liftStep ?? liftStop(snap.state));
  }
  private frameMission(
    view: Mission,
    dt: number,
    aspect: number,
    switched: boolean,
    instant: boolean,
    overhead: boolean,
  ) {
    const snap = view.snapshot;
    this.updateMissionLayout(snap);
    const player = snap.players.find((p) => p.id === view.me) ?? snap.players[0];
    if (switched) this.release = new Discharge();
    const swing = this.hitStop.sample(snap, view.me, dt, !!view.reducedMotion || overhead);
    if (player) this.release.sample(player, snap, swing, view);

    const at = player ? point(player) : point(this.layout.spawn);
    const pYaw = view.yaw ?? player?.yaw ?? 0;
    const pPitch = view.pitch ?? player?.pitch ?? -0.15;
    if (
      switched ||
      (!instant && !overhead && hypot(at[0] - this.pivot[0], at[2] - this.pivot[2]) > travelResetDistance)
    ) {
      this.travel = new Traversal();
      this.speedLens = new SpeedLens();
    }
    if (player) this.travel.sample(player, pYaw, dt, !!view.reducedMotion, snap.tick);
    if (view.overhead || !player) {
      return this.frameMap(view, aspect);
    }
    if (view.watching && player.state === 'dead') return this.watch(view.watching, pYaw, pPitch);
    this.followPlayer(view, player, dt, aspect, instant, at, pYaw, pPitch);
    if (view.arrival !== undefined) this.arrive(view, at, view.arrival);
  }
  private watch(subject: NonNullable<Mission['watching']>, yaw: number, pitch: number) {
    this.pivot = point(subject);
    this.direction(yaw, clamp(pitch - 0.233, -1.28, 0.68));
    this.fov = 1.09;
    const back = scale(this.forward, -1);
    const reach = castLevel(this.pivot, back, this.layout, 0.2)?.time ?? Infinity;
    this.cameraDistance = max(
      0.21,
      min(subject.distance, reach - 0.06, cameraReach(this.pivot, back, this.layout, -0.15)),
    );
    this.eye = sum(this.pivot, scale(back, this.cameraDistance));
    this.shadowOrigin = this.pivot;
    this.shadowExtent = 24;
  }
  private frameMap(view: Mission, aspect: number) {
    const snap = view.snapshot;
    const centerZ = snap.map === RegionId.Headquarters ? (castle.north - castle.court) / 2 : 0;
    const b = this.layout.bounds - centerZ;
    this.dialogueBlend = 0;
    this.dialogueDepth = 0;
    this.speaker = -1;
    const frame = view.mapFrame;
    if (frame) {
      // Keep the high gate and both flanks accessible outside the map
      // controls. Projection, placement and drawing share this camera.
      const depth = b * 3.1 * this.height;
      let distance = depth / max(1, min(frame.height, frame.width / 1.08));
      if (frame.labelPadding != null) {
        // The desktop docks span the full height. Keep the usual zoom
        // until a playable edge or raised gate would meet a side panel.
        const halfWidth =
          snap.map === RegionId.Headquarters
            ? castle.court
            : this.layout.indoor
              ? indoorSites[snap.map].halfWidth
              : b;
        const usable = max(1, frame.width - 2 * frame.labelPadding);
        const alongX = this.height / (Math.tan(0.405) * usable);
        distance = max(depth / frame.height, halfWidth * alongX);
        for (const [gate] of this.layout.lanes) {
          distance = max(distance, Math.abs(gate.x) * alongX + gate.y + 0.5);
        }
      }
      const center = (frame.x + frame.width / 2) / this.width;
      const z = ((2 * frame.y + frame.height - this.height) / this.height) * Math.tan(0.405) * distance;
      this.orbit([0, 0, z + centerZ], 0, -PI * 0.5 + 0.0001, distance, 0.81, center);
    } else this.orbit([0, 0, centerZ], 0, -PI * 0.5 + 0.0001, b * 3.1 * max(1, 1.08 / aspect), 0.81, 0.5);
    this.mapHeight = this.eye[1];
    this.shadowExtent = b * 1.35;
  }
  private followPlayer(
    view: Mission,
    player: MissionPlayer,
    dt: number,
    aspect: number,
    instant: boolean,
    at: V,
    pYaw: number,
    pPitch: number,
  ) {
    const snap = view.snapshot;
    const hero = player.deck[player.active];
    const boss = snap.enemies.find((e) => e.boss >= 0);
    const melee = !!weapons[hero?.weapons[hero.weapon]]?.melee;
    const build = !!view.building,
      aim = !!view.aiming && !melee && !build;
    const motion = !view.fixed && !view.reducedMotion;

    const visiting = this.approachWeight(view, at, pYaw, motion, build);
    const dist =
      this.followDistance(view, build, aim, melee, boss) + (player.riding != null && !view.fixed ? 0.88 : 0);
    const lock =
      view.focusEnemy != null && !build
        ? snap.enemies.find((e) => e.id === view.focusEnemy && !e.hidden && e.hp > 0)
        : undefined;
    const focus = lock && enemyShape(lock);
    const height = focus?.height ?? 1.8;
    const gap = lock ? hypot(lock.x - at[0], lock.z - at[2]) : Infinity;
    const proximity = clamp((5.6 - gap) / 4.4);

    const speed = clamp(view.smoothing ?? 0.36);
    const k = instant || !speed || view.reducedMotion ? 1 : 1 - Math.exp(-dt * (32 - 24 * speed));
    this.adjustLens(
      view,
      player,
      build,
      aim,
      melee,
      motion,
      aspect,
      visiting,
      dist,
      proximity,
      height,
      gap,
      lock,
      k,
    );
    this.positionShoulder(
      view,
      player,
      at,
      pYaw,
      pPitch,
      motion,
      build,
      aim,
      instant,
      speed,
      dt,
      k,
      proximity,
      lock,
      height,
    );
    this.localOpacity = this.foreground(at, 0.546, 1.89, 'self');
    this.shadowExtent = view.lowEffects ? 18 : 23;
    this.shadowOrigin = sum(this.pivot, scale(direction(pYaw, 0), min(10, this.shadowExtent * 0.47)));
    if (snap.bossIntro > 0 && boss && motion && !build && player.state === 'alive') {
      this.frameBoss(boss, snap, dt, aspect);
    }
    this.frameDialogue(view, dt, instant, aspect);
    const roll = this.impactRoll.sample(view, player, this.right, dt) + this.speedLens.lean;
    if (roll) this.impactRoll.bank(roll, this.right, this.up);
  }
  /** Start high over the battlefield and glide down to the live shoulder camera. */
  private arrive(view: Mission, at: V, progress: number) {
    const end = {
      pivot: this.pivot,
      eye: this.eye,
      yaw: atan2(this.forward[0], this.forward[2]),
      pitch: Math.asin(this.forward[1]),
      fov: this.fov,
    };
    const key = this.mode + '/' + this.layoutKey;
    if (this.sweep?.key !== key)
      this.sweep = {
        key,
        path: planSweep(end, this.layout.bounds * (this.layout.indoor ? 0.72 : 0.66), {
          open: (from, to) => this.passes(from, to, 0.45),
          sees: (from, to) => this.lineOfSight(toPoint(from), toPoint(to)),
        }),
      };
    const { path } = this.sweep;
    if (!path) return;
    const share = glide(progress);
    const { eye, yaw, pitch, fov, focus } = sweepPose(path, end, share);
    this.arriving = true;
    this.eye = eye;
    this.direction(yaw, pitch);
    this.fov = fov;
    this.shadowOrigin = lerp(focus, this.shadowOrigin, share);
    this.shadowExtent = mix(view.lowEffects ? 26 : 38, this.shadowExtent, share);
    this.localOpacity = this.foreground(at, 0.546, 1.89, 'self');
  }
  /** Whether a lens of this radius can travel between two points on the field. */
  private passes(from: V, to: V, radius: number) {
    const way = sub(to, from),
      length = hypot(...way);
    if (length < EPS) return true;
    const dir = scale(way, 1 / length);
    // A lens that already touches a wall is inside its padded shape. Test the bare wall as well.
    return (
      [radius, 0].every((pad) => (castLevel(from, dir, this.layout, pad)?.time ?? Infinity) > length) &&
      cameraReach(from, dir, this.layout, 0.8) > length
    );
  }
  private approachWeight(view: Mission, at: V, pYaw: number, motion: boolean, build: boolean) {
    const snap = view.snapshot;
    // Move in beside the visitor on approach. A camera directly behind
    // the hero would conceal both the artisan's hands and the workbench.
    // Keep yaw, pitch and every shot/aim mode under the player's control.
    let visiting = 0;
    if (
      snap.map === RegionId.Headquarters &&
      motion &&
      !build &&
      !view.aiming &&
      !view.steady &&
      view.focusEnemy == null
    ) {
      for (const npc of this.layout.npcs) {
        const dx = npc.x - at[0],
          dz = npc.z - at[2],
          d = hypot(dx, dz);
        if (d > 4.7 || d < 0.24 || abs(npc.y - at[1]) > 1.3) continue;
        const facing = (sin(pYaw) * dx + cos(pYaw) * dz) / d;
        const focus = clamp((4.7 - d) * 0.512) * clamp((facing - 0.711) * 3.759);
        visiting = max(visiting, focus * focus * (3 - 2 * focus));
      }
    }

    return visiting;
  }
  private followDistance(
    view: Mission,
    build: boolean,
    aim: boolean,
    melee: boolean,
    boss: MissionEnemy | undefined,
  ) {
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

    return dist;
  }
  private adjustLens(
    view: Mission,
    player: MissionPlayer,
    build: boolean,
    aim: boolean,
    melee: boolean,
    motion: boolean,
    aspect: number,
    visiting: number,
    dist: number,
    proximity: number,
    height: number,
    gap: number,
    lock: MissionEnemy | undefined,
    k: number,
  ) {
    // When a boss closes the last metre, player-to-target pitch can go
    // vertical. Orbit from above the shoulder and aim separately from
    // the resulting eye. Diving the boom along the aim ray would put the
    // camera at ground level between the combatants' legs.
    const lift = proximity * clamp(height * 0.334, 0.41, 1.52);
    const rise = (view.fixed ? 0.2 : build ? 0.79 : aim ? 0.174 : melee ? 0.43 : 0.22) + lift;
    const shoulder =
      (view.shoulder ?? 1) *
      ((view.fixed ? 0.88 : build ? 0.56 : aim ? 0.787 : melee ? 0.12 : 0.87) + proximity * 0.481);
    const fov = (clamp(view.fov ?? 64, 60, 120) * PI) / 180;
    // Ease in between a jog and a sprint instead of switching at one speed.
    const run = clamp((hypot(player.vx, player.vz) - 6.8) / 2);
    const lens = fov * (!motion ? 1 : aim ? 0.81 : 1 + 0.045 * run);
    const visitDistance = min(dist, 3.456);
    const visitOffset = min(1.919, 0.665 * visitDistance * Math.tan(lens / 2) * aspect);
    // When zoomed, retain a usable view of an approaching locked boss.
    // Collision still caps the boom if there is less room behind the hero.
    const framing =
      lock && lock.boss >= 0 && !view.fixed
        ? clamp((height * 0.671) / Math.tan(lens * 0.5) - gap, 0, 6.418)
        : 0;
    this.follow = mix(this.follow, mix(max(dist, framing), visitDistance, visiting), k);
    this.rise = mix(this.rise, rise, k);
    // Portrait screens narrow the horizontal field of view. Leave room
    // for the hero on either shoulder without changing the aiming ray.
    const shoulderLimit = dist * Math.tan(lens / 2) * aspect * (aim ? 0.55 : 0.36);
    const framed = aspect < 1 ? clamp(shoulder, -shoulderLimit, shoulderLimit) : shoulder;
    this.offset = mix(this.offset, mix(framed, (view.shoulder ?? 1) * visitOffset, visiting), k);
    this.pitchAdjust = mix(this.pitchAdjust, build && !view.fixed ? -0.24 : 0, k);
    this.lens = mix(this.lens, lens, k);
  }
  private positionShoulder(
    view: Mission,
    player: MissionPlayer,
    at: V,
    pYaw: number,
    pPitch: number,
    motion: boolean,
    build: boolean,
    aim: boolean,
    instant: boolean,
    speed: number,
    dt: number,
    k: number,
    proximity: number,
    lock: MissionEnemy | undefined,
    height: number,
  ) {
    const kick =
      motion && !view.steady && !build ? this.release.cameraKick * clamp(view.cameraShake ?? 1) : 0;
    const rush = this.feelSpeed(view, player, pYaw, aim || !!lock, motion, instant ? 0 : dt);
    this.fov = this.lens * (1 + rush.zoom) + kick * (aim ? 0.0039 : 0.0092);
    const posePitch = lock ? clamp(pPitch, -0.74, 0.083) * (1 - proximity * 0.863) : pPitch;
    this.direction(pYaw, clamp(posePitch + this.pitchAdjust, -1.54, 1.54));
    // Follow the same crouch as the local rig. A binary height switch
    // pulls the head across the reticle before the knees even bend.
    const crouch = player.state === 'down' ? 1 : this.travel.slide;
    this.saddle = mix(
      this.saddle,
      player.riding != null ? 0.722 : 0,
      instant || !motion ? 1 : 1 - Math.exp(-dt * 9.5),
    );
    const target: V = [at[0], at[1] + mix(1.42, 0.86, crouch) + this.saddle, at[2]];
    // Height damping handles tiny stair corrections. Horizontal input remains immediate.
    const ky =
      instant || !motion || abs(target[1] - this.pivot[1]) > 1.3 ? 1 : 1 - Math.exp(-dt * (55 - 30 * speed));
    this.pivot = [target[0], mix(this.pivot[1], target[1], ky), target[2]];
    const offset = sum(scale(this.right, this.offset), scale(this.up, this.rise));
    const boom = sub(offset, scale(this.forward, this.follow));
    const dir = unit(boom),
      distance = hypot(...boom);
    const collision = castLevel(this.pivot, dir, this.layout, 0.2);
    const limit = max(
      0.135,
      min(distance, (collision?.time ?? Infinity) - 0.05, cameraReach(this.pivot, dir, this.layout, -0.15)),
    );
    this.cameraDistance = min(limit, mix(this.cameraDistance, limit, k));
    this.eye = sum(this.pivot, scale(dir, this.cameraDistance));
    // Recoil moves the lens along its sightline. Never rotate the aim ray
    // or perturb shoulder smoothing, even while firing into a small target.
    if (kick > 0) {
      const back = scale(this.forward, -1);
      const clearance = min(
        (castLevel(this.eye, back, this.layout, 0.2)?.time ?? Infinity) - 0.05,
        cameraReach(this.eye, back, this.layout, -0.15),
      );
      this.eye = sum(this.eye, scale(back, clamp(clearance, 0, kick * (aim ? 0.031 : 0.072))));
    }
    this.sink(rush.dip);
    if (lock) {
      const delta = sub([lock.x, lock.y + height * 0.55, lock.z], this.eye);
      this.direction(atan2(delta[0], delta[2]), atan2(delta[1], hypot(delta[0], delta[2])));
    }
  }
  private feelSpeed(
    view: Mission,
    player: MissionPlayer,
    yaw: number,
    precise: boolean,
    motion: boolean,
    dt: number,
  ) {
    // Aiming and locking on need a calm frame for a precise shot.
    const calm = precise || steady(view, player);
    const gain = motion && !view.steady ? clamp(view.cameraShake ?? 1) : 0;
    this.speedLens.sample(player, this.travel, direction(yaw + PI / 2, 0), gain, calm, dt);
    return this.speedLens;
  }
  /** Sink with the knees on a landing. Move the whole view, never the aim angle. */
  private sink(amount: number) {
    if (amount <= 0) return;
    const down: V = [0, -1, 0];
    const room = min(
      (castLevel(this.eye, down, this.layout, 0.2)?.time ?? Infinity) - 0.05,
      cameraReach(this.eye, down, this.layout, -0.15),
    );
    this.eye = sum(this.eye, scale(down, clamp(room, 0, amount)));
  }
  private frameBoss(boss: MissionEnemy, snap: Mission['snapshot'], dt: number, aspect: number) {
    const { height, radius } = maps[boss.boss];
    const focus: V = [boss.x, boss.y + height * 0.417, boss.z];
    // Pick a clear side of the lane once. Holding that choice prevents
    // a cut whenever an enemy advances through the shot.
    if (this.shotId !== boss.id) {
      this.shotId = boss.id;
      this.shotTime = 0;
      let best = -1;
      for (const offset of [0.431, 0.316, -0.316, -0.51, 0.766, -0.766, 0]) {
        const dir = direction(boss.yaw + offset, -0.049);
        const score = min(
          height * 2.52,
          castLevel(focus, dir, this.layout, 0.66)?.time ?? Infinity,
          cameraReach(focus, dir, this.layout, 0.8),
        );
        if (score > best) {
          this.shotOffset = offset;
          best = score;
        }
        if (best >= height * 2.52) break;
      }
    }
    this.shotTime = max(this.shotTime + dt, (90 - snap.bossIntro) / 30);
    const movement = clamp(this.shotTime / 2.67);
    const yaw = boss.yaw + this.shotOffset * (1.112 - movement * 0.303);
    const tilt = -0.016 + movement * 0.075;
    const side = direction(yaw, -tilt);
    const boom = height * (2.417 - movement * 0.29);
    const distance = max(
      height,
      min(
        boom,
        (castLevel(focus, side, this.layout, 0.337)?.time ?? Infinity) - 0.05,
        cameraReach(focus, side, this.layout, 0.37),
      ),
    );
    // The hero boom still follows input behind the cut. Keep the final
    // close-up until the title disappears, then expose that live camera.
    // Interpolating between these two positions can cross a wall or gate.
    this.eye = sum(focus, scale(side, distance));
    this.direction(yaw + PI, tilt);
    const halfFrame = max(0.945 + (1 - movement) * 0.064, (revealHalfSpan[boss.boss] ?? 0.9) / aspect);
    this.fov = 2 * Math.atan((height * halfFrame) / distance);
    this.shadowOrigin = focus;
    this.shadowExtent = height * 1.94;
    this.entrance = { id: boss.id, distance, radius, height };
  }
  private frameDialogue(view: Mission, dt: number, instant: boolean, aspect: number) {
    const talking = view.talkingTo ?? -1;
    if (this.layout.npcs[talking]) {
      this.speaker = talking;
      this.dialogueBounds = view.preview;
    }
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
      const distance = 1.858 * (this.dialogueBounds ? 1 : max(1, 1.516 / aspect)),
        fov = 0.629;
      const focus: V = [
        speaker.x,
        speaker.y + eyeHeight(this.speaker) - 0.352 * distance * Math.tan(fov * 0.5),
        speaker.z,
      ];
      const eye = this.eye,
        forward = this.forward,
        glass = this.fov;
      this.frameMenu(
        focus,
        speaker.yaw + PI + 0.169,
        -0.078,
        distance,
        fov,
        0.368,
        0.86,
        this.dialogueBounds,
      );
      const depth = dot(this.forward, sub(focus, this.eye));
      this.eye = lerp(eye, this.eye, k);
      const angle = atan2(forward[0], forward[2]);
      const turn = atan2(this.forward[0], this.forward[2]) - angle;
      this.direction(
        angle + k * atan2(sin(turn), cos(turn)),
        mix(Math.asin(forward[1]), Math.asin(this.forward[1]), k),
      );
      this.fov = mix(glass, this.fov, k);
      this.shadowOrigin = lerp(this.shadowOrigin, focus, k);
      this.shadowExtent = mix(this.shadowExtent, 3.124, k);
      this.dialogueDepth = mix(13, depth, k);
    }
  }
  /** Near-lens cutaway for actors and emplacements only. The corridor
   * ends at the local hero, so opponents ahead retain full visibility.
   * Distances are to the vertical body rather than its feet. */
  foreground(p: V, radius: number, height: number, role: 'self' | 'peer' | 'tower' | 'foe' | 'target') {
    const view = this.view;
    if (view?.mode !== 'mission' || view.overhead || this.entrance || this.dialogueBlend > 0.1) return 1;
    const d: V = [p[0] - this.eye[0], p[1] + height * 0.5 - this.eye[1], p[2] - this.eye[2]];
    const range = hypot(d[0], d[2], max(0, abs(d[1]) - height * 0.5));
    const body = clamp(radius, 0.42, 1.42);
    const near = clamp((range - body - 0.12) / max(role === 'self' ? 0.484 : 0.66, body * 0.74));
    const smooth = near * near * (3 - 2 * near);
    // From above, nobody stands between a close lens and the hero.
    if (role === 'self' || role === 'target' || near === 0 || this.arriving) return smooth;
    const depth = dot(d, this.forward);
    const ahead = dot(sub(this.pivot, this.eye), this.forward) - depth;
    if (ahead <= 0.095 || depth < -body) return smooth;
    const x = abs(dot(d, this.right));
    const y = abs(dot(d, this.up));
    const cover =
      clamp((ahead - 0.095) / 0.79) *
      clamp((body + 0.462 + depth * 0.058 - x) / 0.483) *
      clamp((height * 0.5 + 0.369 - y) / 0.469);
    return smooth * (1 - cover * (role === 'foe' ? 0.863 : 0.954));
  }
  /** While the entrance is full-screen, clear only silhouettes that would
   * hide the boss. Never edit the snapshot, targeting, or combat visibility. */
  coversEntrance(p: V, radius: number, height: number) {
    const frame = this.entrance;
    if (!frame) return false;
    const rel: V = [p[0] - this.eye[0], p[1] + height * 0.5 - this.eye[1], p[2] - this.eye[2]];
    const depth = dot(rel, this.forward);
    if (depth < -radius || depth > frame.distance + radius) return false;
    const size = clamp(depth / frame.distance);
    return (
      abs(dot(rel, this.right)) < frame.radius * size * 1.21 + radius * 1.37 + 0.086 &&
      abs(dot(rel, this.up)) < frame.height * size * 0.632 + height * 0.58 + radius * 0.25
    );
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
      pixelsPerMeter: mult,
      visible:
        depth > this.nearPlane &&
        depth < this.farPlane &&
        ax >= 0 &&
        ax <= this.width &&
        ay >= 0 &&
        ay <= this.height,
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
    const hit = castLevel(this.eye, d, this.layout, 0, this.view?.mode === 'mission' && this.view.overhead);
    return hit ? { ...toPoint(sum(this.eye, scale(d, hit.time))), surface: hit.surface } : null;
  }
  lineOfSight(from: Point, to: Point) {
    if (this.view?.mode !== 'mission') return false;
    const origin = point(from),
      delta = sub(point(to), origin);
    const length = hypot(...delta);
    if (length < EPS) return true;
    const hit = castLevel(origin, scale(delta, 1 / length), this.layout, 0, false, length);
    return !hit || hit.time >= length - 0.01;
  }
  fireAim() {
    const view = this.view;
    const fallback = { yaw: view?.yaw ?? 0, pitch: view?.pitch ?? 0 };
    if (view?.mode !== 'mission' || view.overhead || view.building || this.arriving) return fallback;
    const me = view.snapshot.players.find((p) => p.id === view.me);
    if (!me) return fallback;
    const origin: V = [me.x, me.y + (me.state === 'down' ? 0.65 : 1.35), me.z],
      ray = this.forward;
    let t = castLevel(this.eye, ray, this.layout)?.time ?? 80;
    for (const enemy of view.snapshot.enemies) {
      if (enemy.hidden) continue;
      const shape = enemyShape(enemy);
      const h = shape.height,
        r = shape.radius;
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
