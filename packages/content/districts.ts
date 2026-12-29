import type { Terrain } from './terrain';

/** Side routes between the approaches. The farms, mine workings and
 * galleries form part of the battlefield, including their roofs and returns. */
function market(t: Terrain) {
  const { bank, ledge, post, incline, shelf } = t;
  // A rear street joins all three doors in the southern ward to the
  // merchant square on the west. A lookout guards its blind corner.
  bank(-37, -31, -24, -14);
  bank(-32, -36, 11, -24);
  bank(11, -32, 24, -24);
  bank(-21, -40, -6, -36);
  ledge('ward', -37, -30, -32, -20, 5.75);
  ledge('ward', -28, -36, -20, -31, 6.8);
  ledge('ward', -14, -40, -6, -35, 4.35);
  ledge('ward', 6, -36, 11, -31.5, 6.1);
  // A climb past the south gate, high enough for a firing position on
  // either side of the low street.
  incline(-1, -30, 6, -30, 3, 0, 3.8);
  shelf(8.5, -30, 5, 3, 3.8);
  // The actual houses line the market. Leave both sides of the long
  // bend free for laying traps and ranged defenses.
  ledge('ward', -32, 0, -25, 6, 6.25);
  ledge('ward', -37, 17, -32, 20, 7.3);
  ledge('ward', -32, -12, -25, -7, 4.25);
  post('ward', -34.75, -11.75, 4.5, 4.5, 5.8);
  post('ward', 34.8, -16, 5.5, 8, 11.3);
  post('ward', 35.1, 10.5, 5.8, 5, 9.95);
  post('ward', 19, 35, 6, 6, 12.7);
}

function orchard(t: Terrain) {
  const { bank, post, crag, pool, walk } = t;
  // A second way into the grove through the flooded orchard's lower
  // cloister, across fallen pillars and the old masonry footway.
  bank(-39, -17, -15, -10);
  bank(-34, -25, -9, -14);
  bank(-28, -28, -18, -25);
  bank(-15, -21, 1, -15);
  pool(-19, -20.5, 6, 9);
  t.block('bridge', -19, -19, 8, 4.8, 0.42, 0, 'landing');
  crag(-25.5, -24, 4, 8, 0, 2.1, 6.2, [0.64, 0.53, 0.27, 0.25]);
  post('ward', -30, -17, 4.8, 5, 4.3);
  post('ward', -29, -5.5, 4, 3.5, 4.3);
  walk(-29.5, -10.875, 3.4, 7.25, 4.3);
  t.climb(-30, -19.5, 4.8, 7.1, 4.3);
  bank(-33, -27, -27, -25);
  // Two groves frame the river. The high road winds around a shrine.
  for (const [x, z, r, h] of [
    [-36, 18, 3, 5],
    [-35, -7, 2.2, 4.5],
    [35, 14, 3, 5.8],
    [29, -9, 3, 6.2],
    [32, 9, 1.5, 3.4],
    [36, -12, 2, 4.3],
    [-13, -22.3, 2, 3.8],
  ])
    post('grove', x, z, r, r, h);
  crag(9.25, 36.5, 7.5, 5, 0, 8.35, 12.71, [0.56, 0.63, 0.24, 0.31]);
}

function docks(t: Terrain) {
  const { bank, post, ledge, walk, climb } = t;
  // The lower warehouses flank a covered loading quay beyond the
  // starting bridge. A barge can float all the way to the east sluice.
  bank(18, -35, 39, -29);
  bank(29, -35, 43, -24);
  bank(29, -24, 30, -15);
  bank(34, -42, 46, -30);
  bank(41, -37, 48, -16);
  bank(41, -42, 48, -37);
  ledge('gable', 32, -34, 38, -29, 5.1);
  ledge('gable', 35, -42, 41, -37, 5.7);
  post('ward', 45, -31, 6, 5, 4.2);
  climb(45, -33.5, 4.2, 7, 4.2);
  post('ward', 45, -19, 5, 4, 4.2);
  walk(45, -24.75, 3.5, 7.5, 4.2);
  ledge('gable', 37, 15, 41, 21, 5);
  ledge('gable', 40, -15, 45, -10, 6.35);
  ledge('ward', 46, 5, 51, 9, 5.1);
  post('ward', -42, -20, 6, 10, 9.3);
  post('gable', -42, 13.25, 6, 5.5, 8.45);
  post('gable', 7, 41, 7, 8, 6.3);
  post('ward', -6, 42, 6, 6, 10.7);
}

