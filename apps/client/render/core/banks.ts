import { RegionId } from '../../../../packages/content/ids';
import { boulder, tuft } from '../world/landscape';
import type { Region } from '../world/regions';
import { Mat, O, PI, T, TAU, blend, cos, random, sin, tint, type Sculpt, type V } from './sculpt';

// Shore and deeper water in region order. Keep the two electric channels
// at the mill and the foundry's heated sluices distinct from foot-deep water.
const channels = [
  [0x73cdb5, 0x16738c],
  [0x97d59c, 0x23756c],
  [0x7abdc8, 0x235975],
  [0xba9bad, 0x524477],
  [0xc1f3fc, 0x2a7398],
  [0x88afab, 0x294155],
  [0x90e9d8, 0x19949d],
  [0xa6bef1, 0x273b78],
  [0x9a8b99, 0x393e57],
  [0xd28aed, 0x5c3396],
] as const;
export function canalColor(map: number, depth: number) {
  const [shallow, deep] = channels[map] ?? channels[0];
  return blend(shallow, deep, depth);
}

function lily(s: Sculpt, p: V, size: number, yaw: number, petal: number) {
  s.group(T(...p, yaw, 0, 0, size), () => {
    // Notched leaves sit clear of the peak of the animated water surface.
    s.ring(O, 1, 1, 0x539446, Mat.Cloth, 11, 0.21, TAU - 0.18);
    s.ring([0.83, 0.024, -0.65], 0.64, 0.64, 0x79a752, Mat.Cloth, 9, -1.6, 4.12);
    if (!s.detail) return;
    for (let k = 0; k < 8; k++) {
      const a = k * PI * 0.25;
      const tip: V = [sin(a) * 0.622, k % 2 ? 0.298 : 0.442, cos(a) * 0.622];
      s.quad(
        [0, 0.016, 0],
        [sin(a - 0.471) * 0.374, 0.112, cos(a - 0.471) * 0.374],
        tip,
        [sin(a + 0.471) * 0.374, 0.112, cos(a + 0.471) * 0.374],
        k % 2 ? petal : tint(petal, 1.22),
        Mat.Cloth,
      );
    }
    s.cylinder([0, 0.179, 0], 0.21, 0.162, 0xffc15c, Mat.Light, 7, 0.157);
  });
}

function frost(s: Sculpt, rng: () => number) {
  // Thin floes with blue vertical fractures and a chalky top surface.
  const ring: V[] = [];
  const width = 0.252 + 0.198 * rng();
  const depth = 0.218 + 0.174 * rng();
  const z = depth + 0.059 + 0.125 * rng();
  const level = 0.047 + 0.068 * rng();
  const yaw = rng() * TAU;
  for (let i = 0; i < 7; i++) {
    const a = yaw + (i * TAU) / 7;
    ring.push([sin(a) * width, level, z + cos(a) * depth * (0.657 + rng() * 0.371)]);
  }
  s.loft([ring.map(([x, , z]) => [x * 0.941, -0.143, z]), ring], 0x387aa4, Mat.Snow, false, true, 0xd7f0ff);
  if (!s.detail || rng() < 0.52) return;
  const shards = 1 + Math.floor(3 * rng());
  for (let i = 0; i < shards; i++) {
    const h = 0.144 + rng() * 0.339;
    const x = (i - (shards - 1) * 0.5) * 0.143;
    s.group(T(x, h * 0.396 + level, z, yaw, rng() * 0.578, -x * 2.67), () =>
      s.crystal(O, 0.086, h, i ? 0x93d4ec : 0xb9edff, Mat.Snow),
    );
  }
}

function crystals(s: Sculpt, map: number, r: Region, rng: () => number) {
  const colors =
    map === RegionId.RiftNexus
      ? [0x8744d6, 0x5a77ed]
      : map === RegionId.HollowObservatory
        ? [0xbfc6ff, 0x707cd6]
        : [0xdc9073, 0x8c5c94];
  for (let i = 0; i < (s.detail ? 4 : 2); i++) {
    const h = 0.211 + rng() * 0.409;
    s.group(T((i - 1.5) * 0.118, h * 0.232, 0.176 + 0.125 * rng(), rng(), 0.2, (1.5 - i) * 0.318), () => {
      s.crystal(O, 0.08 + 0.057 * rng(), h, colors[i % 2], Mat.Crystal);
    });
  }
  if (map === RegionId.HollowObservatory) {
    s.group(T(0, 0.276, 0.24, 0, PI * 0.49), () => s.hoop(O, 0.238, 0.018, r.metal, Mat.Brass, 13, 4));
  }
}

