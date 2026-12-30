import type { Effect } from '../../../../packages/sim/types';
import type { View } from './api';
import { formBytes, prewarmedBytes } from './combat-shapes';
import { surfaceBytes } from './surface-response';
import type { Director } from './camera';
import type { Environment, Layer, Model, Stage } from './pipeline';
import { type M, type V, type Geometry, build, clamp, ID, max, min, T } from './sculpt';

const clock = performance.now.bind(performance);
type Mission = Extract<View, { mode: 'mission' }>;
export type EffectQuality = 'low' | 'medium' | 'high';
export const budgets = {
  low: {
    instances: 384,
    lights: 1,
    particles: 128,
    debris: 24,
    triangles: 12000,
    screen: 0.5,
    marks: 6,
    blasts: 2,
    draws: 20,
    cpu: 0.6,
    gpu: 1,
    mib: 8,
  },
  medium: {
    instances: 1024,
    lights: 2,
    particles: 384,
    debris: 64,
    triangles: 32000,
    screen: 1,
    marks: 16,
    blasts: 5,
    draws: 40,
    cpu: 1,
    gpu: 2,
    mib: 16,
  },
  high: {
    instances: 2048,
    lights: 4,
    particles: 768,
    debris: 128,
    triangles: 64000,
    screen: 1.5,
    marks: 32,
    blasts: 10,
    draws: 65,
    cpu: 1.5,
    gpu: 3,
    mib: 32,
  },
};

export function intensity(f: Effect, me: string) {
  if (f.hostile) return 1;
  // A bombardment is the point of the defense that fired it, and a shot in
  // flight must be easy to follow. Everything else
  // a defense does stays quiet beside the heroes.
  if (f.tower != null) return f.kind === 'explosion' ? 0.45 : f.kind === 'shot' ? 0.36 : 0.15;
  if (f.kind === 'death' && f.impact == null) return 0.6;
  if (f.pet != null) return 0.35;
  const local = f.owner === me;
  if (f.ultimate != null) return local ? 1 : 0.8;
  if (f.ability != null || f.mobility != null) return local ? 0.75 : 0.55;
  return local ? 0.5 : 0.25;
}

const levels: EffectQuality[] = ['low', 'medium', 'high'];
export class AdaptiveQuality {
  private level = 1;
  private elapsed = 0;
  private pressure = 0;
  private headroom = 0;

  sample(dt: number, cpu: number, gpuFrame: number, touch: boolean) {
    // WebGPU timestamps cover the whole frame. If they are unavailable,
    // use measured presentation time and CPU counters alone.
    const ms = dt * 1000;
    const goal = touch && !this.level ? 1000 / 30 : 1000 / 60;
    const budget = budgets[levels[this.level]];
    this.elapsed += dt;
    const busy = ms > goal * 1.15 || gpuFrame > goal + budget.gpu * 0.1 || cpu > budget.cpu;
    const spare = ms < 17.6 && cpu < budget.cpu * 0.74 && (gpuFrame <= 0 || gpuFrame < 13.5);
    // A long spell at either limit must not bank enough time to undo the
    // next transition or drive the preset outside the supported range.
    this.pressure = clamp(this.pressure + (busy ? dt : -dt * 2), 0, 1);
    this.headroom = clamp(this.headroom + (spare ? dt : -dt * 6), 0, 5);
    const lower = this.level > 0 && this.pressure >= 1;
    const raise = this.level < levels.length - 1 && this.headroom >= 5;
    if (this.elapsed >= 3 && (lower || raise)) {
      this.level += lower ? -1 : 1;
      this.elapsed = this.pressure = this.headroom = 0;
    }
    return levels[this.level];
  }
}

export interface CombatStats {
  quality: EffectQuality;
  instances: number;
  lights: number;
  particles: number;
  debris: number;
  triangles: number;
  screen: number;
  marks: number;
  blasts: number;
  draws: number;
  cpuMs: number;
  meshBytes: number;
  bufferBytes: number;
}
type Role = 'body' | 'particle' | 'debris' | 'mark';
export interface Form {
  key: string;
  mesh: Geometry;
  layer: Layer;
  /** Approximate projected silhouette as a fraction of its enclosing box. */
  fill: number;
  role: Role;
}

