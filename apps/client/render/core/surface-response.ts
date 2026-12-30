import { RegionId } from '../../../../packages/content/ids';
import { inField } from '../../../../packages/content/footprint';
import { type Layout, type Solid, floorAt, beneath, waterAt } from '../../../../packages/content/layout';
import { nearby } from './footing';
import type { Effect } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { blazeTint, ease, noise, plane, polar, puff } from './combat-motion';
import { dash, droplet, fissure, foam, leaf, rubble, scar, sliver, spark } from './combat-shapes';
import { walkSurface } from '../actors/locomotion';
import { type V, type M, ID, T, TAU, sin, cos, clamp, abs, min, max } from './sculpt';

export const surfaces = {
  grass: { chip: 0x9aba42, dust: 0xa47c4c, debris: leaf, length: 1.88 },
  stone: { chip: 0xa89485, dust: 0xe9c9ad, debris: rubble, length: 1.16 },
  wood: { chip: 0xc98642, dust: 0xdeb47d, debris: sliver, length: 3.64 },
  water: { chip: 0xb4ffff, dust: 0xd9fbff, debris: droplet, length: 2.17 },
  snow: { chip: 0xd5edff, dust: 0xe8f5ff, debris: rubble, length: 0.87 },
  metal: { chip: 0xb0c4d6, dust: 0xffbd62, debris: sliver, length: 1.52 },
  sand: { chip: 0xe4b979, dust: 0xf9cb94, debris: rubble, length: 0.72 },
  generic: { chip: 0xb59f90, dust: 0xcbbaa4, debris: rubble, length: 1.08 },
};
type Surface = keyof typeof surfaces;
type Contact = { point: V; normal: V; type: Surface; solid?: Solid; supported: boolean };

function material(map: number, surface: Solid | undefined, height: number): Surface {
  if (surface) {
    if (surface.kind === 'lift' || surface.landmark === 'chain') return 'metal';
    if (surface.kind === 'ice') return 'snow';
    if (
      surface.kind === 'bridge' &&
      (map === RegionId.VerdantRuins ||
        map === RegionId.BrasswaterMill ||
        map === RegionId.LanternQuarry ||
        map === RegionId.GalehookIsles)
    )
      return 'wood';
    return 'stone';
  }
  if (height > 0.004) return 'stone';
  if (map === RegionId.FrostveilPass) return 'snow';
  if (map === RegionId.BrasswaterMill) return 'sand';
  if (map === RegionId.EmberfallKeep || map === RegionId.VerdantRuins || map === RegionId.GalehookIsles)
    return 'grass';
  return map >= 0 && map <= RegionId.Headquarters ? 'stone' : 'generic';
}

// A boundary and its cracks usually repeat the exact same height queries
// for their whole lifetime. Hash for lookup only. Never quantize the sample
// or reuse a result across decks. Crown of Chains has moving floors.
const heightSlots = 2048;
const outlineSlots = 24;
const maxStrokes = 24;
export const surfaceBytes = (heightSlots * 4 + outlineSlots * maxStrokes * 12) * 8;
const heights = new WeakMap<Layout, Float64Array>();
export function surfaceHeight(scene: Layout, map: number, x: number, z: number, y: number) {
  if (map === RegionId.CrownOfChains) return height(scene, map, x, z, y);
  let entries = heights.get(scene);
  if (!entries) {
    entries = new Float64Array(heightSlots * 4);
    entries.fill(NaN);
    heights.set(scene, entries);
  }
  const hash =
    Math.imul(Math.floor(137 * x), 0x4ab79) ^
    Math.imul(Math.floor(137 * z), 0x9871b) ^
    Math.imul(Math.floor(1024 * y), 0x27d4eb2d);
  const i = ((hash ^ (hash >>> 16)) & (heightSlots / 2 - 1)) * 8;
  if (entries[i] === x && entries[i + 1] === z && entries[i + 2] === y) return entries[i + 3];
  if (entries[i + 4] === x && entries[i + 5] === z && entries[i + 6] === y) return entries[i + 7];
  // Keep the previous sample when two strokes land in the same bucket.
  for (let j = 0; j < 4; j++) entries[i + 4 + j] = entries[i + j];
  entries[i] = x;
  entries[i + 1] = z;
  entries[i + 2] = y;
  return (entries[i + 3] = height(scene, map, x, z, y));
}

