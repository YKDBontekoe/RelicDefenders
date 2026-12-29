import type { Terrain } from './terrain';
import { foundry, isles, observatory, chains, nexus } from './strongholds';

const both = [-1, 1] as const;

/** A keep between two city wards. The low road enters behind the moat,
 * so holding both drawbridges still leaves a breach to the southeast. */
function keep(t: Terrain) {
  const { b, side, cores, lane, perch, walk, pads, cache, controls, high, pool, cross, ledge, post } = t;
  cores([0, -14]);
  // Three heights meet at the moat. The west garrison opens onto a
  // continuous rampart. Its inner drawbridge folds away with the lever.
  const { shelf, incline, pin } = t;
  // Carry the entire eastern shoulder of the approach up to the
  // battlements. The former recess trapped heroes below the stair.
  const stair = high(13.5, 9.5, 6.3, 0, 9);
  // The garrison climb runs all the way to the north houses, with a
  // little extra shoulder beyond the portal for heroes to pass a column.
  incline(-20, 14.85, -14, 14.85, 6.3, 0, 2.6);
  const western = [pin(-b, 14), pin(-20, 14), pin(-14, 14)];
  shelf(-8.5, 14.35, 11, 5.3, 2.6);
  incline(-12, 11.7, -12, 4.4, 3, 2.6, 0);
  shelf(-8.5, 20.5, 11, 7, 2.6);
  // A fixed return behind the clock reaches the western rampart
  // even with the long diversion lowered.
  incline(-3, 16.575, 3.5, 16.575, 4.15, 2.6, 0);
  if (side) {
    lane(
      0,
      ...western,
      ...t.bend([-10.2, 14], [-7, 14], [-7, 16.9]),
      ...t.bend([-7, 18.3], [-7, 21], [-4.8, 21]),
      ...incline(-3, 21, 3.5, 21, 4.7, 2.6, 0),
      [6.8, 21],
      [7, 9],
      [7, -2],
      [0, -5],
    );
  } else
    lane(
      0,
      ...western,
      pin(-8.5, 14),
      ...incline(-8.5, 11.7, -8.5, 4.4, 4, 2.6, 0),
      pin(-7, 3.7),
      [-7, -2],
      [0, -5],
    );
  lane(0, ...stair, [7, 9], [7, -2], [0, -5]);
  // The unprotected eastern curtain looks directly into the lower ward.
  shelf(18.75, -6.8, 10.5, 5.6, 2.4);
  // Match the arcade mouth. A narrow stair here used to strand
  // pursuers in an alley between the slope and the east bastion.
  incline(17, -9.6, 17, -14.2, 5.4, 2.4, 0);
  post('ward', 21.85, -11.3, 4.3, 3.4, 4.65);
  lane(0, pin(b, -6.8), ...incline(13.5, -6.8, 7.5, -6.8, 5.6, 2.4, 0), [6, -5], [0, -5]);
  pool(0, 1.35, 26, 4.35);
  for (const s of both) {
    cross(s * 7, 1.35, 5.2, 6.1);
    perch(s * 16, 6, 4.55, 5, 6, 6);
    post('ward', s * 17, -18.5, 14, 11, 6.3, 'z');
    if (s > 0) post('ward', 12.15, -11.65, 4.3, 2.7, 3.55);
    else post('ward', -13, -11.65, 5, 2.7, 3.55);
    post('ward', s * 6.4, -21.5, 7.2, 5, 4.4);
  }
  walk(0, 6, 27, 3, 4.55);
  post('ward', 0, 13, 6, 3, 3.8);
  ledge('ward', -24, 18, -14, 24, 7.7);
  ledge('ward', -24, -13, -18, -5, 4.4);
  ledge('ward', 18, 12, 24, 24, 7.25);
  ledge('ward', 20, 2, 24, 12, 4.4);
  controls([-4, -7]);
  pads([-12, -2.35], [12, -2.35]);
  cache(0, 13, 3.8);
}

/** An off-centre shrine in a flooded orchard. The upper avenue can be
 * redirected beneath the west bough, joining the long way around the pool. */
