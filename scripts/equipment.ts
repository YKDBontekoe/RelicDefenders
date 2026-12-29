/**
 * Bake field meshes into the inventory's illustrated plates. This is a build tool only:
 * the client samples a static atlas and never needs a GPU pass per item.
 */
import sharp from 'sharp';
import { join } from 'node:path';
import { equipment } from '../apps/client/render/actors/equipment';
import { type Geometry, build, clamp, Mat } from '../apps/client/render/core/sculpt';
import { equipmentGrid as grid, equipmentIcon, equipmentSheet } from '../apps/client/ui/equipmentArt';
import { canonicalSlots, SlotId } from '../packages/progression/catalog';
import { weapons } from '../packages/content/weapons';
import type { GearFinish } from '../packages/progression/types';

const tile = 128,
  size = tile * 4;
const raw = { width: size, height: size, channels: 3 as const };

// Orthographic exposure of the foremost surface. Retain the depth of every
// sample so thin blades, open bowstrings and gaps in chains keep their contours.
function expose({ vertices: v, indices }: Geometry) {
  let left = Infinity,
    bottom = Infinity,
    right = -Infinity,
    top = -Infinity;
  for (let k = 0; k < v.length; k += 8) {
    left = Math.min(left, v[k]);
    right = Math.max(right, v[k]);
    bottom = Math.min(bottom, v[k + 1]);
    top = Math.max(top, v[k + 1]);
  }
  const scale = (size * 0.889) / Math.max(right - left, top - bottom);
  for (let k = 0; k < v.length; k += 8) {
    v[k] = (v[k] - (left + right) / 2) * scale + size / 2;
    v[k + 1] = ((top + bottom) / 2 - v[k + 1]) * scale + size / 2;
    v[k + 2] *= scale;
  }
  const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
  const depth = new Float32Array(size * size).fill(-Infinity);
  const normals = new Float32Array(size * size * 3);
  const swatch = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 8,
      b = indices[i + 1] * 8,
      c = indices[i + 2] * 8;
    const ax = v[a],
      ay = v[a + 1],
      bx = v[b] - ax,
      by = v[b + 1] - ay,
      cx = v[c] - ax,
      cy = v[c + 1] - ay;
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-6) continue;
    const x0 = Math.ceil(Math.min(ax, v[b], v[c])),
      x1 = Math.max(ax, v[b], v[c]);
    const y0 = Math.ceil(Math.min(ay, v[b + 1], v[c + 1])),
      y1 = Math.max(ay, v[b + 1], v[c + 1]);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const u = ((x - ax) * cy - (y - ay) * cx) / det,
          w = ((y - ay) * bx - (x - ax) * by) / det,
          t = 1 - u - w;
        if (u < 0 || w < 0 || t < 0) continue;
        const p = y * size + x;
        const z = t * v[a + 2] + u * v[b + 2] + w * v[c + 2];
        if (z <= depth[p]) continue;
        depth[p] = z;
        for (let k = 0; k < 3; k++) {
          normals[p * 3 + k] = t * v[a + 3 + k] + u * v[b + 3 + k] + w * v[c + 3 + k];
          const channel = k * 8;
          swatch[p * 4 + k] =
            t * ((bits[a + 6] >>> channel) & 255) +
            u * ((bits[b + 6] >>> channel) & 255) +
            w * ((bits[c + 6] >>> channel) & 255);
        }
        swatch[p * 4 + 3] = bits[a + 6] >>> 24;
      }
  }
  return { depth, normals, swatch };
}

