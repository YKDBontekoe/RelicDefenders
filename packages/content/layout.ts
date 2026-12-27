/** Game world is left handed. Coordinates in metres relative to arena centre. */
export interface Point {
  x: number;
  y: number;
  z: number;
}
export interface FacingPoint extends Point {
  yaw: number;
}
/** Axis aligned collider. Position is bottom centre. ramp rises from -z toward +z. */
export interface Water extends Point {
  w: number;
  d: number;
}
export interface Solid extends Point {
  /** Enemy roads can use these surfaces. Other spans retain their lower through lane. */
  approach?: 'steps' | 'crossing' | 'landing';
  /** Matched by a fortress interior model instead of a generic wall. */
  alcove?: true;
  w: number;
  h: number;
  d: number;
  kind: 'platform' | 'wall' | 'bridge' | 'ramp' | 'ice' | 'roof' | 'lift';
}
export interface Layout {
  /** Square play area [-bounds,+bounds] on both axes at ground y=0. */
  bounds: number;
  spawn: Point;
  /** In order from gates (index 0) to Heartstones (last). */
  lanes: Point[][];
  /** Destination index by lane. */
  routes: number[];
  objectives: Point[];
  pads: Point[];
  switches: Point[];
  solids: Solid[];
  water: Water[];
  secrets: Point[];
  /** HQ only, in facility index order. */
  facilities: Point[];
  /** Stewards face the courtyard. Fast-travel arrivals face their steward. */
  npcs: FacingPoint[];
  visits: FacingPoint[];
  /** HQ training dummies. */
  targets: Point[];
}

import { random } from './random';

