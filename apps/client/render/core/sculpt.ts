/**
 * Model authoring in metres. A model is an indexed mesh in bind coordinates.
 * Rigid segments can reference different joints without separate draw calls.
 * Affine rows double as the storage-buffer format used in the vertex program.
 */
export type V = [number, number, number];
export type M = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
export const TAU = Math.PI * 2;
export const { sin, cos, abs, sqrt, PI, atan2, max, min, hypot } = Math;
export const ID: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const O: V = [0, 0, 0];
export const UP: V = [0, 1, 0];
export const sides = [-1, 1];
export const point = (p: { x: number; y: number; z: number }): V => [p.x, p.y, p.z];
export const clamp = (x: number, a = 0, b = 1) => max(a, min(b, x));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const sum = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
export const lerp = (a: V, b: V, t: number): V => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (p: V): V => scale(p, 1 / (sqrt(dot(p, p)) || 1));
export const vector = (m: M, p: V): V => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
  m[4] * p[0] + m[5] * p[1] + m[6] * p[2],
  m[8] * p[0] + m[9] * p[1] + m[10] * p[2],
];
export const at = (m: M, p: V): V => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
  m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
  m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
];
export const position = (m: M): V => [m[3], m[7], m[11]];
export function multiply(a: M, b: M): M {
  return [
    a[0] * b[0] + a[1] * b[4] + a[2] * b[8],
    a[0] * b[1] + a[1] * b[5] + a[2] * b[9],
    a[0] * b[2] + a[1] * b[6] + a[2] * b[10],
    a[0] * b[3] + a[1] * b[7] + a[2] * b[11] + a[3],
    a[4] * b[0] + a[5] * b[4] + a[6] * b[8],
    a[4] * b[1] + a[5] * b[5] + a[6] * b[9],
    a[4] * b[2] + a[5] * b[6] + a[6] * b[10],
    a[4] * b[3] + a[5] * b[7] + a[6] * b[11] + a[7],
    a[8] * b[0] + a[9] * b[4] + a[10] * b[8],
    a[8] * b[1] + a[9] * b[5] + a[10] * b[9],
    a[8] * b[2] + a[9] * b[6] + a[10] * b[10],
    a[8] * b[3] + a[9] * b[7] + a[10] * b[11] + a[11],
  ];
}
/** +yaw turns toward +X. Rotation order Y, X, Z. Scale is local. */
export function T(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx, out?: M): M {
  if (!(yaw || pitch || roll)) {
    if (!out) return [sx, 0, 0, x, 0, sy, 0, y, 0, 0, sz, z];
    out[0] = sx;
    out[5] = sy;
    out[10] = sz;
    out[3] = x;
    out[7] = y;
    out[11] = z;
    out[1] = out[2] = out[4] = out[6] = out[8] = out[9] = 0;
    return out;
  }
  const a = cos(yaw),
    b = sin(yaw),
    c = cos(pitch),
    d = sin(pitch),
    e = cos(roll),
    f = sin(roll);
  const m = out ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  m[0] = (a * e + b * d * f) * sx;
  m[1] = (-a * f + b * d * e) * sy;
  m[2] = b * c * sz;
  m[3] = x;
  m[4] = c * f * sx;
  m[5] = c * e * sy;
  m[6] = -d * sz;
  m[7] = y;
  m[8] = (-b * e + a * d * f) * sx;
  m[9] = (b * f + a * d * e) * sy;
  m[10] = a * c * sz;
  m[11] = z;
  return m;
}
export function pivot(p: V, yaw = 0, pitch = 0, roll = 0): M {
  const m = T(...p, yaw, pitch, roll);
  const v = vector(m, p);
  m[3] -= v[0];
  m[7] -= v[1];
  m[11] -= v[2];
  return m;
}
/** Orient a unit height mesh from a (y=0) to b (y=1). */
export function segment(a: V, b: V, r = 1): M {
  const y = sub(b, a),
    n = unit(y),
    x = scale(unit(cross(n, abs(n[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1])), r),
    z = cross(x, n);
  return [x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]];
}
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function tint(c: number, f: number): number {
  return (
    (clamp(((c >> 16) & 255) * f + 0.5, 0, 255) << 16) |
    (clamp(((c >> 8) & 255) * f + 0.5, 0, 255) << 8) |
    (clamp((c & 255) * f + 0.5, 0, 255) | 0)
  );
}
export function color(c?: string, fallback = 0xffffff): number {
  return c && /^#[\da-f]{6}$/i.test(c) ? parseInt(c.substring(1), 16) : fallback;
}
export function rgb(c: number, s = 1): V {
  const k = s / 255;
  return [((c >> 16) & 255) * k, ((c >> 8) & 255) * k, (c & 255) * k];
}
export function blend(a: number, b: number, t = 0.5): number {
  const v = lerp(rgb(a, 255), rgb(b, 255), t);
  return (v[0] << 16) | (v[1] << 8) | v[2];
}
export const Mat = {
  Paint: 0,
  Cloth: 1,
  Metal: 2,
  Brass: 3,
  Light: 4,
  Hot: 5,
  Crystal: 6,
  Leaf: 7,
  Stone: 8,
  Skin: 9,
  Water: 10,
  Wood: 11,
  Fur: 12,
  Distant: 13,
  Banner: 14,
  Ground: 15,
  Tile: 16,
  Fire: 17,
  Flat: 18,
  Lava: 19,
  Snow: 20,
  Sky: 21,
  Shadow: 22,
  Halo: 23,
  Mark: 24,
  Rune: 25,
  Grass: 26,
  Floor: 27,
  Sea: 28,
  Curb: 29,
  Masonry: 30,
  Channel: 31,
  Bonfire: 32,
  Smoke: 33,
  Window: 34,
  Drape: 35,
  Tail: 36,
  Hair: 37,
  Curtain: 38,
  Silk: 39,
  Medallion: 40,
  Tracer: 41,
  Beam: 42,
  // Planks run across the path. World-space grain follows their long axis.
  DeckX: 43,
  DeckZ: 44,
  Cascade: 45,
  Canvas: 46,
  Stream: 47,
  Plume: 48,
  Cinder: 49,
  Leather: 50,
  Cornea: 51,
  Feather: 52,
  Scale: 53,
  Gilt: 54,
  Gel: 55,
  Glass: 56,
  Eclipse: 57,
  // 58 belonged to a retired smoke mesh.
  BlastFire: 59,
  Liquid: 60,
  Blaze: 61,
  Scorch: 62,
  Blastwave: 63,
  // Open World ground reserves 64…124 for the roadside blend. Adding
  // the terrain flag keeps every packed word finite in a Float32Array.
  Field: 64,
} as const;
export type Material = (typeof Mat)[keyof typeof Mat];
export const FIELD_LEVELS = 60;