function mine(t: Terrain) {
  const { bank, post, crag, walk } = t;
  // The abandoned excavation runs around the western ore cart.
  bank(-45, -28, -30, -16);
  bank(-42, -33, -20, -21);
  bank(-30, -24, -19, -14);
  bank(-49, -24, -45, -18);
  crag(-45, -21, 7, 6, 0, 3.3, 9.4, [0.38, 0.47, 0.23, 0.27]);
  crag(-30, -30, 6, 6, 0, 4.6, 13, [0.46, 0.38, 0.16, 0.28]);
  crag(-32, 0, 4, 9, 0, 3.8, 7.9, [0.31, 0.45, 0.26, 0.23]);
  crag(-41, 22, 6, 9, 0, 4.1, 12.3, [0.38, 0.61, 0.23, 0.16]);
  crag(42, -3, 7, 6, 0, 6.3, 10.84, [0.57, 0.48, 0.43, 0.22]);
  crag(42, 24, 7, 6, 0, 5.2, 10.9, [0.35, 0.49, 0.18, 0.32]);
  post('cliff', -36, -21, 5, 5, 4.7);
  post('cliff', -36, -7.75, 4, 5.5, 4.7);
  walk(-36, -14.5, 3.4, 8, 4.7);
  t.climb(-36, -23.5, 4.6, 7.5, 4.7);
}

function summit(t: Terrain) {
  const { bank, crag } = t;
  // Walk the shared saddle rather than descending to the valley.
  bank(-6, 41, -5, 46);
  t.shelf(-5.5, 43.5, 1, 5, 7.6);
  bank(5, 44, 6, 49);
  // A short traverse on the eastern rock face.
  t.shelf(5.5, 46.5, 1, 5, 7.6);
  crag(-45, 12, 10, 12, 0, 6.79, 14.2, [0.36, 0.41, 0.13, 0.2]);
  crag(-47, 3, 5, 5, 0, 5, 8.54, [0.53, 0.39, 0.33, 0.23]);
  crag(44, -9, 9, 8, 0, 3.7, 11.4, [0.55, 0.37, 0.18, 0.16]);
  crag(41, 20, 4, 8, 0, 2, 7.45, [0.42, 0.51, 0.19, 0.25]);
  crag(-9.5, 48, 4, 4, 0, 10.45, 14.8, [0.4, 0.51, 0.25, 0.19]);
}

function furnaces(t: Terrain) {
  const { post, bank, ledge, climb, walk } = t;
  // The slag pans feed a second bank of boilers beside the western arm.
  // An inspection gallery crosses the coal carts, with stairs at the back.
  bank(-46, -33, -30, -19);
  bank(-46, -37, -31, -28);
  bank(-41, -37, -26, -23);
  post('kiln', -35, -28, 6, 7, 8.75);
  post('flue', -30, -34, 3, 4, 8.95);
  post('ward', -40, -13, 5, 6, 5);
  post('ward', -40, 13, 5, 6, 5);
  walk(-40, 0, 3.8, 20, 5);
  climb(-40, -16, 3.8, 8, 5);
  ledge('ward', -50, 18, -43, 26, 6.65);
  post('kiln', -49, -16, 6, 6, 6.74);
  post('kiln', -6, 48, 8, 8, 11.7);
  post('flue', 6, 49, 5, 8, 15.2);
  post('kiln', 46, 21, 6, 8, 11.45);
  post('ward', 50, -10, 5, 5, 10.22);
  post('flue', 7, -49, 5, 5, 10.4);
  post('ward', -19, -45.5, 8, 4, 7.8);
}

function cove(t: Terrain) {
  const { bank, crag, post, incline, walk, climb } = t;
  // The windward islands link high above the inlet. A second low beach
  // runs past the lighthouse to the southernmost edge of the landing.
  bank(-18, 45, -14, 50);
  incline(-18, 47.5, -14, 47.5, 5, 4.8, 7);
  bank(-62, -22, -55, -13);
  bank(-60, -29, -45, -22);
  bank(-55, -34, -43, -27);
  bank(-49, -38, -36, -29);
  bank(-40, -39, -31, -26);
  bank(-36, -37, -20, -28);
  bank(-32, -32, -18, -24);
  bank(-52, -42, -24, -30);
  bank(-26, -40, -14, -32);
  bank(-46, -36, -29, -26);
  bank(-58, -30, -42, -22);
  crag(-53, -27, 6, 5, 0, 2.1, 7.5, [0.54, 0.42, 0.29, 0.26]);
  crag(-45, -35, 7, 5.5, 0, 2.4, 6.4, [0.38, 0.38, 0.29, 0.26]);
  crag(-49, 21, 10, 8, 0, 4.3, 9, [0.42, 0.51, 0.36, 0.25]);
  crag(-52, -20, 6, 4, 0, 2.4, 5.85, [0.57, 0.41, 0.13, 0.24]);
  crag(-31.5, 46, 5, 4, 0, 6.7, 10.3, [0.38, 0.45, 0.21, 0.23]);
  crag(17, 50, 4, 6, 0, 10.7, 13.2, [0.53, 0.39, 0.19, 0.3]);
  crag(42, 27, 9, 8, 0, 3, 7.8, [0.52, 0.38, 0.29, 0.24]);
  crag(52, -5, 6, 9, 0, 2.6, 4.3, [0.28, 0.39, 0.29, 0.34]);
  post('mast', -39, -32, 5, 5, 8.25);
  post('cliff', -34, -34, 4, 6, 3.8);
  post('cliff', -22, -34, 4, 6, 3.8);
  walk(-28, -34, 8, 3, 3.8);
  climb(-34, -37, 4, 6.5, 3.8);
  bank(-37, -46, -30, -37);
  // A pair of stone tines carry a sail at the eastern shore.
  post('mast', 41, -5, 5, 5, 6.7);
  post('mast', 52.5, 6, 4.4, 4.4, 5.4);
}

