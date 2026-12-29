import { castle } from '../../../../packages/content/castle';
import type { Layout, Solid } from '../../../../packages/content/layout';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import type { Region } from './regions';
import { type V, type Sculpt, Mat, O, T, TAU, PI, sin, cos, sides, blend, tint } from '../core/sculpt';
import { arch, lancet, processional } from './gatehouse';
import { banner } from './landscape';
import { chandelier, fire, lantern } from './ambient';
import { brass, edge, iron, ink, shield } from '../actors/weapons';
import { stairway } from './crossings';

const wine = 0x9d2441;
const navy = 0x183a62;
const oak = 0x552c26;

/** A pierced sunburst, with enamelled petals around a cut-glass star.
 * The window is built in the XY plane, facing the nave. */
export function rose(s: Sculpt) {
  const rim = (radius: number, tube: number, c: number) =>
    s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop(O, radius, tube, c, Mat.Brass, 40, 5));
  const p = (a: number, r: number, d = 0): V => [sin(a) * r, cos(a) * r, d];
  s.rod([0, 0, -0.146], O, 3.187, ink, Mat.Stone, 3.187, 39);
  for (const [i, r] of [3.174, 3.027, 2.788, 1.617, 0.706].entries())
    rim(r, i ? 0.048 : 0.138, i ? brass : 0x9c7658);
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24,
      k = PI / 24;
    const c = i % 2 ? 0x65b3df : 0x2d6eae;
    s.quad(
      p(a - k, 1.627, 0.02),
      p(a + k, 1.627, 0.02),
      p(a + k, 2.773, 0.02),
      p(a - k, 2.773, 0.02),
      c,
      Mat.Window,
    );
    s.tri(
      p(a - k, 2.773, 0.03),
      p(a + k, 2.773, 0.03),
      p(a, 2.063, 0.03),
      i % 2 ? 0x94f8ed : 0x749de6,
      Mat.Window,
    );
    s.quad(
      p(a - k, 2.82, 0.017),
      p(a + k, 2.82, 0.017),
      p(a + k, 2.991, 0.017),
      p(a - k, 2.991, 0.017),
      i % 2 ? 0xe59546 : 0xfeb860,
      Mat.Window,
    );
    s.rod(p(a - k, 1.58, 0.037), p(a - k, 3, 0.037), 0.037, iron, Mat.Metal, 0.045, 4);
    s.tri(
      p(a - k, 1.604, 0.02),
      p(a + k, 1.604, 0.02),
      p(a, 0, 0.02),
      i % 2 ? 0x844895 : 0x454576,
      Mat.Window,
    );
    if (i % 3 === 0) {
      const len = i % 2 ? 2.301 : 2.687;
      s.tri(p(a - 2 * k, 0.549, 0.125), p(a, len, 0.125), p(a, 0, 0.125), 0xffcf61, Mat.Window);
      s.tri(p(a + 2 * k, 0.549, 0.125), p(a, len, 0.125), p(a, 0, 0.125), 0xf57b37, Mat.Window);
    }
  }
  s.crystal([0, 0, 0.244], 0.511, 1.685, 0x57ffe9, Mat.Crystal);
}

function throne(s: Sculpt) {
  s.box([0, 0.398, 0], [2.1, 0.796, 1.929], oak, Mat.Wood, 0.119);
  s.box([0, 0.807, 0.179], [1.661, 0.269, 1.447], wine, Mat.Cloth, 0.121);
  s.box([0, 1.921, -0.691], [1.874, 2.464, 0.441], brass, Mat.Brass, 0.119);
  s.box([0, 1.872, -0.454], [1.591, 2.177, 0.263], wine, Mat.Cloth, 0.087);
  for (const d of sides) {
    s.box([d * 0.903, 0.996, 0.044], [0.258, 0.662, 1.741], oak, Mat.Wood, 0.033);
    s.box([d * 0.903, 1.361, 0.052], [0.308, 0.143, 1.873], brass, Mat.Brass, 0.033);
    s.rod([d * 0.878, 0, -0.676], [d * 0.878, 3.189, -0.676], 0.128, brass, Mat.Brass, 0.181, 8);
    s.crystal([d * 0.878, 3.246, -0.676], 0.153, 0.519, 0x53e6dc);
    for (let i = 0; i < 3; i++) {
      const x = d * (0.271 + i * 0.306);
      s.rod([x, 0.093, 0.953], [x, 0.63, 0.953], 0.041, brass, Mat.Brass, 0.041, 5);
    }
  }
  for (const y of [0.137, 0.69]) s.box([0, y, 0.014], [2.114, 0.089, 1.974], brass, Mat.Brass, 0.021);
  s.group(T(0, 2.476, -0.276), () => shield(s, navy, brass, edge, 1, true));
  for (let i = 0; i < 3; i++)
    for (let j = -2; j < 3; j++)
      s.rod(
        [j * 0.297, 1.171 + i * 0.267, -0.404],
        [j * 0.297, 1.171 + i * 0.267, -0.296],
        0.041,
        brass,
        Mat.Brass,
      );
}

