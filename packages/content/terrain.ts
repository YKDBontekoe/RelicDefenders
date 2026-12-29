import { random } from './random';
import type { Layout, Point, Solid } from './layout';

type XZ = [number, number];
type Landmark = NonNullable<Solid['landmark']>;
const at = (x: number, z: number, y = 0): Point => ({ x, y, z });

/** All footprints, including the edges of the inhabited parts of each map,
 * are generated here. Terrain code is shared by the client and the authority. */
export function terrain(scene: Layout, seed: number, map: number, state: number) {
  const b = scene.bounds;
  const rand = random((seed ^ 0x5f5e) + map);
  function block(
    kind: Solid['kind'],
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    y = 0,
    approach?: Solid['approach'],
    landmark?: Landmark,
  ) {
    const solid: Solid = { ...at(x, z, y), w, d, h, kind };
    if (approach) solid.approach = approach;
    if (landmark) solid.landmark = landmark;
    if (landmark === 'gable') {
      solid.crest = { rise: h * 0.26, west: w * 0.475, east: w * 0.475, north: 0, south: 0 };
    }
    scene.solids.push(solid);
    return solid;
  }
  /** One offset summit instead of stacked cubes. Coordinates of the
   * crown are fractions of the base, measured from the -X / -Z corner. */
  function crag(
    x: number,
    z: number,
    w: number,
    d: number,
    base: number,
    eaves: number,
    peak: number,
    summit: [number, number, number, number],
  ) {
    const [u, v, width, depth] = summit;
    const west = (u - width / 2) * w,
      east = (1 - u - width / 2) * w;
    const south = (v - depth / 2) * d,
      north = (1 - v - depth / 2) * d;
    if (eaves <= base || peak <= eaves || Math.min(width, depth, west, east, south, north) <= 0)
      throw Error('A crag needs a summit strictly inside its footprint.');
    const solid = block('wall', x, z, w, d, peak - base, base, undefined, 'spire');
    solid.crest = { rise: peak - eaves, west, east, south, north };
  }
  // Carve a traversable arcade through deep buildings. The roof remains
  // continuous and provides a real ceiling for hanging defenses, while
  // pursuers can reach the foot of a hero standing on the roof above.
  function post(
    form: Landmark,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    vault?: 'x' | 'z',
    offset = 0,
  ) {
    if (!vault) {
      block('wall', x, z, w, d, h, 0, undefined, form);
      return;
    }
    const alongX = vault === 'x';
    const width = alongX ? d : w;
    const opening = Math.min(5.4, width - 2 * Math.abs(offset) - 2.5);
    for (const sign of [-1, 1]) {
      const flank = (width - opening) / 2 - sign * offset;
      const shift = (sign * (width - flank)) / 2;
      block(
        'wall',
        x + (alongX ? 0 : shift),
        z + (alongX ? shift : 0),
        alongX ? w : flank,
        alongX ? flank : d,
        h,
        0,
        undefined,
        form,
      );
    }
    const clearance = Math.min(h - 0.65, 4.35);
    block(
      'roof',
      x + (alongX ? 0 : offset),
      z + (alongX ? offset : 0),
      alongX ? w : opening,
      alongX ? opening : d,
      h - clearance,
      clearance,
      undefined,
      'arcade',
    );
  }
  // The outside corners are easier to audit as intervals on the regional plan.
  const ledge = (
    form: Landmark,
    left: number,
    bottom: number,
    right: number,
    top: number,
    h: number,
    vault?: 'x' | 'z',
    offset = 0,
  ) => post(form, (left + right) / 2, (bottom + top) / 2, right - left, top - bottom, h, vault, offset);
  // Outer bays and ravines use the same metre grid as the roads.
  function cut(left: number, bottom: number, right: number, top: number) {
    scene.cutouts.push({ x: (left + right) / 2, z: (bottom + top) / 2, w: right - left, d: top - bottom });
  }
  /** Join separate arms with a new bank. Split the discarded portion
   * into non-overlapping rectangles so the floor and physics stay identical. */
  function bank(left: number, bottom: number, right: number, top: number) {
    const cuts = scene.cutouts;
    scene.cutouts = [];
    for (const q of cuts) {
      const x0 = q.x - q.w / 2,
        x1 = q.x + q.w / 2,
        z0 = q.z - q.d / 2,
        z1 = q.z + q.d / 2;
      if (x0 >= right || x1 <= left || z0 >= top || z1 <= bottom) {
        scene.cutouts.push(q);
        continue;
      }
      if (z0 < bottom) cut(x0, z0, x1, bottom);
      if (z1 > top) cut(x0, top, x1, z1);
      const near = Math.max(bottom, z0),
        far = Math.min(top, z1);
      if (x0 < left) cut(x0, near, left, far);
      if (x1 > right) cut(right, near, x1, far);
    }
  }
  const walk = (x: number, z: number, w: number, d: number, top: number) =>
    block('bridge', x, z, w, d, 0.55, top - 0.55);
  const climb = (x: number, topZ: number, w: number, run: number, h: number) =>
    block('ramp', x, topZ - run / 2, w, run, h);
  function perch(x: number, z: number, h: number, w = 5, d = 5, run = 7) {
    block('platform', x, z, w, d, h);
    climb(x, z - d / 2, Math.min(w, 4), run, h);
  }
  const pool = (x: number, z: number, w: number, d: number) => scene.water.push({ ...at(x, z, 0.23), w, d });
  const cross = (x: number, z: number, w: number, d: number) =>
    block('bridge', x, z, w, d, 0.42, 0, 'crossing');
  function ford(x: number, z: number, length: number, depth: number, acrossX = true) {
    pool(x, z, acrossX ? depth : length, acrossX ? length : depth);
    cross(x, z, acrossX ? depth + 1.6 : 5, acrossX ? 5 : depth + 1.6);
  }
  // Upper roads are explicit route knots through each change of gradient.
  // Avoid the tiny random deviation allowed on ordinary road corners.
  const paved = new Map<string, Point>();
  function survey(x: number, z: number): XZ {
    paved.set(x + ',' + z, at(x, z));
    return [x, z];
  }
  /** Continuous land between two surveyed cross-sections. All paths are
   * traced in world coordinates, including when a route doubles back. */
  function shelf(x: number, z: number, w: number, d: number, height: number) {
    if (!(w > 0 && d > 0 && height > 0)) throw Error('A terrace needs a positive area and height.');
    block('platform', x, z, w, d, height, 0, 'shelf');
  }
  function incline(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width: number,
    fromHeight: number,
    toHeight: number,
  ) {
    if (
      (x1 === x2) === (z1 === z2) ||
      width <= 0 ||
      Math.min(fromHeight, toHeight) < 0 ||
      fromHeight === toHeight
    )
      throw Error('A terrain incline needs two distinct heights along a single axis.');
    const across = x1 !== x2;
    const forward = across ? x1 < x2 : z1 < z2;
    scene.solids.push({
      ...at((x1 + x2) / 2, (z1 + z2) / 2),
      kind: 'ramp',
      approach: 'slope',
      w: across ? Math.abs(x2 - x1) : width,
      d: across ? width : Math.abs(z2 - z1),
      h: Math.max(fromHeight, toHeight),
      grade: {
        axis: across ? 'x' : 'z',
        low: forward ? fromHeight : toHeight,
        high: forward ? toHeight : fromHeight,
      },
    });
    return [survey(x1, z1), survey(x2, z2)] as const;
  }
  function steps(x: number, z: number, run: number, h: number, width: number) {
    block('ramp', x, z - run / 2, width, run, h, 0, 'steps');
    return [survey(x, z), survey(x, z - run)];
  }
  function high(x: number, run: number, height: number, bridge = 0, width = 5.8) {
    const sill = 2.4;
    block('platform', x, b - sill / 2, width, sill, height, 0, 'landing');
    const knots = [survey(x, b)];
    if (bridge) {
      pool(x, b - sill - bridge / 2, width + 7.8, bridge - 1.2);
      block('bridge', x, b - sill - bridge / 2, width, bridge, 0.62, height - 0.62, 'crossing');
      knots.push(survey(x, b - sill));
    }
    return [...knots, ...steps(x, b - sill - bridge, run, height, width)];
  }
  /** A gallery from a flank gate turns onto a southbound stair. Heroes can
   * take the exact same turn at the top to attack the column from above. */
  function gallery(side: number, z: number, x: number, run: number, h: number, w = 5.8) {
    const edge = side * b;
    const back = x - (side * w) / 2;
    block('platform', (edge + back) / 2, z, Math.abs(edge - back), w, h, 0, 'landing');
    return [survey(edge, z), survey(x, z), ...steps(x, z - w / 2, run, h, w)];
  }
  /** Survey a sweeping bend between landings. Paving, the scouting
   * table and the attacking column all use the same metre-spaced knots.
   * Keep the ends of every physical grade as explicit lane points. */
  function bend([x, z]: XZ, [cx, cz]: XZ, [endX, endZ]: XZ) {
    const length = Math.hypot(cx - x, cz - z) + Math.hypot(endX - cx, endZ - cz);
    const count = Math.max(3, Math.ceil(length / 1.53));
    const curve = (a: number, b: number, c: number, t: number) =>
      a * (1 - t) * (1 - t) + 2 * b * t * (1 - t) + c * t * t;
    return Array.from({ length: count + 1 }, (_, i) =>
      survey(curve(x, cx, endX, i / count), curve(z, cz, endZ, i / count)),
    );
  }
  function lane(target: number, ...coords: XZ[]) {
    const path = coords.map(([x, z], i) => {
      const key = x + ',' + z;
      const p = paved.get(key) ?? at(x + (i > 0 && i < coords.length - 1 ? (rand() - 0.5) * 0.46 : 0), z);
      paved.set(key, p);
      return { ...p };
    });
    path.push({ ...scene.objectives[target] });
    scene.lanes.push(path);
    scene.routes.push(target);
  }
  function list(points: Point[]) {
    return (...pairs: XZ[]) => points.push(...pairs.map(([x, z]) => at(x, z)));
  }
  return {
    b,
    state,
    side: state & 1,
    cut,
    bank,
    block,
    crag,
    ledge,
    post,
    walk,
    climb,
    perch,
    pool,
    cross,
    ford,
    high,
    gallery,
    bend,
    lane,
    shelf,
    incline,
    pin: survey,
    cores(...locations: [number, number, number?][]) {
      for (const [x, z, height] of locations) scene.objectives.push(at(x, z, height));
    },
    pads: list(scene.pads),
    controls: list(scene.switches),
    spawn(x: number, z: number, y = 0) {
      scene.spawn = at(x, z, y);
    },
    cache(x: number, z: number, y: number) {
      scene.secrets.push(at(x, z, y));
    },
  };
}
/** Map-authoring operations bound to one mutable layout. Coordinates and extents use world metres. */
export type Terrain = ReturnType<typeof terrain>;