function grove(t: Terrain) {
  const { b, side, cores, lane, perch, walk, spawn, pads, cache, controls, high, pool, cross, ledge, post } =
    t;
  // The last refuge is on a raised river bank. The high road to the
  // shrine forks earlier than the crossing, leaving two distinct climbs.
  const { shelf, incline, pin } = t;
  const rise = 3.25;
  shelf(8.7, -14.3, 13.4, 11.4, rise);
  cores([11, -15.6, rise]);
  spawn(8.1, -10.3, rise);
  const oldRoad = incline(-5.65, -12, 2, -12, 5, 0, rise);
  const eastRoad = incline(8, -2, 8, -8.6, 5.6, 0, rise);
  const orchard = [...t.bend([-8, -5.22], [-9.17, -12], oldRoad[0]), oldRoad[1]];
  lane(0, [-b, 12], [-15, 12], ...t.bend([-13.75, 11.7], [-8, 10.22], [-8, 4.35]), ...orchard);
  if (side) lane(0, ...high(0, 5.6, 3.35), ...t.bend([-1.31, 15.2], [-8.37, 14.4], [-8, 4.35]), ...orchard);
  else lane(0, ...high(0, 5.6, 3.35), ...t.bend([0, 14.76], [0, 9.12], [6.79, 6.37]), ...eastRoad);
  shelf(17.5, 5, 5, 5, 1.67);
  lane(0, pin(b, 5), ...incline(24, 5, 20, 5, 5, 0, 1.67), ...incline(15, 5, 10, 5, 5, 1.67, 0), ...eastRoad);
  pool(-20, 12, 5.8, 16);
  cross(-20, 12, 7.4, 5);
  pool(-8, -1.7, 15.2, 5.1);
  cross(-8, -1.7, 5.2, 6.7);
  // A fallen colonnade, with a second side span only while the roots are raised.
  post('grove', -16, 7.5, 2, 2, 4.5);
  walk(-7.5, 7.5, 15, 2, 4.5);
  if (side) walk(-14.5, 3.5, 3.4, 6, 4.5);
  walk(-15.35, 11.8, 3.3, 6.6, 4.5);
  perch(-17, -2, 4.5, 5, 5, 7);
  // A diagonal valley narrows to a courtyard downstream. The flooded
  // grove grows along the inside bank, with a high path up to the ruin.
  t.cut(-b, -b, -20, -5);
  t.cut(-20, -b, -15, -12);
  t.cut(-15, -b, -6, -15);
  t.cut(-6, -b, 7, -21);
  t.cut(4, -21, 7, -20);
  t.cut(13, 11, b, b);
  t.cut(6, 21, 13, b);
  t.cut(-b, 21, -16, b);
  t.cut(22, -b, b, -5);
  t.cut(17, -b, 22, -19);
  t.crag(-12, -13, 6, 4, 0, 3.2, 6.42, [0.354, 0.43, 0.321, 0.414]);
  t.crag(-2.5, -19, 7, 4, 0, 1.87, 4.11, [0.52, 0.51, 0.336, 0.369]);
  ledge('cliff', -16, 20, -7, b, 6.55);
  ledge('cliff', 10.5, 11, 13, 21, 4.8);
  t.crag(21, -12, 2, 14, 0, 3.81, 7.39, [0.63, 0.38, 0.26, 0.3]);
  t.crag(12, -22.5, 10, 5, 0, 1.79, 4.32, [0.68, 0.436, 0.39, 0.36]);
  t.crag(-22.5, -0.5, 5, 9, 0, 2.28, 5.26, [0.41, 0.61, 0.44, 0.25]);
  post('cliff', -4.8, 20.15, 2.4, 2.5, 6.2);
  walk(-8.9, 18.86, 5.8, 2.25, 6.2);
  post('grove', 0, 3.75, 5, 5.5, 7.25);
  post('grove', -13.6, 16.9, 3.6, 3.6, 6.2);
  post('grove', 17.4, -10.7, 2.4, 3.1, 5.4);
  post('ward', 8, 17, 5, 4, 4.7);
  post('ward', 16, 9.25, 4, 3, 3);
  post('ward', -1, -5.7, 2.7, 2.7, 3.8);
  controls([-4.4, -8.2]);
  pads([-13, -7.3], [13, -6]);
  cache(8, 17, 4.7);
}

