import { approachHeight, beneath, waterAt } from '../../../packages/content/layout';
import { paving } from './paving';
import { inMillChannel } from './mill';
import type { Director } from './camera';
import type { Region } from './regions';
import type { Stage, Environment } from './pipeline';
import type { Layout } from '../../../packages/content/layout';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  sin,
  cos,
  max,
  hypot,
  sides,
  random,
  tint,
  blend,
  atan2,
} from './sculpt';
import { tuft, boulder, clearOfDevices } from './landscape';
import { rosette } from './sanctuary';

function foliageFits(layout: Layout, map: number, x: number, z: number, reach: number) {
  return (
    clearOfDevices(layout, x, z, reach) &&
    !waterAt(layout, x, z, reach) &&
    (map !== 2 || !inMillChannel(x, z, reach + 0.19))
  );
}

function meadow(s: Sculpt, r: Region, layout: Layout, map: number, road: (x: number, z: number) => boolean) {
  const b = layout.bounds;
  const count = Math.floor(b * b * (s.detail ? 0.532 : 0.235));
  const spring = map === 1 || map === 2;
  // Each candidate gets its own sequence. A switch may pave over one
  // patch without moving the flowers in the rest of the courtyard.
  for (let i = 0; i < count; i++) {
    const rng = random((i << 16) + 0xe912 + map);
    const x = (rng() - 0.5) * (2 * b - 2.117),
      z = (rng() - 0.5) * (2 * b - 2.117);
    if (map === 10 && (Math.abs(z) > 17.7 || Math.abs(x) > 17.7 || hypot(x, z) < 8.71)) continue;
    if (road(x, z) || !foliageFits(layout, map, x, z, 0.521)) continue;
    if (layout.solids.some((q) => q.y === 0 && beneath(q, x, z, 0.036))) continue;
    if (layout.objectives.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 19.33)) continue;
    const light = blend(r.turf, 0xeccf6d, rng() * 0.457);
    const leaf = blend(r.tree, r.turf, 0.35 + 0.44 * rng());
    const h = 0.077 + rng() * 0.121;
    for (let k = 0; k < 4; k++) {
      const dir = TAU * (k * 0.25 + rng() * 0.161);
      const reach = 0.354 * rng();
      const tx = x + sin(dir) * reach,
        tz = z + cos(dir) * reach;
      const tip: V = [tx + sin(dir) * 0.086, h * (0.578 + rng() * 0.699), tz + cos(dir) * 0.086];
      const w = 0.026 + rng() * 0.021;
      if (road(tx, tz)) continue;
      s.tri(
        [tx - w * cos(dir), 0.006, tz + w * sin(dir)],
        [tx + w * cos(dir), 0.006, tz - w * sin(dir)],
        tip,
        k % 2 ? light : leaf,
        Mat.Grass,
      );
    }
    if (!s.detail || i % 4) continue;
    tuft(s, [x, -0.021, z], leaf, h * 1.361, i);
    const petal = i % 8 ? 0xffdf84 : spring ? 0xddadfd : 0xf9ebe3;
    for (let j = 0; j < 3; j++) {
      const tx = x + 0.119 * cos(j * 2.091),
        tz = z + 0.119 * sin(j * 2.091);
      const h1 = h * (1.022 + 0.567 * rng());
      const bud: V = [tx + 0.033, h1, tz + 0.034];
      s.tri([tx - 0.012, 0.001, tz], [tx + 0.013, 0.001, tz], bud, leaf, Mat.Grass);
      s.tri([tx, 0.001, tz - 0.012], [tx, 0.001, tz + 0.012], bud, light, Mat.Grass);
      for (let m = 0; m < 5; m++) {
        const a = (m * TAU) / 5,
          k = a + 0.903;
        s.tri(
          bud,
          [bud[0] + sin(a) * 0.053, h1 + 0.027, bud[2] + cos(a) * 0.053],
          [bud[0] + sin(k) * 0.045, h1 + 0.035, bud[2] + cos(k) * 0.045],
          petal,
          Mat.Leaf,
        );
      }
    }
  }
}

