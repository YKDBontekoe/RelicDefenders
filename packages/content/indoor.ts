import { ModeId } from './ids';
import type { Layout, Solid } from './layout';
import type { Terrain } from './terrain';

/** Mode ID that selects an interior while preserving the regional boss, equipment table and save key. */
export const indoorSiege = ModeId.IndoorSiege;
/**
 * Interior plans by region. Half-extents and ceilings use metres. Each formation step names the gates
 * that share one enemy pack.
 */
export const indoorSites = [
  {
    name: 'Crown Hall',
    briefing: 'Stop two columns on the castle stairs, then cover both side gates.',
    halfWidth: 14,
    halfDepth: 20,
    ceiling: 14,
    gates: 3,
    objectives: 1,
    // Two columns down the stairs, then the two flanks.
    formation: [[0], [0], [1, 2], [0], [2], [1, 0]],
    mechanic:
      'Turn the lion seal to funnel the west guard through the central aisle or send them down the flank.',
    choices: ['West aisle', 'Central aisle'],
    roster: [0, 1, 3, 8, 10, 14],
    weather: 'Candlelight',
  },
  {
    name: 'Briar Cloister',
    briefing: 'The north guard gets a head start on the longer path around the tree.',
    halfWidth: 17,
    halfDepth: 17,
    ceiling: 13,
    gates: 3,
    objectives: 1,
    // The long north route gets a head start on each shorter side route.
    formation: [[2], [0], [2], [1], [0, 1]],
    mechanic: 'Turn the blossom dial to guide the north guard toward your stronger staircase.',
    choices: ['West bower', 'East bower'],
    roster: [0, 4, 6, 9, 15, 2],
    weather: 'Petals',
  },
  {
    name: 'Tidewheel Cistern',
    briefing: 'Follow the attack around the island, then watch for a rush from opposite banks.',
    halfWidth: 19,
    halfDepth: 15,
    ceiling: 11,
    gates: 4,
    objectives: 1,
    // Rotate around the island, then attack the two bridges together.
    formation: [[0], [3], [2], [1], [0, 2], [1, 3]],
    mechanic:
      'Hold the island on four fronts. Cool your artillery or run a charge across both sets of bridges.',
    choices: ['Cool artillery', 'Charge channel'],
    roster: [0, 10, 3, 1, 18, 19],
    weather: 'Mist',
  },
  {
    name: 'Prism Crypt',
    briefing: 'Two gates can strike the same Heartstone. Follow the tracks to see which one is in danger.',
    halfWidth: 16,
    halfDepth: 21,
    ceiling: 15,
    gates: 4,
    objectives: 2,
    // A flanking squad joins a straight push on the same Heartstone.
    formation: [
      [3, 0],
      [1, 2],
      [0, 2],
      [3, 0],
      [1, 2],
      [1, 3],
    ],
    mechanic: 'Flanking packs cross in the central vault. Switch the ore cart to the track that needs help.',
    choices: ['West track', 'East track'],
    roster: [0, 9, 17, 14, 6, 15],
    weather: 'Crystal dust',
  },
];

/** Links a chamber collider to its matching cutaway geometry. */
export type IndoorPiece = 'wall' | 'ceiling' | 'pier' | 'tree' | 'wheel' | 'arch' | 'prism';
const sides = [-1, 1];
// Leave the portal bowl just inside the wall, behind the spawning body.
const threshold = 1.82;

function enclose(t: Terrain, map: number) {
  const { halfWidth: x, halfDepth: z, ceiling: h } = indoorSites[map];
  if (x < t.b) {
    t.cut(-t.b, -z, -x, z);
    t.cut(x, -z, t.b, z);
  }
  if (z < t.b) {
    t.cut(-t.b, -t.b, t.b, -z);
    t.cut(-t.b, z, t.b, t.b);
  }
  function piece(tag: IndoorPiece, x: number, z: number, w: number, d: number, height = h, y = 0) {
    const kind: Solid['kind'] = y ? 'roof' : 'wall';
    t.block(kind, x, z, w, d, height, y).indoor = tag;
  }
  // Keep the inside face at the edge of the floor. Even the portal
  // recesses are solid to shots and third-person camera sweeps.
  for (const sign of sides) {
    piece('wall', sign * (x + 0.5), 0, 1, z * 2, h);
    piece('wall', 0, sign * (z + 0.5), x * 2 + 2, 1, h);
  }
  piece('ceiling', 0, 0, x * 2, z * 2, 0.6, h);
  return piece;
}

type Place = ReturnType<typeof enclose>;