/** The visible deck, paving or water at this elevation. Don't jump to an
 * overhead gallery and don't put a decal across an open drop. */
function height(scene: Layout, map: number, x: number, z: number, y: number) {
  const h = walkSurface(scene, map, x, z, y);
  const w = waterAt(nearby(scene, x, z), x, z);
  if (h > 0.08 || inField(scene, x, z)) return w ? max(w.y, h) : h;
  return w?.y ?? -Infinity;
}
function contact(): Contact {
  return { point: [0, 0, 0], normal: [0, 1, 0], type: 'generic', supported: false };
}

function floorNormal(s: Solid, x: number, z: number, n: V) {
  if (s.approach !== 'steps' && (s.kind === 'ramp' || s.crest)) {
    const a = (floorAt(s, x - 0.01, z) - floorAt(s, x + 0.01, z)) * 50;
    const b = (floorAt(s, x, z - 0.01) - floorAt(s, x, z + 0.01)) * 50;
    const k = 1 / Math.sqrt(a * a + b * b + 1);
    n[0] = a * k;
    n[1] = k;
    n[2] = b * k;
  }
}

function debrisCount(pass: CombatBudget) {
  if (!pass.detailed) return 4;
  return pass.level === 2 ? 14 : 9;
}

/** Side and grade normals come from the same structural layout as the aim
 * trace. Only a near face is a valid source of surface particles. */
export function surfaceAt(scene: Layout, map: number, x: number, y: number, z: number, out = contact()) {
  const q = out.point,
    n = out.normal;
  const h = surfaceHeight(scene, map, x, z, y);
  let nearest = abs(y - h);
  q[0] = x;
  q[1] = max(h, y);
  q[2] = z;
  n[0] = n[2] = 0;
  n[1] = 1;
  out.solid = undefined;
  const local = nearby(scene, x, z);
  const water = waterAt(local, x, z);
  out.type = water && h === water.y ? 'water' : material(map, undefined, h);
  for (const s of local.solids) {
    if (!beneath(s, x, z, 0.07) || y < s.y - 0.09) continue;
    const floor = floorAt(s, x, z);
    if (beneath(s, x, z) && (abs(floor - h) < 0.002 || (s.approach === 'steps' && abs(floor - h) < 0.19))) {
      out.solid = s;
      out.type = material(map, s, floor);
      floorNormal(s, x, z, n);
    }
    if (y > floor || y < s.y) continue;
    const dx = abs(abs(x - s.x) - s.w / 2),
      dz = abs(abs(z - s.z) - s.d / 2);
    if (min(dx, dz) > 0.07 || min(dx, dz) >= nearest) continue;
    nearest = min(dx, dz);
    n[0] = dx < dz ? Math.sign(x - s.x) : 0;
    n[1] = 0;
    n[2] = dx < dz ? 0 : Math.sign(z - s.z);
    q[0] = n[0] ? s.x + n[0] * s.w * 0.5 : x;
    q[1] = y;
    q[2] = n[2] ? s.z + n[2] * s.d * 0.5 : z;
    out.solid = s;
    out.type = material(map, s, floor);
  }
  out.supported = nearest <= (out.type === 'water' ? 0.38 : 0.079);
  if (!out.supported) {
    out.type = 'generic';
    out.solid = undefined;
    n[0] = n[2] = 0;
    n[1] = 1;
  } else {
    if (n[1] > 0) q[1] = h;
    for (let i = 0; i < 3; i++) q[i] += n[i] * 0.018;
  }
  return out;
}

const contacts = new WeakMap<CombatBudget, Contact>();
export function contactAt(pass: CombatBudget, x: number, y: number, z: number) {
  let scratch = contacts.get(pass);
  if (!scratch) {
    scratch = contact();
    contacts.set(pass, scratch);
  }
  return surfaceAt(pass.lens.layout, pass.map, x, y, z, scratch);
}