function pillar(s: Sculpt, r: Region, q: Solid) {
  const capital = blend(r.stone, r.trim, 0.64);
  s.box([0, 0.381, 0], [q.w, 0.762, q.d], r.stone, Mat.Masonry, 0.071);
  s.cylinder([0, q.h / 2, 0], 0.564, q.h, capital, Mat.Stone, 10, 0.467);
  for (const y of [0.14, 0.772, 0.969, 3.883, 6.434, 7.212, 10.452]) {
    s.cylinder([0, y, 0], 0.613, 0.143, navy, Mat.Stone, 10, 0.638);
    s.cylinder([0, y + 0.112, 0], 0.639, 0.083, brass, Mat.Brass, 10);
  }
  for (let j = 0; j < 8; j++) {
    s.group(T(0, 0, 0, (j * PI) / 4), () => {
      s.box([0, 2.385, 0.526], [0.156, 2.71, 0.074], navy, Mat.Stone);
      s.box([0, 2.386, 0.574], [0.029, 2.767, 0.022], brass, Mat.Brass);
    });
  }
}

/** Hinges, straps and rings face the passage. Both leaves stand open
 * against the jambs, outside the player's path in either direction. */
function oakDoor(s: Sculpt, side: number) {
  s.group(T(side * (castle.passage - 0.005), 0, 26.479, (-side * PI) / 2), () => {
    s.box([0, 1.832, -0.062], [2.569, 3.661, 0.169], ink, Mat.Wood);
    for (let j = -4; j <= 4; j++)
      s.box([j * 0.283, 1.831, 0.027], [0.268, 3.581, 0.061], j % 2 ? 0x733125 : 0x81402d, Mat.Wood);
    for (const y of [0.223, 1.037, 2.751, 3.457]) {
      s.box([0, y, 0.083], [2.577, 0.166, 0.081], iron, Mat.Metal, 0.017);
      if (s.detail)
        for (let k = -3; k <= 3; k++)
          s.rod([k * 0.361, y, 0.109], [k * 0.361, y, 0.159], 0.038, brass, Mat.Brass, 0.045, 6);
    }
    s.group(T(side * 0.713, 1.867, 0.14, 0, PI / 2), () => {
      s.cylinder(O, 0.208, 0.143, brass, Mat.Brass, 8);
      s.hoop([0, 0.123, 0.131], 0.172, 0.028, brass, Mat.Brass, 14, 4);
    });
  });
}

function runner(s: Sculpt, dye: number) {
  const start = 24.684,
    end = 46.952;
  const mid = (end + start) / 2;
  s.box([0, 0.065, mid], [2.493, 0.024, end - start], dye, Mat.Cloth);
  for (const d of sides) {
    for (const x of [1.09, 1.186]) s.box([x * d, 0.079, mid], [0.037, 0.005, end - start], edge, Mat.Cloth);
    for (let j = 0; j < 36; j++)
      s.group(T(0.932 * d, 0.081, start + 0.305 + j * 0.618, PI / 4), () =>
        s.box(O, [0.128, 0.004, 0.128], brass, Mat.Cloth),
      );
  }
  for (const z of [29.741, 39.817, 45.394]) {
    s.ring([0, 0.083, z], 0.871, 0.028, edge, Mat.Cloth, 32);
    for (let i = 0; i < 8; i++)
      s.group(T(0, 0.084, z, (i * PI) / 4), () => {
        s.tri(O, [0.121, 0, 0.183], [0, 0, i % 2 ? 0.574 : 1.027], brass, Mat.Cloth);
        s.tri(O, [-0.121, 0, 0.183], [0, 0, i % 2 ? 0.574 : 1.027], edge, Mat.Cloth);
      });
  }
}

