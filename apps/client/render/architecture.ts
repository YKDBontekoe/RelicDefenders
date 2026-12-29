import { RegionId } from '../../../packages/content/ids';
import { castle } from '../../../packages/content/castle';
import { hasVista } from './vistas';
import { isTerrace } from './terraces';
import { landmark } from './districts';
import { keepWard } from './keep';
import { shoreline } from './rim';
import { gateMount, gateRecess, portalChamber } from './portals';
import { causeway, stairway } from './crossings';
import type { Region } from './regions';
import type { Stage, Environment } from './pipeline';
import type { Director } from './camera';
import type { Layout, Solid } from '../../../packages/content/layout';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  sin,
  cos,
  min,
  max,
  abs,
  hypot,
  sides,
  random,
  point,
  tint,
  blend,
  atan2,
} from './sculpt';
import { arc, edge, ink, wood, iron, bolt, ember, brass, shield } from './weapons';
import { lantern, halo, mote } from './ambient';
import { turret, parapet, pine, oak, banner, boulder, rockSpire } from './landscape';
import { fir } from './valley';

export function gateYaw([x, , z]: V) {
  return abs(x) > abs(z) ? -Math.sign(x) * PI * 0.5 : z < 0 ? 0 : PI;
}
export function ogee(s: Sculpt, h: number, r: number, d: number, c: number, trim: number) {
  const sill = h - r;
  const depth = d * 0.5;
  const at = (k: number, radius: number, z: number): V => [sin(k) * radius, sill + cos(k) * radius, z];
  for (const dir of sides) {
    s.box([dir * (r + 0.18), sill * 0.5, 0], [0.41, sill, d], c, Mat.Stone, 0.048);
    s.box([dir * (r + 0.18), sill - 0.027, 0], [0.575, 0.225, d + 0.187], trim, Mat.Stone, 0.054);
  }
  const n = 19;
  for (let i = 0; i < n; i++) {
    const a = (i / n - 0.5) * PI,
      b = ((i + 1) / n - 0.5) * PI;
    const key = i === (n - 1) / 2;
    const hi = r + (key ? 0.497 : 0.376),
      lo = r - (key ? 0.238 : 0);
    const c0 = tint(key ? trim : c, i % 2 ? 0.94 : 1.021),
      q = depth + (key ? 0.073 : 0);
    for (const z of [-q, q]) {
      s.quad(at(a, lo, z), at(a, hi, z), at(b, hi, z), at(b, lo, z), c0, Mat.Stone);
    }
    for (const rad of [lo, hi]) {
      s.quad(
        at(a, rad, q),
        at(b, rad, q),
        at(b, rad, -q),
        at(a, rad, -q),
        tint(c0, rad === lo ? 0.784 : 1.173),
        Mat.Stone,
      );
    }
    if (key) {
      for (const k of [a, b]) s.quad(at(k, lo, q), at(k, hi, q), at(k, hi, -q), at(k, lo, -q), c0, Mat.Stone);
    }
  }
}
/** Heraldry, lamps and ironwork hang off the fascias, below foot level.
 * The bridge's top and the path under its centre stay continuous. */
function bridgeFace(s: Sculpt, r: Region, map: number, long: number, h: number, span: number) {
  const width = long / span;
  const forge = map === RegionId.AshenFoundry || map === RegionId.CrownOfChains;
  const court = map === RegionId.EmberfallKeep || map === RegionId.HollowObservatory;
  const color = map === RegionId.HollowObservatory ? 0x454694 : r.cloth;
  if (court || forge) {
    s.box([0, h - 0.138, 0.079], [long, 0.176, 0.067], forge ? iron : r.roof, Mat.Metal);
    s.box([0, h - 0.247, 0.113], [long, 0.049, 0.069], r.metal, Mat.Brass);
    s.box([0, 0.034, 0.119], [long, 0.051, 0.084], r.metal, Mat.Brass);
  }
  for (let j = 0; j < span; j++) {
    const x = (j + 0.5) * width - long / 2;
    const end = min(j, span - j - 1);
    if ((court && end === 1) || (map === RegionId.BrasswaterMill && end === 0)) {
      s.rod([x, 0.073, 0.076], [x, 0.038, 0.311], 0.059, iron, Mat.Metal);
      banner(s, [x, 0.033, 0.304], 0, color, court ? 1.692 : 1.259, 1.12, edge, !!s.detail);
    } else if (forge) {
      if (map === RegionId.AshenFoundry && s.detail) {
        // Copper steam main, clipped to every second crossbeam.
        const end = x + width * 0.5;
        s.rod([x - width / 2, -0.164, 0.048], [end, -0.164, 0.048], 0.108, 0xc47643, Mat.Brass, 0.108, 8);
        for (const offset of [-0.133, 0.133])
          s.rod(
            [x + offset - 0.037, -0.164, 0.048],
            [x + offset + 0.037, -0.164, 0.048],
            0.15,
            brass,
            Mat.Brass,
            0.15,
            8,
          );
        if (j % 2 === 0) {
          s.box([end, h * 0.252, 0.174], [0.417, h * 0.925 + 0.295, 0.166], iron, Mat.Metal, 0.044);
          for (const g of sides) {
            s.rod(
              [end, -0.156, 0.191],
              [end + g * 0.724, h * 0.881, 0.184],
              0.084,
              r.metal,
              Mat.Brass,
              0.067,
              4,
            );
            bolt(s, [end, h * 0.255 + g * 0.237, 0.26], 0.098, brass);
          }
        }
      }
      for (const d of sides) {
        s.box([x + d * width * 0.269, h * 0.48, 0.126], [width * 0.322, 0.089, 0.062], r.light, Mat.Window);
        s.rod([x, 0.036, 0.088], [x + d * width * 0.447, -0.047, 0.087], 0.052, r.metal, Mat.Metal, 0.039, 4);
      }
    } else if (((court && end === 2) || (map === RegionId.LanternQuarry && j % 2 === 0)) && s.detail) {
      s.rod([x, 0.094, 0.072], [x, -0.083, 0.371], 0.043, iron, Mat.Metal);
      lantern(s, [x, -0.473, 0.371], r.light, 1.311);
    }
    if (court && end < 2 && Math.abs(x) > width * 0.5 && s.detail) {
      // Short loops of gold cord join the brackets at each abutment.
      const step = Math.sign(x) * width;
      const loop: V[] = [];
      for (let k = 0; k <= 8; k++) loop.push([x - (step * k) / 8, 0.131 - 0.347 * sin((PI * k) / 8), 0.217]);
      s.line(loop, 0.028, brass, Mat.Brass, 4);
    }
  }
  if (court && long >= 10)
    s.group(T(0, 0.027, 0.213, 0, 0, 0, 1.478), () => shield(s, r.roof, brass, r.light));
}

