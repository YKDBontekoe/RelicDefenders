import type { Layout, Solid } from './layout';

/** The courtyard keeps its existing centre. The gate opens north into a
 * two-storey hall. Both paths use the same world as the workshops. */
export const castle = {
  armory: 7,
  merchant: { x: -7.88, z: 50.565 },
  pathfinder: { x: -7, z: -20.34 },
  court: 28,
  entry: 25.1,
  passage: 2.64,
  gallery: 4.85,
  lintel: 7.6,
  hall: 33.5,
  balcony: 36.75,
  bays: [36.75, 41.875, 47],
  foot: 46.5,
  halfWidth: 10.5,
  stairWidth: 3.5,
  ceiling: 11.76,
  north: 52,
  throne: { x: 0, y: 0.516, z: 49.897 },
  siegePrompt: 'Plan an indoor siege',
} as const;

/** Selects the matching Headquarters model for a solid in the great hall or its entrance. */
export type CastlePiece =
  | 'jamb'
  | 'passage'
  | 'lintel'
  | 'balcony'
  | 'stair'
  | 'wall'
  | 'vault'
  | 'column'
  | 'dais'
  | 'throne'
  | 'brazier';

/**
 * Extend a fresh courtyard layout in place. Call once to add the northern hall, its stairs and the
 * floor cutouts that bound both rooms.
 */
export function extendCastle(scene: Layout) {
  const {
    court,
    entry,
    passage,
    gallery,
    lintel,
    hall,
    balcony,
    foot,
    halfWidth,
    stairWidth,
    ceiling,
    north,
  } = castle;
  // Removing the outside of each strip leaves one continuous floor for
  // Rapier, prediction, placement, camera sweeps and the two maps.
  scene.bounds = north;
  scene.cutouts.push({ x: 0, z: -(court + north) / 2, w: north * 2, d: north - court });
  for (const [start, end, half] of [
    [-court, court, court],
    [court, hall, 5.5],
    [hall, north, halfWidth],
  ])
    for (const sign of [-1, 1])
      scene.cutouts.push({
        x: (sign * (north + half)) / 2,
        z: (start + end) / 2,
        w: north - half,
        d: end - start,
      });

  function part(
    name: CastlePiece,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    y = 0,
    kind: Solid['kind'] = 'wall',
  ) {
    const solid: Solid = { castle: name, x, y, z, w, d, h, kind };
    scene.solids.push(solid);
    return solid;
  }

  // The Armory roof ends at z=26. Its underside is 4.3 m high. Continue
  // it over the lower passage, with a second opening beneath the clock.
  part('balcony', 0, (26 + hall) / 2, 11, hall - 26, 0.55, 4.3, 'roof');
  part('balcony', 0, (hall + balcony) / 2, 2 * halfWidth, balcony - hall, 0.55, 4.3, 'roof');
  part('lintel', 0, (29.174 + hall) / 2, 11, hall - 29.174, 13.93 - lintel, lintel, 'roof');
  for (const sign of [-1, 1]) {
    part('jamb', (sign * (5.5 + passage)) / 2, (entry + hall) / 2, 5.5 - passage, hall - entry, 4.3);
    part('passage', sign * 4.55, (27.66 + hall) / 2, 1.9, hall - 27.66, lintel - gallery, gallery);
    part('wall', sign * 8, hall - 0.48, 5, 0.96, ceiling);
    part('wall', sign * (halfWidth + 0.43), (north + hall) / 2, 0.86, north - hall, ceiling);
    const stair = part(
      'stair',
      sign * (halfWidth - stairWidth / 2),
      (balcony + foot) / 2,
      stairWidth,
      foot - balcony,
      gallery,
      0,
      'ramp',
    );
    stair.grade = { axis: 'z', low: gallery, high: 0 };
    stair.approach = 'steps';
    for (const z of castle.bays) part('column', sign * 5.61, z, 1.19, 1.19, ceiling);
    part('brazier', sign * 3.15, 46.94, 1.043, 1.043, 1.154);
  }
  part('wall', 0, north - 0.463, 2 * halfWidth, 0.926, ceiling);
  part('vault', 0, (north + hall) / 2, 2 * halfWidth, north - hall, 0.53, ceiling, 'roof');
  // Shallow steps leave space behind both stairs for the turn onto them.
  for (let i = 0; i < 3; i++) {
    const start = 46.952 + i * 0.493;
    part('dais', 0, (51.074 + start) / 2, 5.64 - i * 0.62, 51.074 - start, 0.172 * (i + 1), 0, 'platform');
  }
  const { x, y, z } = castle.throne;
  part('throne', x, z, 2.1, 1.94, 3.376, y);
}