function crownHall(t: Terrain, put: Place) {
  const { lane, pin, bend } = t;
  t.cores([0, -15]);
  t.spawn(0, -10.6);
  // Keep the solid lever beside the west lane in both gate positions.
  t.controls([-3.3, -4.75]);
  t.cache(11.6, -16.9, 0);
  // A high breach faces the throne. The chequered transepts on either
  // side of the colonnade remain passable whichever aisle is marked.
  t.shelf(0, 16.5, 8.6, 7, 2.45);
  t.block('ramp', 0, 9, 8.6, 8, 2.45, 0, 'steps');
  for (const sign of sides) for (const z of [-11, -2, 7, 16]) put('pier', sign * 5.65, z, 1.49, 1.49);
  lane(0, pin(0, 20 - threshold), pin(0, 13), pin(0, 5), pin(0, -8));
  const turn = t.side ? 2.5 : -6.5;
  lane(
    0,
    pin(-14 + threshold, 11.5),
    ...bend([-11, 11.5], [-9.5, 11.5], [-9.5, 10]),
    ...bend([-9.5, turn + 2], [-9.5, turn], [-7.3, turn]),
    ...bend([-3, turn], [0, turn], [0, turn - 3]),
  );
  lane(
    0,
    pin(14 - threshold, 11.5),
    ...bend([11, 11.5], [9.5, 11.5], [9.5, 10]),
    ...bend([9.5, -4.5], [9.5, -6.5], [7.3, -6.5]),
    ...bend([3.5, -6.5], [0, -6.5], [0, -11]),
  );
}

function cloister(t: Terrain, put: Place) {
  const { lane, pin, bend } = t;
  const h = 2.16;
  t.shelf(0, -13.5, 22, 7, h);
  t.cores([0, -14.5, h]);
  t.spawn(-6.9, -11.3, h);
  t.controls([0, -5.7]);
  t.cache(0, 8.5, 0);
  put('tree', 0, 1.2, 5.1, 5.1);
  for (const sign of sides) {
    const x = sign * 7;
    for (const z of [-6.4, 8]) put('pier', sign * 12.6, z, 1.4, 1.4);
    const stair = t.block('ramp', x, -6.6, 5.6, 6.8, h, 0, 'steps');
    stair.grade = { axis: 'z', low: h, high: 0 };
    lane(
      0,
      pin((17 - threshold) * sign, 1.2),
      ...bend([10 * sign, 1.2], [x, 1.2], [x, -1.6]),
      ...ascent(sign),
    );
  }
  // The moving route is always the third gate. Existing enemies, wave
  // forecasts and Scout selections retain their lane index on a switch.
  const sign = t.side ? 1 : -1;
  const x = sign * 7;
  lane(
    0,
    pin(0, 17 - threshold),
    ...bend([0, 14.5], [0, 11], [sign * 3, 11]),
    ...bend([sign * 4, 11], [x, 11], [x, 8]),
    pin(x, -1.6),
    ...ascent(sign),
  );
  function ascent(side: number) {
    const x = side * 7;
    return [pin(x, -3.2), pin(x, -10), ...bend([x, -10.6], [x, -14.5], [side * 3, -14.5])];
  }
}

function cistern(t: Terrain, put: Place) {
  t.cores([0, 0]);
  t.spawn(2.31, -6.12);
  t.controls([3.1, 0]);
  t.cache(-16, -10, 0);
  for (const sign of sides) {
    // Both sluices line up with the live strikes in tickMap. There is a
    // second bridge on each side so players can circle behind a breach.
    const x = sign * 7,
      z = -sign * 6.5;
    t.pool(x, 0, 4, 30);
    for (const y of [-6.5, 6.5]) t.cross(x, y, 5.6, 4.5);
    put('wheel', 14.4 * sign, 0, 3.9, 5.8, 7.5);
    for (const y of [-11.6, 11.6]) put('pier', 11.8 * sign, y, 1.55, 1.55);
    t.lane(
      0,
      t.pin(sign * (19 - threshold), z),
      t.pin(sign * 10.1, z),
      t.pin(sign * 4, z),
      ...t.bend([sign * 2.7, z], [0, z], [0, -sign * 3]),
    );
    t.lane(0, t.pin(0, (15 - threshold) * sign), t.pin(0, 3 * sign));
  }
}

function crypt(t: Terrain, put: Place) {
  const { lane, bend, pin } = t;
  t.cores([-10, -15], [10, -15]);
  t.spawn(-1.35, -11);
  t.controls([0, -7.5]);
  t.cache(0, 17.5, 0);
  // One gallery above three independent ground passages. The outer
  // tracks run straight. The flank gates cross to the opposite reliquary.
  put('arch', 0, -1.7, 32, 3.4, 9.5, 5.5);
  for (const sign of sides) {
    const x = 10 * sign;
    const own = sign > 0 ? 1 : 0;
    put('pier', 5.1 * sign, -1.7, 3.6, 3.4, 5.5);
    put('pier', 14.8 * sign, -1.7, 2.4, 3.4, 5.5);
    put('prism', 4.5 * sign, 12.9, 4, 4, 6.8);
    put('prism', 4.6 * sign, -16, 2.9, 3.7, 4.5);
    lane(own, pin(x, 21 - threshold), pin(x, 5.5), pin(x, -9));
    lane(
      1 - own,
      pin((16 - threshold) * sign, 5.5),
      pin(x, 5.5),
      ...bend([4.3 * sign, 5.5], [0, 5.5], [0, 1]),
      ...bend([0, -3.5], [0, -6.3], [-3 * sign, -7.5]),
      ...bend([-6 * sign, -8.7], [-x, -10.3], [-x, -13]),
    );
  }
}

const plans = [crownHall, cloister, cistern, crypt];
/**
 * Enclose the supplied scene and populate its gates and routes in place. The map must index an indoor
 * site and the terrain builder must belong to this scene.
 */
export function indoorLayout(scene: Layout, map: number, t: Terrain) {
  scene.indoor = true;
  plans[map](t, enclose(t, map));
}
