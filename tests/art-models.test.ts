import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classes } from '../packages/content';
import { defaultAppearance } from '../packages/progression/catalog';
import { drawEnemy } from '../apps/client/render/bestiary/bestiary';
import { knight } from '../apps/client/render/bestiary/bestiary-knights';
import { occult } from '../apps/client/render/bestiary/bestiary-occult';
import { Joint } from '../apps/client/render/bestiary/bestiary-sculpt';
import { Director } from '../apps/client/render/core/camera';
import { exhibitEnemy } from '../apps/client/render/world/exhibits';
import { NIGHT } from '../apps/client/render/world/regions';
import { muzzle, weaponModel } from '../apps/client/render/actors/weapons';
import { landmark } from '../apps/client/render/core/atlas';
import { burrower } from '../apps/client/render/bestiary/bestiary-oddities';
import { heroModel, J } from '../apps/client/render/actors/costumes';
import { staffPose } from '../apps/client/render/world/people';
import { staff } from '../apps/client/render/actors/portraits';
import { at, build, Mat, type Recipe, T } from '../apps/client/render/core/sculpt';
import { staffModel } from '../apps/client/render/actors/uniforms';

await test('Saved cape colors leave hero models and Beastfolk tails unchanged', () => {
  for (const id of classes.keys()) {
    const appearance = defaultAppearance(id);
    assert.equal(appearance.cape, 0);
    for (const species of [appearance.species, 3]) {
      const model = (cape: number) => build((s) => heroModel(s, { ...appearance, species, cape }, id), 1);
      const plain = model(0);
      const saved = model(1 + (id % 5));
      assert.deepEqual(saved.indices, plain.indices);
      assert.deepEqual(saved.vertices, plain.vertices);
    }
  }
});

await test('Knights and casters have no back capes and keep their standards and robes', () => {
  for (const detail of [0, 1]) {
    function check(recipe: Recipe, expectStandard: boolean, expectRobe: boolean) {
      const { vertices: v } = build(recipe, detail);
      const bits = new Uint32Array(v.buffer);
      let standard = false;
      let robe = false;
      for (let i = 0; i < v.length; i += 8) {
        if (v[i + 7] === Joint.robe) robe = true;
        if (((bits[i + 6] >>> 24) & 127) !== Mat.Banner) continue;
        assert.equal(v[i + 7], Joint.chest);
        standard = true;
      }
      assert.equal(standard, expectStandard);
      assert.equal(robe, expectRobe);
    }
    for (const role of ['guard', 'frost', 'standard', 'marshal', 'king'] as const)
      check((s) => knight(s, role), role === 'standard', false);
    for (const order of ['shade', 'shaman', 'necromancer', 'rift', 'queen', 'astronomer'] as const)
      check((s) => occult(s, order), false, order !== 'shade');
  }
});

await test('Full robes cover the knee and cuff throughout the attendant idle cycle', () => {
  for (const id of [2, 3, 6, 8]) {
    const member = staff[id];
    for (const detail of [0, 1]) {
      const { vertices: v } = build((s) => staffModel(s, member), detail);
      const boots: number[] = [];
      for (let i = 0; i < v.length; i += 8) {
        const joint = v[i + 7];
        if (joint === J.footL || joint === J.footR) boots.push(i);
        if (joint === J.thighL || joint === J.thighR || joint === J.shinL || joint === J.shinR)
          assert.fail('Exposed trouser geometry on attendant ' + id);
      }
      assert.ok(boots.length);
      for (let frame = 0; frame < 24; frame++) {
        const { matrices } = staffPose(T(), member, frame * 0.289, frame / 24);
        let floor = Infinity;
        let cuff = -Infinity;
        for (const i of boots) {
          const y = at(matrices[v[i + 7]], [v[i], v[i + 1], v[i + 2]])[1];
          floor = Math.min(floor, y);
          cuff = Math.max(cuff, y);
        }
        assert.ok(Math.abs(floor) < 0.001 && cuff > 0.16 && cuff < 0.24);
      }
    }
  }
});

await test('Frostveil leaves the tower windows and entrance clear in the atlas and rotating preview', () => {
  for (const detail of [0, 1]) {
    const { vertices: v } = build((s) => landmark(s, 4), detail);
    const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
    let entrance = false;
    let beacon = false;
    for (let i = 0; i < v.length; i += 8) {
      const x = Math.abs(v[i]);
      const y = v[i + 1];
      const z = v[i + 2];
      if (x > 0.17) continue;
      if (y > 0.35 && y < 1.33) assert.ok(Math.abs(z) < 0.41, 'Rock blocks tower');
      if (((bits[i + 6] >>> 24) & 127) !== Mat.Light || z > -0.24) continue;
      if (y < 0.6) entrance = true;
      if (y > 1) beacon = true;
    }
    assert.ok(entrance && beacon);
  }
});