// Brass inlay across the upper landing leads back to the open roof.
function walkways(s: Sculpt) {
  const y = castle.gallery + 0.009;
  const z = (castle.balcony + castle.hall) / 2;
  for (const d of sides) {
    for (const x of [1.731, 1.825]) {
      s.box([x * d, y, 29.24], [0.041, 0.014, 8.56], brass, Mat.Brass);
    }
    for (const w of [1.197, 1.286]) {
      s.box([0, y, z + d * w], [20.514, 0.014, 0.042], brass, Mat.Brass);
    }
    for (let i = 0; i < 5; i++) {
      s.group(T(d * (2.14 + i * 1.52), y, z, PI / 4), () => {
        s.box(O, [0.542, 0.016, 0.542], navy, Mat.Stone);
        s.box([0, 0.007, 0], [0.318, 0.015, 0.318], brass, Mat.Brass);
      });
    }
  }
  s.ring([0, y + 0.004, z], 1.061, 1.061, navy, Mat.Stone, 38);
  s.ring([0, y + 0.009, z], 1.043, 0.044, brass, Mat.Brass, 38);
  for (let i = 0; i < 8; i++)
    s.group(T(0, y + 0.012, z, (i * PI) / 4), () => {
      s.tri(O, [0.143, 0, 0.17], [0, 0, i % 2 ? 0.574 : 0.961], brass, Mat.Brass);
      s.tri(O, [-0.143, 0, 0.17], [0, 0, i % 2 ? 0.574 : 0.961], edge, Mat.Brass);
    });
}