export const point = (x: number, z: number, y = 0): Point => ({ x, y, z });
export function floorAt(s: Solid, z: number) {
  return s.y + s.h * (s.kind === 'ramp' ? Math.min(1, Math.max(0, (z - s.z) / s.d + 0.5)) : 1);
}
export function beneath(s: Solid | Water, x: number, z: number, margin = 0) {
  return Math.abs(x - s.x) <= s.w / 2 + margin + 1e-7 && Math.abs(z - s.z) <= s.d / 2 + margin + 1e-7;
}
/** Height of the walkable gate route. Ordinary high walkways have a separate through lane. */
export function approachHeight(scene: Layout, x: number, z: number) {
  let y = 0;
  for (const s of scene.solids) if (s.approach && beneath(s, x, z)) y = Math.max(y, floorAt(s, z));
  return y;
}
export function waterAt(scene: Layout, x: number, z: number, margin = 0) {
  return scene.water.find((w) => beneath(w, x, z, margin));
}
/** Highest usable ground under the query. */
export function groundAt(scene: Layout, x: number, z: number, ceiling = Infinity) {
  let y = 0;
  for (const s of scene.solids) {
    if (!beneath(s, x, z)) continue;
    const floor = floorAt(s, z);
    if (floor <= ceiling && floor > y) y = floor;
  }
  return y;
}
export function layout(map: number, seed = 0, state = 0): Layout {
  const rand = random((seed ^ 0x5f5e) + map);
  const bounds = [24, 25, 29, 30, 31, 34, 35, 37, 42, 45, 28][map];
  if (!bounds) throw Error('Unknown arena');
  const scene: Layout = {
    bounds,
    spawn: point(0, -8),
    lanes: [],
    routes: [],
    objectives: [],
    pads: [],
    switches: [],
    solids: [],
    water: [],
    secrets: [],
    facilities: [],
    npcs: [],
    visits: [],
    targets: [],
  };
  const { solids, objectives, lanes, routes, secrets, pads, switches, facilities, targets } = scene;
  const side = state & 1;
  const add = (kind: Solid['kind'], x: number, z: number, w: number, d: number, h: number, y = 0) =>
    solids.push({ ...point(x, z, y), w, d, h, kind });
  const perch = (x: number, z: number, h = 4, w = 5, d = 5) => {
    add('platform', x, z, w, d, h);
    add('ramp', x, z - d / 2 - 3, Math.min(w, 4), 6, h);
  };
  const span = (x: number, z: number, w: number, d = 4, h = 4.5) => add('bridge', x, z, w, d, 0.55, h);
  const core = (x: number, z: number) => objectives.push(point(x, z));
  const lane = (target: number, ...coords: [number, number][]) => {
    // Keep sockets and merge points exact. Interior turns shift slightly with the seed.
    const path = coords.map(([x, z], i) =>
      point(x + (i > 0 && i < coords.length - 1 ? (rand() - 0.5) * 0.8 : 0), z),
    );
    path.push({ ...objectives[target] });
    lanes.push(path);
    routes.push(target);
  };
  const controls = (...list: [number, number][]) => switches.push(...list.map(([x, z]) => point(x, z)));
  const springs = (...list: [number, number][]) => pads.push(...list.map(([x, z]) => point(x, z)));
  if (map === 10) {
    scene.spawn = point(0, -9);
    // Four groups of three open alcoves. The centre remains free for decorations.
    for (const x of [-14, 0, 14]) facilities.push(point(x, -21));
    for (const z of [-12, 0, 12]) facilities.push(point(-22, z));
    for (const x of [-14, 0, 14]) facilities.push(point(x, 21));
    for (const z of [12, 0, -12]) facilities.push(point(22, z));
    for (const p of facilities) {
      const side = Math.abs(p.x) > Math.abs(p.z);
      const dx = side ? -Math.sign(p.x) : 0,
        dz = side ? 0 : -Math.sign(p.z);
      scene.npcs.push({ ...p, yaw: Math.atan2(dx, dz) });
      scene.visits.push({ ...point(p.x + dx * 2.2, p.z + dz * 2.2), yaw: Math.atan2(0 - dx, 0 - dz) });
    }
    targets.push(point(-16, 3), point(-16, 0), point(-16, -3), point(16, -12));
    for (const x of [-26, 26]) {
      for (const z of [-18, -6, 6, 18]) add('wall', x, z, 4, 1.8, 5);
      for (const z of [-24, 24]) add('roof', x, z, 4, 5, 0.65, 4.2);
    }
    for (const x of [-7, 7]) for (const z of [-25, 25]) add('wall', x, z, 1.8, 6, 5);
    for (const x of [-22, 22]) for (const z of [-12, 0, 12]) add('roof', x, z, 8, 7, 0.55, 4.3);
    for (const x of [-14, 0, 14]) for (const z of [-22, 22]) add('roof', x, z, 11, 8, 0.55, 4.3);
    // Keep the central doorways open. Each post meets the exact underside
    // of its roof, leaving a clear path from the courtyard to the facility.
    const alcove = (x: number, z: number, w: number, d: number) =>
      solids.push({ ...point(x, z), kind: 'wall', w, d, h: 4.3, alcove: true });
    for (const sign of [-1, 1]) {
      for (const x of [-14, 0, 14]) {
        alcove(x, sign * 26.55, 11, 2.9);
        for (const side of [-1, 1]) alcove(x + side * 5.11, sign * 18.41, 0.78, 0.82);
      }
      for (const z of [-12, 0, 12]) {
        alcove(sign * 26.55, z, 2.9, 7);
        for (const side of [-1, 1]) alcove(sign * 18.41, z + side * 3.11, 0.82, 0.78);
      }
    }
    // The four courtyard trees use dedicated scenery rather than wall art.
    for (const x of [-4.44, 4.44])
      for (const z of [-9.51, 9.51])
        solids.push({ ...point(x, z), kind: 'wall', w: 0.54, d: 0.54, h: 2.45, alcove: true });
    springs([-16, -17], [16, 17]);
    secrets.push(point(-26, 24, 4.85), point(26, -24, 4.85));
    return scene;
  }
  if (map === 0) {
    core(0, -14);
    // A flanking sortie, an elevated assault, and an eastern breach near the stronghold.
    // The portcullis diverts the west column across the north court to the other crossing.
    if (side) lane(0, [-24, 14], [-16, 14], [-8, 17], [6, 17], [7, 9], [7, -2], [0, -5]);
    else lane(0, [-24, 14], [-16, 14], [-7, 9], [-7, -2], [0, -5]);
    lane(0, [12, 24], [12, 13], [7, 9], [7, -2], [0, -5]);
    lane(0, [24, -5], [16, -5], [9, -4], [0, -5]);
    perch(-16, 6, 4.55, 5, 6);
    perch(16, 6, 4.55, 5, 6);
    span(0, 6, 27, 3, 4);
    add('wall', 0, 13, 5, 3, 3.8);
    controls([-4, -7]);
    // Leave the entire launch plate clear of the canal's stone lip.
    springs([-12, -2.35], [12, -2.35]);
    secrets.push(point(0, 13, 3.8));
  } else if (map === 1) {
    core(0, -15);
    lane(0, [-25, 12], [-15, 12], [-8, 6], [-8, -5], [-3, -10]);
    if (side) lane(0, [0, 25], [0, 17], [-12, 12], [-8, 6], [-8, -5], [-3, -10]);
    else lane(0, [0, 25], [0, 10], [4, 2], [4, -7]);
    lane(0, [25, 15], [17, 15], [9, 5], [4, 2], [4, -7]);
    perch(-17, -2, 4.5);
    perch(17, -2, 4.5);
    span(-6, 8, side ? 19 : 7, 3, 3.95);
    add('wall', 8, 17, 5, 4, 4.7);
    if (side) span(-14, 6, 4, 12, 3.95);
    controls([4, -10]);
    springs([-13, -6], [13, -6]);
    secrets.push(point(8, 17, 4.7));
  } else if (map === 2) {
    core(0, -15);
    for (const s of [-1, 1]) {
      lane(0, [s * 12, 29], [s * 12, 16], [s * 7, 8], [s * 7, -7]);
      lane(0, [s * 29, -7], [s * 22, -7], [s * 17, -2], [s * 7, -2], [s * 7, -7]);
      perch(s * 18, 10, 5.25);
      add('wall', s * 18, -18, 4, 6, 3);
      span(s * 11, 9, 13, 3, 4.7);
    }
    add('platform', 0, 9, 9, 7, 5.25);
    add('ramp', 0, 1.5, 4, 8, 5.25);
    controls([3, -8]);
    springs([-13, -12], [13, -12]);
    secrets.push(point(-18, -18, 3));
  } else if (map === 3) {
    core(-10, -13);
    core(10, -13);
    for (const s of [-1, 1]) {
      const t = s < 0 ? 0 : 1;
      lane(t, [s * 30, 14], [s * 20, 14], [s * 15, 4], [s * 10, 0], [s * 10, -6]);
      lane(t, [s * 6, 30], [s * 6, 18], [s * 10, 11], [s * 10, -6]);
      perch(s * 22, 2, 4.85);
      span(s * 11.5, 4.4, 18, 4, 4.3);
      add('wall', s * 19, -16, 3.5, 6, 4);
    }
    perch(0, 15, 4.85, 5, 21);
    controls([0, -4]);
    springs([-15, -8], [15, -8]);
    secrets.push(point(0, 23, 4.85));
  } else if (map === 4) {
    core(-9, -16);
    core(9, -16);
    for (const s of [-1, 1]) {
      const t = s < 0 ? 0 : 1;
      lane(t, [s * 31, -2], [s * 21, -2], [s * 15, -8]);
      if (side) lane(t, [s * 10, 31], [s * 10, 12], [s * 9, -4]);
      else lane(t, [s * 10, 31], [s * 10, 13], [s * 21, 8], [s * 21, -2], [s * 15, -8]);
      if (!side) add('ice', s * 10, 6, 6, 2.4, 3.3);
      perch(s * 25, 14, 4.55);
      span(s * 14, -6, 16, 2.8, 4.5);
    }
    add('wall', 0, -24, 5, 5, 3.3);
    lane(1, [0, 31], [0, 8], [2, -7]);
    springs([-16, 4], [16, 4]);
    controls([0, -12]);
    secrets.push(point(0, -24, 3.3));
  } else if (map === 5) {
    core(-11, -15);
    core(11, -15);
    for (const s of [-1, 1]) {
      const t = s < 0 ? 0 : 1;
      lane(t, [s * 13, 34], [s * 13, 19], [s * 8, 12], [s * 8, 0], [s * 14, -5]);
      lane(t, [s * 34, 5], [s * 23, 5], [s * 18, -5], [s * 14, -5]);
      perch(s * 26, 17, 5, 6, 6);
      add('wall', s * 20, -18, 6, 4, 3);
      span(s * 14, 2, 22, 4, 4.45);
    }
    lane(0, [0, -34], [0, -26], [-8, -21]);
    perch(0, 14, 5, 7, 29);
    controls([4, -7]);
    springs([-17, 9], [17, 9], [0, -21]);
    secrets.push(point(0, 26, 5));
  } else if (map === 6) {
    core(-9, -16);
    core(9, -16);
    for (const s of [-1, 1]) {
      const t = s < 0 ? 0 : 1;
      const straight = Number(s > 0) === side;
      lane(t, [s * 35, 14], [s * 24, 14], [s * 14, 6], [s * 14, -4]);
      lane(t, [s * 21, 35], [s * 21, 23], [s * 14, 6], [s * 14, -4]);
      if (straight) lane(t, [s * 6, 35], [s * 6, 12], [s * 6, -7]);
      else lane(t, [s * 6, 35], [s * 6, 23], [s * 18, 18], [s * 14, 6], [s * 14, -4]);
      perch(s * 23, -6, 4.8);
      if (straight) span(s * 11, -3, 20, 3.5, 4.25);
      else span(s * 18, 5, 3.5, 23, 4.25);
    }
    perch(0, 10, 4.8, 4, 20);
    controls([0, -12]);
    springs([-16, 13], [16, 13], [0, -19]);
    secrets.push(point(0, 17, 4.8));
  } else if (map === 7) {
    core(-14, -10);
    core(14, -10);
    core(0, 8);
    for (const s of [-1, 1]) {
      const t = s < 0 ? 0 : 1;
      lane(t, [s * 37, 9], [s * 23, 9], [s * 16, 2]);
      lane(t, [s * 20, -37], [s * 20, -24], [s * 14, -18]);
      lane(2, [s * 21, 37], [s * 21, 25], [s * 9, 13]);
      perch(s * 25, -4, 4.75, 6, 8);
      span(s * 13.5, -3, 17, 4, 4.2);
      add('wall', s * 10, 24, 5, 4, 3.6);
    }
    lane(2, [0, 37], [0, 19]);
    perch(0, -2, 4.75, 10, 4);
    scene.spawn = point(0, -14);
    controls([0, -11.5]);
    springs([-9, 2], [9, 2], [0, 15]);
    secrets.push(point(10, 24, 3.6));
  } else if (map === 8) {
    core(-15, -12);
    core(15, -12);
    core(0, 11);
    for (const s of [-1, 1]) {
      const t = s < 0 ? 0 : 1;
      lane(t, [s * 42, -16], [s * 30, -16], [s * 24, -12]);
      lane(t, [s * 12, -42], [s * 12, -31], [s * 18, -23]);
      lane(t, [s * 42, 18], [s * 26, 12], [s * 19, 3], [s * 19, -4]);
      lane(2, [s * 10, 42], [s * 10, 27], [s * 4, 20]);
      add('lift', s * 10, 0, 6, 7, Number(s > 0) === side ? 5 : 0.45);
      span(s * 21, 0, 16, 4, 4.45);
      perch(s * 32, 0, 5, 6, 6);
      add('wall', s * 10, 14, 4, 4, 4);
    }
    springs([-25, 7], [25, 7], [0, -23], [0, 20]);
    controls([0, 0]);
    secrets.push(point(-10, 14, 4));
  } else if (map === 9) {
    core(-16, -13);
    core(16, -13);
    core(-16, 13);
    core(16, 13);
    const linked = side === ((state >> 1) & 1);
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        const c = Number(t > 0) * 2 + Number(s > 0);
        lane(c, [s * 45, t * 24], [s * 32, t * 24], [s * 27, t * 14]);
        lane(c, [s * 21, t * 45], [s * 21, t * 34], [s * 13, t * 25]);
        perch(s * 34, t * 10, 5, 6, 6);
        span(s * 22, t * 18, 21, 3.2, 4.45);
        add('wall', s * 8, t * 10, 3.5, 5, 4);
      }
      lane((s > 0 ? 2 : 0) + Number(linked), [0, s * 45], [0, s * 32], [linked ? 12 : -12, s * 24]);
    }
    springs([-15, 0], [15, 0], [0, 20], [0, -20]);
    controls([-6, 0], [6, 0]);
    secrets.push(point(8, 10, 4), point(-8, -10, 4));
  }
  approaches(scene, map);
  return scene;
}