/** Keep all three pigment bytes. Only Mat.Field reads the extra road coverage. */
export function fieldTint(color: number, route: number) {
  return (color & 0xffffff) | (Math.round(clamp(route) * FIELD_LEVELS) << 24);
}
export interface Geometry {
  vertices: Float32Array;
  indices: Uint32Array;
  joints: number;
}
export type Profile = [y: number, rx: number, rz?: number, x?: number, z?: number];
export type Recipe = (s: Sculpt) => void;

/** Geometry baked at model load, never per actor per frame. */
export class Sculpt {
  private vertices = new Float32Array(4096);
  private bits = new Uint32Array(this.vertices.buffer);
  private indices = new Uint32Array(2048);
  private v = 0;
  private i = 0;
  private m: M = ID;
  private joint = 0;
  private nJoints = 1;
  private paint = 0xffffff;
  constructor(public detail = 1) {}
  /** Replace everything modelled so far with a reworked version of the same mesh. */
  remodel(f: (mesh: Geometry) => Geometry): void {
    const { vertices, indices, joints } = f(this.finish());
    this.vertices = vertices.slice();
    this.bits = new Uint32Array(this.vertices.buffer);
    this.indices = indices.slice();
    this.v = vertices.length;
    this.i = indices.length;
    this.nJoints = joints;
  }
  finish(): Geometry {
    return {
      vertices: this.vertices.slice(0, this.v),
      indices: this.indices.slice(0, this.i),
      joints: this.nJoints,
    };
  }
  group(m: M, f: () => void): void {
    const prior = this.m;
    this.m = prior === ID ? m : multiply(prior, m);
    f();
    this.m = prior;
  }
  bind(joint: number, f: () => void): void {
    const prior = this.joint;
    this.joint = joint;
    this.nJoints = max(this.nJoints, joint + 1);
    f();
    this.joint = prior;
  }
  /** Bind the outer sections of a compound mesh to a hinge in bind space.
   * Adjacent membranes and their supporting ribs use the same cut plane. */
  hinge(joint: number, beyond: (x: number, y: number, z: number) => boolean, f: () => void) {
    const start = this.v;
    f();
    const v = this.vertices;
    for (let i = start; i < this.v; i += 8) {
      if (beyond(v[i], v[i + 1], v[i + 2])) v[i + 7] = joint;
    }
    this.nJoints = max(this.nJoints, joint + 1);
  }
  hue(c: number, f: () => void): void {
    const prior = this.paint;
    this.paint = c;
    f();
    this.paint = prior;
  }
  /** Reserve the high bit of the material byte for world surfaces. Tower
   * coverage may land on the paving or water, never across a moving actor. */
  terrain(f: () => void): void {
    const start = this.v;
    f();
    for (let i = start + 6; i < this.v; i += 8) this.bits[i] |= 0x80000000;
  }
  /** Cast the same posed mesh in bronze or marble for victory displays. */
  cast(coat: number, mat: Material, gem: number, f: () => void): void {
    const start = this.v;
    f();
    for (let i = start + 6; i < this.v; i += 8) {
      const old = this.bits[i];
      const lum = ((old & 255) * 0.299 + ((old >> 8) & 255) * 0.587 + ((old >> 16) & 255) * 0.114) / 255;
      const src = old >>> 24,
        hot = src === Mat.Light || src === Mat.Hot || src === Mat.Crystal;
      const c = hot ? gem : tint(coat, 0.585 + lum * 0.685);
      this.bits[i] = ((c >> 16) & 255) | (c & 0xff00) | ((c & 255) << 16) | ((hot ? Mat.Crystal : mat) << 24);
    }
  }
  private vertex(p: V, n: V, c: number, mat: Material, joint = this.joint): number {
    const k = this.v;
    this.v += 8;
    if (this.v > this.vertices.length) {
      const next = new Float32Array(this.vertices.length * 2);
      new Uint32Array(next.buffer).set(this.bits);
      this.vertices = next;
      this.bits = new Uint32Array(next.buffer);
    }
    const m = this.m,
      v = this.vertices;
    if (m !== ID) {
      p = at(m, p);
      // Normalize each scaled axis to preserve response after ellipsoid deformation.
      const a = n[0] / (m[0] * m[0] + m[4] * m[4] + m[8] * m[8] || 1);
      const b = n[1] / (m[1] * m[1] + m[5] * m[5] + m[9] * m[9] || 1);
      const d = n[2] / (m[2] * m[2] + m[6] * m[6] + m[10] * m[10] || 1);
      n = unit(vector(m, [a, b, d]));
    }
    const surface = mat === Mat.Field ? mat + (c >>> 24) : mat;
    if (this.paint !== 0xffffff) {
      const [r, g, b] = rgb(this.paint);
      c = ((((c >> 16) & 255) * r) << 16) | ((((c >> 8) & 255) * g) << 8) | ((c & 255) * b);
    }
    v[k] = p[0];
    v[k + 1] = p[1];
    v[k + 2] = p[2];
    v[k + 3] = n[0];
    v[k + 4] = n[1];
    v[k + 5] = n[2];
    this.bits[k + 6] = ((c >> 16) & 255) | (c & 0xff00) | ((c & 255) << 16) | (surface << 24);
    v[k + 7] = joint;
    return k >> 3;
  }
  private triIdx(a: number, b: number, c: number): void {
    if (this.i + 3 > this.indices.length) {
      const next = new Uint32Array(this.indices.length * 2);
      next.set(this.indices);
      this.indices = next;
    }
    this.indices[this.i++] = a;
    this.indices[this.i++] = b;
    this.indices[this.i++] = c;
  }
  /** One posed cross-section per joint. Bind X is signed width and Y is
   * distance along the strip, so curved trails share a continuous UV map. */
  ribbon(segments: number) {
    for (let i = 0; i <= segments; i++) {
      this.bind(i, () => {
        const n: V = [0, 0, 1];
        const left = this.vertex([-1, i / segments, 0], n, 0xffffff, Mat.Stream);
        const right = this.vertex([1, i / segments, 0], n, 0xffffff, Mat.Stream);
        if (i) {
          this.triIdx(left - 2, right - 2, left);
          this.triIdx(right - 2, right, left);
        }
      });
    }
  }
  /** Build a strip of clipped faces with shared corners. Keep only a
   * fixed window of nearby vertices. A hash collision costs a cache miss,
   * never a merged seam. Compare all eight words, including the packed
   * material, normal and joint, before reusing the index. */
  indexedTriangles() {
    const slots = new Int32Array(4096).fill(-1);
    const add = (p: V, n: V, color: number, material: Material) => {
      const index = this.vertex(p, n, color, material);
      const k = index * 8,
        bits = this.bits;
      const hash =
        Math.imul(bits[k], 0x9e3779b1) ^
        Math.imul(bits[k + 2], 0x85ebca77) ^
        Math.imul(bits[k + 6], 0xc2b2ae3d);
      const slot = hash >>> 20,
        old = slots[slot];
      if (old >= 0) {
        let j = 0;
        while (j < 8 && bits[k + j] === bits[old * 8 + j]) j++;
        if (j === 8) {
          this.v -= 8;
          return old;
        }
      }
      slots[slot] = index;
      return index;
    };
    return (a: V, b: V, c: V, color: number, material: Material, n: V) => {
      this.triIdx(add(a, n, color, material), add(b, n, color, material), add(c, n, color, material));
    };
  }
  /** Wrapped columns share their seam vertices. Adjacent patches can
   * supply shared edge normals sampled beyond the local grid. */
  patch(
    cols: number,
    rows: number,
    f: (u: number, v: number, i: number, j: number) => V,
    c: number | ((u: number, v: number, p: V) => number),
    mat: Material,
    wrap = false,
    jointAt?: (column: number, row: number, p: V) => number,
    normalAt?: (column: number, row: number, p: V) => V | undefined,
  ) {
    const width = cols + (wrap ? 0 : 1);
    const samples: V[] = [];
    for (let y = 0; y <= rows; y++) for (let x = 0; x < width; x++) samples.push(f(x / cols, y / rows, x, y));
    const start = this.v / 8;
    for (let y = 0; y <= rows; y++)
      for (let x = 0; x < width; x++) {
        const k = y * width + x;
        const p = samples[k];
        const l = x ? k - 1 : wrap ? k + width - 1 : k;
        const r = x < width - 1 ? k + 1 : wrap ? k - width + 1 : k;
        const a = y ? k - width : k,
          b = y < rows ? k + width : k;
        const normal =
          normalAt?.(x, y, p) ?? unit(cross(sub(samples[r], samples[l]), sub(samples[b], samples[a])));
        const joint = jointAt?.(x, y, p);
        if (joint !== undefined) this.nJoints = max(this.nJoints, joint + 1);
        this.vertex(
          p,
          dot(normal, normal) > 0.3 ? normal : UP,
          typeof c === 'number' ? c : c(x / cols, y / rows, p),
          mat,
          joint,
        );
        if (y !== rows && (wrap || x !== width - 1)) {
          this.triIdx(start + k, start + r, start + r + width);
          this.triIdx(start + k, start + r + width, start + k + width);
        }
      }
  }
  tri(a: V, b: V, c: V, color: number, mat: Material = Mat.Paint, normal?: V, tipColor = color) {
    const n = normal ?? unit(cross(sub(b, a), sub(c, a)));
    if (dot(n, n) < 0.1) return;
    this.triIdx(
      this.vertex(a, n, color, mat),
      this.vertex(b, n, color, mat),
      this.vertex(c, n, tipColor, mat),
    );
  }
  quad(a: V, b: V, c: V, d: V, color: number, mat: Material = Mat.Paint, normal?: V, endColor = color) {
    const n = normal ?? unit(cross(sub(b, a), sub(c, a)));
    if (dot(n, n) < 0.1) {
      this.tri(a, c, d, color, mat, normal);
      return;
    }
    const ia = this.vertex(a, n, color, mat),
      ib = this.vertex(b, n, color, mat),
      ic = this.vertex(c, n, endColor, mat),
      id = this.vertex(d, n, endColor, mat);
    this.triIdx(ia, ib, ic);
    this.triIdx(ia, ic, id);
  }
  /** Closed polygon loft. All rings have the same number of points. */
  loft(rings: V[][], c: number, mat: Material = Mat.Paint, smooth = false, caps = true, topColor = c) {
    const first = rings[0],
      last = rings[rings.length - 1],
      len = first.length;
    if (caps) {
      for (let j = 2; j < len; j++) {
        this.tri(first[0], first[j], first[j - 1], c, mat);
        this.tri(last[0], last[j - 1], last[j], topColor, mat);
      }
    }
    for (let i = 1; i < rings.length; i++) {
      const prev = rings[i - 1],
        next = rings[i],
        u = (i - 1) / (rings.length - 1),
        v = i / (rings.length - 1);
      const ca = c === topColor ? c : blend(c, topColor, u),
        cb = c === topColor ? c : blend(c, topColor, v);
      if (smooth) {
        let a = 0,
          b = 0,
          a0 = 0,
          b0 = 0;
        for (let j = 0; j <= len; j++) {
          let x, y;
          if (j === len) {
            x = a0;
            y = b0;
          } else {
            const k = (j + 1) % len,
              l = (j + len - 1) % len,
              dy = sub(next[j], prev[j]);
            const n = unit(cross(sub(next[k], next[l]), dy));
            const m = unit(cross(sub(prev[k], prev[l]), dy));
            x = this.vertex(prev[j], dot(m, m) > 0.1 ? m : n, ca, mat);
            y = this.vertex(next[j], dot(n, n) > 0.1 ? n : m, cb, mat);
            if (!j) {
              a0 = x;
              b0 = y;
            }
          }
          if (j) {
            this.triIdx(a, x, y);
            this.triIdx(a, y, b);
          }
          a = x;
          b = y;
        }
      } else {
        for (let j = 0; j < len; j++) {
          const k = (j + 1) % len;
          this.quad(prev[j], prev[k], next[k], next[j], ca, mat, undefined, cb);
        }
      }
    }
  }
  box([x, y, z]: V, [w, h, d]: V, c: number, mat: Material = Mat.Paint, bevel = 0) {
    const a = w * 0.5,
      b = h * 0.5,
      k = d * 0.5,
      r = min(bevel, a * 0.85, b * 0.85, k * 0.85);
    if (!r || !this.detail) {
      this.loft(
        [-b, b].map((t) => [
          [x - a, y + t, z + k],
          [x + a, y + t, z + k],
          [x + a, y + t, z - k],
          [x - a, y + t, z - k],
        ]),
        c,
        mat,
      );
      return;
    }
    const ring = (q: number, inset: number): V[] => {
      const dx = a - inset,
        dz = k - inset;
      return [
        [x - a + r, q, z + dz],
        [x + a - r, q, z + dz],
        [x + dx, q, z + k - r],
        [x + dx, q, z - k + r],
        [x + a - r, q, z - dz],
        [x - a + r, q, z - dz],
        [x - dx, q, z - k + r],
        [x - dx, q, z + k - r],
      ];
    };
    this.loft(
      [ring(y - b, r * 0.65), ring(y - b + r, 0), ring(y + b - r, 0), ring(y + b, r * 0.65)],
      c,
      mat,
      false,
      true,
      tint(c, 1.055),
    );
  }
  lathe(
    [x, y, z]: V,
    profile: Profile[],
    c: number,
    mat: Material = Mat.Paint,
    slices = 10,
    smooth = false,
    caps = true,
    topColor = c,
    angle = 0,
  ) {
    const n = this.detail === 0 ? max(4, Math.ceil(slices * 0.55)) : slices;
    const rings = profile.map(([dy, r, rz = r, dx = 0, dz = 0]) => {
      const ring: V[] = [];
      for (let j = 0; j < n; j++) {
        const a = angle + (j * TAU) / n;
        ring.push([x + dx + sin(a) * r, y + dy, z + dz + cos(a) * rz]);
      }
      return ring;
    });
    this.loft(rings, c, mat, smooth, caps, topColor);
  }
  cylinder(
    p: V,
    r: number,
    h: number,
    c: number,
    mat: Material = Mat.Paint,
    sides = 10,
    r2 = r,
    smooth = false,
  ) {
    this.lathe(
      p,
      [
        [-h / 2, r],
        [h / 2, r2],
      ],
      c,
      mat,
      sides,
      smooth,
    );
  }
  oval(
    p: V,
    [x, y, z]: V,
    c: number,
    mat: Material = Mat.Paint,
    slices = 10,
    layers = 6,
    smooth = true,
    upper = c,
  ) {
    const n = this.detail ? layers : max(3, Math.floor(layers * 0.6)),
      segments = this.detail ? slices : max(4, Math.ceil(slices * 0.6));
    const rows: number[][] = [];
    for (let i = 0; i <= n; i++) {
      const v = (i * PI) / n - PI / 2,
        ring: number[] = [];
      for (let j = 0; j < segments; j++) {
        const a = (j * TAU) / segments;
        const u: V = [sin(a) * cos(v), sin(v), cos(a) * cos(v)];
        const pt: V = [p[0] + x * u[0], p[1] + y * u[1], p[2] + z * u[2]];
        if (smooth) {
          const idx = this.vertex(
            pt,
            unit([u[0] / x, u[1] / y, u[2] / z]),
            c === upper ? c : blend(c, upper, i / n),
            mat,
          );
          ring.push(idx);
        }
      }
      rows.push(ring);
    }
    if (!smooth) {
      const profile: Profile[] = rows.map((_, i) => {
        const a = (i * PI) / n - PI / 2;
        return [sin(a) * y, cos(a) * x, cos(a) * z];
      });
      this.lathe(p, profile, c, mat, slices, false, false, upper);
      return;
    }
    for (let i = 1; i <= n; i++)
      for (let j = 0; j < segments; j++) {
        const k = (j + 1) % segments,
          a = rows[i - 1],
          b = rows[i];
        if (i > 1) this.triIdx(a[j], a[k], b[k]);
        if (i < n) this.triIdx(a[j], b[k], b[j]);
      }
  }
  rod(a: V, b: V, r: number, c: number, mat: Material = Mat.Paint, r2 = r, sides = 7, smooth = false) {
    if (dot(sub(b, a), sub(b, a)) < 1e-10) return;
    this.group(segment(a, b), () =>
      this.lathe(
        O,
        [
          [0, r],
          [1, r2],
        ],
        c,
        mat,
        sides,
        smooth,
      ),
    );
  }
  line(path: V[], r: number, c: number, mat: Material = Mat.Paint, sides = 5) {
    for (let i = 1; i < path.length; i++) this.rod(path[i - 1], path[i], r, c, mat, r, sides);
  }
  /** Annular strip on XZ centered at p. */
  ring(
    [x, y, z]: V,
    r: number,
    w: number,
    c: number,
    mat: Material = Mat.Light,
    n = 36,
    start = 0,
    end = TAU,
  ) {
    for (let i = 0; i < n; i++) {
      const a = mix(start, end, i / n),
        b = mix(start, end, (i + 1) / n);
      this.quad(
        [x + sin(a) * r, y, z + cos(a) * r],
        [x + sin(b) * r, y, z + cos(b) * r],
        [x + sin(b) * (r - w), y, z + cos(b) * (r - w)],
        [x + sin(a) * (r - w), y, z + cos(a) * (r - w)],
        c,
        mat,
        UP,
      );
    }
  }
  hoop([x, y, z]: V, r: number, w: number, c: number, mat: Material = Mat.Brass, n = 16, sides = 6) {
    const loops: V[][] = [];
    for (let i = 0; i <= sides; i++) {
      const b = (i * TAU) / sides,
        k = r + cos(b) * w,
        t = y + sin(b) * w;
      const ring: V[] = [];
      for (let j = 0; j < n; j++) {
        const a = (j * TAU) / n;
        ring.push([x + sin(a) * k, t, z + cos(a) * k]);
      }
      loops.push(ring);
    }
    this.loft(loops, c, mat, true, false);
  }
  crystal(p: V, r: number, h: number, c: number, mat: Material = Mat.Crystal, n = 5) {
    this.lathe(
      p,
      [
        [-h * 0.5, 0],
        [-h * 0.21, r * 0.86],
        [h * 0.19, r],
        [h * 0.5, 0],
      ],
      tint(c, 0.6),
      mat,
      n,
      false,
      false,
      tint(c, 1.32),
    );
  }
}
export const build = (recipe: Recipe, detail = 1) => {
  const s = new Sculpt(detail);
  recipe(s);
  return s.finish();
};
