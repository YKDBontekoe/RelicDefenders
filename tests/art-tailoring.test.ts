import assert from 'node:assert/strict';
import test from 'node:test';
import { classes, ClassId, DefenseId, weapons, WeaponId } from '../packages/content';
import {
  armorSkins,
  bodyTypes,
  defaultAppearance,
  species as ancestries,
} from '../packages/progression/catalog';
import { heroModel, J } from '../apps/client/render/actors/costumes';
import { actor } from '../apps/client/render/actors/actors';
import type { View } from '../apps/client/render/core/api';
import { Director } from '../apps/client/render/core/camera';
import { MissionScene } from '../apps/client/render/core/mission';
import { type Stage } from '../apps/client/render/core/pipeline';
import { at, build, ID, Mat, type M, position, sub } from '../apps/client/render/core/sculpt';
import { regionStyle } from '../apps/client/render/world/regions';
import { combatState } from './client.fixture';

function width(v: Float32Array, joint: number) {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < v.length; i += 8) {
    if (v[i + 7] === joint) {
      lo = Math.min(lo, v[i]);
      hi = Math.max(hi, v[i]);
    }
  }
  return hi - lo;
}

void test('the fitted cuts keep class-specific shoulder, cuff, thigh and boot widths at every detail', () => {
  for (const detail of [0, 1, 2]) {
    const shoulders: number[] = [];
    for (const id of classes.keys()) {
      const { vertices: v } = build((s) => heroModel(s, defaultAppearance(id), id), detail);
      const surfaces = new Uint32Array(v.buffer);
      const fabrics = new Set<number>();
      for (let i = 0; i < v.length; i += 8) fabrics.add((surfaces[i + 6] >>> 24) & 127);
      for (const m of [Mat.Cloth, Mat.Metal, Mat.Leather]) assert.ok(fabrics.has(m));
      const shoulder = width(v, J.armourL);
      shoulders.push(shoulder);
      // Metres before body proportions. Preserve the gripping hand and
      // bound both ends so a missing mesh or uniform shrink also fails.
      for (const [joint, minimum, maximum] of [
        [J.armourL, 0.2, 0.301],
        [J.foreL, 0.15, 0.19],
        [J.thighL, 0.17, 0.205],
        [J.shinL, 0.16, 0.185],
        [J.footL, 0.128, 0.165],
        [J.handL, 0.118, 0.132],
      ]) {
        const span = width(v, joint);
        assert.ok(span > minimum && span < maximum, `hero ${id} joint ${joint} measures ${span} m`);
      }
    }
    assert.ok(shoulders[ClassId.Vanguard] > shoulders[ClassId.Huntress] * 1.3);
  }
});

void test('trim stays attached and above the ground across species, armour, strides and sliding', () => {
  for (const classId of classes.keys())
    for (const species of ancestries.keys())
      for (const body of bodyTypes.keys()) {
        const appearance = {
          ...defaultAppearance(classId),
          species,
          armor: ((classId * ancestries.length + species) * bodyTypes.length + body) % armorSkins.length,
          body,
        };
        const { vertices: v } = build((s) => heroModel(s, appearance, classId), 1);
        const used = new Set<number>(),
          panels: number[] = [];
        for (let i = 0; i < v.length; i += 8) {
          const bone = v[i + 7];
          used.add(bone);
          if (bone === J.skirt || bone === J.tabard || bone === J.tail) panels.push(i);
        }
        assert.equal(used.has(J.tabard), classId === ClassId.Arcanist || classId === ClassId.Reaper);
        let bones: (M | undefined)[] = [];
        const stage: Stage = {
          light() {},
          draw(key, _recipe, _root, _tint, _alpha, _layer, joints) {
            if (key.startsWith('hero')) bones = joints!;
          },
        };
        for (const speed of [0, 3.8, 9.8])
          for (let phase = 0; phase < 8; phase++) {
            const step = (phase * Math.PI) / 4;
            const slide = phase === 7;
            actor(
              stage,
              ID,
              { classId, appearance },
              { time: step, speed, step, slide, battle: true, detail: 1, lowered: phase % 2 },
            );
            for (const bone of used) assert.ok(bones[bone]?.every(Number.isFinite));
            for (const i of panels) {
              const y = at(bones[v[i + 7]]!, [v[i], v[i + 1], v[i + 2]])[1];
              assert.ok(y > 0, `hero ${classId}, species ${species} cloth reaches ${y}m`);
            }
          }
      }
});

void test('the build camera keeps equipped hands and cloth attached when switching slots beside a placement preview', () => {
  const snapshot = combatState();
  snapshot.players.length = 1;
  const p = snapshot.players[0];
  const h = p.deck[0];
  const camera = new Director();
  const scene = new MissionScene();
  const style = regionStyle(snapshot.map);
  const view: View = {
    mode: 'mission',
    snapshot,
    me: p.id,
    building: true,
    pitch: -0.37,
    ghost: { kind: DefenseId.BoltTurret, x: p.x, y: p.y, z: p.z + 3.2, valid: true, yaw: 0, range: 7 },
  };
  for (const [classId, hero] of classes.entries()) {
    h.classId = classId;
    h.appearance = defaultAppearance(classId);
    for (const [slot, id] of hero.weapons.entries()) {
      h.weapon = slot;
      h.weapons[slot] = id;
      h.elements[slot] = weapons[id].element;
      h.skins[slot] = slot;
      let held: M | undefined;
      let cloth: (M | undefined)[] = [];
      let preview = false;
      const stage: Stage = {
        light() {},
        draw(key, _recipe, root, _color, opacity, _layer, joints) {
          if (key.startsWith('hero' + classId)) cloth = joints!;
          if (key === 'weapon/' + [id, h.elements[slot], slot].join('/')) held ??= root;
          if (key.startsWith('tower/' + DefenseId.BoltTurret + '/')) preview = opacity === 2;
        },
      };
      const dt = 1 / 60;
      camera.update(view, 1920, 810, dt);
      scene.draw(
        stage,
        view,
        { camera, time: slot, dt, low: false, mood: style.mood, resolution: 1 },
        camera,
        style,
      );
      assert.ok(held && preview);
      const grip = cloth[id === WeaponId.Bow ? J.handL : J.handR]!;
      assert.ok(Math.hypot(...sub(position(grip), position(held))) < 1e-6);
      if (classId === ClassId.Arcanist || classId === ClassId.Reaper) {
        assert.ok(cloth[J.tabard] && cloth[J.skirt]);
        const distance = Math.hypot(...sub(position(cloth[J.tabard]!), position(cloth[J.belt]!)));
        assert.ok(distance < 0.18);
      }
    }
  }
});
