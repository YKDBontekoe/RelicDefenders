import { RegionId } from '../../../../packages/content/ids';
import { castle } from '../../../../packages/content/castle';
import { floorSections, inField } from '../../../../packages/content/footprint';
import { approachHeight, beneath, floorAt, waterAt } from '../../../../packages/content/layout';
import { paving } from './paving';
import { gradeMarker, isTerrace, terraceAt, terraces } from './terraces';
import { inMillChannel } from './mill';
import type { Director } from '../core/camera';
import type { Region } from './regions';
import type { Stage, Environment } from '../core/pipeline';
import type { Layout } from '../../../../packages/content/layout';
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
  min,
  hypot,
  sides,
  random,
  tint,
  blend,
  atan2,
} from '../core/sculpt';
import { tuft, boulder, clearOfDevices } from './landscape';
import { rosette } from './sanctuary';

function foliageFits(layout: Layout, map: number, x: number, z: number, reach: number) {
  return (
    (!layout.cutouts.length || inField(layout, x, z, reach)) &&
    clearOfDevices(layout, x, z, reach) &&
    !waterAt(layout, x, z, reach) &&
    (map !== RegionId.BrasswaterMill || !inMillChannel(x, z, reach + 0.19))
  );
}

function meadow(s: Sculpt, r: Region, layout: Layout, map: number, road: (x: number, z: number) => boolean) {
  const b = map === RegionId.Headquarters ? castle.court : layout.bounds;
  const count = Math.floor(b * b * (s.detail ? 3.35 : 1.26));
  const spring = map === RegionId.VerdantRuins || map === RegionId.BrasswaterMill;
  // Each candidate gets its own sequence. A switch may pave over one
  // patch without moving the flowers in the rest of the courtyard.
  for (let i = 0; i < count; i++) {
    const rng = random((i << 16) + 0xe912 + map);
    const x = (rng() - 0.5) * (2 * b - 2.117),
      z = (rng() - 0.5) * (2 * b - 2.117);
    if (map === RegionId.Headquarters && (Math.abs(z) > 17.7 || Math.abs(x) > 17.7 || hypot(x, z) < 8.71))
      continue;
    if (road(x, z) || !foliageFits(layout, map, x, z, 0.55)) continue;
    if (layout.solids.some((q) => !isTerrace(q) && q.y === 0 && beneath(q, x, z, 0.036))) continue;
    const surface = terraceAt(layout, x, z);
    if (surface && !beneath(surface, x, z, -0.56)) continue;
    const height = (u: number, v: number) => (surface ? floorAt(surface, u, v) : 0);
    const stem = (u: number, v: number, lift = 0.001): V => [u, height(u, v) + lift, v];
    if (layout.objectives.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 19.33)) continue;
    const light = blend(r.turf, 0xeccf6d, 0.12 + rng() * 0.35);
    const leaf = blend(r.tree, r.turf, 0.35 + 0.44 * rng());
    const h = 0.11 + rng() * 0.144;
    // Fans grow from a common crown. Sample each root on the actual grade
    // and keep the pale tips above it even when the fan leans uphill.
    for (let k = 0; k < 4; k++) {
      const dir = TAU * (k * 0.25 + rng() * 0.161);
      const reach = 0.28 * rng();
      const tx = x + sin(dir) * reach,
        tz = z + cos(dir) * reach;
      if (road(tx, tz)) continue;
      const blades = s.detail ? 3 + (k % 2) : 2;
      for (let j = 0; j < blades; j++) {
        const a = dir + j * 2.4 + rng() * 0.47;
        const dx = sin(a),
          dz = cos(a);
        const w = 0.017 + 0.015 * rng();
        const length = h * (0.58 + rng() * 0.62);
        const lean = 0.039 + 0.35 * length;
        const bx = tx + dx * 0.034,
          bz = tz + dz * 0.034;
        s.tri(
          stem(bx - w * dz, bz + w * dx),
          stem(bx + w * dz, bz - w * dx),
          stem(bx + dx * lean, bz + dz * lean, length),
          tint(leaf, 0.64 + rng() * 0.19),
          Mat.Grass,
          [dx * 0.28, 0.96, dz * 0.28],
          tint(light, 0.99 + 0.38 * rng()),
        );
      }
    }
    if (!s.detail || i % 20) continue;
    tuft(s, [x, height(x, z) - 0.021, z], leaf, h * 1.361, i);
    const petal = i % 8 ? 0xffdf84 : spring ? 0xddadfd : 0xf9ebe3;
    for (let j = 0; j < 3; j++) {
      const tx = x + 0.119 * cos(j * 2.091),
        tz = z + 0.119 * sin(j * 2.091);
      const root = height(tx, tz);
      const h1 = root + h * (1.022 + 0.567 * rng());
      const bud: V = [tx + 0.033, h1, tz + 0.034];
      s.tri(stem(tx - 0.012, tz), stem(tx + 0.013, tz), bud, leaf, Mat.Grass);
      s.tri(stem(tx, tz - 0.012), stem(tx, tz + 0.012), bud, light, Mat.Grass);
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
  const b = map === RegionId.Headquarters ? castle.court : layout.bounds;
  const organic =
    !layout.indoor &&
    (map === RegionId.VerdantRuins ||
      map === RegionId.GalehookIsles ||
      map === RegionId.Headquarters ||
      map === RegionId.EmberfallKeep ||
      map === RegionId.BrasswaterMill);
  const c = organic ? blend(r.ground, r.turf, 0.83) : r.ground;

  // Only the enclosed Headquarters needs an apron under its parapets.
  // Missions end at their actual shorelines, clipped like the colliders.
  const material = map === RegionId.FrostveilPass ? Mat.Snow : organic ? Mat.Floor : Mat.Ground;
  const pad = map === RegionId.Headquarters ? 1.476 : 0;
  // Evaluate across the whole region so the weathering follows the land
  // over a grade change. Shared edges sample the same pigment.
  const weathering = (_u: number, _v: number, [wx, , wz]: V) => {
    const u = (wx / b + 1) / 2,
      v = (wz / b + 1) / 2;
    const k =
      0.517 +
      0.184 * cos(u * 18 + v * 39) +
      0.177 * sin(u * 37 + v * 21) +
      0.073 * cos(v * 67 + u * 30) +
      0.039 * sin(wx * 2.7 - wz * 2.158 + map);
    return blend(tint(c, 0.704), tint(c, 1.176), k);
  };
  for (const q of floorSections(layout)) {
    const { x, z, w, d } = q;
    if (map === RegionId.Headquarters && z > castle.court) {
      s.box([x, -0.5, z], [w, 1, d], r.stone, Mat.Ground);
      continue;
    }
    s.box([x, -0.495, z], [w + pad * 2, 0.99, d + pad * 2], c, material, pad ? 0.147 : 0);
    s.patch(
      Math.ceil((w * 26.5) / b),
      Math.ceil((d * 26.5) / b),
      (u, v) => [x + w * (u - 0.5), 0.001, z + d * (v - 0.5)],
      weathering,
      material,
    );
  }
  if (map === RegionId.Headquarters) {
    // Continue the Armory tiles across the old grass apron and into the hall.
    const start = castle.entry - 0.2,
      end = castle.north;
    s.box(
      [0, 0.007, (start + castle.hall) / 2],
      [castle.passage * 2 + 0.16, 0.034, castle.hall - start],
      r.stone,
      Mat.Ground,
    );
    s.box(
      [0, 0.007, (castle.hall + end) / 2],
      [castle.halfWidth * 2, 0.034, end - castle.hall],
      r.stone,
      Mat.Ground,
    );
  }
  terraces(s, layout, r, map, material, weathering);
  const inside = paving(s, layout, r, map);
  if (organic) meadow(s, r, layout, map, inside);
  if (map === RegionId.Headquarters) {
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
      const shelf = p.y > 0 ? terraceAt(layout, p.x, p.z) : undefined;
      const radius = shelf
        ? min(4.24, shelf.w / 2 - Math.abs(p.x - shelf.x), shelf.d / 2 - Math.abs(p.z - shelf.z))
        : 4.24;
      if (radius < 0.5) continue;
      s.ring([p.x, p.y + 0.028, p.z], radius, radius, r.trim, Mat.Ground, 28);
      s.group(T(p.x, p.y + 0.034, p.z), () => rosette(s, (3.546 * radius) / 4.24, 40, r.road, r.metal, 4));
    }
  }
  for (const p of layout.switches) {
    s.ring([p.x, 0.029, p.z], 1.028, 1.028, r.road, Mat.Stone, 18);
    s.ring([p.x, 0.03, p.z], 0.939, 0.081, r.metal, Mat.Brass, 24);
  }
  if (layout.indoor) return;
  wallShrubs(s, r, layout, map, b);
  for (const [index, obj] of layout.solids.entries()) {
    if (obj.approach || obj.castle || obj.alcove || obj.y || obj.kind === 'ice' || obj.kind === 'ramp')
      continue;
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
      const surface = terraceAt(layout, pos[0], pos[2]);
      if (surface && !beneath(surface, pos[0], pos[2], -0.573)) continue;
      if (surface) pos[1] += floorAt(surface, pos[0], pos[2]);
      if (i % 3) boulder(s, pos, stone, r.stone, i + 24);
      if (organic || map === RegionId.FrostveilPass) tuft(s, pos, r.tree, grass, i + 151);
    }
  }
  if (!organic) return;
  for (let i = 0; i < (s.detail ? 348 : 139); i++) {
    const rng = random((i << 16) + 0xf417 + map);
    const x = b * (rng() * 2 - 1),
      z = b * (rng() * 2 - 1);
    if (inside(x, z) || approachHeight(layout, x, z) > 0) continue;
    if (!foliageFits(layout, map, x, z, 0.367)) continue;
    if (map === RegionId.Headquarters && (Math.abs(z) > 17.81 || Math.abs(x) > 17.81)) continue;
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

function wallShrubs(s: Sculpt, r: Region, layout: Layout, map: number, b: number) {
  // Shrubs grow at the base of walls, clear of gates, usable floor and lamps.
  if (map !== RegionId.AshenFoundry && map !== RegionId.RiftNexus && map !== RegionId.CrownOfChains) {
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
          if (map === RegionId.Headquarters && i === 2 && Math.abs(x) < castle.passage + reach) continue;
          if (!foliageFits(layout, map, wx, wz, reach)) continue;
          if (layout.lanes.some(([p]) => hypot(p.x - wx, p.z - wz) < 2.18 + reach)) continue;
          const surface = terraceAt(layout, wx, wz);
          if (surface && (surface.grade || !beneath(surface, wx, wz, -reach))) continue;
          const root = surface ? floorAt(surface, wx, wz) : 0;
          const color = blend(r.tree, r.turf, rng());
          if (j % 3 === 0) boulder(s, [x, root - 0.154, z], 0.291 + 0.157 * rng(), r.stone, i * 9 + j);
          tuft(s, [x, root - 0.051, z], color, 0.271 + 0.448 * rng(), i * 10 + j);
          if (s.detail)
            for (let v = 0; v < 2; v++)
              tuft(
                s,
                [x + rng(), root - 0.051, z + rng() * 0.824],
                color,
                0.22 + rng() * 0.241,
                i * 3 + j + v,
              );
        }
      });
    }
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
        const ramp = layout.solids.find(
          (s) => (s.approach === 'steps' || s.approach === 'slope') && beneath(s, x, z),
        );
        const scale = overhead ? 1.856 : build ? 1.226 : 0.921;
        const h = max(approachHeight(layout, x, z), waterAt(layout, x, z)?.y ?? 0);
        if (seen.some((p) => (p[0] - x) ** 2 + (p[1] - h) ** 2 + (p[2] - z) ** 2 < 0.531 * scale ** 2))
          continue;
        seen.push([x, h, z]);
        const frame = T(x, h + (ramp?.approach === 'steps' ? 0.139 : 0.055), z, yaw, 0, 0, scale);
        if (ramp) gradeMarker(frame, ramp);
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
          frame,
          c,
          pulse * (build || overhead ? 0.947 : 0.571),
          'translucent',
        );
      }
      d += segment;
    }
  }
}