const debrisKeys = new Set(['cast off', 'spent brass', 'ice splinter']);
const particleKeys = new Set(['hit fleck', 'line', 'star', 'powder smoke', 'halo', 'spell cloud']);
const geometry = new Map<string, Geometry>();
let meshBytes = formBytes;
const cap = 512;
const columns = 12,
  rows = 8;

/** One instance per camera. Effects are evaluated directly at presentation time.
 * Particles use stable indices and analytic motion, so missing frames neither
 * spawn an extra burst nor require a simulation catch-up loop. */
export class CombatBudget implements Stage {
  private parent!: Stage;
  lens!: Director;
  private scale = 1;
  private focal = 1;
  private tanX = 1;
  private tanY = 1;
  private started = 0;
  private adaptive = new AdaptiveQuality();
  private used = new Set<string>();
  private seen = new Set<number>();
  private cells = new Uint16Array(columns * rows);
  private phases = new Uint16Array(columns * rows);
  private hazards = new Float32Array(16 * 4);
  private hazardCount = 0;
  private sightlines = new Float32Array(4 + 8 * 4);
  private ranks = new Float32Array(8);
  private lamps = Array.from({ length: 4 }, () => ({ point: [0, 0, 0] as V, color: 0, power: 0, radius: 0 }));
  private transforms = Array.from({ length: 1536 }, (): M => [...ID]);
  private cursor = 0;
  private lightCount = 0;
  private gains = new Float32Array(cap);
  private priority = new Float32Array(cap);
  private order = new Uint16Array(cap);
  private entries: Effect[] = [];
  private points = Array.from({ length: 512 }, (): V => [0, 0, 0]);
  private nextPoint = 0;
  private coverage = 1;
  private legacy = 1;
  private friendly = 1;
  private particles = 1;
  private fraction = 0;
  private flash = 1;
  map = 0;
  me = '';
  private priorRun = '';
  private priorMap = -1;
  private priorLayout = '';
  private priorTick = -1;
  private fresh = true;
  private count = 0;
  private heavyScene = false;
  private ultimates = 0;
  // Share the expensive atmospheric layer across overlapping ultimates,
  // while all individual launch and landing points keep a geometry cue.
  simplified(f: Effect) {
    return this.ultimates > 1 && this.crowded && f.owner !== this.me;
  }
  get stale() {
    return this.tick < this.priorTick;
  }
  bursts = 0;
  get crowded() {
    return this.heavyScene || this.count > 11 || this.bursts > 3;
  }
  readonly stats: CombatStats = {
    quality: 'medium',
    instances: 0,
    lights: 0,
    particles: 0,
    debris: 0,
    triangles: 0,
    screen: 0,
    marks: 0,
    blasts: 0,
    draws: 0,
    cpuMs: 0,
    meshBytes: formBytes,
    bufferBytes: 0,
  };
  limit: (typeof budgets)[EffectQuality] = budgets.medium;
  quiet = false;
  level = 1;
  gain = 1;
  density = 0;
  tick = 0;

