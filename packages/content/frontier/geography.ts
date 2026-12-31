const { abs, sin, cos, hypot, max, min, round } = Math;
const smooth = (f: number) => {
  const k = min(1, max(0, f));
  return k * k * (3 - 2 * k);
};

/** Offset from the nearest north-south or east-west trade road crossing. */
export function localAxis(t: number, width: number) {
  return t - round(t / width) * width;
}

/** Signed distance to shallow channels and lake shores. All basins end within their district. */
export function bank(biome: number, u: number, v: number) {
  if (biome === 2) {
    const lake = hypot((u + 98) * 0.882, v - 88) - 43 + sin(u * 0.179) * 2.44 + cos(v * 0.145) * 3.121;
    const tarn = hypot(u - 116, (v + 88) * 1.46) - 31 + sin(u * 0.147 + v * 0.08) * 3.091;
    return min(lake, tarn);
  }
  if (biome === 5) {
    const waterway = u - 98 - 17 * sin(v * 0.032) - 6 * sin(v * 0.061);
    const branches = 26 * smooth((115 - abs(v - 26)) / 68);
    const delta = abs(abs(waterway) - branches) - 14 + 2.89 * cos(v * 0.093);
    const marsh = hypot((u + 103) * 0.817, v + 95) - 41 + 5.23 * sin(u * 0.108) * cos(v * 0.127);
    const islet = 15 - hypot(u + 99, (v + 89) * 1.37);
    return min(max(delta, abs(v) - 169, min(-v - 115, 92 - u)), max(marsh, islet));
  }
  return Infinity;
}

/** Wetlands ford at ankle height. The frozen lake's walking surface lies directly on the ice. */
export const waterline = 6.125;

/** A circuit through every district. Wheels, the ground track and the two shoulders use this ellipse. */
export const carriageway = { x: 14, z: -90, rx: 145, rz: 47 } as const;

/** Approximate perpendicular distance in metres to the lane, including the two tight bends. */
export function cartTrack(u: number, v: number) {
  const { x, z, rx, rz } = carriageway;
  const dx = (u - x) / rx,
    dz = (v - z) / rz;
  const n = hypot(dx, dz);
  return n < 0.01 ? rz : (abs(n - 1) * n) / hypot(dx / rx, dz / rz);
}

/** Barley and orchard plots leave a headland and a footpath between each crop. */
export function cropRows(u: number, v: number) {
  const width = abs(u + 51 + 0.157 * (v + 76));
  const depth = abs(v + 76);
  if (width > 26 || depth > 21 || width < 2 || depth < 1.6) return 0;
  return v < -76 ? 1 : 2;
}

/** World height before triangulation. Fade every local feature before the wavy biome boundary.
 * Level village plazas and both trail endpoints regardless of the seed's long-wave grade. */
export function landform(
  biome: number,
  u: number,
  v: number,
  natural: number,
  plateau: number,
  ridge: number,
  town: number,
) {
  const district = smooth((212 - max(abs(u), abs(v))) / 26);
  if (!district) return natural;
  const shore = bank(biome, u, v);
  let value = natural;
  if (shore < 32) {
    const floor = biome === 5 ? waterline - 0.154 : waterline;
    value = floor + 0.77 * smooth(shore / 7.3) + (natural - floor - 0.77) * smooth((shore - 6) / 26);
  } else if (biome === 4) {
    const canyon = abs(u - 19 * sin(v * 0.032) - 9 * sin(v * 0.074));
    const heights = 10 + plateau * 9 + 4 * ridge;
    value += heights * smooth((canyon - 37 + 8 * cos(v * 0.046)) / 39);
    value -= min(3, value * 0.64) * smooth((33 - canyon) / 24);
  } else if (biome === 3) {
    const crater = hypot(u + 100, v - 85);
    value += 7.38 * smooth(1 - abs(crater - 53) / 23);
    value += 2.317 * ridge * smooth((abs(u) - 34) / 44);
  } else if (biome === 1) {
    value += 3.499 * ridge * smooth((abs(u) - 28) / 38);
  }
  const street = hypot(max(0, abs(u - 14) - 55), v + 166);
  const center = 1 - smooth((street - 20) / 42);
  value += center * (town - value);
  return natural + district * (value - natural);
}

const streetEntrances = [-5.62, 5.08, 3.8, -4.3, -5.56, -3.55];

/** Lateral metres from a market. The road bends into a different gap in each village's houses. */
export function marketLane(biome: number, offset: number) {
  const door = streetEntrances[biome];
  const out = -1.52 - 4.392 * sin((offset - 43) * 0.064);
  const approach = door + (out - door) * smooth((offset - 22) / 43);
  return approach + (-9.72 - approach) * smooth((offset - 129) / 37);
}
