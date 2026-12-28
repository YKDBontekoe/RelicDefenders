import type { Terrain } from './terrain';
import { liftHeight, liftStop } from './lifts';

const both = [-1, 1] as const;

// Join runs by their surveyed edges. The outer wards mirror this grid
// across the meridian, so widths and heights stay aligned at both ends.
function terraces(t: Terrain, side = 1, end = 1) {
  return (left: number, bottom: number, right: number, top: number, height: number) =>
    t.shelf((side * (left + right)) / 2, (end * (bottom + top)) / 2, right - left, top - bottom, height);
}

/** Ore descends from the high casting floor. The western river gate has
 * to climb onto it, then both columns descend under the service walk. */
export function foundry(t: Terrain) {
  const { b, cores, lane, walk, climb, spawn, pads, cache, controls, incline, pin, ford, ledge, post } = t;
  const deck = terraces(t);
  cores([-11, -15], [13, -16]);
  spawn(1, -11);

  deck(-17, 26, -5, b, 8);
  deck(-17, 17, -3.5, 18, 3.5);
  deck(-5, 18, -3.5, 25, 3.5);
  deck(-14, 11, -4.5, 17, 3.5);
  deck(-4.5, 15, -3.5, 17, 3.5);
  deck(-17, 3.5, -4.5, 11, 3.5);
  lane(
    0,
    [-11, b],
    ...incline(-11, 26, -11, 18, 12, 8, 3.5),
    [-9, 12],
    ...incline(-8.5, 3.5, -8.5, -3.5, 7, 3.5, 0),
    [-12, -6],
  );
  ford(-29, 6, 12, 6);
  incline(-25, 7.25, -17, 7.25, 7.5, 0, 3.5);
  lane(
    0,
    [-b, 6],
    // Fan out to the full firing floor. A narrow stair here left a
    // blind pocket between the abutment and the western kiln.
    pin(-25, 6),
    pin(-17, 6),
    pin(-14.5, 6),
    ...incline(-14.5, 3.5, -14.5, -3.5, 5, 3.5, 0),
    [-14, -5],
  );

  // A suspended ore bridge leads to the upper kiln. The east doors
  // reach its firing floor from the side, over a different flight.
  deck(5, 30, 16, b, 7.5);
  deck(16, 30, 20, 32, 7.5);
  // Raised quays flank the ore crossing. The lower river continues
  // beneath it, leaving no isolated shallows below the service stair.
  deck(5, 24, 7.5, 30, 7.5);
  deck(14.5, 24, 20, 30, 7.5);
  t.pool(11, 27, 7, 6);
  t.block('bridge', 11, 27, 7, 6, 0.62, 6.88, 'crossing');
  deck(5, 18, 17, 24, 7.5);
  // Turn the dead-end slit behind the east smelter into a return stair.
  // Both ends meet the firing floor and the bank of the ore bridge.
  deck(13.5, 17, 17, 18, 3);
  incline(18.5, 17, 18.5, 24, 3, 3, 7.5);
  deck(3.5, 15, 5, 25, 7.5);
  deck(5, 5, 13.5, 9, 3);
  deck(13.5, 8, 25, 17, 3);
  lane(
    1,
    [11, b],
    pin(11, 30),
    pin(11, 24),
    ...incline(9.25, 18, 9.25, 9, 8.5, 7.5, 3),
    ...incline(9, 5, 9, -1, 7, 3, 0),
    [14, -5],
  );
  deck(32, 11, b, 17, 6);
  lane(
    1,
    [b, 14],
    ...incline(32, 14, 25, 14, 6, 6, 3),
    pin(22, 14),
    ...incline(22, 8, 22, 1, 6, 3, 0),
    [18, -5],
    [14, -5],
  );
  lane(0, [0, -b], ...t.bend([0, -29.3], [0, -25.72], [-4.33, -23.25]), [-8, -21]);
  post('kiln', 0, 10, 9, 10, 8.75);
  post('ward', 0, 20, 7, 10, 5.5);
  ledge('ward', -5, 25, 5, b, 8.2);
  // Smokestacks stagger along the outer edges of the three active bays.
  t.cut(-b, 13, -24, b);
  t.cut(-24, 22, -17, b);
  t.cut(20, 18, b, 32);
  t.cut(16, 32, b, b);
  t.cut(27, -b, b, -14);
  t.cut(20, -b, 27, -24);
  t.cut(-b, -b, -23, -18);
  t.cut(-23, -b, -6, -26);
  t.cut(6, -b, 20, -26);
  ledge('ward', -24, 17, -17, 22, 7.3);
  // The return stair occupies the former retaining wall on the east.
  ledge('ward', 20, -24, 27, -16, 7.1);
  ledge('ward', -23, -26, -16, -18, 6.1);
  ledge('ward', -6, -b, -4, -27, 5.2);
  ledge('ward', 3, -b, 6, -26, 6.5);
  post('kiln', -17, 14, 6, 6, 7.6);
  post('kiln', 16, 5.5, 5, 5, 6.75);
  for (const s of both) {
    t.block('wall', s * 2.176, 11.25, 2.65, 2.65, s < 0 ? 5.362 : 7.45, 8.75, undefined, 'flue');
    t.block('wall', s * 3.1, 7.15, 1.748, 1.748, 3.472, 8.75, undefined, 'flue');
  }
  t.block('wall', -17, 14, 3.64, 3.64, 6.52, 7.6, undefined, 'flue');
  t.block('wall', 16, 5.5, 2.87, 2.87, 4.61, 6.75, undefined, 'flue');
  post('ward', -26, -4.5, 6, 9, 5);
  post('ward', 29, -2, 6, 6, 5);
  climb(-26, -9, 4, 8.2, 5);
  climb(29, -5, 4, 8.2, 5);
  walk(1.5, -2.5, 49, 4, 5);
  walk(0, 2.25, 4, 5.5, 5);
  controls([4, -7]);
  pads([-20, -7], [20, -7], [0, -21]);
  cache(0, 20, 5.5);
}