// Lay a short stroke tangent to the floor. Reject open drops, steps and
// unsupported endpoints instead of projecting a floating decal over the lip.
function strokePose(pass: CombatBudget, p: V, angle: number, width: number, depth: number, pose: M) {
  const layout = pass.lens.layout;
  const dx = cos(angle) * width,
    dz = -sin(angle) * width;
  const a = surfaceHeight(layout, pass.map, p[0] - dx, p[2] - dz, p[1]);
  const b = surfaceHeight(layout, pass.map, p[0] + dx, p[2] + dz, p[1]);
  if (abs((a + b) * 0.5 - p[1]) > 0.065 || abs(a - b) > width * 2.2) return;
  const roll = Math.atan2(b - a, 2 * width);
  return T(p[0], p[1] + 0.036, p[2], angle, 0, roll, width / cos(roll), 0.001, depth, pose);
}

function paintStroke(pass: CombatBudget, pose: M, color: number, alpha: number) {
  const distance = pass.visibleDepth(pose[3], pose[7], pose[11], 1);
  if (distance > 0.18) pass.put(dash, pose, color, alpha * clamp(distance / 9, 0.21, 1));
}

export function rangeStroke(
  pass: CombatBudget,
  p: V,
  angle: number,
  width: number,
  depth: number,
  color: number,
  alpha: number,
) {
  const pose = strokePose(pass, p, angle, width, depth, pass.matrix());
  if (pose) paintStroke(pass, pose, color, alpha);
}

// Terrain samples and transforms do not change during a stationary cast.
// The cache never stores opacity, camera decisions or references to events.
class Outline {
  lastUse = 0;
  x = NaN;
  y = 0;
  z = 0;
  radius = 0;
  yaw = 0;
  arc = 0;
  spherical = false;
  count = 0;
  length = 0;
  readonly poses = Array.from({ length: maxStrokes }, (): M => [...ID]);
}
const outlines = new WeakMap<Layout, { rows: Outline[]; serial: number }>();

function outlineFor(
  pass: CombatBudget,
  center: V,
  r: number,
  yaw: number,
  arc: number,
  count: number,
  spherical: boolean,
) {
  if (pass.map === RegionId.CrownOfChains) return;
  const layout = pass.lens.layout;
  let cache = outlines.get(layout);
  if (!cache) {
    cache = { rows: Array.from({ length: outlineSlots }, () => new Outline()), serial: 0 };
    outlines.set(layout, cache);
  }
  // Gas pockets often sit on a regular grid. A single hashed slot per
  // position let neighbours evict one another every frame. Check the small
  // fixed pool for an exact match and reuse the least recently drawn entry.
  const [x, y, z] = center;
  const serial = ++cache.serial;
  let slot = cache.rows[0];
  for (const candidate of cache.rows) {
    if (
      candidate.x === x &&
      candidate.y === y &&
      candidate.z === z &&
      candidate.radius === r &&
      candidate.spherical === spherical &&
      candidate.count === count &&
      candidate.yaw === yaw &&
      candidate.arc === arc
    ) {
      candidate.lastUse = serial;
      return candidate;
    }
    if (candidate.lastUse < slot.lastUse) slot = candidate;
  }
  slot.lastUse = serial;
  slot.x = x;
  slot.y = y;
  slot.z = z;
  slot.radius = r;
  slot.spherical = spherical;
  slot.count = count;
  slot.yaw = yaw;
  slot.arc = arc;
  // A range entirely over open air is a valid, empty result.
  slot.length = -1;
  return slot;
}

function strokeCount(pass: CombatBudget, r: number, arc: number) {
  if (arc !== TAU || (pass.crowded && !pass.level)) return 8;
  if (pass.crowded || !pass.level) return 12;
  return r > 4 ? maxStrokes : 16;
}