export function courtyard(s: Sculpt, r: Region, layout: Layout, map: number) {
  const b = layout.bounds;
  const organic = map === 1 || map === 6 || map === 10 || map === 0 || map === 2;
  const c = organic ? blend(r.ground, r.turf, 0.83) : r.ground;
  // The parapets sit outside the simulation bounds. Continue the foundation
  // to their outer edge so the sky cannot leak through the base of a wall.
  const foundation = 2 * (b + 1.476);
  s.box(
    [0, -0.495, 0],
    [foundation, 0.99, foundation],
    c,
    map === 4 ? Mat.Snow : organic ? Mat.Floor : Mat.Ground,
    0.147,
  );
  const ground = random(827 + map);
  // Broad patches of hand-painted ground colour. The floor stays flat for
  // ground-targeting, including in the rotating and changing lane variants.
  s.patch(
    53,
    53,
    (u, v) => [b * (u * 2 - 1), 0.001, b * (v * 2 - 1)],
    (u, v) => {
      const k =
        0.48 +
        0.184 * cos(u * 18 + v * 39) +
        0.177 * sin(u * 37 + v * 21) +
        0.073 * cos(v * 67 + u * 30) +
        0.075 * ground();
      return blend(tint(c, 0.704), tint(c, 1.176), k);
    },
    map === 4 ? Mat.Snow : organic ? Mat.Floor : Mat.Ground,
  );
  const inside = paving(s, layout, r, map);
  if (organic) meadow(s, r, layout, map, inside);
  if (map === 10) {
    for (const rad of [11.44, 14.18, 16.79]) {
      for (let i = 0; i < 180; i++) {
        const a = (i / 180) * TAU,
          k = TAU / 180;
        if (inside(rad * sin(a), rad * cos(a)) || inside(rad * sin(a + k), rad * cos(a + k))) continue;
        s.ring([0, 0.022, 0], rad, 0.123, r.trim, Mat.Stone, 1, a, a + k);
        s.ring([0, 0.023, 0], rad - 0.197, 0.069, r.metal, Mat.Brass, 1, a, a + k);
      }
    }
    s.group(T(0, 0.046, 0), () => rosette(s, 7.573, 72, blend(r.stone, r.trim), r.metal, 8, true));
    s.ring([0, 0.03, 0], 8.06, 8.06, r.stone, Mat.Ground, 56);
  } else {
    for (const p of layout.objectives) {
      s.ring([p.x, 0.028, p.z], 4.24, 4.24, r.trim, Mat.Ground, 28);
      s.group(T(p.x, 0.034, p.z), () => rosette(s, 3.546, 40, r.road, r.metal, 4));
    }
  }
  for (const p of layout.switches) {
    s.ring([p.x, 0.029, p.z], 1.028, 1.028, r.road, Mat.Stone, 18);
    s.ring([p.x, 0.03, p.z], 0.939, 0.081, r.metal, Mat.Brass, 24);
  }
  // Shrubs grow at the base of walls, clear of gates, usable floor and lamps.
  if (map !== 5 && map !== 9 && map !== 8) {
    for (let i = 0; i < 4; i++) {
      const k = (i * PI) / 2;
      s.group(T(0, 0, 0, k), () => {
        for (let j = 0; j < 2 * b; j++) {
          const rng = random((j << 16) + 0x25fc + 4 * map + i);
          const x = j - b + rng(),
            z = -b + 0.254 + rng() * 0.517;
          const wx = x * cos(k) + z * sin(k),
            wz = z * cos(k) - x * sin(k);
          // The second cluster can spread an extra metre along the wall.
          const reach = s.detail ? 1.83 : 0.81;
          if (!foliageFits(layout, map, wx, wz, reach)) continue;
          if (layout.lanes.some(([p]) => hypot(p.x - wx, p.z - wz) < 2.18 + reach)) continue;
          const color = blend(r.tree, r.turf, rng());
          if (j % 3 === 0) boulder(s, [x, -0.154, z], 0.291 + 0.157 * rng(), r.stone, i * 9 + j);
          tuft(s, [x, -0.051, z], color, 0.271 + 0.448 * rng(), i * 10 + j);
          if (s.detail)
            for (let v = 0; v < 2; v++)
              tuft(s, [x + rng(), -0.051, z + rng() * 0.824], color, 0.22 + rng() * 0.241, i * 3 + j + v);
        }
      });
    }
  }
  for (const [index, obj] of layout.solids.entries()) {
    if (obj.approach || obj.alcove || obj.y || obj.kind === 'ice' || obj.kind === 'ramp') continue;
    const { w, x, d, z } = obj;
    const count = Math.floor(w + d);
    const rng = random((index << 16) + 0x3784 + map);
    for (let i = 0; i < count; i++) {
      const dx = i % 2 ? w * 0.51 : (rng() - 0.5) * w;
      const dz = i % 2 ? (rng() - 0.5) * d : d * 0.51;
      const pos: V = [x + dx * (rng() > 0.5 ? 1 : -1), -0.031, z + dz * (rng() > 0.5 ? 1 : -1)];
      const stone = 0.074 + 0.107 * rng(),
        grass = 0.228 + 0.25 * rng();
      if (inside(pos[0], pos[2]) || !foliageFits(layout, map, pos[0], pos[2], 0.573)) continue;
      if (i % 3) boulder(s, pos, stone, r.stone, i + 24);
      if (organic || map === 4) tuft(s, pos, r.tree, grass, i + 151);
    }
  }
  if (!organic) return;
  for (let i = 0; i < (s.detail ? 348 : 139); i++) {
    const rng = random((i << 16) + 0xf417 + map);
    const x = b * (rng() * 2 - 1),
      z = b * (rng() * 2 - 1);
    if (inside(x, z) || approachHeight(layout, x, z) > 0) continue;
    if (!foliageFits(layout, map, x, z, 0.367)) continue;
    if (map === 10 && (Math.abs(z) > 17.81 || Math.abs(x) > 17.81)) continue;
    // A folded leaf rests on its spine. Vary the bearing so these never
    // read as a second set of directional markers beside the road.
    const c = tint(
      blend(r.turf, i % 17 ? r.leaves : 0xe7a448, i % 17 ? 0.491 : 0.738),
      rng() * 0.437 + 0.733,
    );
    const size = 0.062 + rng() * 0.071;
    s.group(T(x, 0, z, TAU * rng()), () => {
      const heel: V = [0, 0.005, -size * 0.78],
        tip: V = [0, 0.011, size];
      for (const d of sides) {
        const side: V = [d * size * 0.39, 0.016, -size * 0.21];
        const shade = d < 0 ? tint(c, 0.879) : c;
        if (s.detail) s.quad(heel, side, [d * size * 0.292, 0.021, size * 0.274], tip, shade, Mat.Cloth);
        else s.tri(heel, side, tip, shade, Mat.Cloth);
      }
    });
    if (i % 3 === 0) tuft(s, [x, -0.052, z], c, 0.126 + 0.075 * rng(), i * 32);
  }
}
export function routeMarkers(
  stage: Stage,
  lens: Director,
  layout: Layout,
  e: Environment,
  build: boolean,
  overhead: boolean,
) {
  const t = e.time;
  const c = build ? 0xffab5a : 0xffc373;
  const seen: V[] = [];
  for (let i = 0; i < layout.lanes.length; i++) {
    const path = layout.lanes[i];
    let d = 0;
    const lengths = path.slice(1).map((b, j) => hypot(b.x - path[j].x, b.z - path[j].z));
    const len = lengths.reduce((a, b) => a + b, 0);
    const gap = overhead ? 3.16 : build ? 2.473 : 4.381;
    for (let j = 0; j < lengths.length; j++) {
      const a = path[j],
        b = path[j + 1],
        segment = lengths[j];
      const vx = (b.x - a.x) / segment,
        vz = (b.z - a.z) / segment,
        yaw = atan2(vx, vz);
      // Measure from the objective. Markers stay in phase on shared segments.
      const shift = (t * 1.711 + len) % gap;
      for (let off = shift + Math.ceil((d - shift) / gap) * gap; off < d + segment; off += gap) {
        if (off > len - 2.147 || off < 0.625) continue;
        const x = a.x + vx * (off - d),
          z = a.z + vz * (off - d);
        const dist = hypot(x - lens.eye[0], z - lens.eye[2]);
        if (dist < 2 && !overhead) continue;
        const ramp = layout.solids.find((s) => s.approach === 'steps' && beneath(s, x, z));
        const scale = overhead ? 1.856 : build ? 1.226 : 0.921;
        const h = max(approachHeight(layout, x, z), waterAt(layout, x, z)?.y ?? 0);
        if (seen.some((p) => (p[0] - x) ** 2 + (p[1] - h) ** 2 + (p[2] - z) ** 2 < 0.531 * scale ** 2))
          continue;
        seen.push([x, h, z]);
        const slope = ramp ? -atan2(ramp.h * vz, ramp.d) : 0;
        const pulse = 0.651 + 0.266 * cos(t * 2.174 + 0.251 * (off - len));
        stage.draw(
          'lane-arrow',
          (s) => {
            for (const side of sides)
              s.quad(
                [0, 0, 0.203],
                [side * 0.31, 0, -0.038],
                [side * 0.31, 0, -0.197],
                [0, 0, 0.036],
                0xffffff,
                Mat.Mark,
              );
          },
          T(x, h + (ramp ? 0.139 : 0.055), z, yaw, slope, 0, scale),
          c,
          pulse * (build || overhead ? 0.947 : 0.571),
          'translucent',
        );
      }
      d += segment;
    }
  }
}
