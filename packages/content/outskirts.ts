import { outskirtsDetail } from './districts';
import type { Layout, Point } from './layout';
import type { Terrain } from './terrain';

/** Survey from the old gatehouse towards the edge of the region. All distances
 * are metres. The two sides of a pass are measured along its transverse axis.
 * Keeping the inner district at its original scale preserves its jump distances,
 * headroom, shortcuts and tower sightlines. */
type Route = [
  lowBank: number,
  highBank: number,
  gate: number,
  bendHeight: number,
  gateHeight: number,
  shape: 'avenue' | 'pass' | 'bridge' | 'ridge',
];

const approaches: [depth: number, roads: Route[]][] = [
  // Emberfall. The south-west market leads to the barracks. From the
  // northern bell tower, a viaduct overlooks the two terraces below.
  [
    24,
    [
      [-14, 20, -7, 0, 3.8, 'avenue'],
      [-14, 22, -6, 6.3, 9.5, 'bridge'],
      [-20, 13, 6, 5.2, 1.6, 'ridge'],
    ],
  ],
  // Verdant Ruins. River islands, a rocky spine and the fallen orchard.
  [
    24,
    [
      [-10, 21, -2, 0, 2.8, 'bridge'],
      [-20, 13, -13, 6, 2.25, 'pass'],
      [-14, 19, -9, 0, 4.25, 'avenue'],
    ],
  ],
  // Brasswater. Two millraces at different heights and a lower lock.
  [
    26,
    [
      [-28, -3, -23, 5.45, 8.6, 'bridge'],
      [-25, 16, 8, 3.75, 0, 'ridge'],
      [0, 27, 21, 0, 3.8, 'avenue'],
      [-24, 21, 14, 0, 0, 'bridge'],
    ],
  ],
  // Lantern Quarry. Two mine entrances approach through narrow ledges.
  [
    27,
    [
      [-16, 27, -8, 0, 4.2, 'avenue'],
      [-26, -1, -21, 7.8, 5, 'pass'],
      [-6, 27, 4, 1.5, 5.6, 'ridge'],
      [1, 21, 16, 2.1, 6.5, 'pass'],
    ],
  ],
  // Frostveil. Three separate summits separated by split glacier cliffs.
  [
    29,
    [
      [-24, 18, -17, 3.6, 7.8, 'ridge'],
      [-30, -6, -24, 7.6, 11, 'pass'],
      [-13, 25, 19, 0, 4.4, 'avenue'],
      [6, 28, 22, 7.6, 3.25, 'ridge'],
      [-5, 5, 0, 7.6, 12, 'pass'],
    ],
  ],
  // Foundry. A high service ring above descending slag and coal roads.
  [
    29,
    [
      [-31, -1, -25, 4.5, 1.5, 'ridge'],
      [-19, 26, -11, 0, 4.3, 'avenue'],
      [1, 26, 21, 10.1, 6.6, 'pass'],
      [-13, 25, -5, 6, 9.75, 'bridge'],
      [-23, 14, -17, 2.8, 0, 'pass'],
    ],
  ],
  // Galehook. Cliffs over the windward sea and two low fishing coves.
  [
    30,
    [
      [-22, 25, -12, 0, 2.75, 'bridge'],
      [-34, -18, -29, 4.8, 8.85, 'ridge'],
      [-14, -1, -9, 7, 3.25, 'pass'],
      [-10, 31, 24, 0, 4.3, 'avenue'],
      [15, 34, 29, 8, 11.5, 'bridge'],
      [1, 13, 8, 1.2, 4.75, 'pass'],
    ],
  ],
  // Observatory. Broken orbital galleries around the central planetarium.
  [
    31,
    [
      [-24, 25, -16, 4.4, 8, 'pass'],
      [-32, -4, -26, 4, 0, 'ridge'],
      [-35, -11, -30, 7.5, 4.2, 'bridge'],
      [-15, 25, -6, 0, 4.35, 'avenue'],
      [3, 30, 24, 0, 3.4, 'bridge'],
      [12, 35, 29, 4.25, 0, 'pass'],
      [-8, 8, -2, 6.6, 10.8, 'ridge'],
    ],
  ],
  // Crown of Chains. Outlying gaols ring the two great lift shafts.
  [
    33,
    [
      [-38, -1, -31, 3.6, 7.5, 'ridge'],
      [-35, 0, -28, 8.5, 5.5, 'bridge'],
      [2, 37, 31, 5.4, 9.7, 'pass'],
      [-30, -6, -24, 8.8, 5.1, 'ridge'],
      [-33, -2, -8, 0, 4.2, 'bridge'],
      [3, 34, 28, 0, 0, 'avenue'],
      [3, 38, 32, 8.5, 5, 'bridge'],
      [0, 34, 27, 5.5, 9, 'pass'],
    ],
  ],
  // Rift Nexus. Four high shards above four low arcs and twin axial gates.
  [
    35,
    [
      [-42, -4, -12, 4, 0, 'pass'],
      [-41, -11, -34, 5.1, 9, 'ridge'],
      [5, 42, 13, 9, 12, 'bridge'],
      [-40, -10, -33, 0, 4.3, 'avenue'],
      [-9, 9, 2, 3.8, 8.2, 'pass'],
      [-42, -4, -32, 0, 3.5, 'bridge'],
      [11, 41, 33, 5, 1.2, 'pass'],
      [6, 40, 14, 6, 10, 'ridge'],
      [15, 41, 34, 3.9, 0, 'ridge'],
      [-8, 8, -2, 8, 11.85, 'pass'],
    ],
  ],
];