/** A weathered wheel painted onto the mill's starting pier. Keep the
 * grain and narrow gaps visible through the gaps between spokes. */
function millMark(s: Sculpt) {
  const paint = 0xe6bb79;
  s.ring(O, 1.871, 0.052, paint, Mat.Cloth, 56);
  s.ring(O, 1.716, 0.108, 0x1e535a, Mat.Cloth, 56);
  s.ring(O, 1.589, 0.043, paint, Mat.Cloth, 56);
  s.ring(O, 0.551, 0.096, paint, Mat.Cloth, 28);
  for (let i = 0; i < 12; i++) {
    s.group(T(0, 0, 0, (TAU * i) / 12), () => {
      s.quad([-0.043, 0, 0.549], [-0.077, 0, 1.508], [0.072, 0, 1.508], [0.043, 0, 0.549], paint, Mat.Cloth);
      s.quad(
        [-0.094, 0, 2.038],
        [0, 0, i % 3 ? 2.206 : 2.564],
        [0.094, 0, 2.038],
        [0, 0, 1.896],
        paint,
        Mat.Cloth,
      );
    });
  }
}
function bridge(s: Sculpt, r: Region, w: number, d: number, h: number, map: number) {
  const long = max(w, d),
    wide = min(w, d);
  const timber =
    map === RegionId.VerdantRuins ||
    map === RegionId.BrasswaterMill ||
    map === RegionId.LanternQuarry ||
    map === RegionId.GalehookIsles ||
    map === RegionId.CrownOfChains;
  const wet = map === RegionId.BrasswaterMill;
  const c = timber
    ? map === RegionId.VerdantRuins
      ? 0x66442f
      : map === RegionId.BrasswaterMill
        ? 0x745143
        : 0x89523a
    : r.stone;
  const accent = timber ? tint(c, 1.18) : r.trim;
  s.group(T(0, 0, 0, w >= d ? 0 : PI / 2), () => {
    s.box(
      [0, h * 0.414, 0],
      [long, h * 0.79, wide - 0.131],
      tint(c, 0.73),
      timber ? Mat.Wood : Mat.Stone,
      0.069,
    );
    const n = Math.ceil(long / (timber ? 0.422 : 0.83)),
      spacing = long / n;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * spacing - long * 0.5;
      s.box(
        [x, h - 0.108, 0],
        [spacing - 0.015, 0.216, wide],
        tint(c, 1 + 0.145 * sin(i * 7)),
        timber ? (w >= d ? Mat.DeckZ : Mat.DeckX) : Mat.Stone,
        0.024,
      );
    }
    // Stagger the joints, then pin each end down with a pair of dogs.
    if (timber && wide > 3.1 && s.detail) {
      const rng = random(n * 14);
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * spacing - long * 0.5;
        const seam = wide * (Math.floor(rng() * 5) - 2) * 0.123;
        s.box([x, h - 0.006, seam], [spacing - 0.041, 0.022, 0.035], 0x352329, Mat.Wood);
        for (const dir of sides) {
          const z = seam + dir * 0.125;
          s.ring([x + dir * 0.058, h + 0.006, z], 0.04, 0.04, iron, Mat.Metal, 6);
          s.ring([x + dir * 0.058, h + 0.011, z], 0.027, 0.027, 0xe3b980, Mat.Brass, 6);
        }
      }
    }
    const span = Math.ceil(long / 3.5);
    // Alternate decking and tied crossbeams all the way through the section.
    // Keep the passage under the centre open to sight and ranged attacks.
    for (let i = 0; i <= span; i++) {
      const x = (i / span - 0.5) * long;
      s.box(
        [x, -0.044, 0],
        [0.176, 0.214, wide + 0.065],
        timber ? wood : r.stone,
        timber ? Mat.Wood : Mat.Stone,
        0.036,
      );
      if (s.detail)
        for (const d of sides)
          s.box([x, -0.105, d * (wide * 0.5 - 0.203)], [0.233, 0.134, 0.355], r.metal, Mat.Metal, 0.024);
    }
    for (const dir of sides) {
      const z = dir * (wide * 0.5 - 0.096);
      s.box([0, h - 0.151, z], [long, 0.284, 0.221], accent, timber ? Mat.Wood : Mat.Stone, 0.043);
      s.box([0, 0.126, z], [long, 0.172, 0.158], r.metal, Mat.Metal, 0.024);
      if (long > 8) s.group(T(0, 0, z, dir < 0 ? PI : 0), () => bridgeFace(s, r, map, long, h, span));
      if (wet) {
        // Riveted binding straps keep the board ends distinct from water.
        const lip = dir * (wide * 0.5 - 0.341);
        s.box([0, h - 0.016, lip], [long, 0.047, 0.228], iron, Mat.Metal);
        s.box([0, h + 0.007, lip - dir * 0.144], [long, 0.009, 0.044], brass, Mat.Brass);
        if (s.detail)
          for (let i = 0; i < n; i++)
            s.cylinder(
              [(i + 0.5) * spacing - long * 0.5, h + 0.017, lip],
              0.062,
              0.027,
              r.metal,
              Mat.Brass,
              6,
            );
      }
      if (
        !timber &&
        (map === RegionId.EmberfallKeep ||
          map === RegionId.AshenFoundry ||
          map === RegionId.HollowObservatory)
      ) {
        const half = long * 0.5;
        const sections = Math.round(half * 2.35);
        const soffit = (k: number, t = 0): V => [
          half * Math.sin(k),
          -0.027 - 1.189 * (1 - Math.cos(k)) - t,
          z + dir * 0.119,
        ];
        // Cut stone voussoirs follow a shallow elliptical arch. The
        // outside ends seat into the abutments of the climbable platforms.
        for (let i = 0; i < sections; i++) {
          const a = Math.asin((i * 2) / sections - 1);
          const b = Math.asin(((i + 1) * 2) / sections - 1);
          const x = soffit(a),
            y = soffit(b);
          const a0: V = [x[0], 0.098, x[2]],
            b0: V = [y[0], 0.098, y[2]];
          const shade = tint(c, 0.647 + 0.149 * cos(i * 2.078));
          s.quad(a0, b0, y, x, shade, Mat.Masonry);
          const qa = soffit(a, 0.151),
            qb = soffit(b, 0.151);
          s.quad(x, y, qb, qa, tint(r.trim, 0.803 + 0.097 * (i % 2)), Mat.Stone);
          const depth: V = [0, 0, -dir * 0.293];
          s.quad(
            qa,
            qb,
            [qb[0], qb[1], qb[2] + depth[2]],
            [qa[0], qa[1], qa[2] + depth[2]],
            shade,
            Mat.Stone,
          );
          if (s.detail && i % 2 === 1) s.rod(x, qa, 0.026, r.metal, Mat.Brass, 0.031, 5);
        }
        for (const side of sides) {
          const x = side * (half - 0.124);
          s.box([x, -0.291, z], [0.47, 1.569, 0.29], r.stone, Mat.Masonry, 0.034);
          for (const y of [-1.052, -0.931, 0.105, 0.376])
            s.box([x, y, z], [0.516, 0.115, 0.365], y > 0 ? r.trim : r.metal, Mat.Stone, 0.016);
          if (s.detail) {
            const mount: V = [x - side * 0.376, -0.648, z + dir * 0.331];
            lantern(s, mount, r.light, 1.227);
            s.rod([mount[0], -0.167, z], [mount[0], -0.193, mount[2]], 0.056, iron, Mat.Metal);
          }
        }
      } else if (
        (map === RegionId.BrasswaterMill ||
          map === RegionId.LanternQuarry ||
          map === RegionId.CrownOfChains) &&
        long > 8.5 &&
        s.detail
      ) {
        for (const side of sides) {
          const x = side * (long * 0.5 - 0.124);
          s.rod([x, -0.824, z], [x - side * 2.381, -0.045, z], 0.15, wood, Mat.Wood, 0.166, 6);
          s.rod([x, -0.923, z], [x, 0.164, z], 0.159, wood, Mat.Wood, 0.149, 6);
          s.rod([x, -0.672, z], [x - side * 1.155, -0.077, z], 0.102, r.metal, Mat.Metal, 0.094, 5);
        }
      }
      for (let j = 0; j < span; j++) {
        const x = ((j + 0.5) * long) / span - long * 0.5;
        s.box([x, h * 0.5, z], [0.361, h + 0.041, 0.316], timber ? iron : r.roof, Mat.Metal, 0.042);
        s.box([x, h * 0.5, z + dir * 0.16], [0.24, 0.311, 0.081], r.metal, Mat.Brass, 0.031);
        s.group(T(x, h * 0.5, z + dir * 0.224, 0, 0, 0.785), () =>
          s.box(O, [0.128, 0.128, 0.097], wet ? arc : r.light, Mat.Crystal, 0.012),
        );
        if (
          j % 3 === 0 &&
          dir < 0 &&
          !(
            [
              RegionId.EmberfallKeep,
              RegionId.BrasswaterMill,
              RegionId.AshenFoundry,
              RegionId.HollowObservatory,
            ] as number[]
          ).includes(map)
        )
          banner(s, [x, 0.096, z + dir * 0.21], PI, r.cloth, 0.83, 0.562, r.metal, false);
      }
      if (
        (
          [
            RegionId.VerdantRuins,
            RegionId.FrostveilPass,
            RegionId.GalehookIsles,
            RegionId.CrownOfChains,
            RegionId.RiftNexus,
          ] as number[]
        ).includes(map)
      ) {
        // Crystals suspended beneath unsupported ends and rigging above.
        for (const d of sides) {
          const x = d * (long * 0.5 - 0.582);
          s.box([x, h - 0.165, z], [0.526, 0.481, 0.467], r.roof, Mat.Metal, 0.074);
          s.cylinder([x, -0.064, z], 0.314, 0.217, r.metal, Mat.Brass, 8, 0.337);
          s.crystal([x, -0.356, z], 0.229, 0.971, r.light);
          s.hoop([x, -0.305, z], 0.31, 0.035, r.metal, Mat.Brass, 12);
          s.rod([x, h, z], [x, h + 0.692, z], 0.068, wood, Mat.Wood, 0.051);
          bolt(s, [x, h + 0.692, z], 0.081, r.metal);
        }
        const ropes: V[] = [];
        for (let j = 0; j <= 20; j++) {
          const v = j / 20;
          ropes.push([(v - 0.5) * (long - 1.164), h + 0.656 - 0.456 * sin(PI * v), z]);
        }
        s.line(ropes, 0.036, r.metal, Mat.Wood, 5);
      }
      if (map === RegionId.VerdantRuins) {
        const path: V[] = [];
        for (let i = 0; i <= 37; i++) {
          const x = (i / 37 - 0.5) * long;
          path.push([x, h * 0.5 + sin(i * 0.779) * 0.211, z + dir * 0.162 * cos(i * 0.779)]);
        }
        s.line(path, 0.118, 0x683629, Mat.Wood, 7);
        for (let i = 0; i < 38; i += 3) s.oval(path[i], [0.288, 0.216, 0.224], r.tree, Mat.Leaf, 7, 4, false);
      }
    }
  });
}
function rising(s: Sculpt, r: Region, w: number, h: number, d: number, map: number) {
  const a = d * 0.5,
    k = w * 0.5,
    stretch = hypot(d, h);
  const woodDeck =
    map === RegionId.BrasswaterMill || map === RegionId.GalehookIsles || map === RegionId.LanternQuarry;
  const trim = woodDeck ? wood : r.trim;
  for (const x of [-k, k]) {
    s.tri([x, 0, -a], [x, h, a], [x, 0, a], tint(r.stone, 0.859), Mat.Masonry);
    s.rod([x, 0.111, -a + 0.2], [x, 0.111, a], 0.121, r.trim, Mat.Stone, 0.122, 5);
    s.rod([x, 0.083, -a], [x, h, a], 0.095, trim, Mat.Stone, 0.137, 6);
    for (const j of [0.244, 0.51, 0.784]) {
      const y = j * h,
        z = (j - 0.5) * d;
      s.box([x, y * 0.462, z], [0.122, y * 0.851, 0.212], trim, Mat.Stone, 0.042);
    }
  }
  s.quad([-k, 0, a], [k, 0, a], [k, h, a], [-k, h, a], r.stone, Mat.Masonry);
  s.group(T(0, h * 0.5, 0, 0, -atan2(h, d)), () => {
    s.box([0, -0.116, 0], [w, 0.184, stretch], r.stone, Mat.Stone);
    const n = Math.ceil(stretch / (woodDeck ? 0.452 : 0.58)),
      q = stretch / n;
    for (let i = 0; i < n; i++) {
      const z = (i + 0.5) * q - stretch * 0.5;
      s.box(
        [0, -0.054, z],
        [w - 0.056, 0.108, q - 0.014],
        tint(woodDeck ? wood : r.road, 0.922 + 0.076 * cos(i * 2.7)),
        woodDeck ? Mat.DeckX : Mat.Stone,
        0.018,
      );
    }
    for (const x of [-k + 0.172, k - 0.172])
      s.box([x, -0.021, 0], [0.234, 0.091, stretch], trim, woodDeck ? Mat.Wood : Mat.Stone, 0.026);
    for (let i = 0; i < 3; i++) {
      const z = -stretch * 0.392 + 0.289 * i;
      for (const x of sides)
        s.rod([x * 0.335, 0.018, z], [0, 0.018, z + 0.159], 0.038, r.metal, Mat.Brass, 0.048, 4);
    }
  });
}
function masonry(s: Sculpt, r: Region, w: number, d: number, h: number, kind: Solid['kind'], map: number) {
  const keep = kind === 'wall',
    roof = kind === 'roof';
  const body = roof ? r.roof : tint(r.stone, 0.829);
  const trim = r.trim;
  s.box([0, h * 0.5, 0], [w, h - 0.042, d], body, Mat.Masonry, 0.092);
  s.box(
    [0, h - 0.107, 0],
    [w + 0.076, 0.214, d + 0.085],
    roof ? r.roof : r.road,
    roof ? Mat.Tile : Mat.Ground,
    0.033,
  );
  s.box([0, h - 0.237, 0], [w + 0.148, 0.106, d + 0.148], trim, Mat.Stone, 0.029);
  if (roof) {
    for (const side of sides) {
      s.box([side * (w * 0.5 - 0.25), 0.069, 0], [0.254, 0.138, d + 0.098], r.roof, Mat.Wood, 0.028);
      s.box([0, 0.079, side * (d * 0.5 - 0.235)], [w + 0.119, 0.156, 0.223], r.roof, Mat.Wood, 0.036);
    }
    return;
  }

  s.box([0, 0.153, 0], [w + 0.17, 0.306, d + 0.17], trim, Mat.Stone, 0.075);
  if (h < 0.9) return;
  for (const dir of sides)
    for (const dz of sides) {
      const x = dir * (w * 0.5 - 0.176),
        z = dz * (d * 0.5 - 0.175);

      s.box([x, h * 0.49, z], [0.573, h * 0.924, 0.586], r.stone, Mat.Stone, 0.046);
      for (const y of [0.271, h - 0.501]) s.box([x, y, z], [0.673, 0.232, 0.687], r.trim, Mat.Stone, 0.051);
      s.box([x, h - 0.423, z], [0.631, 0.044, 0.648], r.metal, Mat.Brass, 0.008);
    }
  for (let i = 0; i < 4; i++) {
    const span = i % 2 ? d : w;
    s.group(T(0, 0, 0, i * PI * 0.5), () => {
      s.group(T(0, 0, (i % 2 ? w : d) * 0.5), () => {
        const width = Math.floor(span / 3.77);
        for (let j = 0; j < width; j++) {
          const x = ((j + 0.5) / width - 0.5) * (span - 0.536);
          if (keep) {
            if (j % 2 === 0 && span > 3.1 && map !== RegionId.Headquarters) {
              banner(s, [x, h - 0.482, 0.174], 0, r.cloth, min(2.396, h * 0.721), 1.121, r.metal);
            } else {
              s.box([x, h * 0.57, 0.031], [0.372, 0.93, 0.108], ink, Mat.Stone, 0.044);
              s.box([x, h * 0.57, 0.092], [0.107, 0.861, 0.023], r.light, Mat.Light);
            }
          } else {
            const k = min(1.37, (span / width) * 0.334);
            s.group(T(x, 0.172, 0), () => {
              ogee(s, h * 0.689, k, 0.16, r.stone, r.trim);
              s.box([0, h * 0.321, 0.046], [0.564, h * 0.551, 0.093], tint(body, 0.677), Mat.Stone, 0.049);
              s.box([0, h * 0.332, 0.094], [0.129, h * 0.291, 0.029], r.roof, Mat.Stone, 0.011);
            });
          }
        }
      });
    });
  }
}
function ice(s: Sculpt, w: number, h: number, d: number) {
  s.box([0, h * 0.431, 0], [w - 0.171, h * 0.862, d - 0.294], 0x356397, Mat.Crystal, 0.182);
  const rand = random(1);
  for (let i = 0; i < 27; i++) {
    const side = i % 2 ? 1 : -1;
    const x = (i / 27 - 0.482) * (w - 0.149),
      z = side * d * (0.371 + rand() * 0.041);
    const k = h * (0.774 + 0.247 * rand());
    const radius = 0.312 + 0.125 * rand(),
      lateral = (rand() - 0.5) * 0.597;
    const facet = tint(0x4470a9, 0.741 + rand() * 0.439);
    s.lathe(
      [x, 0, z],
      [
        [0, radius * 1.12],
        [k * (0.221 + rand() * 0.156), radius * 1.22, radius * 0.861, lateral * 0.38],
        [k * (0.681 + rand() * 0.214), radius * 0.78, radius * 0.69, lateral * 0.79],
        [k, 0.022, 0.018, lateral, side * rand() * 0.18],
      ],
      facet,
      Mat.Crystal,
      5,
      false,
      true,
      tint(0xa6e3ff, 0.789 + rand() * 0.281),
    );
    if (s.detail) {
      for (let j = 0; j < 3; j++) {
        const px = x + (rand() - 0.5) * 0.273,
          pz = z + side * 0.193;
        const shard: V = [
          px + (rand() - 0.5) * 0.504,
          0.387 + rand() * 0.867,
          pz + side * (0.161 + rand() * 0.191),
        ];
        s.rod(
          [px, 0.015, pz],
          shard,
          0.129 + 0.116 * rand(),
          tint(0x62adcf, 0.717 + rand() * 0.316),
          Mat.Crystal,
          0.012,
          5,
        );
        s.tri(
          [px - 0.151, 0.019, pz + side * 0.102],
          [px + 0.137, 0.118, pz + side * 0.113],
          shard,
          0xb7eaff,
          Mat.Snow,
        );
      }
    }
  }
  s.box([0, h - 0.039, 0], [w - 0.053, 0.079, d - 0.152], 0xb8e0f6, Mat.Snow, 0.042);
}
/** Aether anchors hold up isolated platforms without adding impassable
 * supports to routes that creatures can follow under the upper deck. */