function cloister(t: Terrain) {
  const { bank, incline, post } = t;
  // The three northern galleries converge on the meridian, while the
  // southern ring has a long eastbound descent to the flooded gate.
  bank(-11, 49, -8, 54);
  incline(-11, 51.5, -8, 51.5, 5, 7.5, 6.6);
  bank(8, 52, 12, 57);
  incline(8, 54.5, 12, 54.5, 5, 6.6, 4.25);
  bank(-4, -56, 3, -49);
  incline(-4, -52.5, 3, -52.5, 7, 4, 0);
  for (const [x, z, r, h] of [
    [-52, -20, 5.5, 9.5],
    [-54, 21, 6.6, 12.5],
    [-17, 54, 4, 12.2],
    [15.5, 49, 4, 10.3],
    [53, -12, 5, 7.2],
    [52, 20, 6, 9.15],
    [-9, -49, 5, 8.2],
    [8, -54, 5, 6],
  ])
    post('ward', x, z, r, r, h);
}

function prisons(t: Terrain) {
  const { bank, incline, post } = t;
  // Two crossways above the gallows shorten a defender's run to a
  // neighbouring gate. The lifts still control the central crossing.
  bank(-6, 56, 0, 62);
  incline(-6, 59, 0, 59, 6, 8.8, 5.5);
  bank(-64, -1, -58, 2);
  incline(-61, -1, -61, 2, 6, 3.6, 5.4);
  for (const [x, z, h] of [
    [-55, -33, 10.4],
    [-55, -8, 8.4],
    [-60, 10, 12.4],
    [-55, 32, 12.3],
    [-29, -56, 14.4],
    [-5, -57, 16.3],
    [29, -54, 7.1],
    [9, -61, 8.9],
    [-25, 54, 13.6],
    [5, 55, 10.2],
    [31, 55, 12.5],
    [60, -30, 8.4],
    [55, -6, 9.2],
    [60, 8, 13.5],
    [53, 31, 16.6],
  ])
    post('chain', x, z, 4.75, 4.75, h);
}

function shards(t: Terrain) {
  const { bank, incline, post, crag } = t;
  // Five unstable bridges let a party defend adjacent portals from the
  // same outer island without running back past all four Heartstones.
  bank(-69, -4, -62, 5);
  incline(-65.5, -4, -65.5, 5, 7, 4, 9);
  bank(56, -4, 62, 6);
  incline(59, -4, 59, 6, 6, 0, 6);
  bank(-11, -68, -9, -63);
  incline(-11, -65.5, -9, -65.5, 5, 5.1, 3.8);
  bank(9, -61, 11, -56);
  incline(9, -58.5, 11, -58.5, 5, 3.8, 5);
  bank(8, 60, 15, 67);
  incline(8, 63.5, 15, 63.5, 7, 8, 3.9);
  for (const [x, z, h] of [
    [-60, -10, 10.2],
    [60, 10, 12.7],
    [-34, -58, 11.6],
    [17, -66, 12.4],
    [-15, 66, 8.6],
    [30, 57, 9.5],
    [64, -14, 7.2],
    [-61, 35, 15.6],
  ])
    post('rift', x, z, 5.6, 5.6, h);
  crag(-65, -36, 8, 12, 0, 8.5, 16, [0.51, 0.63, 0.24, 0.17]);
  crag(-35, 58, 8, 6, 0, 5, 9.25, [0.45, 0.38, 0.18, 0.21]);
  crag(61, 36, 9, 8, 0, 11.56, 16.5, [0.52, 0.41, 0.29, 0.13]);
  crag(36, -58, 10, 5, 0, 7.6, 12.4, [0.39, 0.51, 0.21, 0.32]);
}

/**
 * Adds the outer district’s landmarks and collision to an extended route network, in outdoor map
 * order.
 */
export const outskirtsDetail = [
  market,
  orchard,
  docks,
  mine,
  summit,
  furnaces,
  cove,
  cloister,
  prisons,
  shards,
];