// Area effects test 3D distance. On an elevated or airborne impact the
// ground cross-section shortens. Melee uses a horizontal sector instead.
export function boundary(
  pass: CombatBudget,
  center: V,
  r: number,
  c: number,
  alpha: number,
  yaw = 0,
  arc = TAU,
  spherical = true,
) {
  if (!(r > 0) || alpha < 0.015 || pass.density > 3) return;
  const count = strokeCount(pass, r, arc);
  const layout = pass.lens.layout;
  const slot = outlineFor(pass, center, r, yaw, arc, count, spherical);
  if (slot && slot.length >= 0) {
    for (let i = 0; i < slot.length; i++) paintStroke(pass, slot.poses[i], c, alpha);
    return;
  }
  if (slot) slot.length = 0;
  const width = min(0.58, ((r * arc) / count) * 0.22);
  for (let i = 0; i < count; i++) {
    const a = yaw + arc * ((i + 0.5) / count - 0.5);
    const p = polar(pass, center, a, r);
    let y = surfaceHeight(layout, pass.map, p[0], p[2], center[1]);
    let d = r;
    if (spherical) {
      for (let j = 0; j < 3 && Number.isFinite(y); j++) {
        const remaining = r * r - (y - center[1]) ** 2;
        if (remaining <= 0 || abs(d * d - remaining) < 0.003) break;
        d = Math.sqrt(remaining);
        p[0] = center[0] + sin(a) * d;
        p[2] = center[2] + cos(a) * d;
        y = surfaceHeight(layout, pass.map, p[0], p[2], center[1]);
      }
      if (abs(Math.sqrt(d * d + (y - center[1]) ** 2) - r) > 0.067) continue;
    } else if (abs(y - center[1]) > 4.4) continue;
    if (!Number.isFinite(y)) continue;
    p[1] = y;
    const pose = strokePose(
      pass,
      p,
      a,
      (width * d) / r,
      min(0.079, 0.012 * r),
      slot ? slot.poses[slot.length] : pass.matrix(),
    );
    if (!pose) continue;
    if (slot) slot.length++;
    paintStroke(pass, pose, c, alpha);
  }
}

function supported(pass: CombatBudget, q: V, n: V, x: number, z: number) {
  const y = q[1] - (n[0] * (x - q[0]) + n[2] * (z - q[2])) / n[1];
  return abs(surfaceHeight(pass.lens.layout, pass.map, x, z, y) - y) < 0.058;
}

export function cracks(
  pass: CombatBudget,
  hit: Contact,
  angle: number,
  length: number,
  c: number,
  alpha: number,
) {
  const { point: p, normal: n } = hit;
  if (!hit.supported || hit.type === 'water' || n[1] < 0.3 || length < 0.07) return;
  // Do not span separate treads or the lip of a bridge.
  const dx = sin(angle) * length,
    dz = cos(angle) * length;
  for (let i = 1; i <= 3; i++) if (!supported(pass, p, n, p[0] + (dx * i) / 3, p[2] + (dz * i) / 3)) return;
  pass.put(fissure, plane(pass, p, n, angle, min(0.48, length * 0.18), 0.001, length), c, alpha);
}

type Scorch = { id: number; start: number; p: V; n: V; radius: number; platform?: Solid; y: number };
const scars = new WeakMap<CombatBudget, Scorch[]>();
export function residue(pass: CombatBudget, hit: Contact, f: Effect, r: number) {
  if (!hit.supported || hit.type === 'water' || hit.normal[1] < 0.34 || pass.quiet || pass.density > 1)
    return;
  let pool = scars.get(pass);
  if (!pool) {
    pool = Array.from({ length: 32 }, () => ({
      id: -1,
      start: -Infinity,
      p: [0, 0, 0],
      n: [0, 1, 0],
      radius: 0,
      y: 0,
    }));
    scars.set(pass, pool);
  }
  let entry = pool[0];
  for (let i = 0; i < pass.limit.marks; i++) {
    const a = pool[i];
    if (a.id === f.id) return;
    if (a.start < entry.start) entry = a;
  }
  const p = hit.point,
    n = hit.normal;
  let size = min(2.6, r * 0.66);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    if (!supported(pass, p, n, p[0] + sin(a) * size, p[2] + cos(a) * size)) {
      size *= 0.7;
      if (size < 0.19) return;
      i = -1;
    }
  }
  entry.id = f.id;
  entry.start = f.start;
  entry.radius = size;
  for (let i = 0; i < 3; i++) {
    entry.p[i] = p[i];
    entry.n[i] = n[i];
  }
  entry.platform = hit.solid?.kind === 'lift' ? hit.solid : undefined;
  entry.y = p[1] - (entry.platform?.y ?? 0);
}