await test('The Burrower retains a tapered shell and two free digging claws at both detail levels', () => {
  for (const detail of [0, 1]) {
    const { vertices: v } = build(burrower, detail);
    const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
    let belly = 0;
    let neck = 0;
    const claws = new Set<number>();
    for (let i = 0; i < v.length; i += 8) {
      if (((bits[i + 6] >>> 24) & 127) !== Mat.Stone) continue;
      const x = Math.abs(v[i]);
      const y = v[i + 1];
      const z = v[i + 2];
      if (z > 0.77 && y < 0.5) claws.add(v[i + 7]);
      if (v[i + 7] !== 0 || z < 0) continue;
      if (y < 0.5) belly = Math.max(belly, x);
      if (y > 1) neck = Math.max(neck, x);
    }
    assert.ok(belly > 0.56 && neck > 0.28 && neck < 0.91 * belly);
    assert.equal(claws.size, 2);
  }
});

await test('Both raider packs break the shoulder silhouette without moving the handheld tool', () => {
  for (const id of [3, 14]) {
    for (const low of [false, true]) {
      const camera = new Director();
      camera.eye = [0, 1, low ? -100 : -4];
      const shoulders = new Set<number>();
      let spark = false;
      let hand = false;
      drawEnemy(
        {
          light() {},
          draw(key, recipe, _root, _tint, _opacity, _layer, _pose, detail) {
            if (!key.startsWith('foe/')) return;
            assert.equal(detail, Number(!low));
            const { vertices: v } = typeof recipe === 'function' ? build(recipe, detail) : recipe;
            const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
            for (let i = 0; i < v.length; i += 8) {
              const joint = v[i + 7];
              if (joint === Joint.palm + 1 && v[i + 2] > 0) hand = true;
              if (joint !== Joint.chest || v[i + 2] > -0.18 || v[i + 1] < 1.65) continue;
              if (Math.abs(v[i]) > 0.44) shoulders.add(Math.sign(v[i]));
              if (((bits[i + 6] >>> 24) & 127) === Mat.Light && v[i + 1] > 1.77) spark = true;
            }
          },
        },
        exhibitEnemy(id, false),
        { camera, time: 2, dt: 1 / 60, mood: NIGHT, low, resolution: 1 },
        camera,
      );
      assert.ok(spark && hand);
      assert.deepEqual(shoulders, new Set([-1, 1]));
    }
  }
});

await test('The shotgun keeps both grips and its muzzle while changing stock length and barrel width', () => {
  for (const detail of [0, 1, 2]) {
    const profile = (kind: number) => {
      const { vertices: v } = build((s) => weaponModel(s, kind), detail);
      let stock = 0;
      let width = 0;
      let tip = 0;
      const grip: number[] = [];
      for (let i = 0; i < v.length; i += 8) {
        const [x, y, z] = [v[i], v[i + 1], v[i + 2]];
        if (z > 0.84) width = Math.max(width, Math.abs(x));
        stock = Math.min(stock, z);
        tip = Math.max(tip, z);
        if (Math.abs(x) < 0.055 && y < -0.055 && ((z > -0.145 && z < 0.08) || (z > 0.34 && z < 0.46)))
          grip.push(x, y, z);
      }
      const [x, y, z] = muzzle(kind);
      assert.ok(x === 0 && y === 0.132 && z > tip && z - tip < 0.02);
      return { stock, width, grip };
    };
    const rifle = profile(0);
    const shotgun = profile(1);
    assert.ok(shotgun.stock > rifle.stock + 0.055 && shotgun.width > rifle.width * 1.75);
    assert.ok(shotgun.grip.length > 12);
    assert.deepEqual(shotgun.grip, rifle.grip);
  }
});

await test('Thorn Regent leaves and Millbreaker gears ride the shoulder joints of all six classes', () => {
  for (const id of classes.keys())
    for (const detail of [0, 1])
      for (const armor of [2, 3]) {
        const appearance = { ...defaultAppearance(id), armor };
        const { vertices: v } = build((s) => heroModel(s, appearance, id), detail);
        const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
        const guards = new Set<number>();
        for (let i = 0; i < v.length; i += 8) {
          const joint = v[i + 7];
          if (joint !== J.armourL && joint !== J.armourR) continue;
          const material = (bits[i + 6] >>> 24) & 127;
          if (armor === 2 ? material === Mat.Leaf : material === Mat.Brass && v[i + 1] > 0.162)
            guards.add(joint);
          if (Math.abs(v[i]) > 0.35 || v[i + 1] > 0.423 || Math.abs(v[i + 2]) > 0.256)
            assert.fail('Armor extends outside shoulder bounds');
        }
        // The Engineer keeps the gun-side shoulder uncovered.
        assert.deepEqual(guards, new Set(id === 2 ? [J.armourL] : [J.armourL, J.armourR]));
      }
});
