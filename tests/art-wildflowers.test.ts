import assert from 'node:assert/strict';
import test from 'node:test';
import { build, Mat, O } from '../apps/client/render/core/sculpt';
import { wildflowers } from '../apps/client/render/world/fieldFlora';
import { floor, groundCover, trail, undergrowth } from '../apps/client/render/world/fieldSurface';
import { ModeId } from '../packages/content/ids';
import { biomes, elevation, field, type Cell } from '../packages/content/frontier/land';
import { layout } from '../packages/content/layout';
import type { FrontierView } from '../packages/sim/types';

const seed = 47213;

void test('the six wildflower beds have distinct silhouettes and stay inside their clearing allowance', () => {
  const palettes = new Set<string>();
  const forms = new Set<string>();
  for (const [biome, region] of biomes.entries()) {
    const sample = (edge: number) =>
      build((s) => {
        for (const k of [0.03, 0.26, 0.62]) wildflowers(s, O, biome, 0.92, 0.61, k, edge);
      });
    const { vertices: v } = sample(5);
    const bits = new Uint32Array(v.buffer);
    const colours = new Set<number>();
    let low = Infinity,
      high = -Infinity,
      width = 0;
    for (let i = 0; i < v.length; i += 8) {
      width = Math.max(width, Math.hypot(v[i], v[i + 2]));
      low = Math.min(low, v[i + 1]);
      high = Math.max(high, v[i + 1]);
      colours.add(bits[i + 6] & 0xffffff);
    }
    assert.ok(width < 0.78, region.name + ' must leave room for leaf motion inside the cut');
    assert.ok(low <= 0 && high > 0.3 && high < 1, region.name + ' must stay below a rider’s knees');
    palettes.add(Array.from(colours).join(','));
    forms.add([width, high, v.length].join(','));
    if (biome === 2 || biome === 5) assert.equal(sample(0.5).vertices.length, 0);
  }
  assert.equal(palettes.size, biomes.length);
  assert.equal(forms.size, biomes.length);
});

void test('a cache and a wayside clear their own flowers, leave the road clear and restore the same plants', () => {
  const cell = { x: 0, z: 0 };
  const scene = layout(0, seed, 0, ModeId.Frontier);
  const world: FrontierView = {
    land: { version: field.version, seed },
    group: [],
    now: 1,
    sites: [],
    holdings: [],
    assaults: [],
    geometry: 0,
  };
  const cache = { x: 24, z: 15 };
  const garden = { x: 16, z: 31, radius: 4.1 };
  function visit(occupied: boolean) {
    const mask = groundCover(scene, world, occupied ? [garden] : [])(cell);
    const { vertices: v } = build((s) => undergrowth(s, seed, cell, mask));
    const bits = new Uint32Array(v.buffer);
    let chest = 0,
      beds = 0,
      road = Infinity;
    for (let i = 0; i < v.length; i += 8) {
      const mat = bits[i + 6] >>> 24;
      if (mat !== Mat.Grass && mat !== Mat.Leaf) continue;
      const x = v[i],
        z = v[i + 2];
      road = Math.min(road, trail(x, z, 0));
      if (Math.hypot(x - cache.x, z - cache.z) < 1.8) chest++;
      if (Math.hypot(x - garden.x, z - garden.z) < garden.radius) beds++;
    }
    assert.ok(road > 2.1);
    return { mask, chest, beds };
  }
  const wild = visit(false);
  assert.ok(wild.chest && wild.beds);
  world.sites.push({ ...cache, y: 3, id: '0/0', biome: 0, name: 'Buried coffer', kind: 'treasure' });
  const found = visit(false);
  assert.equal(found.chest, 0);
  assert.equal(found.beds, wild.beds);
  const staffed = visit(true);
  assert.equal(staffed.beds + staffed.chest, 0);
  assert.deepEqual(visit(false), found);
  world.sites = [];
  assert.deepEqual(visit(false), wild);
});

void test('the blended forest and snow edges agree on colour and height at negative chunk joins', () => {
  function edge(cell: Cell, x: number) {
    const { vertices: v } = build((s) => floor(s, seed, cell));
    const bits = new Uint32Array(v.buffer);
    const colours = new Map<number, number>();
    for (let i = 0; i < v.length; i += 8) {
      if (v[i] !== x) continue;
      const z = cell.z * field.chunk + v[i + 2];
      const y = elevation(seed, cell.x * field.chunk + x, z);
      assert.ok(Math.abs(y - v[i + 1]) < 0.00001);
      colours.set(z, bits[i + 6] & 0xffffff);
    }
    return colours;
  }
  const left = edge({ x: -11, z: -6 }, field.chunk);
  const right = edge({ x: -10, z: -6 }, 0);
  assert.ok(left.size >= field.chunk / field.step + 1);
  assert.deepEqual(left, right);
});