  begin(stage: Stage, camera: Director, view: Mission, e: Environment, tick: number) {
    const s = this.stats;
    this.parent = stage;
    this.lens = camera;
    this.tick = tick;
    this.quiet = !!e.still || !!view.overhead;
    s.quality =
      e.low || view.overhead
        ? 'low'
        : view.effectQuality && view.effectQuality !== 'auto'
          ? view.effectQuality
          : this.adaptive.sample(e.dt, s.cpuMs, e.gpuFrameMs ?? 0, !!e.touch);
    this.level = levels.indexOf(s.quality);
    this.limit = budgets[s.quality];
    this.focal = 0.5 / Math.tan(camera.fov * 0.5);
    this.tanY = 0.5 / this.focal;
    this.tanX = (camera.width / camera.height) * this.tanY;
    this.scale = (camera.height / camera.width) * this.focal ** 2;
    this.started = clock();
    s.instances =
      s.lights =
      s.particles =
      s.debris =
      s.triangles =
      s.screen =
      s.marks =
      s.blasts =
      s.draws =
      s.cpuMs =
        0;
    // A lower bound keeps the shape and direction of a teammate’s spell readable.
    this.friendly = 0.18 + 0.82 * clamp(view.friendlyEffects ?? 1);
    this.particles = clamp(view.particleDensity ?? 1);
    this.flash = this.quiet ? 0 : clamp(view.screenFlash ?? 1);
    this.fraction = 0;
    this.me = view.me;
    this.map = view.snapshot.map;
    this.legacy = this.coverage = 1;
    this.ultimates = this.bursts = this.nextPoint = this.cursor = this.lightCount = this.count = 0;
    this.used.clear();
    this.seen.clear();
    this.cells.fill(0);
    this.phases.fill(0);
    this.entries.length = 0;
    this.gain = 1;
    this.density = 0;
    const snap = view.snapshot;
    this.heavyScene = snap.effects.length > 48 || snap.projectiles.length > 24;
    this.fresh =
      this.priorRun !== snap.config.runId ||
      this.priorMap !== snap.map ||
      this.priorLayout !== camera.layoutKey;
    if (this.fresh) {
      this.priorRun = snap.config.runId;
      this.priorLayout = camera.layoutKey;
      this.priorMap = snap.map;
      this.priorTick = -1;
    }
    this.priorTick = max(this.priorTick, snap.tick);
    this.sightlines[0] = 0;
    e.sightlines = this.sightlines;
    this.hazardCount = 0;
    for (const f of snap.effects) {
      if (!f.hostile || f.start > tick || f.end <= tick || (f.kind !== 'warn' && f.kind !== 'wedge'))
        continue;
      const i = this.hazardCount,
        q = f.to ?? f;
      this.hazards[i] = q.x;
      this.hazards[i + 1] = q.y;
      this.hazards[i + 2] = q.z;
      this.hazards[i + 3] = (f.radius + 0.38) ** 2;
      this.hazardCount += 4;
      if (this.hazardCount === this.hazards.length) break;
    }
    return this;
  }

  /** Reserve a soft opening through smoke and flame at visible faces and
   * objectives. This never exposes a hidden enemy or alters depth tests. */
  protect(x: number, y: number, z: number, size: number, important: boolean) {
    const { eye, forward, right, up, width, height } = this.lens;
    const dx = x - eye[0],
      dy = y - eye[1],
      dz = z - eye[2];
    const depth = dx * forward[0] + dy * forward[1] + dz * forward[2];
    if (depth < 0.48 || depth > 62) return;
    const u = (dx * right[0] + dy * right[1] + dz * right[2]) / depth;
    const v = (dx * up[0] + dy * up[1] + dz * up[2]) / depth;
    if (Math.abs(u) * this.focal * height > 0.5 * width || Math.abs(v) * this.focal > 0.5) return;
    const radius = min(0.23, size / depth);
    const priority = (important ? 1 : 0) + radius / (0.32 + u * u + v * v);
    const data = this.sightlines;
    let slot = data[0];
    if (slot < (this.level ? 8 : 4)) data[0]++;
    else {
      let weakest = priority;
      slot = -1;
      for (let i = 0; i < data[0]; i++)
        if (this.ranks[i] < weakest) {
          weakest = this.ranks[i];
          slot = i;
        }
      if (slot < 0) return;
    }
    this.ranks[slot] = priority;
    const i = 4 + 4 * slot;
    data[i] = u;
    data[i + 1] = v;
    data[i + 2] = depth + 0.28;
    data[i + 3] = 1 / max(0.00001, radius * radius);
  }