/** The upper islands spill onto two low docks. The wind opens a direct
 * downhill run on one side and diverts the other column across the inlet. */
export function isles(t: Terrain) {
  const {
    b,
    side,
    cores,
    lane,
    walk,
    climb,
    spawn,
    pads,
    cache,
    controls,
    incline,
    pin,
    pool,
    cross,
    ledge,
    post,
  } = t;
  cores([-11, -16], [11, -13]);
  spawn(0, -7.3, 4.8);
  for (const s of both) {
    const target = Number(s > 0);
    const straight = target === side;
    const coast = terraces(t, s);
    coast(3.25, 17, 11, b, 4);
    coast(11, 17, 18, 26, 4);
    coast(15, 26, 18, 33, 4);
    coast(11, 30, 15, 33, 4);
    coast(18, 26, 25, b, 8);
    coast(18, 14, 25, 18, 4);
    coast(8.25, 13.5, 18, 17, 4);
    coast(18, 11, 25, 14, 4);
    const quay = [pin(s * 14, 16.5), ...incline(s * 14, 13.5, s * 14, 5.2, 5, 4, 0.42), pin(s * 14, -2.8)];
    lane(target, [s * b, 14], ...incline(s * 34, 14, s * 25, 14, 6, 0, 4), pin(s * 21, 16.5), ...quay);
    lane(target, [s * 21.5, b], ...incline(s * 21.5, 26, s * 21.5, 18, 7, 8, 4), ...quay);
    if (straight) lane(target, [s * 6, b], ...incline(s * 6, 17, s * 6, 7, 4.5, 4, 0), [s * 6, -7]);
    else lane(target, [s * 6, b], ...t.bend([s * 6, 25], [s * 6, 19.5], [s * 11, 18.86]), ...quay);

    const bay = (x: number, bottom: number, top: number) =>
      t.cut(s < 0 ? -b : x, bottom, s > 0 ? b : -x, top);
    bay(23, -b, -14);
    bay(24, -14, -4);
    bay(22, -4, 6);
    bay(29, 6, 11);
    bay(28, 18, 23);
    t.crag(s * 26.5, 20.5, 3, 5, 0, 3.17, 6.95, [0.41, 0.37, 0.291, 0.24]);
    bay(25, 23, b);
    t.cut(s < 0 ? -13 : 9, -b, s < 0 ? -9 : 13, -25);
    t.cut(s < 0 ? -18 : 11, 33, s < 0 ? -11 : 18, b);
    pool(s * 15.25, 1.2, 13.5, 6.4);
    cross(s * 14, 1.2, 5, 8);
    pool(s * 9.5, 10.25, 2.4, 6.5);
    pool(s * 3.5, -16, 3.5, 6);
    post('mast', s * 13, 28, 4, 4, 7.6);
    post('cliff', s * 19.5, -9, 6, 6, 4.8);
    post('cliff', s * 17, -22, 8, 7, 5);
    // Leave room to turn between the inlet and the foot of the stairs.
    climb(s * 17, -25.5, 4.6, 7.5, 5);
    walk(s * 17, -15.25, 4, 6.5, 5);
    if (straight) walk(s * 11.5, -7.75, 10, 3.8, 4.8);
    else {
      walk(s * 19, 0.3, 3.5, 12.6, 4.8);
      walk(s * 21.125, 8.4, 7.75, 3.6, 4.8);
    }
    post('cliff', s * 27, 8.4, 4, 4, 4.8);
  }
  t.block('bridge', 0, -7.3, 13, 6.4, 0.55, 4.25, undefined, 'terrace');
  walk(0, -22, 26, 4, 5);
  post('mast', 0, 13, 5.6, 6, 7.9);
  t.block('wall', 0, 13, 4.48, 4.48, 2.394, 7.9, undefined, 'gable');
  ledge('cliff', -2, -10, 2, -5, 4.25);
  t.cut(-3.25, 16, 3.25, b);
  t.cut(-3.5, -4, 3.5, 9);
  t.cut(-9, -b, 9, -26);
  ledge('cliff', -4, -26, 4, -24, 5);
  controls([0, -12]);
  pads([-6, 5], [6, 5], [0, -16]);
  cache(-17, -22, 5);
}