/** Start the defense high on the south loading dock. Both sluices can be
 * covered from there, but the millhouse screens the north gate approaches. */
function mill(t: Terrain) {
  const { b, cores, lane, walk, climb, spawn, pads, cache, controls, high, ford, ledge, post } = t;
  cores([0, -15]);
  spawn(0, -21, 4.25);
  for (const s of both) {
    // The dry bank is a switchback between the two exposed sluices.
    // The lower level stays continuous underneath the service gantry.
    const { incline, shelf, pin } = t;
    if (s < 0) lane(0, ...high(-13, 9.7, 5.45), [-10, 11], [-7, 8], [-7, -7]);
    else {
      shelf(14.1, 20.5, 7.8, 7, 2.3);
      lane(
        0,
        ...incline(12.85, b, 12.85, 24, 5.3, 0, 2.3),
        pin(12.85, 20),
        pin(15.7, 20),
        ...incline(15.7, 17, 15.7, 12, 4.6, 2.3, 0),
        [13, 9],
        [7, 8],
        [7, -7],
      );
    }
    const bank = 2.05;
    shelf(s * 17.7, 6.2, 7.2, 3.54, bank);
    lane(
      0,
      [s * b, -7],
      ...t.bend([s * 20.55, -7], [s * 18, -7], [s * 18, -0.88]),
      ...incline(s * 18, 0.92, s * 18, 4.43, 4.65, 0, bank),
      pin(s * 18, 6.2),
      ...incline(s * 14.1, 6.2, s * 10.2, 6.2, 3.54, bank, 0),
      [s * 7, -2],
      [s * 7, -7],
    );
    ford(s * 24.5, -7, 14, 5.2);
    post('ward', s * 14, -20, 6, 4, 4.25);
    climb(s * 14, -22, 4.25, 6.9, 4.25);
    post('ward', s * 23.75, -21.5, 10.5, 15, s < 0 ? 6.6 : 8.2, 'x', -2);
    post('ward', s * 27, 10.5, 4, 17, 6.1);
  }
  walk(0, -21, 22, 6, 4.25);
  post('mill', 0, 11.5, 10, 8, 4.4);
  t.block('wall', 0, 13.71, 8.4, 3.54, 5.61, 4.4, undefined, 'gable');
  t.block('wall', -20.28, 19, 3.2, 5.4, 4.53, 4.4, undefined, 'gable');
  t.block('wall', 27, 12, 3, 7, 3.71, 6.1, undefined, 'gable');
  // Stagger the granary ridges behind the carriageways. The back halves
  // of these roofs leave the loading ledges clear of the bridge mouths.
  t.block('wall', -27, 14.2, 3.55, 7.9, 3.02, 6.1, undefined, 'gable');
  t.block('wall', -3.63, 25, 3.85, 6.7, 4.47, 5.85, undefined, 'gable');
  t.block('wall', 1.45, 25.9, 5.42, 5.3, 3.54, 5.85, undefined, 'gable');
  t.block('wall', -24.65, 25.7, 6.23, 5.84, 3.1, 5.15, undefined, 'gable');
  t.block('wall', 22.42, 26.1, 7.33, 5.8, 5.2, 6.2, undefined, 'gable');
  t.block('wall', -24.24, -19.27, 7.82, 8.3, 3.95, 6.6, undefined, 'gable');
  t.block('wall', 24.81, -20.41, 5.66, 10.77, 2.97, 8.2, undefined, 'gable');
  ledge('ward', -b, 22, -18, b, 5.15);
  ledge('ward', -6, 21, 5, b, 5.85);
  ledge('ward', 18, 23, b, b, 6.2);
  ledge('ward', -22, 8, -17, 22, 4.4);
  walk(-11, 10, 12, 3.9, 4.4);
  walk(15, 10, 20, 3.9, 4.4);
  controls([3, -8]);
  pads([-13, -12], [13, -12], [0, -25.7]);
  cache(-14, -20, 4.25);
}

/** Opposite quarry faces share a narrow headframe. From the east lift the
 * column rounds a corner at height before descending into the cart track. */
