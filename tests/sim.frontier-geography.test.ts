import assert from 'node:assert/strict';
import test from 'node:test';
import { bank, localAxis, waterline, cropRows } from '../packages/content/frontier/geography';
import {
  field,
  sitesNear,
  biomeAt,
  elevation,
  ford,
  landRay,
  terrainSeed,
  shore,
} from '../packages/content/frontier/land';
import { buildings, tether, landmarkSolids } from '../packages/content/frontier/locations';
import { onLand, wardenAt } from '../packages/content/frontier/trails';
import { occupy } from '../packages/content/frontier/solids';
import { layout, waterAt, beneath } from '../packages/content/layout';
import { ModeId } from '../packages/content/ids';
import { bodyAt, move } from '../packages/sim/move';

const seed = 47213;
const villages = sitesNear(seed, field.spawn, 950).filter((q) => q.kind === 'settlement');
const scene = () => layout(0, seed, 0, ModeId.Frontier);
void test('six distinct streets leave the warden, stable and crossroad accessible in both directions', () => {
  const choices = new Set<string>();
  for (const village of villages) {
    const parts = buildings(seed, village);
    choices.add(
      JSON.stringify(parts.map((p) => [(p.x - village.x).toFixed(3), (p.z - village.z).toFixed(3)])),
    );
    for (const [i, p] of parts.entries())
      for (const other of parts.slice(i + 1)) {
        assert.ok(
          Math.abs(p.x - other.x) > (p.w + other.w) / 2 || Math.abs(p.z - other.z) > (p.d + other.d) / 2,
          village.name + ' ' + p.form + ' ' + other.form,
        );
      }
    const barriers = landmarkSolids(seed, village);
    for (const pos of [tether(seed, village), wardenAt(seed, village), onLand(seed, village, 0, -5)]) {
      assert.ok(
        barriers.every((area) => !beneath(area, pos.x, pos.z, 0.457)),
        village.name,
      );
    }
    const path = scene();
    occupy(path, [], [village]);
    assert.deepEqual(path.solids, barriers);
    for (const side of [-1, 1])
      for (const riding of [undefined, 0]) {
        const b = bodyAt(onLand(seed, village, -20 * side, -2));
        b.riding = riding;
        for (let seq = 1; seq <= 215; seq++) {
          move(b, { seq, x: side, z: 0, yaw: 0, pitch: 0 }, path);
          assert.ok(b.grounded, village.name);
          if ((b.x - village.x) * side > 19) break;
        }
        assert.ok((b.x - village.x) * side > 19, village.name);
      }
  }
  assert.equal(choices.size, 6);
});

void test('mountain passes, frozen lakes, fords and islands meet the shared pick ray at foot height', () => {
  const land = scene();
  const point = (biome: number, u: number, v: number) => {
    const village = villages.find((q) => q.biome === biome)!;
    const x = village.x - 14 + u,
      z = village.z + 166 + v;
    assert.equal(biomeAt(seed, x, z), biome);
    assert.equal(localAxis(x, field.districts), u);
    assert.equal(localAxis(z, field.districts), v);
    return { x, z, y: elevation(seed, x, z) };
  };
  const frozen = point(2, -98, 88);
  assert.equal(frozen.y, waterline);
  assert.equal(waterAt(land, frozen.x, frozen.z), undefined);
  const island = point(5, -99, -89);
  assert.equal(ford(seed, island.x, island.z), undefined);
  const pool = point(5, -125, -88);
  assert.equal(waterAt(land, pool.x, pool.z)?.y, waterline);
  assert.equal(ford(seed, pool.x, pool.z)?.y, waterline);
  assert.ok(pool.y < waterline && pool.y > waterline - 0.2);
  assert.ok(bank(5, -99, -89) > 0 && bank(5, -125, -88) < 0);
  assert.ok(cropRows(-57, -68) !== cropRows(-57, -86));
  assert.ok(point(4, 99, 3).y > point(4, 0, 3).y + 7);
});

void test('the original trade districts and new climate crossings keep continuous ground and pick rays', () => {
  for (const version of [1, field.version]) {
    const key = terrainSeed({ seed, version });
    const towns = sitesNear(key, field.spawn, 950).filter((q) => q.kind === 'settlement');
    let crossings = 0;
    for (let i = 0; i < 6; i++) {
      const village = towns.find((q) => q.biome === i)!;
      let prior: number | undefined;
      for (let u = -214; u <= 214; u += 2) {
        const x = village.x - 14 + u,
          z = village.z + 166 + 88;
        const biome = biomeAt(key, x, z);
        assert.equal(localAxis(x, field.districts), u);
        assert.equal(localAxis(z, field.districts), 88);
        if (version === 1) assert.equal(biome, i);
        if (prior !== undefined && prior !== biome) crossings++;
        prior = biome;
        const y = elevation(key, x, z);
        assert.ok(Math.abs(elevation(key, x + 1e-6, z) - y) < 1e-5);
        assert.ok(Math.abs(landRay(key, { x, y: y + 20, z }, { x: 0, y: -1, z: 0 }, 33) - 20) < 1e-6);
      }
    }
    if (version === 1) assert.equal(crossings, 0);
    else assert.ok(crossings > 0);
  }
});

void test('a watershed keeps its bed, bank and water type across the entire crossing', () => {
  for (const key of [0, seed, 0xffffffff]) {
    for (const [x, z, biome] of [
      [-480, 0, 2],
      [0, 480, 5],
    ]) {
      let water = 0;
      for (let u = -200; u < 200; u += 4)
        for (let v = -200; v < 200; v += 4) {
          const a = x + u,
            b = z + v;
          if (shore(key, a, b, biome) > 0) continue;
          water++;
          assert.equal(biomeAt(key, a, b), biome);
          assert.equal(elevation(key, a, b), biome === 5 ? waterline - 0.154 : waterline);
          assert.equal(ford(key, a, b)?.y, biome === 5 ? waterline : undefined);
        }
      assert.ok(water > 200, 'missing water for ' + biome);
    }
  }
});

void test('Reedhaven riders and walkers stop outside the moving wheel along the whole mill channel', () => {
  const town = villages.find((q) => q.name === 'Reedhaven')!;
  const wheel = buildings(seed, town).find((p) => p.form === 'watermill')!;
  const path = scene();
  occupy(path, [], [town]);
  for (const x of [0, -1.3, 1.3, -3.61, 3.61]) {
    for (const riding of [undefined, 1]) {
      const b = bodyAt(onLand(seed, wheel, x, -8.3));
      b.riding = riding;
      for (let seq = 1; seq <= 60; seq++) move(b, { seq, x: 0, z: 1, yaw: 0, pitch: 0 }, path);
      const gap = wheel.z - b.z;
      assert.ok(gap > 5 && gap < 6, 'mill face clearance ' + gap.toFixed(2));
      for (let seq = 61; seq <= 104; seq++) move(b, { seq, x: 0, z: -1, yaw: 0, pitch: 0 }, path);
      assert.ok(wheel.z - b.z > 8, 'free to return to the market');
    }
  }
});