/** Three paths converge on the upper apse. The gallery around the lens
 * lets defenders pass over the lower ring and reach it from either side. */
export function observatory(t: Terrain) {
  const { b, cores, lane, walk, climb, spawn, pads, cache, controls, incline, pin, ford, ledge, post } = t;
  const apseHeight = 5.55;
  cores([-15, -8], [15, -8], [0, 11, apseHeight]);
  spawn(0, -16);
  t.shelf(0, 11, 12, 13, apseHeight);
  for (const s of both) {
    const target = Number(s > 0);
    const arc = terraces(t, s);
    arc(6, 6.5, 9.5, 16.5, apseHeight);
    arc(9.5, 8.5, 10.5, 13.5, apseHeight);
    walk(s * 7.75, 4.5, 3.5, 4, apseHeight);

    // Every turn off the outer ring changes height. The taller northern
    // colonnade splits at the half landing, below the brass observatory.
    arc(18, 31, 26, b, 7.5);
    arc(24.5, 26.5, 26, 31, 7.5);
    arc(26, 26.5, 29.5, 28, 7.5);
    arc(16.5, 16.5, 24.5, 22, 2.25);
    incline(s * 16.5, 19.25, s * 11, 19.25, 5.5, 2.25, 0);
    arc(16.5, 6.5, 20.5, 16.5, 2.25);
    lane(
      target,
      [s * b, 9],
      ...incline(s * 25.5, 9, s * 20.5, 9, 5, 0, 2.25),
      ...incline(s * 18.5, 6.5, s * 18.5, 2, 4, 2.25, 0),
      [s * 16, 0],
    );

    // A fan of stairs joins the rear gates to the overlook. The two
    // shorter return flights let the party rotate from the spawn court.
    arc(10, -26, 23, -19, 4);
    arc(23, -24, 25, -19, 4);
    incline(s * 1.5, -22.5, s * 10, -22.5, 6, 0, 4);
    lane(
      target,
      [s * 14, -b],
      ...incline(s * 14, -34, s * 14, -26, 7, 0, 4),
      ...t.bend([s * 16.79, -22.5], [s * 21, -22.5], [s * 21, -20.01]),
      ...incline(s * 21, -19, s * 21, -11, 7, 4, 0),
      [s * 19, -10],
    );
    lane(
      2,
      [s * 21.25, b],
      ...incline(s * 21.25, 31, s * 21.25, 22, 6.5, 7.5, 2.25),
      pin(s * 18.5, 18.5),
      pin(s * 18.5, 11),
      ...incline(s * 16.5, 11, s * 10.5, 11, 5, 2.25, apseHeight),
    );
    post('ward', s * 29, -6, 6, 8, 5.55);
    climb(s * 29, -10, 4, 9, 5.55);
    post('ward', s * 8, 0, 3.6, 5, 5.55);
    walk(s * 17.9, -1.7, 16.2, 3.8, 5.55);

    post('ward', s * 10, 24, 5, 4, 3.6);
    post('ward', s * 10, -17, 3.5, 4, 6.15);
    post('ward', s * 22.65, 14, 4.3, 5, 6.15);

    const apse = (x: number, bottom: number, top: number) =>
      t.cut(s < 0 ? -b : x, bottom, s > 0 ? b : -x, top);
    apse(26, 28, b);
    apse(30, 22, 28);
    apse(34, 14, 20);
    apse(30, 20, 22);
    apse(33, -24, -14);
    apse(27, -29, -24);
    apse(20, -b, -29);
    t.cut(s < 0 ? -18 : 7, 31, s < 0 ? -7 : 18, 35);
    t.cut(s < 0 ? -18 : 3, 35, s < 0 ? -3 : 18, b);
    post('ward', s * 27, 23, 5, 7, 8.1);
    post('ward', s * 31, 17, 6, 5, 5.55);
    post('ward', s * 30, -21.5, 6, 5, 8.1);
    post('ward', s * 25, -26.5, 4, 5, 5.55);
  }
  post('lens', 0, 0, 6.5, 6.5, 3.25);
  ledge('ward', -6, -b, 6, -26, 5.55);
  t.shelf(0, 36, 6, 2, 9.55);
  t.shelf(0, 34, 14, 2, 9.55);
  t.pool(0, 29.5, 13, 6);
  t.block('bridge', 0, 29.5, 6, 7, 0.62, 8.93, 'crossing');
  t.shelf(0, 25.5, 10, 1, 9.55);
  lane(2, [0, b], pin(0, 33), pin(0, 26), ...incline(0, 25, 0, 17.5, 10, 9.55, apseHeight));
  ford(30, 9, 9, 6.8);
  controls([0, -11.5]);
  pads([-13, 3], [13, 3], [0, -6]);
  cache(10, 24, 3.6);
}