export function suspenders(stage: Stage, lens: Director, r: Region, map: number, e: Environment) {
  if (
    !(
      [RegionId.VerdantRuins, RegionId.FrostveilPass, RegionId.GalehookIsles, RegionId.RiftNexus] as number[]
    ).includes(map)
  )
    return;
  for (const s of lens.layout.solids) {
    if (s.kind !== 'bridge' || s.approach) continue;
    const dx = s.w > s.d ? 1 : 0,
      dz = 1 - dx;
    for (const dir of sides) {
      const offset = dir * (Math.max(s.w, s.d) * 0.5 - 0.741);
      const x = s.x + offset * dx,
        z = s.z + offset * dz;
      const attached = lens.layout.solids.some(
        (q) =>
          q !== s &&
          q.y === 0 &&
          q.h > 2.65 &&
          Math.abs(q.x - x) < q.w * 0.5 + 1 &&
          Math.abs(q.z - z) < q.d * 0.5 + 1,
      );
      if (attached) continue;
      const p: V = [x, s.y - 0.584, z];
      const range = hypot(lens.eye[0] - x, lens.eye[2] - z);
      if (range > 41) continue;
      stage.draw(
        'levitation/' + r.roof,
        (m) => {
          m.lathe(
            O,
            [
              [-0.072, 0.174],
              [0.082, 0.372],
              [0.162, 0.442],
              [0.321, 0.53],
              [0.457, 0.735],
              [0.573, 0.796],
            ],
            tint(r.stone, 0.817),
            Mat.Metal,
            8,
          );
          for (const [h, rad] of [
            [0.35, 0.592],
            [0.12, 0.466],
            [-0.016, 0.364],
          ]) {
            m.hoop([0, h, 0], rad, 0.044, r.metal, Mat.Brass, 14, 5);
          }
          for (let j = 0; j < 6; j++) {
            const a = (j * TAU) / 6;
            m.rod(
              [sin(a) * 0.681, 0.442, cos(a) * 0.681],
              [sin(a) * 0.298, -0.207, cos(a) * 0.298],
              0.061,
              r.metal,
              Mat.Brass,
              0.028,
              5,
            );
          }
        },
        T(...p),
      );
      stage.draw(
        'anchor-crystal/' + r.light,
        (m) => {
          m.crystal(O, 0.284, 0.937, r.light, Mat.Crystal, 6);
          m.hoop(O, 0.388, 0.021, r.light, Mat.Light, 20, 5);
          for (let i = 0; i < 5; i++) {
            const a = (i * TAU) / 5;
            m.crystal([sin(a) * 0.371, -0.043, cos(a) * 0.371], 0.052, 0.213, r.light, Mat.Crystal, 5);
          }
        },
        T(x, p[1] - 0.361 + 0.047 * sin(e.time * 2 + x), z, e.time * 0.719),
      );
      if (e.low || range > 29) continue;
      halo(stage, lens, [x, p[1] - 0.427, z], 1.118, r.light, 0.281);
      for (let j = 0; j < 8; j++) {
        const a = e.time + j * 2.381;
        const f = (j / 8 + e.time * 0.443) % 1;
        mote(
          stage,
          [x + sin(a) * 0.233, p[1] - 1.429 + f * 0.999, z + cos(a) * 0.233],
          0.038,
          r.light,
          0.582 * sin(f * PI),
          1.607,
        );
      }
    }
  }
}
export function structures(s: Sculpt, scene: Layout, r: Region, map: number, overhead = false) {
  for (const obj of scene.solids) {
    if (obj.kind === 'lift') continue; // Each moving cage has a separate transform.
    if (isTerrace(obj)) continue; // The courtyard draws these with the paving.
    if (obj.alcove || obj.castle || obj.indoor) continue; // Workshop walls and posts are built with their interiors.
    const { kind, x, y, z, w, h, d } = obj;
    if (overhead && (kind === 'roof' || (kind === 'bridge' && !obj.approach))) continue;
    s.group(T(x, y, z), () => {
      if (map <= RegionId.VerdantRuins && obj.landmark === 'ward')
        return keepWard(s, r, obj, map, overhead, scene);
      if (
        obj.landmark ||
        (kind === 'platform' &&
          (
            [
              RegionId.VerdantRuins,
              RegionId.LanternQuarry,
              RegionId.FrostveilPass,
              RegionId.GalehookIsles,
            ] as number[]
          ).includes(map))
      )
        landmark(s, r, obj, map, overhead, scene);
      else if (obj.approach === 'steps') stairway(s, r, obj);
      else if (obj.approach === 'crossing') causeway(s, r, obj, map);
      else if (kind === 'ramp') rising(s, r, w, h, d, map);
      else if (kind === 'bridge') {
        bridge(s, r, w, d, h, map);
        if (map === RegionId.BrasswaterMill && x === scene.spawn.x && z === scene.spawn.z)
          s.group(T(0, h + 0.016, 0), () => millMark(s));
      } else if (kind === 'ice') ice(s, w, h, d);
      else masonry(s, r, w, d, h, kind, map);
    });
  }
}