// Warm key, cool bounce, painted edge highlights and contact shadows. Sample at
// multiple radii to separate an engraving from a deep recess in the silhouette.
async function illustrate(mesh: Geometry) {
  const { depth, normals, swatch } = expose(mesh);
  const out = new Uint8ClampedArray(size * size * 3);
  // A soft rim on the backdrop follows the outline, with a tighter
  // colored reflection around the luminous inlays and cut gems.
  const mask = Buffer.alloc(out.length);
  for (let p = 0; p < depth.length; p++) {
    if (depth[p] === -Infinity) continue;
    const mat = swatch[p * 4 + 3];
    for (let k = 0; k < 3; k++) {
      mask[p * 3 + k] = mat === Mat.Light || mat === Mat.Crystal ? swatch[p * 4 + k] : [12, 47, 94][k];
    }
  }
  const bounce = await sharp(mask, { raw })
    .blur(size * 0.036)
    .raw()
    .toBuffer();
  const taps = [-size - 1, -size, -size + 1, -1, 1, size - 1, size, size + 1];
  for (let p = 0; p < depth.length; p++) {
    const x = (p % size) / size - 0.5,
      y = Math.floor(p / size) / size - 0.5;
    const z = depth[p],
      i = p * 3;
    if (z === -Infinity) {
      const light = Math.exp(-9 * (x * x + (y + 0.04) ** 2));
      const shade = depth[p - 10 * size - 5] > -Infinity ? 0.41 : 1;
      for (let k = 0; k < 3; k++) {
        out[i + k] = [4, 9, 21][k] + shade * (light * [6, 23, 48][k] + bounce[i + k] * 0.89);
      }
      continue;
    }
    const sign = normals[i + 2] < 0 ? -1 : 1;
    const nx = normals[i] * sign,
      ny = normals[i + 1] * sign,
      nz = normals[i + 2] * sign;
    const mat = swatch[p * 4 + 3];
    const metal = mat === Mat.Brass || mat === Mat.Metal;
    const gem = mat === Mat.Light || mat === Mat.Crystal;
    let occlusion = 0,
      edge = 0;
    for (const step of taps) {
      for (const r of [2, 6, 16]) {
        const d = depth[p + step * r] - z;
        occlusion += clamp(d / r - 0.5);
        if (r === 2 && d < -3) edge++;
      }
    }
    const key = clamp(-0.52 * nx + 0.77 * ny + 0.4 * nz);
    const rim = (1 - nz) ** 3;
    const stripe = Math.exp(-92 * (ny + 0.27 * nx - 0.29 + x * 0.47 + y * 0.41) ** 2);
    const gleam = Math.exp(-165 * (ny - 0.28 * nx + 0.26 + x * 0.11 - y * 0.16) ** 2);
    const brass = mat === Mat.Brass;
    const diffuse = (gem ? 0.64 : 0.353) + key * (gem ? 1.08 : 0.97) - y * 0.34;
    const shadow = clamp(1.06 - occlusion * 0.046, 0.24, 1);
    const spec = (metal ? 1 : gem ? 0.61 : 0.11) * (stripe * 99 + gleam * 59 + rim * 106);
    const highlight = Math.exp(-280 * (nx * 0.33 + ny * 0.28 + x + y * 0.55 + 0.151) ** 2);
    const shine = (metal ? 58 : gem ? 149 : 4) * highlight;
    for (let k = 0; k < 3; k++) {
      const channel = swatch[p * 4 + k];
      const reflection = spec * (brass ? [1.2, 0.8, 0.46][k] : [0.73, 0.85, 1.13][k]);
      const glint = Math.min(edge, 3) * (gem ? 31 : metal ? 30 : 21);
      const tint = brass ? [1.14, 0.88, 0.62][k] : [0.95, 0.99, 1.07][k];
      const radiance =
        (channel * diffuse * tint + reflection + glint + shine) * shadow + bounce[i + k] * 0.084;
      // Compress highlights before quantization, preserving colored facets.
      out[i + k] = radiance < 196 ? radiance : 255 - 59 * Math.exp((196 - radiance) / 64);
    }
  }
  return sharp(Buffer.from(out.buffer), { raw })
    .resize(tile, tile)
    .sharpen({ sigma: 0.62, m1: 0.44, m2: 1.04 })
    .png()
    .toBuffer();
}

async function atlas(finish: GearFinish) {
  const cells = [];
  for (const slot of canonicalSlots) {
    for (const id of slot === SlotId.MainHand ? weapons.keys() : [-1]) {
      const n = equipmentIcon(slot, id);
      const mesh = build((s) => equipment(s, slot, id, finish), 2);
      cells.push({
        input: await illustrate(mesh),
        left: (n % grid) * tile,
        top: Math.floor(n / grid) * tile,
      });
    }
  }
  if (cells.length !== grid * grid) throw Error('Update the equipment atlas grid.');
  const file = join('apps/client/public/art', equipmentSheet(finish));
  await sharp({ create: { width: tile * grid, height: tile * grid, channels: 3, background: '#060c1a' } })
    .composite(cells)
    .webp({ quality: 93, smartSubsample: true })
    .toFile(file);
  console.log(file);
}

for (const style of [0, 1, 2, 3, 4] as const) await atlas(style);