/** A pair of lifts connects three skyways above the lower prison.
 * Chase the north wave on foot or race ahead along the suspended decks. */
export function chains(t: Terrain) {
  const {
    b,
    side,
    cores,
    lane,
    walk,
    climb,
    spawn,
    pads,
    cache,
    controls,
    incline,
    pin,
    ford,
    block,
    ledge,
    post,
  } = t;
  cores([-15, -12], [15, -12], [0, 12]);
  spawn(0, -13);
  for (const s of both) {
    const target = Number(s > 0);
    const tier = terraces(t, s);
    lane(target, [s * b, -16], [s * 30, -16], [s * 27, -12], [s * 22, -12]);

    // The lower gaol climbs to meet the opposing high gate on a long
    // dogleg above the supply road. Both descend past the chains.
    const arrival = s < 0 ? 8.5 : 0;
    if (arrival) tier(5.7, -b, 17, -38, arrival);
    tier(5.7, -29, 18, -24.5, 4);
    tier(11.5, -24.5, 26, -19, 4);
    tier(18, -27, 26, -24.5, 4);
    lane(
      target,
      [s * 11.35, -b],
      ...incline(s * 11.35, -38, s * 11.35, -29, 11.3, arrival, 4),
      ...t.bend([s * 15, -26], [s * 22, -26], [s * 22, -21.5]),
      ...incline(s * 22, -19, s * 22, -12, 6, 4, 0),
    );

    // The rear flight folds back under the rim. It gives the party a
    // second way up without crossing the incoming column at its foot.
    tier(34, 14, b, 22.5, 8.5);
    tier(20, 11, 26, 22, 4.75);
    incline(s * 26, 12, s * 34, 12, 4, 4.75, 0);
    lane(
      target,
      [s * b, 18],
      ...incline(s * 34, 18, s * 26, 18, 8, 8.5, 4.75),
      pin(s * 23, 18),
      ...incline(s * 23, 11, s * 23, 2.5, 6, 4.75, 0),
      [s * 18, 1],
      [s * 17, -4],
    );

    // The western portal opens over water. Its opposite number starts
    // another four metres up and rejoins the same viaduct level.
    tier(2, 26, 14, 31, 5);
    tier(14, 28, 17, 31, 5);
    tier(6, 39, s < 0 ? 13 : 17, b, s < 0 ? 5 : 9);
    if (s < 0) {
      t.pool(-10.5, 35, 13, 8);
      block('bridge', -10, 35, 6, 8, 0.62, 4.38, 'crossing');
    } else incline(11.5, 39, 11.5, 31, 11, 9, 5);
    lane(
      2,
      [s * 10, b],
      pin(s * 10, 39),
      pin(s * 10, 31),
      pin(s * 4.5, 28.5),
      ...incline(s * 4.5, 26, s * 4.5, 17, 5, 5, 0),
    );
    walk(s * 10, 21, 4, 10, 5);
    walk(s * 10, 7.75, 4, 8.5, 5);
    block('lift', s * 10, 0, 6, 7, liftHeight(s, liftStop(side)));
    walk(s * 21, 0, 16, 4, 5);
    post('ward', s * 32, 0, 6, 6, 5);
    climb(s * 32, -3, 4, 8, 5);
    post('chain', s * 10, 14, 4, 4, 5);
    post('ward', s * 17, 19, 6, 18, 7.9);
    post('ward', s * 25, 25, 10, 6, 4.6);
    const ward = (x: number, bottom: number, top: number) =>
      t.cut(s < 0 ? -b : x, bottom, s > 0 ? b : -x, top);
    ward(31, 23, 29);
    ward(23, 29, 34);
    ward(17, 34, b);
    ward(28, -27, -21);
    ward(22, -33, -27);
    ward(17, -b, -33);
    t.cut(s < 0 ? -b : 35, -11, s < 0 ? -35 : b, 11);

    post('ward', s * 27, -24, 2, 6, 8.3);
    post('ward', s * 20, -30, 4, 6, 5.4);
    post('chain', s * 23, -5.7, 4.6, 6.7, 8.3);
    post('chain', s * 9, -21, 5, 7, 6.1);
    post('ward', s * 20, 31, 6, 6, 6.3);
    if (s < 0) post('ward', -15, 40.5, 4, 3, 6.3);
  }
  ledge('ward', -5.7, -b, 5.7, -24, 8.15);
  walk(0, 0, 14, 4, 5);
  ford(36, -16, 9, 7.2);
  pads([-30, 6], [30, 6], [0, -20], [0, 20]);
  controls([0, 0]);
  cache(-10, 14, 5);
}