  get reset() {
    return this.fresh;
  }
  /** Conservatively cull a small accent, including its half-extent.
   * Never spend the camera's coverage allowance on an offscreen edge. */
  visibleDepth(x: number, y: number, z: number, r: number) {
    const { eye, forward, right, up } = this.lens;
    const dx = x - eye[0],
      dy = y - eye[1],
      dz = z - eye[2];
    const depth = dx * forward[0] + dy * forward[1] + dz * forward[2];
    if (
      depth + r <= 0 ||
      Math.abs(dx * right[0] + dy * right[1] + dz * right[2]) > (depth + r) * this.tanX + r ||
      Math.abs(dx * up[0] + dy * up[1] + dz * up[2]) > (depth + r) * this.tanY + r
    )
      return -Infinity;
    return depth;
  }
  // Legacy recipes use their authored values for local attacks.
  source(intensity: number, visibility = 1, friendly = false) {
    this.legacy = min(1, intensity * 2) * (friendly ? this.friendly : 1);
    this.coverage = visibility;
    return this;
  }
  // Traversal cues are held on the seat, outside the one-shot event queue.
  traversal(local: boolean, start: number) {
    this.nextPoint = this.density = 0;
    this.fraction = (Math.imul(start, 0x9e3779b1) >>> 0) / 4294967296;
    this.gain = local ? 0.75 : 0.55 * this.friendly;
    return this.source(0.5);
  }
  // Separate weapon presentation from world and actor preparation in CPU counters.
  pause() {
    this.stats.cpuMs += clock() - this.started;
  }
  resume() {
    this.started = clock();
  }

  queue(f: Effect, me: string) {
    if (this.stale || this.tick < f.start || this.tick >= f.end || this.seen.has(f.id)) return;
    if (this.count === cap) return;
    this.seen.add(f.id);
    const i = this.count++;
    this.entries.push(f);
    if (f.kind === 'explosion' && (f.owner || f.cueKind === 'ignited')) this.bursts++;
    if (f.kind === 'summon' && f.ultimate != null) this.ultimates++;
    this.order[i] = i;
    const distance = Math.sqrt(
      (f.x - this.lens.eye[0]) ** 2 + (f.y - this.lens.eye[1]) ** 2 + (f.z - this.lens.eye[2]) ** 2,
    );
    this.gains[i] =
      intensity(f, me) *
      (f.hostile || (f.owner === me && f.tower == null) ? 1 : this.friendly) *
      clamp(1.34 - distance / 54, 0.26, 1);
    // Resolve primary shots and ignition zones before secondary reactions
    // can fill their cells and crowd out the attack that caused them.
    const cast = f.ability != null || f.ultimate != null;
    const reaction = !cast && f.kind === 'shock' && f.cueKind != null;
    this.priority[i] = this.gains[i] + (cast && f.owner === me ? 0.31 : reaction ? -1 : 0);
  }
  private compare = (a: number, b: number) =>
    this.priority[b] - this.priority[a] || this.entries[a].id - this.entries[b].id;
  sort() {
    // Most frames have a handful of already ordered events. Avoid
    // allocating a typed view and sort workspace for those.
    if (this.count > 32) this.order.subarray(0, this.count).sort(this.compare);
    else
      for (let i = 1; i < this.count; i++) {
        const index = this.order[i];
        let j = i;
        while (j > 0 && this.compare(index, this.order[j - 1]) < 0) {
          this.order[j] = this.order[j - 1];
          j--;
        }
        this.order[j] = index;
      }
    return this.count;
  }
  select(index: number) {
    const i = this.order[index],
      f = this.entries[i];
    const { eye, forward, right, up, width, height } = this.lens;
    const dx = f.x - eye[0],
      dy = f.y - eye[1],
      dz = f.z - eye[2];
    const scale = this.focal / max(0.001, dx * forward[0] + dy * forward[1] + dz * forward[2]);
    const x = clamp(
      Math.floor(
        (0.5 + ((dx * right[0] + dy * right[1] + dz * right[2]) * scale * height) / width) * columns,
      ),
      0,
      columns - 1,
    );
    const y = clamp(Math.floor((0.5 - (dx * up[0] + dy * up[1] + dz * up[2]) * scale) * rows), 0, rows - 1);
    const cell = y * columns + x;
    // Two players can target the very same enemy on the same tick.
    // Share that exact silhouette, only after priority sorting. Near misses,
    // different radii and arrivals on later ticks retain separate bodies.
    if ((f.ultimate != null || f.ability != null) && (f.kind === 'mark' || f.kind === 'explosion')) {
      const previous = this.entries[this.phases[cell] - 1];
      if (
        previous &&
        previous.ability === f.ability &&
        previous.ultimate === f.ultimate &&
        previous.kind === f.kind &&
        previous.start === f.start &&
        previous.end === f.end &&
        previous.radius === f.radius &&
        previous.element === f.element &&
        previous.x === f.x &&
        previous.y === f.y &&
        previous.z === f.z
      )
        return;
      this.phases[cell] = i + 1;
    }
    this.density = f.kind === 'summon' ? 0 : this.cells[cell]++;
    this.nextPoint = 0;
    // Keep density selection deterministic when another event enters or leaves.
    this.fraction = (Math.imul(f.id, 0x9e3779b1) >>> 0) / 4294967296;
    this.gain = this.gains[i] / (1 + 0.44 * this.density);
    return f;
  }
  get detailed() {
    return (
      !this.quiet &&
      this.level > 0 &&
      this.density < 2 &&
      this.gain > (this.crowded ? 0.57 : 0.22) &&
      this.stats.screen < this.limit.screen * 0.74 &&
      this.stats.instances < this.limit.instances * 0.74
    );
  }
  get strength() {
    return clamp(this.gain * 1.24, 0.093, 1);
  }
  // An ignition has no owner. Give the first visible pocket a shared
  // fireball unless a primary impact has already supplied one.
  repeated(f: Effect) {
    return this.bursts > 3 && (this.stats.blasts > 0 || (f.owner !== this.me && f.cueKind !== 'ignited'));
  }
  blast() {
    if (
      this.quiet ||
      this.stats.screen > this.limit.screen * 0.78 ||
      this.stats.blasts >= this.limit.blasts ||
      this.density > 1 ||
      this.gain < 0.15
    )
      return false;
    this.stats.blasts++;
    return true;
  }