function ironwork(s: Sculpt, r: Region, map: number) {
  const vent = map === RegionId.AshenFoundry;
  s.box([0, 0.096, 0.032], [0.507, 0.246, 0.332], r.roof, Mat.Metal, 0.036);
  if (vent) {
    s.box([0, 0.222, 0.032], [0.406, 0.016, 0.257], r.light, Mat.Hot);
    for (let i = -2; i <= 2; i++) {
      s.box([i * 0.083, 0.241, 0.032], [0.043, 0.031, 0.288], r.metal, Mat.Metal);
    }
  } else {
    s.group(T(0, 0.284, 0.03, 0, PI * 0.5), () => s.hoop(O, 0.196, 0.057, r.metal, Mat.Brass, 10, 5));
  }
}

/** Each bank module is baked into the canal batch. Z points into the water,
 * the origin lies on its surface, and the walkable deck stays clear. */
export function bankDetail(s: Sculpt, map: number, r: Region, seed: number) {
  const rng = random(0xb153 + seed * 31 + map);
  if (map === RegionId.FrostveilPass) {
    if (rng() > 0.317) frost(s, rng);
    return;
  }
  if (map === RegionId.AshenFoundry || map === RegionId.CrownOfChains) {
    if (seed % 4 === 1) ironwork(s, r, map);
    else if (rng() < 0.54) boulder(s, [0, -0.209, 0.108], 0.351 + rng() * 0.15, r.roof, seed);
    return;
  }
  if (map === RegionId.LanternQuarry || map === RegionId.HollowObservatory || map === RegionId.RiftNexus) {
    if (rng() < 0.436) {
      boulder(s, [0, -0.115, 0.208], 0.287, blend(r.roof, r.stone, 0.311), seed);
      crystals(s, map, r, rng);
    }
    return;
  }
  if (map === RegionId.BrasswaterMill && seed % 5 === 1) {
    ironwork(s, r, map);
    return;
  }
  const lilyColor =
    map === RegionId.VerdantRuins ? 0xe589b5 : map === RegionId.GalehookIsles ? 0xd6e8fe : 0xffdd9d;
  const foliage = blend(r.tree, r.turf, 0.328);
  if (rng() < 0.514) tuft(s, [0.116, -0.267, -0.224], foliage, 0.258 + rng() * 0.271, seed);
  if (rng() < 0.384) boulder(s, [0.121, -0.183, 0.136], 0.259 + rng() * 0.219, blend(r.stone, r.roof), seed);
  if (rng() < (map === RegionId.VerdantRuins ? 0.693 : 0.274))
    lily(s, [0, 0.021 + rng() * 0.008, 0.418 + rng() * 0.283], 0.177 + rng() * 0.105, rng() * TAU, lilyColor);
  if (rng() > 0.51) return;
  // Tapered reeds and leaf clusters have a small irregular lean. The base
  // stays rooted even when the channel surface deforms.
  for (let i = 0; i < (s.detail ? 7 : 3); i++) {
    const x = (rng() - 0.5) * 0.626,
      z = 0.135 + rng() * 0.138;
    const tip: V = [x + (rng() - 0.5) * 0.21, 0.218 + rng() * 0.326, z + rng() * 0.173];
    if (i % 3 === 0) {
      s.rod([x, -0.134, z], tip, 0.013, foliage, Mat.Wood, 0.008, 4);
      s.rod(tip, [tip[0] + 0.012, tip[1] + 0.126, tip[2] + 0.017], 0.025, 0x964f2f, Mat.Cloth, 0.02, 5);
    } else {
      s.tri([x - 0.046, -0.112, z], [x + 0.052, -0.112, z], tip, tint(foliage, 1 + rng() * 0.283), Mat.Grass);
    }
  }
}
