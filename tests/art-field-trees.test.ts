import assert from 'node:assert/strict';
import test from 'node:test';
import { build, Mat, type Sculpt, type Geometry } from '../apps/client/render/core/sculpt';
import { limb } from '../apps/client/render/world/fieldBark';
import { fir } from '../apps/client/render/world/fieldFirs';
import { canopy } from '../apps/client/render/world/fieldCanopies';

void test('a crooked fork shares a closed ring of bark at every joint', () => {
  const mesh = build((s) =>
    limb(
      s,
      [
        [0, 0, 0],
        [0.2, 1, -0.5],
        [-0.34, 1.3, -1],
        [-0.66, 1.86, -1.7],
      ],
      [0.17, 0.155, 0.13, 0.048],
      0x725340,
      7,
    ),
  );
  const edges = new Map<string, number>();
  const point = (i: number) => mesh.vertices.slice(i * 8, i * 8 + 3).join();
  for (let i = 0; i < mesh.indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = point(mesh.indices[i + j]),
        b = point(mesh.indices[i + ((j + 1) % 3)]);
      assert.notEqual(a, b);
      const edge = [a, b].sort().join('/');
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  }
  assert.ok(edges.size > 30);
  for (const [edge, n] of edges) assert.equal(n, 2, edge);
});

function profile(mesh: Geometry) {
  const v = mesh.vertices;
  const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
  const buried = new Set<number>();
  const colors = new Set<number>();
  const crowns = Array<number>(12).fill(0);
  let high = 0,
    lowLeaf = Infinity,
    radius = 0,
    snow = 0;
  assert.ok(v.every(Number.isFinite));
  for (let i = 0; i < v.length; i += 8) {
    const material = bits[i + 6] >>> 24;
    const x = v[i],
      y = v[i + 1],
      z = v[i + 2];
    const d = Math.hypot(x, z);
    assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 1e-5);
    high = Math.max(high, y);
    if (material === Mat.Wood && y < -0.4 * d && d > 0.45) {
      buried.add(Math.floor(((Math.atan2(z, x) + Math.PI) * 4) / Math.PI) % 8);
    }
    if (material !== Mat.Leaf) continue;
    radius = Math.max(d, radius);
    lowLeaf = Math.min(lowLeaf, y);
    const color = bits[i + 6] & 0xffffff;
    colors.add(color);
    if ((color & 255) > 142 && color >>> 16 > 185) snow++;
    for (let k = 0; k < crowns.length; k++) {
      const t = (k * Math.PI) / 6;
      crowns[k] = Math.max(crowns[k], x * Math.sin(t) + z * Math.cos(t));
    }
  }
  return { high, lowLeaf, radius, buried, colors, crowns, snow, triangles: mesh.indices.length / 3 };
}

const species = {
  spruce: [0, 2],
  frost: [2, 4],
  oak: 6.8,
  maple: 7.8,
  elder: 14.623,
  apple: 4.52,
  willow: 7.4,
};
for (const name of Object.keys(species) as (keyof typeof species)[]) {
  void test(
    name + ' silhouettes keep their branches, buried roots and seasonal colour when detail changes',
    () => {
      const forms = new Set<string>();
      for (const variant of [0, 1, 2]) {
        const draw = (s: Sculpt, far: boolean) => {
          if (name === 'spruce' || name === 'frost') {
            const [biome, kind] = species[name];
            fir(s, biome, kind, variant, far);
          } else canopy(s, name, species[name], variant, far);
        };
        const near = profile(build((s) => draw(s, false)));
        const far = profile(build((s) => draw(s, true), 0));
        for (const q of [near, far]) {
          assert.ok(q.buried.size >= 4, 'roots on a 40% slope');
          assert.ok(q.colors.size >= 12);
          if (name === 'frost') assert.ok(q.snow > 24);
          if (name === 'willow') assert.ok(q.lowLeaf < q.high * 0.23);
          if (name === 'oak') assert.ok(q.lowLeaf > q.high * 0.31);
          assert.ok(Math.max(...q.crowns) - Math.min(...q.crowns) > 0.05 * q.radius);
        }
        assert.ok(Math.abs(far.high / near.high - 1) < 0.05);
        assert.ok(Math.abs(far.radius / near.radius - 1) < 0.21);
        assert.ok(near.triangles <= 5100 && far.triangles <= 900);
        forms.add(far.crowns.map((n) => n.toFixed(2)).join());
      }
      assert.equal(forms.size, 3);
    },
  );
}

void test('returning to the same tree restores its exact bark and canopy', () => {
  const visit = () => build((s) => canopy(s, 'elder', 16.383, 1, false));
  const a = visit();
  build((s) => fir(s, 2, 4, 0, false));
  assert.deepEqual(visit(), a);
});
