import assert from 'node:assert/strict';
import test from 'node:test';
import { ModeId } from '../packages/content/ids';
import { layout, type Layout } from '../packages/content/layout';
import type { Holding, VisiblePart } from '../packages/content/frontier/estate';
import { elevation, terrainSeed } from '../packages/content/frontier/land';
import { BuildingSite, landProblem } from '../packages/content/frontier/placement';
import { occupy } from '../packages/content/frontier/solids';
import { bodyAt, move } from '../packages/sim/move';

function crossing(seed: number, x: number, z: number, kind: VisiblePart['kind'], yaw: number, lift = 0) {
  const scene = layout(0, seed, 0, ModeId.Frontier);
  const c: Holding = {
    id: 'keep',
    owner: 'fixture',
    name: 'Keeper',
    x: x - 10,
    y: elevation(seed, x - 10, z),
    z,
    level: 3,
    hp: 1000,
    maxHp: 1000,
    parts: [],
    geometry: 1,
  };
  const item = {
    id: 1,
    kind,
    x: 10,
    y: elevation(seed, x, z) - c.y + lift,
    z: 0,
    yaw,
    tier: 1,
    hp: 100,
    maxHp: 100,
  };
  if (!lift) {
    assert.equal(landProblem(seed, c, []), '');
    assert.equal(new BuildingSite(seed, c).problem(item), '');
  }
  if (kind === 'floor' && lift) c.parts.push({ ...item, id: 2, y: 0 });
  c.parts.push(item);
  occupy(scene, [c]);
  return scene;
}

function walk(scene: Layout, x: number, z: number, dx: number, dz: number, mounted = false) {
  const u = x - 5.3 * dx,
    v = z - 5.3 * dz;
  const hero = bodyAt({ x: u, y: elevation(scene.land!.seed, u, v), z: v });
  if (mounted) hero.riding = 0;
  let at = 0;
  for (let seq = 1; seq <= 70; seq++) {
    move(hero, { seq, x: dx, z: dz, yaw: 0, pitch: 0 }, scene);
    at = (hero.z - z) * dz + (hero.x - x) * dx;
    if (at > 4.65) break;
  }
  return at;
}

// The old banks cut through the deck on the climate terrain. Keep both pairs
// of dry approaches fixed so each generator exercises a real uphill step.
for (const { version, alongZ, alongX } of [
  { version: 1, alongZ: [45, 75], alongX: [51, 48] },
  { version: 2, alongZ: [84, 86], alongX: [69, 81] },
] as const) {
  const seed = terrainSeed({ seed: 47213, version });
  const ground = (x: number, z: number) => elevation(seed, x, z);
  void test(`runners and riders cross the shallow bank at both ends of a finished span (terrain v${version})`, () => {
    for (const [x, z, dx, dz] of [
      [...alongZ, 0, 1],
      [...alongX, 1, 0],
    ]) {
      const lip = ground(x, z) + 0.4 - ground(x - 4.41 * dx, z - 4.41 * dz);
      assert.ok(lip > 0.58, 'this bank needs a taller step than ordinary floors');
      for (const kind of ['drawbridge', 'bridge'] as const)
        for (const yaw of [0, Math.PI]) {
          const scene = crossing(seed, x, z, kind, yaw + (dx * Math.PI) / 2);
          for (const dir of [-1, 1])
            for (const mounted of [false, true]) {
              assert.ok(
                walk(scene, x, z, dir * dx, dir * dz, mounted) > 4.65,
                `${kind} yaw=${yaw} direction=${dir}`,
              );
            }
        }
    }
  });

  void test(`the bank allowance does not lift a hero onto a suspended deck, balcony or ordinary floor (terrain v${version})`, () => {
    for (const kind of ['bridge', 'drawbridge', 'balcony', 'floor'] as const) {
      const scene = crossing(seed, 10, 10, kind, 0, kind === 'floor' ? 0.36 : 0.2);
      assert.ok(walk(scene, 10, 10, 0, 1) < 0);
    }
    const [x, z] = alongZ;
    const bank = crossing(seed, x, z, 'drawbridge', 0);
    const top = ground(x, z) + 0.4;
    assert.ok(top - ground(x - 2.41, z - 2.9) < 0.48);
    assert.ok(walk(bank, x, z - 2.9, 1, 0) > 4.65, 'the ordinary step works on the high side');
    assert.ok(top - ground(x + 2.41, z - 1.1) > 0.55);
    assert.ok(walk(bank, x, z - 1.1, -1, 0) < 0, 'the low side has no bank approach');
  });

  void test(`two oak floors form one 48 cm step even when adding them separately rounds up (terrain v${version})`, () => {
    const high = crossing(seed, 10, 10, 'floor', 0, 0.2401);
    assert.ok(walk(high, 10, 10, 0, 1) < 0);
    const scene = crossing(seed, 10, 10, 'floor', 0, 0.24);
    assert.ok(walk(scene, 10, 10, 0, 1) > 4.65);
  });
}