/** Diagonally opposite Heartstones share the height of the aqueducts.
 * A console change sends one spine column to a summit and the other down
 * to a low court. The two inner stairs let the party rotate between them. */
export function nexus(t: Terrain) {
  const { b, state, side, cores, lane, walk, spawn, pads, cache, controls, incline, pin, ford, post } = t;
  const summit = 4.8;
  cores([-16, -13], [16, -13, summit], [-16, 13, summit], [16, 13]);
  spawn(0, -8);
  const linked = side === ((state >> 1) & 1);
  const inward = (s: number, z: number) => [pin(s * 16, z * 27), pin(s * 16, z * 18.5)];

  // The northern aqueduct crosses a flooded ravine. On the south side,
  // the gate below climbs onto a broad landing between two high doors.
  // Gate, bridge and landing share a full-width lip. A flanking ramp
  // on either bank rejoins the approach from below the aqueduct.
  t.shelf(0, 39, 12, 12, summit);
  t.pool(0, 31.5, 22, 3);
  t.block('bridge', 0, 31.5, 12, 3, 0.62, summit - 0.62, 'crossing');
  t.shelf(0, 27.5, 22, 5, summit);
  t.shelf(0, -28.5, 22, 7, summit);
  incline(0, -41, 0, -32, 12, 0, summit);

  for (const s of both) {
    for (const z of both) {
      const target = Number(z > 0) * 2 + Number(s > 0);
      const raised = s !== z;
      const deck = terraces(t, s, z);
      deck(11, 27, z > 0 ? 28 : 24, 32, summit);
      if (raised) {
        deck(10.5, 9, 22, 19, summit);
        deck(12.5, 7, 20.5, 9, summit);
        deck(13, 19, 24, 27, summit);
        incline(s * 1.5, z * 16, s * 10.5, z * 16, 5.5, 0, summit);
        // A second ascent behind each raised stone lets a defender
        // intercept a column before it rounds the aqueduct corner.
        incline(s * 3.75, z * 22, s * 13, z * 22, 6, 0, summit);
        deck(11, 25, 13, 27, summit);
      } else {
        // Both neighbouring ascents meet the full aqueduct width so
        // players can cross from one flight onto the next at the crest.
        deck(11, 25, 19.5, 27, summit);
        incline(s * 8, z * 16, s * 8, z * 25, 9, 0, summit);
        incline(s * 16, z * 25, s * 16, z * 16.5, 7, summit, 0);
      }

      if (z > 0) {
        deck(28, 23, b, 30, 9);
        deck(28, 22, 37, 23, 9);
        deck(30, 9, 36.5, 14, summit);
        if (raised) {
          deck(22, 9, 30, 19, summit);
          deck(28, 19, 30, 22, summit);
          post('cliff', -26, 23, 4, 8, 7.2);
          deck(25, 8, 33, 9, summit);
        } else {
          // Turn the landing east to reach the high portal. Otherwise
          // this uphill pursuit ends against a four metre vertical face.
          incline(23.75, 15, 23.75, 23, 8.5, 0, summit);
          deck(19.5, 23, 21, 27, summit);
          incline(21, 25, 28, 25, 4, summit, 9);
          incline(s * 30, 12, s * 21.5, 12, 5, summit, 0);
        }
        lane(
          target,
          [s * b, 26],
          ...t.bend([s * 38.44, 26], [s * 33.25, 26], [s * 33.25, 23.12]),
          ...incline(s * 33.25, 22, s * 33.25, 14, 6.5, 9, summit),
          pin(s * 33.25, 12),
          pin(s * 30, 12),
          pin(s * 21.5, 12),
        );
      } else {
        deck(6, 32, 11, 36, summit);
        deck(15, 41, 24, b, 9);
        ford(s * 38, -23, 8, 7.6);
        if (raised)
          lane(
            target,
            [s * b, -23],
            ...incline(s * 33.4, -23, s * 24, -23, 5, 0.42, summit),
            pin(s * 18, -23),
          );
        else lane(target, [s * b, -23], [s * 30, -23], [s * 24, -16]);
      }
      lane(
        target,
        [s * 19.5, z * b],
        ...incline(s * 19.5, z * 41, s * 19.5, z * 32, 9, z > 0 ? 0 : 9, summit),
        pin(s * 16, z * 29.5),
        ...inward(s, z),
      );
      post('rift', s * 8, z * 10, 3.5, 5, 4);
      t.cut(s < 0 ? -b : 28, z < 0 ? -b : 30, s < 0 ? -28 : b, z < 0 ? -28 : b);
      t.cut(s < 0 ? -b : 37, z < 0 ? -18 : 11, s < 0 ? -37 : b, z < 0 ? -11 : 23);
      t.cut(s < 0 ? -15 : 6, z < 0 ? -b : 36, s < 0 ? -6 : 15, z < 0 ? -36 : b);
      t.cut(s < 0 ? -28 : 24, z < 0 ? -b : 32, s < 0 ? -24 : 28, z < 0 ? -34 : b);
      if (z < 0) {
        if (raised) {
          post('cliff', 26, -29.75, 4, 8.5, 7.2);
          t.cut(28, -28, 34.2, -25.5);
        } else post('cliff', -26, -31.5, 4, 5, 7.2);
      }
      post('ward', s * 29, z * 4, 8, 8, summit);
      if (z > 0) incline(s * 13.85, 34.5, s * 6, 34.5, 3, 0, summit);
      else t.crag(s * 13, z * 34, 4, 4, 0, 3.46, 7.9, [0.5 + 0.22 * s, 0.26, 0.294, 0.211]);
      walk(s * 19.5, z * 5, 11, 4, summit);
    }
    lane(
      (s > 0 ? 2 : 0) + Number(linked),
      [0, s * b],
      pin(0, s > 0 ? 33 : -41),
      pin(0, s > 0 ? 30 : -32),
      pin(0, s * 27.5),
      ...inward(linked ? 1 : -1, s),
    );
    t.cut(s < 0 ? -b : 33, -11, s < 0 ? -33 : b, 9);
    t.cut(s < 0 ? -b : 37, 9, s < 0 ? -37 : b, 11);
    post('rift', s * 15, 0, 5, 6, summit);
  }
  pads([-22, 0], [22, 0], [0, 20], [0, -20]);
  controls([-6, 0], [6, 0]);
  cache(8, 10, 4);
  cache(-8, -10, 4);
}