function quarry(t: Terrain) {
  const { b, cores, lane, walk, climb, spawn, pads, cache, controls, high, gallery, ford, ledge, post } = t;
  const { pin, incline, shelf } = t;
  // The west mine tunnel climbs a final tier after the cart buffer.
  // From that shelf a crosscut drops onto the eastern half of the pit.
  const lip = 2.54;
  shelf(-10, -21.2, 12, 9.2, lip);
  incline(-4, -21.5, 2, -21.5, 5, lip, 0);
  cores([-11.4, -21.3, lip], [10, -12]);
  spawn(-9.45, -17.44, lip);
  const rail = incline(-10, -12, -10, -16.6, 5.5, 0, lip);
  // Throwing the hoist raises the western ore bed under the existing
  // catwalk. There is still a full-height tunnel beneath the high walk.
  const ore = t.side ? 2.16 : 0.75;
  shelf(-17.1, 6.45, 7.2, 3.1, ore);
  lane(
    0,
    [-b, 14],
    pin(-20.5, 14),
    ...incline(-18.5, 13.75, -18.5, 8, 4.2, 0, ore),
    pin(-18.5, 5.8),
    pin(-15.6, 5.8),
    ...incline(-15.6, 4.9, -15.6, 0.81, 4, ore, 0),
    pin(-11.5, 0.81),
    [-10, -4],
    ...rail,
  );
  shelf(-6, 27, 4.6, 6, 4.6);
  lane(
    0,
    pin(-6, b),
    ...incline(-6, 24, -6, 15, 4.6, 4.6, 0),
    ...t.bend([-8.5, 14], [-10.86, 12.95], [-10, 7.86]),
    [-10, -6],
    ...rail,
  );
  lane(1, ...gallery(1, 18, 19, 8.2, 4.85), [10, 3], [10, -5]);
  lane(1, ...high(6, 9.6, 5.15), ...t.bend([6.17, 16.46], [11.3, 12.37], [10, 6]), [10, -5]);
  ford(-25, 14, 16, 5.6);
  t.cut(-b, -b, -18, -17);
  t.cut(-b, -17, -24, 5);
  t.cut(-b, 23, -19, b);
  t.cut(-19, 26, -11, b);
  t.cut(11, 21, b, b);
  t.cut(24, -b, b, 11);
  t.cut(16, -b, 24, -15);
  t.cut(-3, 19, 2, b);
  t.cut(-18, -b, 3, -26);
  t.crag(-22.75, -12, 2.5, 10, 0, 3.8, 9.7, [0.42, 0.64, 0.31, 0.18]);
  ledge('cliff', -24, 20, -19, 23, 4.4);
  t.crag(-15.5, 22, 5, 8, 0, 4.85, 10.55, [0.6, 0.68, 0.29, 0.16]);
  t.crag(14.05, 18.5, 4.1, 5, 0, 4.97, 10.7, [0.32, 0.38, 0.18, 0.21]);
  t.crag(22, -11, 4, 6, 0, 3.8, 7.37, [0.71, 0.34, 0.15, 0.23]);
  ledge('cliff', 3, -b, 16, -24, 5.2);
  t.crag(-0.2, 16, 5.6, 6, 0, 4.74, 10.15, [0.44, 0.68, 0.21, 0.16]);

  post('cliff', -2, 10, 6, 6, 4.85);
  post('cliff', 17, -3.5, 8, 7, 4.85);
  post('cliff', -19, -4, 8, 6, 4.85);
  climb(-19, -7, 5, 7.65, 4.85);
  climb(17, -7, 4, 8, 4.85);
  walk(6, 9, 10, 3.8, 4.85);
  walk(13, 3.55, 4, 7.1, 4.85);
  walk(-12, 9, 14, 3.8, 4.85);
  walk(-20, 3.05, 4, 8.1, 4.85);
  controls([0, -4]);
  pads([-14.7, -10], [12.4, -9], [0, 3.5]);
  cache(-2, 10, 4.85);
}

/** Two ice dams decide whether a high avalanche descends the straight pass
 * or winds around its shoulder. The inner spurs break long-range sightlines. */