  /** Each transform is copied synchronously into a batch stream by Stage.draw. */
  // Scratch points may be retained only within the current effect. The
  // pipeline copies each pose into the instance stream synchronously.
  point(x: number, y: number, z: number) {
    const p = this.points[this.nextPoint++];
    if (this.nextPoint === this.points.length) this.nextPoint = 0;
    p[0] = x;
    p[1] = y;
    p[2] = z;
    return p;
  }
  matrix(): M {
    const m = this.transforms[this.cursor++];
    if (this.cursor === this.transforms.length) this.cursor = 0;
    return m;
  }
  pose(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
    return T(x, y, z, yaw, pitch, roll, sx, sy, sz, this.matrix());
  }
  between(a: V, b: V, radius: number) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    // The local Y axis spans both endpoints. Build the two perpendicular
    // axes directly, including a stable basis for vertical discharge.
    const h = Math.sqrt(dx * dx + dz * dz);
    const length = Math.sqrt(h * h + dy * dy) || 1;
    const x = h ? dx / h : 0,
      z = h ? dz / h : 1;
    const m = this.matrix();
    m[0] = z * radius;
    m[1] = dx;
    m[2] = (x * dy * radius) / length;
    m[3] = a[0];
    m[4] = 0;
    m[5] = dy;
    m[6] = (-h * radius) / length;
    m[7] = a[1];
    m[8] = -x * radius;
    m[9] = dz;
    m[10] = (z * dy * radius) / length;
    m[11] = a[2];
    return m;
  }
  billboard(x: number, y: number, z: number, w: number, h = w) {
    const m = this.matrix(),
      { right, up, forward } = this.lens;
    m[0] = right[0] * w;
    m[4] = right[1] * w;
    m[8] = right[2] * w;
    m[1] = forward[0] * 0.001;
    m[5] = forward[1] * 0.001;
    m[9] = forward[2] * 0.001;
    m[2] = up[0] * h;
    m[6] = up[1] * h;
    m[10] = up[2] * h;
    m[3] = x;
    m[7] = y;
    m[11] = z;
    return m;
  }
  put(form: Form, world: M, color: number, alpha = 1, role = form.role) {
    return this.submit(form.key, form.mesh, world, color, alpha * this.legacy, form.layer, role, form.fill);
  }

  // Existing contact, muzzle and projectile recipes share the same caps.
  draw(
    key: string,
    model: Model,
    world = ID,
    tint = 0xffffff,
    opacity = 1,
    layer: Layer = 'opaque',
    joints?: (M | undefined)[],
    detail = 1,
  ) {
    let mesh = geometry.get(key);
    if (!mesh) {
      mesh = typeof model === 'function' ? build(model, detail) : model;
      if (
        geometry.size < 96 &&
        meshBytes + mesh.vertices.byteLength + mesh.indices.byteLength < 2 * 1024 * 1024
      ) {
        geometry.set(key, mesh);
        meshBytes += mesh.vertices.byteLength + mesh.indices.byteLength;
      }
    }
    const role = debrisKeys.has(key) ? 'debris' : particleKeys.has(key) ? 'particle' : 'body';
    this.submit(
      key,
      mesh,
      world,
      tint,
      opacity * (layer === 'add' || layer === 'translucent' ? this.legacy : 1),
      layer,
      role,
      key === 'ground slam' || key === 'hammer shockwave'
        ? 0.027
        : key === 'halo' || key === 'powder smoke'
          ? 0.6
          : key === 'tracer' || key === 'energy ribbon'
            ? 0.49
            : 0.35,
      joints,
    );
  }

  private visibility(m: M, depth: number, extent: number) {
    // Use the nearest part of the footprint to keep incoming warnings
    // legible, with a soft transition for drifting smoke and falling shards.
    let alpha = clamp((depth - 0.18) / max(0.82, min(2.4, extent)));
    for (let i = 0; i < this.hazardCount; i += 4) {
      const relief = clamp((m[7] - this.hazards[i + 1] - 0.29) * 0.63);
      if (relief >= 1) continue;
      const d = (m[3] - this.hazards[i]) ** 2 + (m[11] - this.hazards[i + 2]) ** 2;
      const margin = clamp((d / this.hazards[i + 3] - 0.84) * 2.34);
      alpha = min(alpha, 0.22 + 0.78 * max(margin, relief));
    }
    return alpha;
  }

  private reserveCoverage(key: string, mesh: Geometry, m: M, role: Role, fill: number, alpha: number) {
    const s = this.stats,
      b = this.limit;
    const triangles = mesh.indices.length / 3;
    if (s.triangles + triangles > b.triangles) return 0;
    const { eye, forward } = this.lens;
    const depth = (m[3] - eye[0]) * forward[0] + (m[7] - eye[1]) * forward[1] + (m[11] - eye[2]) * forward[2];
    const d = max(0.5, depth);
    // Project the three face pairs, using the two longest axes. Thin bolts
    // occupy length times width, never the square of their length.
    const x = Math.sqrt(m[0] * m[0] + m[4] * m[4] + m[8] * m[8]);
    const y = Math.sqrt(m[1] * m[1] + m[5] * m[5] + m[9] * m[9]);
    const z = Math.sqrt(m[2] * m[2] + m[6] * m[6] + m[10] * m[10]);
    const area = key === 'halo' || key === 'powder smoke' ? x * z : max(x * y, y * z, z * x);
    const screen = (this.scale * fill * 4 * area) / (d * d);
    if (key.startsWith('vfx/')) {
      // Fade in the camera's immediate foreground. An effect behind the
      // camera cannot spend the projected budget of one in front of it.
      alpha *= this.visibility(m, depth, max(x, z));
      if (alpha < 0.004) return 0;
    }
    // Reserve enough coverage for subsequent bodies and range indicators.
    // When looking into a burst, reject large peripheral layers first.
    const ceiling = role === 'particle' ? 0.74 : role === 'mark' ? 0.62 : role === 'debris' ? 0.86 : 1;
    if (s.screen + screen > b.screen * ceiling || screen > b.screen * (role === 'particle' ? 0.158 : 0.31))
      return 0;
    s.screen += screen;
    s.triangles += triangles;
    return alpha;
  }

  private hasRoom(role: Role) {
    if ((role === 'particle' || role === 'debris') && this.particles < 1) {
      this.fraction += this.particles;
      if (this.fraction < 1) return false;
      this.fraction--;
    }
    const s = this.stats,
      b = this.limit;
    if (s.instances >= b.instances) return false;
    if (
      (role === 'particle' && s.particles >= b.particles) ||
      (role === 'debris' && s.debris >= b.debris) ||
      (role === 'mark' && s.marks >= b.marks)
    )
      return false;
    return true;
  }

  private submit(
    key: string,
    mesh: Geometry,
    m: M,
    c: number,
    alpha: number,
    layer: Layer,
    role: Role,
    fill: number,
    joints?: (M | undefined)[],
  ) {
    // The small stationary contact star still confirms a hit with flashes off.
    if (key === 'contact flash') alpha *= 0.28 + 0.72 * this.flash;
    if (key === 'vfx/radiance' || key === 'halo') alpha *= this.flash;
    if (alpha < 0.004) return false;
    if (!this.hasRoom(role)) return false;
    const s = this.stats,
      b = this.limit;
    const added = this.used.has(key) ? 0 : layer === 'opaque' ? 2 : 1;
    if (s.draws + added > b.draws) return false;
    const transparent = layer === 'add' || layer === 'translucent';
    if (transparent) {
      alpha = this.reserveCoverage(key, mesh, m, role, fill, alpha);
      if (!alpha) return false;
    }
    s.instances++;
    if (role === 'mark') s.marks++;
    if (role === 'particle') s.particles++;
    if (role === 'debris') s.debris++;
    if (added) {
      this.used.add(key);
      s.draws += added;
    }
    this.parent.draw(
      key,
      mesh,
      m,
      c,
      transparent ? min(0.999, alpha) : alpha,
      layer,
      joints,
      1,
      undefined,
      this.coverage,
    );
    return true;
  }

  light(p: V, color: number, radius: number, power = 1) {
    power *= this.legacy * this.flash;
    if (this.quiet || power < 0.035) return;
    let slot = -1,
      weakest = power;
    for (let i = 0; i < this.lightCount; i++) {
      const a = this.lamps[i],
        q = a.point;
      if (
        (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 <
        (0.45 * max(radius, a.radius)) ** 2
      ) {
        if (power <= a.power) return;
        slot = i;
        break;
      }
      if (this.lightCount === this.limit.lights && a.power < weakest) {
        weakest = a.power;
        slot = i;
      }
    }
    if (slot < 0) {
      if (this.lightCount >= this.limit.lights) return;
      slot = this.lightCount++;
    }
    const lamp = this.lamps[slot];
    lamp.point[0] = p[0];
    lamp.point[1] = p[1];
    lamp.point[2] = p[2];
    lamp.color = color;
    lamp.power = power;
    lamp.radius = radius;
  }
  finish() {
    for (let i = 0; i < this.lightCount; i++) {
      const a = this.lamps[i];
      this.parent.light(a.point, a.color, a.radius, a.power);
    }
    this.stats.lights = this.lightCount;
    this.stats.meshBytes = meshBytes;
    // Storage estimate for the static height memo, geometry on both sides
    // of the GPU boundary, scratch pools and prewarmed streams. Allow for
    // active batches to grow to the next power of two plus GPU upload.
    this.stats.bufferBytes =
      surfaceBytes +
      prewarmedBytes +
      2 * meshBytes +
      this.transforms.length * 12 * 8 +
      this.points.length * 3 * 8 +
      this.gains.byteLength +
      this.order.byteLength +
      this.cells.byteLength +
      this.phases.byteLength +
      this.sightlines.byteLength +
      this.ranks.byteLength +
      this.priority.byteLength +
      this.hazards.byteLength +
      this.stats.instances * 3 * 64;
    this.pause();
  }
}