type Position = [number, number];
type Strip = [number, number, number, number];

/** One rotation for terrain, gaps, props and enemy waypoints. The two
 * horizontal edges own the corners so each square metre is counted once. */
function survey(t: Terrain, edge: number) {
  const horizontal = edge < 2;
  const sign = edge % 2 ? 1 : -1;
  function xy(u: number, v: number): Position {
    const out = sign * (t.b + u);
    return horizontal ? [out, v] : [v, out];
  }
  function strip(a: number, b: number, l: number, r: number): Strip {
    const [x, z] = xy((a + b) / 2, (l + r) / 2);
    return horizontal ? [x, z, b - a, r - l] : [x, z, r - l, b - a];
  }
  function cut(a: number, b: number, l: number, r: number) {
    if (r <= l || b <= a) return;
    const [x, z, w, d] = strip(a, b, l, r);
    t.cut(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  }
  function land(a: number, b: number, l: number, r: number, from: number, to = from) {
    if (from !== to) {
      const centre = (l + r) / 2;
      t.incline(...xy(a, centre), ...xy(b, centre), r - l, from, to);
    } else if (from > 0) t.shelf(...strip(a, b, l, r), from);
  }
  return { xy, strip, cut, land, horizontal };
}

function extend(t: Terrain, depth: number, plan: ReturnType<typeof survey>, path: Point[], route: Route) {
  const { xy, strip, cut, land, horizontal } = plan;
  const [lo, hi, gate, mid, top, shape] = route;
  const start = path[0];
  const entry = horizontal ? start.z : start.x;
  const y = start.y;
  const pass = shape === 'pass';
  const inner = pass ? 9 : 8;
  const crest = depth - 10;
  const end = depth - 3;
  const road: Position[] = [];
  if (shape === 'bridge') {
    // At low water the deck rises 42 cm above the towpath. An elevated
    // viaduct meets both landings flush and still carries a real collider.
    const level = Math.max(0.42, y);
    const thickness = Math.min(level, 0.62);
    const v = Math.round(entry * 4) / 4;
    const left = y > 0 ? v - 3 : lo,
      right = y > 0 ? v + 3 : hi;
    // Raised bridges span actual gaps. Do not leave a strip of ground
    // under the deck with neither a stair nor an exit.
    cut(0, inner, lo, left);
    cut(0, inner, right, hi);
    t.pool(...strip(1, inner - 1, left, right));
    t.block('bridge', ...strip(0.25, inner - 0.25, v - 3, v + 3), thickness, level - thickness, 'crossing');
    land(0, 0.25, left, right, y);
    land(inner - 0.25, inner, left, right, mid);
    road.push(xy(1, entry), xy(inner - 1, entry));
  } else {
    const a = pass ? Math.max(lo, Math.floor(entry) - 4) : lo;
    const b = pass ? Math.min(hi, Math.ceil(entry) + 4) : hi;
    cut(0, inner, lo, a);
    cut(0, inner, b, hi);
    land(0, inner, a, b, y, mid);
  }
  land(inner, crest, lo, hi, mid);
  // A pair of tangent quadratics makes the turn at the top of a climb
  // continuous. The entry and exit knots coincide with the physical seams.
  const centre = (inner + crest) / 2;
  const halfway = xy(centre, (entry + gate) / 2);
  road.push(
    ...t.bend(xy(inner, entry), xy(centre, entry), halfway),
    ...t.bend(halfway, xy(centre, gate), xy(crest, gate)).slice(1),
  );
  const shoulder = shape === 'avenue' ? 13 : shape === 'ridge' ? 6 : 9;
  const left = Math.max(lo, gate - shoulder),
    right = Math.min(hi, gate + shoulder);
  cut(crest, depth, lo, left);
  cut(crest, depth, right, hi);
  land(crest, end, left, right, mid, top);
  land(end, depth, left, right, top);
  road.push(xy(end, gate), xy(depth, gate));
  path.unshift(...road.reverse().map(([x, z]) => ({ x, z, y: 0 })));
}

/**
 * Expand an outdoor scene once, after its inner lanes exist. Prepend each outer approach in place
 * while preserving lane indices and destinations.
 */
export function outskirts(scene: Layout, t: Terrain, map: number) {
  const [depth, roads] = approaches[map];
  const { b } = t;
  scene.bounds = b + depth;
  const districts = scene.lanes.map((path, i) => {
    const { x, z } = path[0];
    const edge = Math.abs(x) === b ? (x > 0 ? 1 : 0) : z > 0 ? 3 : 2;
    return { path, route: roads[i], edge };
  });
  for (let edge = 0; edge < 4; edge++) {
    const plan = survey(t, edge);
    const limit = plan.horizontal ? b : scene.bounds;
    const side = districts.filter((q) => q.edge === edge).sort((a, b) => a.route[0] - b.route[0]);
    let cursor = -limit;
    for (const { path, route } of side) {
      plan.cut(0, depth, cursor, route[0]);
      extend(t, depth, plan, path, route);
      cursor = route[1];
    }
    plan.cut(0, depth, cursor, limit);
  }
  outskirtsDetail[map](t);
}