export function keepGate(s: Sculpt, r: Region, corrupt = true, mobile = false) {
  const h = 4.435;
  const metal = r.metal;
  const trim = corrupt ? 0xd46444 : metal;
  const c = corrupt ? ember : arc;
  ogee(s, h, 2.035, 1.285, r.trim, metal);
  for (const d of sides) {
    s.box([d * 2.624, 1.999, 0], [0.582, 4.298, 1.436], r.stone, Mat.Stone, 0.058);
    s.box([d * 2.571, 0.354, 0.044], [0.781, 0.738, 1.596], r.trim, Mat.Stone, 0.061);
    s.box([d * 2.561, 3.682, 0.044], [0.869, 0.327, 1.624], r.trim, Mat.Stone, 0.064);
    s.box([d * 2.581, 3.49, 0.044], [0.812, 0.121, 1.528], metal, Mat.Brass, 0.032);
    s.lathe(
      [d * 2.568, 3.804, 0],
      [
        [0, 0.513],
        [0.314, 0.462],
        [1.421, 0.043],
      ],
      r.roof,
      Mat.Tile,
      4,
      false,
      true,
      r.trim,
      0.785,
    );
    s.crystal([d * 2.568, 5.234, 0], 0.131, 0.478, c, Mat.Crystal);
    lantern(s, [d * 2.468, 2.781, 0.899], c, 1.784);
    s.rod([d * 2.468, 3.228, 0.736], [d * 2.468, 3.228, 0.923], 0.062, iron, Mat.Metal);
    s.box([d * 1.958, 1.176, 0.415], [0.109, 2.446, 0.248], trim, Mat.Brass, 0.038);
    if (corrupt) s.crystal([d * 1.854, 1.371, 0.568], 0.096, 0.794, c, Mat.Light);
  }
  s.group(T(0, 4.593, 0.711, 0, 0, 0.785), () => {
    s.box(O, [0.72, 0.72, 0.356], iron, Mat.Metal, 0.092);
    s.box([0, 0, 0.182], [0.568, 0.568, 0.091], metal, Mat.Brass, 0.086);
    s.box([0, 0, 0.242], [0.412, 0.412, 0.078], ink, Mat.Metal, 0.047);
    s.box([0, 0, 0.297], [0.269, 0.269, 0.077], c, Mat.Light, 0.034);
  });
  if (mobile) return;
  if (corrupt) return portalChamber(s, r);
  const at = (a: number): V => [1.992 * sin(a), 2.402 + 1.967 * cos(a), 0.023];
  for (let i = 0; i < 19; i++) {
    const a = (i / 19 - 0.5) * PI,
      b = ((i + 1) / 19 - 0.5) * PI;
    s.tri([0, 2.402, 0], at(a), at(b), 0x241e35, Mat.Stone);
    s.rod(at(a), at(b), 0.051, c, Mat.Light, 0.053, 5);
  }
  s.box([0, 1.2, -0.091], [4.121, 2.406, 0.156], 0x2a2132, Mat.Stone);
  s.group(T(0, 1.91, 0.094, 0, PI / 2), () => {
    s.ring(O, 1.48, 0.028, c, Mat.Light, 32);
    s.ring(O, 1.63, 0.085, trim, Mat.Brass, 32);
    for (let i = 0; i < 8; i++) {
      const k = (i * TAU) / 8;
      s.group(T(1.475 * sin(k), 0.061, 1.475 * cos(k), k), () => s.crystal(O, 0.095, 0.518, c, Mat.Light, 4));
    }
  });
}