/** A level portal sill, optional raised aqueduct and an actual walkable stair.
 * All measurements are shared by combat, prediction, construction, navigation and art. */
function approaches(scene: Layout, map: number) {
  const b = scene.bounds;
  function section(
    approach: NonNullable<Solid['approach']>,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    y = 0,
  ) {
    const kind = approach === 'steps' ? 'ramp' : approach === 'landing' ? 'platform' : 'bridge';
    scene.solids.push({ ...point(x, z, y), approach, kind, w, d, h });
  }
  function channel(x: number, z: number, w: number, d: number) {
    scene.water.push({ ...point(x, z, 0.23), w, d });
  }
  function upper(x: number, run: number, height: number, bridge = 0, width = 5.8) {
    const sill = 2.4;
    section('landing', x, b - sill / 2, width, sill, height);
    if (bridge) {
      channel(x, b - sill - bridge / 2, width + 7.8, bridge - 1.2);
      section('crossing', x, b - sill - bridge / 2, width, bridge, 0.62, height - 0.62);
    }
    const top = b - sill - bridge;
    section('steps', x, top - run / 2, width, run, height);
    // Keep stair landings and bridge ends at exact, seed-independent sockets.
    const lane = scene.lanes.find(([p]) => p.x === x && p.z === b)!;
    const knots = [point(x, b - sill, height)];
    if (bridge) knots.push(point(x, top, height));
    if (lane[1].z < top - run - 0.5) knots.push(point(x, top - run));
    else lane[1] = point(x, top - run);
    lane.splice(1, 0, ...knots);
  }
  function ford(x: number, z: number, length: number, depth: number, acrossX = true) {
    channel(x, z, acrossX ? depth : length, acrossX ? length : depth);
    section('crossing', x, z, acrossX ? depth + 1.6 : 5, acrossX ? 5 : depth + 1.6, 0.42);
  }
  switch (map) {
    case 0:
      upper(12, 9.5, 6.3);
      channel(0, 1.35, 26, 4.35);
      for (const x of [-7, 7]) section('crossing', x, 1.35, 5.2, 6.1, 0.42);
      break;
    case 1:
      upper(0, 5.6, 3.35);
      ford(-20, 12, 16, 5.8);
      break;
    case 2:
      upper(-12, 9.7, 5.45);
      for (const sign of [-1, 1]) ford(sign * 24.5, -7, 14, 5.2);
      break;
    case 3:
      upper(6, 9.6, 5.15);
      ford(-25, 14, 16, 5.6);
      break;
    case 4:
      upper(0, 9.5, 5.6, 8.5);
      ford(26, -2, 13, 5.8);
      break;
    case 5:
      upper(13, 7.3, 4.5, 5.3);
      ford(-29, 5, 14, 6);
      break;
    case 6:
      upper(-21, 9.6, 5.6);
      upper(21, 9.6, 5.6);
      for (const s of [-1, 1]) ford(s * 14, 1.2, 10.8, 5.6, false);
      break;
    case 7:
      upper(0, 8.8, 5.3, 6.8);
      ford(30, 9, 13, 6.8);
      break;
    case 8:
      upper(-10, 7.2, 4.2, 5.4);
      upper(10, 9.2, 5.3);
      ford(36, -16, 16, 7.2);
      break;
    case 9:
      upper(0, 10.6, 6.1);
      upper(21, 8.6, 4.8);
      upper(-21, 8.6, 4.8);
      for (const s of [-1, 1]) ford(s * 38, -24, 16, 7.6);
      break;
  }
  for (const lane of scene.lanes) for (const p of lane) p.y = approachHeight(scene, p.x, p.z);
}
