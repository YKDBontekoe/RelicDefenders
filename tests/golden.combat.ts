import assert from 'node:assert/strict';
import { point } from '../packages/content/layout';
import type { Config, HeroBuild } from '../packages/sim';
import { cast } from '../packages/sim/abilities';
import { runEnemies } from '../packages/sim/ai';
import { Arena, active, still, type Member } from '../packages/sim/arena';
import { build, runDefenses } from '../packages/sim/defenses';
import { addPlayer, clockMember } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { fire, projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

type RecordFrame = (...values: unknown[]) => void;

// Use isolated arenas for outcomes that would take many complete missions to
// reach. Do not serialize private entity links or callbacks, which are cyclic.
function scenario(hero: HeroBuild, run: (a: Arena, m: Member) => void, options: Partial<Config> = {}) {
  const a = new Arena(config(options), 20800);
  try {
    const m = addPlayer(a, 'caster', 'Caster', [hero]);
    if (!a.training) a.world.phase = 'combat';
    Object.assign(m.view, point(0, -8));
    m.view.pitch = -0.085;
    active(m).hp -= 75;
    run(a, m);
  } finally {
    a.dispose();
  }
}

function target(a: Arena, x = 0, z = -3) {
  const e = spawn(a, 0, 0, -1, false, point(x, z));
  e.view.hp = e.view.maxHp = 20000;
}

function advance(record: RecordFrame, a: Arena, ticks: number, ai = false) {
  const capture = () =>
    record(
      a.world,
      Array.from(a.members.values(), (m) => [m.data, m.earn]),
      a.rewards,
    );
  capture();
  for (let i = 0; i < ticks; i++) {
    a.world.tick++;
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    a.delayed = a.delayed.filter((d) => d.at > a.tick);
    for (const m of a.members.values()) clockMember(a, m);
    projectiles(a);
    if (ai) runEnemies(a);
    a.sweep();
    capture();
  }
}

export function encounter(record: RecordFrame, id: number, boss: boolean) {
  scenario(
    basicHero(),
    (a) => {
      const foe = spawn(a, boss ? -1 : id, 0, boss ? id : -1, false, point(0, -4));
      foe.ability = 1;
      advance(record, a, 95, true);
    },
    { map: boss ? id : 0 },
  );
}

export function spells(record: RecordFrame, classId: number) {
  for (const slot of [0, 1, 2, 3, 4]) {
    const hero = basicHero(classId);
    scenario(hero, (a, m) => {
      active(m).charge = active(m).resource = 100;
      const ally = addPlayer(a, 'ally', 'Ally', [basicHero()]);
      Object.assign(ally.view, point(-1, -7));
      active(ally).hp -= 80;
      target(a);
      target(a, 2, -2.5);
      assert.equal(cast(a, m, slot), null);
      advance(record, a, 65);
    });
  }
}

export function companion(record: RecordFrame, id: number) {
  const hero = basicHero();
  hero.pet = { id, stage: 2, rare: true, accessory: 2 };
  scenario(hero, (a, m) => {
    target(a);
    target(a, 2, -2);
    assert.equal(cast(a, m, 5), null);
    advance(record, a, 30);
  });
}

export function weapon(record: RecordFrame, id: number, melee: boolean) {
  const hero = basicHero();
  hero.weapons[0] = { id };
  for (const alt of [false, true]) {
    scenario(hero, (a, m) => {
      target(a, 0, melee ? -5.75 : -3);
      target(a, 0, -2);
      for (let seq = 1; seq <= 12; seq++) fire(a, m, { ...still(m.view), seq, fire: !alt, alt });
      fire(a, m, still(m.view));
      advance(record, a, 40);
    });
  }
}

export function defense(record: RecordFrame, id: number) {
  const hero = basicHero();
  hero.defenses[0] = { id };
  for (const branch of [0, 1])
    for (const evolution of [0, 1, 2, 3])
      scenario(
        hero,
        (a, m) => {
          const ceiling = id === 14;
          const site = ceiling ? point(-3, 20, 4.3) : point(0, -6);
          assert.equal(
            build(a, m, {
              type: 'place',
              requestId: 'place',
              slot: 0,
              ...site,
              yaw: 0,
              surface: ceiling ? 'ceiling' : 'ground',
            }),
            null,
          );
          const tower = a.world.towers[0];
          target(a, site.x, site.z + (id === 10 ? 5 : 1.75));
          target(a, site.x + 0.1, site.z + (id === 10 ? 6 : 1.95));
          for (let tier = 1; tier < 5; tier++) {
            record(tower, m.view.mana);
            assert.equal(
              build(a, m, {
                type: 'upgrade',
                requestId: 'upgrade-' + tier,
                id: tower.id,
                tier,
                branch: tier === 2 ? branch : tier === 4 ? evolution : undefined,
              }),
              null,
            );
          }
          tower.hp -= 100;
          a.world.tick = 10;
          runDefenses(a);
          assert.equal(tower.activated, a.tick);
          advance(record, a, 28);
        },
        { map: 10, mode: 7 },
      );
}