function frost(t: Terrain) {
  const { b, side, cores, lane, block, spawn, pads, cache, controls, high, ford } = t;
  // Defend the crest from three lower passes. Melting the two dams
  // shortens the north route and lowers the two hanging snowfields.
  const { pin, incline, shelf } = t;
  const crest = 2.8;
  shelf(0, -15.15, 30, 9.7, crest);
  cores([-9, -15.15, crest], [9, -15.15, crest]);
  spawn(0, -16, crest);
  const snow = side ? 1.8 : 3.74;
  for (const s of both) {
    const target = Number(s > 0);
    const ascent = incline(s * 9, -4.25, s * 9, -10.3, 4.8, 0, crest);
    const flank = pin(s * 14, -4);
    lane(target, [s * b, -2], [s * 21, -2], flank, ...ascent);
    shelf(s * 10, 24.5, 5, 13, snow);
    const highland = [pin(s * 10, b), ...incline(s * 10, 18, s * 10, 10, 5, snow, 0)];
    if (side) lane(target, ...highland, ...ascent);
    else
      lane(
        target,
        ...highland,
        ...t.bend([s * 16.42, 8.86], [s * 21.84, 8.36], [s * 21, 3.88]),
        ...t.bend([s * 21, 2.4], [s * 21, -2], [s * 16.44, -2]),
        flank,
        ...ascent,
      );
    if (!side) block('ice', s * 10, 6, 6, 2.4, 3.3);
    const whorl = (x: number, bottom: number, top: number) =>
      t.cut(s < 0 ? -b : x, bottom, s > 0 ? b : -x, top);
    whorl(17, -b, -17);
    whorl(22, -17, -10);
    whorl(26, -10, -8);
    whorl(25, 4, 13);
    whorl(19, 13, 18);
    whorl(15, 18, b);
    const windward = s < 0;
    t.crag(s * 19.5, -14, 5, 6, 0, 4.37, windward ? 11.31 : 9.12, [0.5 + s * 0.14, 0.36, 0.17, 0.22]);
    t.crag(s * 24, -8, 4, 4, 0, 2.26, windward ? 5.4 : 7.8, [0.37, 0.44, 0.18, 0.23]);
    t.crag(s * 17, 16, 4, 4, 0, 4.41, windward ? 9.13 : 7.98, [0.676, 0.681, 0.108, 0.22]);
    t.crag(s * 5.05, 24.5, 4.3, 13, 0, windward ? 3.16 : 6.23, windward ? 13.52 : 15.74, [
      0.5 - s * 0.143,
      windward ? 0.34 : 0.694,
      0.139,
      0.119,
    ]);
    shelf(s * 13.2, -21.05, 4.4, 2.1, 3.98);
    incline(s * 13.2, -22.1, s * 13.2, -29.65, 4.4, 3.98, 0);

    t.crag(
      s * 15.6,
      2.65,
      4.7,
      4.2,
      0,
      windward ? 3.67 : 0.96,
      windward ? 6.85 : 7.53,
      windward ? [0.426, 0.64, 0.57, 0.12] : [0.75, 0.865, 0.137, 0.196],
    );
    t.crag(s * 4.8, 4.5, 3, 14, 0, windward ? 2.36 : 1.55, windward ? 9.21 : 7.93, [
      0.5 + 0.23 * s,
      windward ? 0.185 : 0.725,
      0.198,
      0.137,
    ]);
    t.crag(
      s * 5.1,
      -6,
      2.6,
      3.8,
      0,
      windward ? 1.12 : 2.283,
      windward ? 4.63 : 3.71,
      windward ? [0.242, 0.76, 0.102, 0.31] : [0.53, 0.62, 0.663, 0.48],
    );
  }
  t.crag(0, -27.5, 22, 7, 0, 4.11, 9.96, [0.38, 0.23, 0.198, 0.167]);
  shelf(0, -23, 22, 2, 3.98);
  incline(0, -20, 0, -22, 22, crest, 3.98);
  lane(1, ...high(0, 9.5, 5.6, 8.5), ...incline(0, -3.3, 0, -10.3, 5.48, 0, crest), [5, -12]);
  ford(26, -2, 10.4, 5.8);
  pads([-16, 8], [16, 8]);
  controls([0, -1.6]);
  cache(0, -23, 3.98);
}

/**
 * Inner district builders in map order. Each writes the initial gates, routes and objectives before
 * outer roads are attached.
 */
export const missions = [keep, grove, mill, quarry, frost, foundry, isles, observatory, chains, nexus];