function vault(s: Sculpt, r: Region) {
  const trim = blend(r.trim, 0xffcd94, 0.298);
  // A high brass wheel hangs in the first vault, above the sightline
  // between the gallery and the stained glass at the far end of the hall.
  const drop = 2.444,
    scale = 1.36;
  s.group(T(0, castle.ceiling - drop, 39.312, 0, 0, 0, scale), () => chandelier(s, oak, drop / scale));
  // A three-bay nave. The arches spring from the same colonnade that
  // stops players, camera booms and projectiles on the floor below.
  for (const z of castle.bays) {
    s.group(T(0, 7.157, z), () => {
      arch(s, 5.324, 3.54, 0.532, 0.293, trim);
      s.box([0, 4.114, 0], [20.989, 0.417, 0.538], oak, Mat.Wood, 0.068);
      s.box([0, 3.88, 0], [11.74, 0.117, 0.447], brass, Mat.Brass);
    });
  }
  for (const d of sides) {
    for (let i = 0; i < 4; i++) {
      const z = 37.188 + i * 3.687;
      s.group(T(d * 10.476, 0, z, (-d * PI) / 2), () => {
        lancet(s, 0, 5.728, 0.009, 2.1, 4.437, i % 2 ? 0xffb056 : 0x82cdff, 0.625);
        s.box([1.729, 5.89, 0], [0.28, 11.774, 0.19], r.trim, Mat.Stone);
        s.box([1.727, 5.88, 0.118], [0.151, 11.704, 0.048], brass, Mat.Brass);
      });
    }
    for (const z of castle.bays) {
      s.group(T(d * 5.61, 0, z, z === castle.balcony ? 0 : PI), () => {
        banner(s, [0, 7.207, 1.017], 0, navy, 3.831, 1.34, edge, s.detail === 1);
        s.rod([0, 7.231, 0], [0, 7.231, 1.056], 0.089, brass, Mat.Brass);
        s.rod([0, 3.813, 0], [0, 3.813, 0.945], 0.058, iron, Mat.Metal);
        lantern(s, [0, 3.343, 0.884], 0xffb350, 1.496);
      });
    }
    s.box([d * 5.608, 11.344, 42.316], [0.526, 0.81, 17.425], oak, Mat.Wood);
    s.box([d * 3.27, 11.699, 42.292], [0.179, 0.191, 17.47], brass, Mat.Brass);
    for (const z of [28.588, 31.54, 34.586]) {
      const x = d * (z > castle.hall ? 5.618 : castle.passage);
      s.rod([x, 3.917, z], [x - d * 0.439, 3.919, z], 0.05, brass, Mat.Brass);
      if (z > castle.hall) s.rod([x, 3.917, z], [x, 4.212, z], 0.05, brass, Mat.Brass);
      lantern(s, [x - d * 0.375, 3.457, z], 0xffb451, 1.451);
    }
    oakDoor(s, d);
    s.box([d * castle.passage, 1.866, 25.084], [0.264, 3.752, 0.266], trim, Mat.Stone, 0.047);
    s.box([d * castle.passage, 1.875, 24.931], [0.074, 3.757, 0.04], brass, Mat.Brass);
    // Upper gallery opens onto the Armory roof.
    for (const z of [29.431, 32.997]) {
      s.box([d * 3.559, 6.237, z], [0.212, 2.794, 0.479], trim, Mat.Stone);
    }
  }
  s.group(T(0, 2.624, 25.039, PI), () => arch(s, castle.passage - 0.09, 1.126, 0.367, 0.155, trim));
  // Back wall, rose window and paired heraldic hangings.
  s.group(T(0, 0, 51.036, PI), () => {
    s.group(T(0, 7.468, 0.012), () => rose(s));
    for (const d of sides) {
      s.box([d * 3.992, 5.866, 0.056], [0.488, 11.714, 0.18], trim, Mat.Stone, 0.048);
      banner(s, [d * 2.881, 5.133, 0.09], 0, wine, 4.447, 1.611, edge);
      for (let j = 0; j < 2; j++) {
        // Keep the west sill above the Veiled Alcove's shelves and drapes.
        const sill = d === 1 && j === 1 ? 4.217 : 1.136;
        lancet(s, d * (5.733 + j * 2.865), sill, 0.013, 2.187, 8.843 - sill, j ? 0xffb964 : 0x8addff, 0.63);
      }
      s.box([d * 1.871, 1.781, 0.073], [0.141, 3.456, 0.293], brass, Mat.Brass);
    }
    s.box([0, 3.916, 0.099], [3.872, 0.139, 0.282], brass, Mat.Brass);
    s.box([0, 1.963, 0.127], [3.589, 3.73, 0.26], navy, Mat.Cloth);
  });
  // Matching stone surround for the exit back to the Armory.
  s.group(T(0, 2.624, castle.hall + 0.022), () => arch(s, castle.passage - 0.09, 1.126, 0.367, 0.135, trim));
  s.group(T(0, 7.59, castle.hall + 0.06), () => {
    arch(s, 3.575, 1.734, 0.366, 0.12, trim);
    s.group(T(0, 0.655, 0.021, 0, 0, 0, 2.07, 2.07, 1), () => shield(s, navy, brass, 0x6febf3));
  });
  for (const sign of sides) {
    s.box([sign * 2.7, 1.412, castle.hall + 0.022], [0.371, 2.824, 0.231], trim, Mat.Stone);
    s.box([sign * 2.7, 1.429, castle.hall + 0.143], [0.088, 2.859, 0.047], brass, Mat.Brass);
    s.group(T(sign * 4.156, 0, castle.hall + 0.04), () =>
      lancet(s, 0, 0.78, 0.01, 1.6, 2.705, 0xe89c48, 0.63),
    );
    s.group(T(sign * 8.179, 0, castle.hall + 0.033), () =>
      lancet(s, 0, 5.677, 0.022, 2.194, 4.52, 0x99ccfb, 0.58),
    );
    s.box([sign * 3.746, 6.21, castle.hall + 0.041], [0.329, 2.72, 0.217], trim, Mat.Stone);
    // End the brass skirting where the downhill treads fall below its top.
    const side = castle.halfWidth - castle.stairWidth;
    const length = (castle.foot - castle.balcony) * (1 - 0.62 / castle.gallery);
    const mid = castle.balcony + length / 2;
    s.box([sign * (side - 0.011), 0.32, mid], [0.075, 0.363, length], navy, Mat.Stone);
    s.box([sign * (side - 0.032), 0.519, mid], [0.091, 0.058, length], brass, Mat.Brass);
    for (const z of [29.431, 32.997]) {
      s.box([sign * 2.597, 1.914, z], [0.14, 3.828, 0.389], trim, Mat.Stone);
      s.box([sign * 2.522, 1.923, z], [0.045, 3.846, 0.082], brass, Mat.Brass);
    }
  }
  for (const z of [28.588, 31.54, 34.586]) {
    const w = z > castle.hall ? 11.33 : 5.371;
    s.box([0, 4.22, z], [w, 0.19, 0.276], oak, Mat.Wood);
    s.box([0, 4.11, z], [w, 0.057, 0.161], brass, Mat.Brass);
  }
  // The brass gallery rail sits below the walking surface.
  for (const z of [36.693, 33.511]) {
    s.box([0, 4.426, z], [20.954, 0.579, 0.316], navy, Mat.Stone);
    for (const y of [4.227, 4.625]) s.box([0, y, z], [20.988, 0.068, 0.407], brass, Mat.Brass);
  }
  for (const d of sides) {
    s.group(T(d * 3.557, 0, 31.317, (-d * PI) / 2), () => {
      lancet(s, 0, 5.053, 0.007, 1.575, 2.263, 0xffc971, 0.59);
    });
    s.box([d * 4.597, 10.971, 33.9], [0.231, 1.694, 0.159], trim, Mat.Stone);
  }
}

