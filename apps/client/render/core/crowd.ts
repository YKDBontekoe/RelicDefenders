import type { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import type { Director } from './camera';
import type { Environment } from './pipeline';
import { cross, dot, hypot, Mat, unit, UP, type Geometry, type Recipe, type V } from './sculpt';

interface Place {
  x: number;
  y: number;
  z: number;
}

/** How a frame shares its geometry between the enemies on the field. */
export interface Crowd {
  /** Only enemies nearer than this many metres can wear their full model. */
  readonly closeUp: number;
  /** Whether an enemy this tall and this far away can be a rough figure. */
  rough(distance: number, height: number): boolean;
  /** False when nothing this enemy blocks could darken the shadow map. */
  shadow(mob: Place): boolean;
}

/** A full model costs about 10,000 triangles and the usual distant one 1,500.
 * However many enemies there are, only the nearest share this many of each. */
const budgets = {
  low: { full: 10, usual: 24 },
  touch: { full: 20, usual: 40 },
  desktop: { full: 36, usual: 72 },
};
/** Room for a wide stance, a raised weapon and the softened shadow edge. */
const reach = 3.5;

function distances(mobs: readonly Place[], [x, y, z]: V) {
  return Float64Array.from(mobs, (m) => hypot(m.x - x, m.y + 1 - y, m.z - z)).sort();
}

export function gatherCrowd(mobs: readonly Place[], camera: Director, e: Environment): Crowd {
  // The same light axes the shadow map is drawn with.
  const sun = unit(e.mood.sun),
    tangent = unit(cross(UP, sun)),
    binormal = unit(cross(sun, tangent));
  const { shadowOrigin: origin, shadowExtent } = camera;
  const limit = shadowExtent + reach;
  const covers = (axis: V, p: V) => Math.abs(dot(axis, p) - dot(axis, origin)) < limit;
  const { full, usual } = budgets[e.low ? 'low' : e.touch ? 'touch' : 'desktop'];
  const ranked = distances(mobs, camera.eye);
  const distant = ranked[full + usual] ?? Infinity;
  // A figure this small on screen looks the same with a quarter of its triangles.
  const small = (e.low ? 6.5 : 9) / Math.tan(camera.fov / 2);
  return {
    closeUp: ranked[full] ?? Infinity,
    rough: (distance, height) => distance >= distant || distance > small * height,
    shadow(mob) {
      const p: V = [mob.x, mob.y + 1, mob.z];
      return covers(tangent, p) && covers(binormal, p);
    },
  };
}

let simplifier: typeof MeshoptSimplifier | undefined;
let requested: Promise<void> | undefined;
/** Fetch the simplifier once. Until it arrives, or if it cannot, distant enemies keep their usual mesh. */
export function loadSimplifier() {
  return (requested ??= import('meshoptimizer/simplifier')
    .then(async ({ MeshoptSimplifier: module }) => {
      await module.ready;
      simplifier = module;
    })
    .catch((err: unknown) => console.warn('Distant enemies keep their usual detail.', err)));
}
export function canSimplify() {
  if (!simplifier) void loadSimplifier();
  return !!simplifier;
}

const roughTriangles = 400,
  glowTriangles = 120;
const glowing = new Set<number>([Mat.Light, Mat.Hot, Mat.Fire, Mat.Lava]);
/** Allowed drift from the original surface, as a share of the model's size. */
const drift = 0.2;
/** Weigh a vertex's joint far above its shading so limbs never merge with the trunk. */
const jointWeight = 10,
  normalWeight = 0.3;

/** Collapse a finished model to a few hundred triangles on the same joints. */
export function roughen(recipe: Recipe): Recipe {
  return (s) => {
    recipe(s);
    s.remodel(simplify);
  };
}
function simplify({ vertices, indices, joints }: Geometry): Geometry {
  const count = vertices.length / 8;
  if (!simplifier || indices.length <= roughTriangles * 3) return { vertices, indices, joints };
  const traits = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    traits[i * 4] = vertices[i * 8 + 7] * jointWeight;
    for (let axis = 0; axis < 3; axis++) traits[i * 4 + 1 + axis] = vertices[i * 8 + 3 + axis] * normalWeight;
  }
  // Eyes, muzzles and cores tell enemies apart from afar, so they get a share of their own.
  const source = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  const parts: [number[], number[]] = [[], []];
  for (let i = 0; i < indices.length; i += 3) {
    const lit = glowing.has((source[indices[i] * 8 + 6] >>> 24) & 127);
    parts[Number(lit)].push(indices[i], indices[i + 1], indices[i + 2]);
  }
  const reduce = (part: number[], triangles: number) =>
    part.length <= triangles * 3
      ? part
      : simplifier!.simplifyWithAttributes(
          Uint32Array.from(part),
          vertices,
          8,
          traits,
          4,
          [1, 1, 1, 1],
          null,
          triangles * 3,
          drift,
          ['Prune', 'Permissive'],
        )[0];
  const lights = reduce(parts[1], glowTriangles);
  const kept = [...reduce(parts[0], roughTriangles - lights.length / 3), ...lights];
  // Copy whole words. Packed colors can look like NaN and must survive intact.
  const slots = new Int32Array(count).fill(-1);
  const packed = new Uint32Array(kept.length * 8);
  const order = new Uint32Array(kept.length);
  let used = 0;
  for (const [i, from] of kept.entries()) {
    if (slots[from] < 0) {
      packed.set(source.subarray(from * 8, from * 8 + 8), used * 8);
      slots[from] = used++;
    }
    order[i] = slots[from];
  }
  return { vertices: new Float32Array(packed.buffer, 0, used * 8), indices: order, joints };
}
