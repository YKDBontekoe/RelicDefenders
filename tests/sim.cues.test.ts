import assert from 'node:assert/strict';
import test from 'node:test';
import { FacilityId } from '../packages/content/facilities';
import { BossId, ClassId, EnemyId, ModeId, RegionId } from '../packages/content/ids';
import { point } from '../packages/content/layout';
import { applyPrivateDelta, privateDelta } from '../packages/contracts/patch';
import { initPhysics, Mission } from '../packages/sim';
import { runEnemies } from '../packages/sim/ai';
import { active, Arena } from '../packages/sim/arena';
import { bossTell, hazard, phases, useControl } from '../packages/sim/encounters';
import { addPlayer, clockMember } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

void test('changing a strike label cannot replace a slam with a self-destruct', () => {
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'p', 'Archer', [basicHero()]);
    a.world.phase = 'combat';
    Object.assign(m.view, point(0, -8));
    const brute = spawn(a, EnemyId.Brute, 0, -1, false, point(0, -6.8));
    runEnemies(a);
    assert.equal(brute.purposeKind, 'slam');
    assert.equal(brute.warning?.cueKind, 'slam');
    brute.purpose = 'Burst';
    brute.warning!.text = 'Burst';
    const hp = active(m).hp;
    const delay = brute.view.tell;
    for (let i = 0; i < delay; i++) {
      a.world.tick++;
      runEnemies(a);
    }
    assert.equal(brute.view.tell, 0);
    assert.equal(brute.view.hp, brute.view.maxHp);
    assert.ok(active(m).hp < hp);
  } finally {
    a.dispose();
  }
});

void test('boss counters, notices and destructible objects retain stable identities after rewording', () => {
  const a = new Arena(config({ map: RegionId.LanternQuarry }));
  try {
    const m = addPlayer(a, 'p', 'Archer', [basicHero()]);
    const boss = spawn(a, -1, 0, BossId.QuartzMaw);
    assert.equal(a.world.noticeBoss, BossId.QuartzMaw);
    boss.view.phase = 1;
    boss.view.hp = Math.floor(boss.view.maxHp / 2);
    phases(a, boss);
    assert.equal(a.world.noticeBoss, BossId.QuartzMaw);
    bossTell(a, boss, m.view);
    assert.equal(a.world.noticeBoss, undefined);
    assert.equal(boss.warning?.cueKind, 'crystalBeam');
    boss.purpose = 'Translated beam';
    boss.warning!.text = 'Other text';
    useControl(a, m, 0);
    assert.ok(boss.exposed > 0);
    assert.equal(boss.view.tell, 0);
    assert.ok(a.world.effects.some((f) => f.cueKind === 'beamReflected'));
    hazard(a, boss, 'roots', m.view, 120, 100);
    hazard(a, boss, 'anchor', m.view, 120, 100);
    assert.deepEqual(
      a.zones.map(({ effect }) => [effect.kind, effect.cueKind]),
      [
        ['anchor', 'burnRoots'],
        ['anchor', 'breakAnchor'],
      ],
    );
  } finally {
    a.dispose();
  }
});

void test('buff IDs follow display order and expire with their authoritative timers', () => {
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'p', 'Archer', [basicHero()]);
    m.invuln = m.boost = m.guard = 2;
    clockMember(a, m);
    assert.deepEqual(m.view.buffKinds, ['protected', 'overclock', 'fortified']);
    assert.deepEqual(m.view.buffs, ['Protected', 'Overclock', 'Fortified']);
    a.world.tick++;
    clockMember(a, m);
    assert.deepEqual(m.view.buffKinds, []);
    assert.deepEqual(m.view.buffs, []);
  } finally {
    a.dispose();
  }
});

void test('a private talk offer to resident zero is removed on disconnect, including in deltas', () => {
  const game = new Mission(config({ mode: ModeId.Headquarters, map: RegionId.Headquarters }));
  try {
    game.join('p', 'Archer', [basicHero()]);
    game.join('q', 'Scout', [basicHero(ClassId.Arcanist)]);
    const send = commands(game);
    assert.equal(send('p', { type: 'visit', facility: FacilityId.GreatHall }), null);
    const offer = game.privateState('p');
    assert.equal(offer.promptKind, 'talk');
    assert.equal(offer.promptResident, FacilityId.GreatHall);
    assert.equal(game.privateState('q').promptResident, undefined);
    game.disconnect('p');
    const gone = game.privateState('p');
    assert.equal(gone.prompt, '');
    assert.equal(gone.promptKind, undefined);
    assert.equal(gone.promptResident, undefined);
    const patch = privateDelta(offer, gone);
    assert.ok(patch);
    assert.deepEqual(applyPrivateDelta(offer, patch), gone);
  } finally {
    game.dispose();
  }
});

void test('weapon reload bonuses follow the active hero and remain private across slot switches', () => {
  const game = new Mission(config());
  try {
    const first = basicHero();
    first.stats = { reload: 8 };
    first.weapons[1].stats = { reload: 16 };
    const next = basicHero(ClassId.Arcanist);
    next.weapons[0].stats = { reload: 12 };
    game.join('p', 'Archer', [first, next]);
    game.join('q', 'Scout', [basicHero()]);
    const send = commands(game);
    assert.deepEqual(game.privateState('p').weaponReload, [0, 16]);
    assert.deepEqual(game.privateState('q').weaponReload, [0, 0]);
    assert.equal(send('p', { type: 'weapon', slot: 1 }), null);
    assert.deepEqual(game.privateState('p').weaponReload, [0, 16]);
    assert.equal(game.privateState('p').stats.reload, 8);
    assert.equal(send('p', { type: 'switch', slot: 1 }), null);
    assert.deepEqual(game.privateState('p').weaponReload, [12, 0]);
    assert.ok(!JSON.stringify(game.snapshot()).includes('weaponReload'));
  } finally {
    game.dispose();
  }
});