function hall(s: Sculpt, scene: Layout, r: Region, overhead: boolean, dye: number) {
  s.terrain(() => {
    s.group(T(0, 0, 22, PI), () => processional(s, dye));
    runner(s, dye);
    if (!overhead) walkways(s);
    for (const q of scene.solids) {
      if (!q.castle) continue;
      const { x, y, z, w, h, d } = q;
      if (overhead && (q.kind === 'roof' || y > 4)) continue;
      s.group(T(x, y, z), () => {
        switch (q.castle) {
          case 'column':
            return pillar(s, r, q);
          case 'stair':
            return stairway(s, r, q);
          case 'throne':
            return s.group(T(0, 0, 0, PI), () => throne(s));
          case 'brazier':
            s.lathe(
              O,
              [
                [0, 0.481],
                [0.152, 0.533],
                [0.303, 0.339],
                [0.609, 0.213],
                [0.814, 0.397],
                [h, 0.523],
              ],
              iron,
              Mat.Metal,
              10,
              false,
              true,
              brass,
            );
            s.hoop([0, h, 0], 0.517, 0.071, brass, Mat.Brass, 12);
            s.cylinder([0, h, 0], 0.459, 0.061, 0xff7c26, Mat.Hot);
            return;
          case 'dais':
            s.box([0, h / 2, 0], [w, h, d], r.trim, Mat.Ground, 0.024);
            s.box([0, h - 0.039, -d / 2], [w, 0.047, 0.044], brass, Mat.Brass);
            s.box([0, h + 0.006, 0], [2.491, 0.012, d], dye, Mat.Cloth);
            for (const sign of sides) s.box([sign * 1.089, h + 0.014, 0], [0.055, 0.006, d], edge, Mat.Cloth);
            return;
          case 'balcony':
            s.box([0, h / 2, 0], [w, h, d], r.stone, Mat.Ground);
            s.box([0, 0.021, 0], [w, 0.052, d], oak, Mat.Wood);
            return;
          case 'vault':
            s.box([0, h / 2, 0], [w, h, d], navy, Mat.Tile);
            return;
          default:
            s.box(
              [0, h / 2, 0],
              [w, h, d],
              q.castle === 'lintel' ? blend(r.stone, 0xb7abb3, 0.317) : tint(r.stone, 0.829),
              Mat.Masonry,
            );
        }
      });
    }
  });
  if (!overhead) vault(s, r);
}

export function castleHall(
  stage: Stage,
  lens: Director,
  e: Environment,
  r: Region,
  overhead: boolean,
  dye: number,
) {
  const close = lens.eye[2] > 8;
  stage.draw(
    'castle/hall/' + r.roof + '/' + overhead,
    (s) => hall(s, lens.layout, r, overhead, dye),
    undefined,
    0xffffff,
    1,
    'opaque',
    undefined,
    close && !e.low ? 1 : 0,
  );
  if (overhead || !close) return;
  // Open doors reveal the flames from outside. Fade the local fill in
  // over the approach, leaving room for the lights of nearby workshops.
  const z = lens.eye[2];
  if (Math.abs(lens.eye[0]) > castle.halfWidth + 2 && z < castle.court) return;
  if (z < 39) stage.light([0, 3.273, 26.714], 0xffb95a, 7.453, 2.254);
  if (z > 16) stage.light([0, 3.827, 33.84], 0xffbd73, 8.514, 1.927);
  const approach = Math.min(1, (z - 8) / 17);
  stage.light([0, 4.717, 47.761], 0xffcb76, 8.876, 1.491 * approach);
  if (z > 18) stage.light([0, 6.185, 41.311], 0xafd9ff, 11.744, 1.493 * approach);
  for (const q of lens.layout.solids)
    if (q.castle === 'brazier') {
      fire(stage, lens, [q.x, q.h, q.z], e.time + q.x, 1.147, e.low || z < 24);
      if (z > 19) stage.light([q.x, 1.931, q.z], 0xff8037, 5.431, 2.283 * approach);
    }
}