/** A clear line between playable terrain and backdrop. Sightlines to each
 * spawn socket are cut out before the four wall courses are built. */
export function boundary(stage: Stage, r: Region, scene: Layout, map: number, low = false, overhead = false) {
  const extent = map === RegionId.Headquarters ? castle.court : scene.bounds;
  const key = 'border/' + map + '/' + r.roof + '/' + overhead;
  const gates = scene.lanes.map((route) => point(route[0]));
  stage.draw(
    key,
    (s) => {
      if (map !== RegionId.Headquarters && scene.cutouts.length) return shoreline(s, r, scene, map, overhead);
      const rng = random(33 + map);
      for (let i = 0; i < 4; i++) {
        const yaw = (PI * i) / 2;
        s.group(T(0, 0, 0, yaw), () =>
          s.group(T(0, -0.074, -extent - 0.91), () => {
            const gatesHere = gates
              .map(([x, _y, z]) => [x * cos(yaw) - z * sin(yaw), x * sin(yaw) + z * cos(yaw)])
              .filter(([, z]) => abs(z + extent) < 0.014)
              .map(([x]) => x)
              .sort((a, b) => a - b);
            if (map === RegionId.Headquarters && i === 2) gatesHere.push(0);
            const open =
              map === RegionId.LanternQuarry || map === RegionId.GalehookIsles || map === RegionId.RiftNexus;
            const short =
              map === RegionId.VerdantRuins ||
              map === RegionId.AshenFoundry ||
              map === RegionId.HollowObservatory;
            const h = open ? 0.726 : short ? 1.833 : map === RegionId.Headquarters ? 3.94 : 2.665;
            let x = -extent;
            for (const next of [...gatesHere, extent + 2.874]) {
              const end = next - 2.874;
              if (end > x + 0.211) {
                const size = end - x;
                const n = Math.max(1, Math.ceil(size / 12.3));
                for (let j = 0; j < n; j++) {
                  const mid = x + (size * (j + 0.5)) / n,
                    w = size / n;
                  if (map === RegionId.VerdantRuins) {
                    s.group(T(mid, -0.253, 0), () => parapet(s, r, w, h * 0.77 + 0.5 * rng(), 1.017, false));
                    for (let k = 0; k < 6; k++)
                      boulder(s, [mid + (rng() - 0.5) * w, 0.425, 0.17], 0.736 + 0.699 * rng(), r.stone, k);
                  } else {
                    s.group(T(mid, 0, 0), () => parapet(s, r, w, h, 1.076, !low && !open));
                    if (!open && j % 2 === 0 && w > 4.1 && map !== RegionId.Headquarters) {
                      banner(s, [mid, h + 0.102, 0.794], 0, r.cloth, h * 0.738, 1.25, metalTone(r));
                      s.rod([mid, h - 0.248, 0.371], [mid, h + 0.143, 0.879], 0.043, iron, Mat.Metal);
                    }
                  }
                  if (
                    j > 0 &&
                    (map === RegionId.EmberfallKeep ||
                      map === RegionId.FrostveilPass ||
                      map === RegionId.Headquarters)
                  ) {
                    const tx = x + (size * j) / n;
                    const height = h + 2.93 + 2 * rng();
                    // The gatehouse replaces the pair of small north towers.
                    if (map !== RegionId.Headquarters || i !== 2 || abs(tx) > 9)
                      s.group(T(tx, 0, -1.944), () => turret(s, r, height, 1.486, true));
                  }
                  if (!open && w > 4.35) {
                    for (const side of sides) {
                      const q = mid + side * (w * 0.5 - 0.946);
                      lantern(s, [q, h * 0.69, 0.761], r.light, 1.156);
                      s.rod(
                        [q, h * 0.692 + 0.334, 0.447],
                        [q, h * 0.692 + 0.334, 0.781],
                        0.036,
                        iron,
                        Mat.Metal,
                      );
                    }
                  }
                }
              }
              x = next + 2.874;
            }
            if (!open && map !== RegionId.LanternQuarry) {
              s.group(T(-extent - 0.625, 0, -0.457), () => turret(s, r, 5.63 + 2.27 * rng(), 1.661, true));
            } else {
              s.group(T(-extent - 0.633, 0.016, -0.81), () => {
                s.lathe(
                  O,
                  [
                    [0, 1.613],
                    [0.513, 1.592],
                    [h + 1, 0.858],
                    [h + 1.273, 1.042],
                  ],
                  r.stone,
                  Mat.Stone,
                  8,
                );
                s.crystal([0, h + 2.642, 0], 0.551, 2.638, r.light);
              });
            }
          }),
        );
      }
    },
    undefined,
    0xffffff,
    1,
    'opaque',
    undefined,
    low ? 0 : 1,
  );
  for (const a of gates) {
    const yaw = gateYaw(a);
    // Bridge the recess even at ground level. The threshold meets the
    // gameplay plane and extends under the heels of both stone piers.
    const depth = gateRecess + 0.98;
    const inset = depth * 0.5;
    const height = a[1] + 0.44;
    stage.draw(
      'gate-plinth/' + r.roof,
      (s) => {
        s.box([0, 0.482, 0], [5.98, 0.964, depth], r.stone, Mat.Masonry, 0.043);
        s.box([0, 0.968, 0], [6.084, 0.064, depth + 0.074], r.trim, Mat.Stone, 0.01);
      },
      T(a[0] - inset * sin(yaw), -0.436, a[2] - inset * cos(yaw), yaw, 0, 0, 1, height, 1),
    );
    stage.draw(
      'gate/' + r.roof,
      (s) => keepGate(s, r),
      gateMount(a, yaw),
      0xffffff,
      1,
      'opaque',
      undefined,
      low ? 0 : 1,
    );
  }
  if (hasVista(map) || overhead) return;
  stage.draw(
    key + '/outer',
    (s) => {
      const rng = random(118 + map);
      for (let side = 0; side < 4; side++) {
        s.group(T(0, 0, 0, side * PI * 0.5), () => {
          const n = low ? 14 : 27;
          for (let i = 0; i < n; i++) {
            const x = extent * (((i + rng()) / n) * 2.15 - 1.08);
            // North of the courtyard the new hall occupies the former treeline.
            const bank =
              map === RegionId.Headquarters && side === 2 && abs(x) < castle.halfWidth + 7
                ? castle.north + 2
                : extent;
            const z = -bank - 3.882 - rng() * 8.776;
            const h = 3.63 + rng() * 7.68;
            const fern = blend(r.tree, r.leaves, 0.621 * rng());
            s.group(T(x, -1.68, z, TAU * rng()), () => {
              if (
                map === RegionId.EmberfallKeep ||
                map === RegionId.VerdantRuins ||
                map === RegionId.BrasswaterMill ||
                map === RegionId.FrostveilPass ||
                map === RegionId.Headquarters
              ) {
                if (!low && (map !== RegionId.FrostveilPass ? i % 3 === 0 : i % 4 === 0))
                  fir(s, h * 1.231, r.tree, i * 17 + side, 2);
                else if (map === RegionId.FrostveilPass || i % 4 === 0)
                  pine(s, h, r.tree, map === RegionId.FrostveilPass, i, true);
                else oak(s, h, i % 3 ? fern : r.leaves, i, true);
              } else if (
                map === RegionId.LanternQuarry ||
                map === RegionId.AshenFoundry ||
                map === RegionId.CrownOfChains ||
                map === RegionId.RiftNexus
              ) {
                const color = blend(r.stone, r.roof, 0.56);
                rockSpire(s, O, 1.976 + rng() * 2, h + 2, color, false, i);
                if (map === RegionId.LanternQuarry || map === RegionId.RiftNexus) {
                  s.group(T(0, h, 0, 0, rng() * 1.14 - 0.57), () =>
                    s.crystal(O, 0.855, h, r.light, Mat.Crystal, 5),
                  );
                }
              } else if (map === RegionId.HollowObservatory) {
                if (i % 3 === 0) turret(s, r, h, 1.372, false, false);
              }
            });
          }
        });
      }
    },
    undefined,
    0xffffff,
    1,
    'backdrop',
    undefined,
    low ? 0 : 1,
  );
}
function metalTone(r: Region) {
  return blend(r.metal, edge, 0.319);
}
