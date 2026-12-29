import assert from 'node:assert/strict';
import test from 'node:test';
import { npcs, shotInterval, weaponDelay } from '../packages/content';
import { WeaponId } from '../packages/content/ids';
import type { Effect } from '../packages/sim/types';
import { soundFor, spellCast } from '../apps/client/play/audioEffects';
import { TriggerQueue } from '../apps/client/play/trigger';
import { compactPrompt, offeredPrompt, promptResident } from '../apps/client/play/prompts';
import { telegraph } from '../apps/client/render/core/indicators';
import { Director } from '../apps/client/render/core/camera';
import type { Stage } from '../apps/client/render/core/pipeline';
import { sharedRoots, skillTree } from '../packages/progression/skills';
import { isBranchTitle, layoutSkills } from '../apps/client/ui/skillPaths';
import { glyph } from '../apps/client/ui/skillIcons';
import { combatState } from './client.fixture';

const effect: Effect = {
  id: 1,
  kind: 'summon',
  x: 0,
  y: 0,
  z: 0,
  start: 5,
  end: 10,
  hostile: false,
  radius: 2,
  element: 0,
};

void test('spell audio follows the cast ID even when labels are missing or misleading', () => {
  for (const cueKind of ['ability', 'companion'] as const) {
    assert.equal(spellCast({ ...effect, cueKind }), true);
    assert.equal(soundFor({ ...effect, cueKind, text: '' }), undefined);
  }
  assert.equal(soundFor({ ...effect, text: 'Fireball' }), 'magic');
});

void test('warning geometry follows the attack even when another name is shown', () => {
  const lens = new Director();
  function draw(cueKind: Effect['cueKind'], text: string) {
    const wedges: [string, number][] = [];
    const stage: Stage = {
      draw(key, _model, world) {
        if (key.startsWith('attack-wedge')) wedges.push([key, world![0]]);
      },
      light() {},
    };
    telegraph(stage, lens, { ...effect, kind: 'wedge', cueKind, text, to: { x: 0, y: 0, z: 2 } }, 0.1, 1);
    return wedges;
  }
  for (const kind of ['slam', 'ambush'] as const)
    assert.deepEqual(draw(kind, 'Crystal beam'), [['attack-wedgetrue', 1.114]]);
  for (const kind of ['crystalBeam', 'moltenFissure'] as const)
    assert.deepEqual(draw(kind, 'Slam'), [['attack-wedgefalse', 1.4]]);
  assert.deepEqual(draw('oreCart', ''), [['attack-wedgefalse', 1.573]]);
});

void test('the throne and resident actions use the private offer even under a translated prompt', () => {
  const siege = { promptKind: 'siege', prompt: 'Nouvelle mission' } as const;
  const talk = { promptKind: 'talk', promptResident: 0, prompt: 'Rencontrer' } as const;
  assert.equal(offeredPrompt(siege, true), undefined);
  assert.equal(offeredPrompt(siege, false), siege);
  assert.equal(offeredPrompt(talk, true), talk);
  assert.equal(promptResident(talk), npcs[0]);
  assert.equal(compactPrompt(talk), 'Talk to ' + npcs[0].name);
  assert.equal(compactPrompt(siege), siege.prompt);
  assert.equal(offeredPrompt({ prompt: 'Collect loot' }, false), undefined);
});

void test('trigger haste follows the buff ID even when the displayed buff suggests otherwise', () => {
  const state = combatState();
  const player = state.players[0];
  const hero = player.deck[player.active];
  const id = WeaponId.AssaultRifle;
  hero.weapons[hero.weapon] = id;
  hero.ammo[hero.weapon] = 10;
  const delay = weaponDelay(id, false, 0);
  assert.notEqual(shotInterval(delay, true), shotInterval(delay, false));
  for (const boost of [true, false]) {
    player.buffKinds = [boost ? 'overclock' : 'protected'];
    player.buffs = [boost ? 'Protected' : 'Overclock'];
    const shot = new TriggerQueue().submit(state, player, {
      seq: 1,
      x: 0,
      z: 0,
      pitch: 0,
      yaw: 0,
      fire: true,
    });
    assert.ok(shot?.kind === 'shot');
    assert.equal(shot.interval, shotInterval(delay, boost));
  }
});

void test('changing a discipline name cannot hide its summary, change its glyph or merge its children', () => {
  const root = skillTree[sharedRoots.bloodOath];
  const before = layoutSkills(0).stars.get(root.id)!;
  const { name, branch } = root;
  const icon = glyph(root);
  try {
    root.name = 'Focus';
    root.branch = 'Renamed';
    const after = layoutSkills(0).stars.get(root.id)!;
    assert.equal(after.branch.summary, before.branch.summary);
    assert.equal(after.branch.focus, before.branch.focus);
    assert.equal(glyph(root), icon);
    assert.ok(isBranchTitle(root));
    const child = after.branch.nodes[1];
    assert.equal(child.branchId, root.id);
    assert.equal(isBranchTitle({ ...child, name: child.branch }), false);
  } finally {
    Object.assign(root, { name, branch });
  }
});