export function drawResidue(pass: CombatBudget) {
  if (pass.reset) scars.delete(pass);
  const pool = scars.get(pass);
  if (!pool) return;
  for (const s of pool) {
    const age = pass.tick - s.start;
    if (age < 0 || age >= 117) continue;
    s.p[1] = s.y + (s.platform?.y ?? 0);
    pass.put(
      scar,
      plane(pass, pass.point(s.p[0], s.p[1] + 0.03, s.p[2]), s.n, s.id * 1.6, s.radius, 0.001, s.radius),
      // Glowing seams cool within a second or so of the impact.
      blazeTint(ease(1 - age / 38), noise(s.id, 150), 0),
      0.86 * ease(age / 4) * ease((117 - age) / 48),
    );
  }
}

/** Short ballistic fragments use normalized age. XZ bias comes from the
 * incoming trajectory. Never create a fragment just because a ray ended. */
export function displace(
  pass: CombatBudget,
  hit: Contact,
  id: number,
  k: number,
  r: number,
  heading: number | undefined,
) {
  if (!hit.supported || pass.quiet || k >= 0.98) return;
  const { point: p, normal: n, type } = hit;
  const preset = surfaces[type];
  const count = debrisCount(pass);
  const strength = pass.strength;
  const water = type === 'water';
  if (water) {
    const size = r * (0.14 + 0.83 * Math.sqrt(k));
    pass.put(foam, pass.pose(...p, 0, 0, 0, size, 0.001, size), preset.chip, strength * 0.55 * (1 - k));
  }
  const driftX = heading != null ? sin(heading) * 0.34 : 0;
  const driftZ = heading != null ? cos(heading) * 0.34 : 0;
  for (let i = 0; i < count; i++) {
    const t = k / (0.65 + 0.35 * noise(id, 2 * i + 6));
    if (t >= 1) continue;
    const a = i * 2.399 + noise(id, 4) * TAU;
    const d = (0.23 + noise(id, 2 * i) * 0.63) * r;
    const travel = d * t * (1.9 - t);
    const lift = t * (1 - t) * r * (0.59 + 1.33 * noise(id, 2 * i + 1));
    const q = pass.point(
      p[0] + (sin(a) + driftX) * travel + n[0] * lift,
      p[1] + n[1] * lift + (n[1] === 0 ? travel * 0.39 : 0),
      p[2] + (cos(a) + driftZ) * travel + n[2] * lift,
    );
    const size = (0.025 + 0.049 * noise(id, i + 45)) * min(3, r) * ease((1 - t) * 4);
    if (size < 0.001) continue;
    const dirt = type === 'grass' && i % 3 === 0;
    const thin = type === 'wood' || type === 'sand' || water;
    const w = thin ? size * 0.51 : size;
    const h = size * (dirt ? 0.86 : preset.length);
    pass.put(
      dirt ? rubble : preset.debris,
      pass.pose(...q, a + t * 4, water ? 0.84 * t : t * 7.9, a * (1 - t), w, h, w),
      dirt ? 0x816246 : preset.chip,
      strength * ease((1 - t) * 3),
    );
    if (type === 'metal')
      pass.put(
        spark,
        pass.pose(...q, a, 1.14, 0, w * 0.23, h * 2.63, w * 0.23),
        0xffcf73,
        strength * (1 - t),
      );
    if (pass.detailed && i % 3 === 0 && type !== 'metal') {
      const dust = polar(pass, p, a, travel * 0.78, t * r * 0.32);
      puff(
        pass,
        dust,
        (0.13 + 0.36 * t) * r,
        preset.dust,
        strength * (1 - t) * (type === 'snow' || type === 'sand' ? 0.74 : 0.48),
      );
    }
  }
}

/** A low cloud of the ground's own dust, for boots that drag rather than strike. */
export function scuff(pass: CombatBudget, hit: Contact, id: number, k: number, r: number, heading: number) {
  if (!hit.supported || pass.quiet || k >= 0.98) return;
  const { point: p, type } = hit;
  const grow = 0.4 + 0.6 * Math.sqrt(k);
  const fade = pass.strength * ease(k * 9) * (1 - k);
  for (let i = 0; i < (pass.detailed ? 3 : 1); i++) {
    const a = heading + (noise(id, i + 80) - 0.5) * 2.1;
    const at = polar(pass, p, a, r * (0.2 + 0.7 * k + 0.24 * i), r * (0.12 + 0.36 * k));
    puff(pass, at, r * grow * (0.62 - 0.11 * i), surfaces[type].dust, fade);
  }
}
