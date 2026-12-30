import test from 'node:test';
import assert from 'node:assert/strict';
import { abilities, defenses, mortarDeadZone, pets, reactions, weapons } from '../packages/content';
import { impactOf } from '../packages/content/impact';
import { groundAt, point, waterAt, type Point } from '../packages/content/layout';
import { initPhysics, type Config, type HeroBuild, type Input } from '../packages/sim';
import { active, Arena, at, still, type Member } from '../packages/sim/arena';
import { resolveWave } from '../packages/sim/waves';
import { cast } from '../packages/sim/abilities';
import { ageEnemy, area, hit, hurtTower, originAttack } from '../packages/sim/damage';
import { build, runDefenses } from '../packages/sim/defenses';
import { addPlayer, clockMember, hurt, reconnect } from '../packages/sim/party';
import { claim, closeWave, creditKill, foundSecret, settle } from '../packages/sim/rewards';
import { spawn } from '../packages/sim/spawn';
import { fire, projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();

// Freeze pathfinding and spawn queues while exercising the authoritative
// combat systems. Full runs through public input live in sim.runs.test.ts.
function scenario(hero: HeroBuild, run: (a: Arena, m: Member) => void, options: Partial<Config> = {}) {
  const a = new Arena(config(options));
  try {
    const m = addPlayer(a, 'caster', 'Caster', [hero]);
    if (!a.training) a.world.phase = 'combat';
    Object.assign(m.view, point(0, -8));
    m.view.pitch = -0.085;
    run(a, m);
  } finally {
    a.dispose();
  }
}

function target(a: Arena, p: Point = point(0, -3)) {
  const e = spawn(a, 0, 0, -1, false, p);
  e.view.hp = e.view.maxHp = 20000;
  return e;
}
function advance(a: Arena, n: number) {
  while (n-- > 0) {
    a.world.tick++;
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    a.delayed = a.delayed.filter((d) => d.at > a.tick);
    for (const m of a.members.values()) clockMember(a, m);
    projectiles(a);
    a.sweep();
  }
}
function pull(a: Arena, m: Member, input: Partial<Input> = { fire: true }) {
  fire(a, m, { ...still(m.view), ...input });
}
function place(
  a: Arena,
  m: Member,
  slot = 0,
  p = point(2, -6),
  surface: 'ground' | 'ceiling' | 'wall' = 'ground',
) {
  const reason = build(a, m, { type: 'place', requestId: 'place', slot, ...p, yaw: 0, surface });
  assert.equal(reason, null);
  return a.structures.at(-1)!;
}

void test('all weapon primary and alternate actions deliver hits, spend ammo and account for proficiency', () => {
  for (const [id, spec] of weapons.entries())
    for (const alternate of [false, true]) {
      const hero = basicHero();
      hero.weapons[0] = { id };
      const label = spec.name + ' ' + (alternate ? spec.alternate : spec.primary);
      scenario(hero, (a, m) => {
        const h = active(m);
        h.hp -= 55;
        const dash = id === 10 && alternate;
        const e = target(a, point(0, dash ? -2.3 : spec.melee || id === 14 ? -5.75 : -3));
        const secondary = target(a, point(0, -2));
        if (id === 13 && alternate) e.view.tell = 29;
        const button = alternate ? { alt: true } : { fire: true };
        if ((id === 0 && alternate) || (id === 5 && !alternate)) {
          for (let n = 0; n < 12; n++) pull(a, m, button);
          assert.equal(e.view.hp, e.view.maxHp, label + ' charges before release');
          assert.equal(h.draw, 12, label);
          assert.equal(m.view.lastShot, undefined);
          pull(a, m, {});
          assert.equal(h.draw, 0, label);
        } else if (id === 14 && alternate) {
          pull(a, m);
          assert.equal(a.shells.length, 1);
          const delay = h.fire;
          assert.ok(delay > 0);
          pull(a, m, button);
          assert.equal(a.shells[0].age, a.shells[0].duration, label);
          assert.equal(h.fire, delay, 'remote signal cannot skip reload time');
        } else pull(a, m, button);
        if (id === 13 && alternate)
          assert.equal(m.view.lastShot, undefined, 'raising a shield does not fire');
        else
          assert.deepEqual(
            m.view.lastShot,
            {
              tick: a.tick,
              seq: 0,
              weapon: id,
              alt: alternate && id !== 14,
              charge: (id === 0 && alternate) || (id === 5 && !alternate) ? 12 : 0,
              interval: h.fire,
            },
            label,
          );
        if (spec.ammo) assert.equal(h.ammo[0], h.capacity[0] - (id === 3 && alternate ? 2 : 1), label);
        if (id === 4 && alternate) assert.equal(a.shells.filter((s) => s.target === e).length, 3, label);
        if (id === 5 && alternate) assert.ok(a.delayed.length && e.view.hp === e.view.maxHp, label);
        if (id === 13 && alternate) {
          assert.ok(h.block && e.stunned > 0 && e.view.tell === 0, label);
          const hp = h.hp;
          hurt(a, m, 48, e.view);
          assert.equal(h.hp, hp, 'a timed block negates a frontal blow');
          hurt(a, m, 15, point(0, -10));
          assert.ok(h.hp < hp, 'attacks from behind still hit');
        }
        advance(a, 40);
        assert.ok(e.view.hp < e.view.maxHp, label);
        assert.ok(m.earn.weapons[id] > 0 && m.data.report.damage > 0, label);
        if (alternate) {
          if (id === 2) assert.ok(secondary.view.hp < secondary.view.maxHp, label);
          if (id === 9 || id === 12) assert.ok(e.stunned > 0, label);
          if (id === 10) assert.ok(m.view.z > -4, label);
          if (id === 11) assert.ok(h.hp > h.maxHp - 50, label);
        }
      });
    }
});

void test('shot receipts use actual aim intersections, preserve credit and separate impacts from trails', () => {
  const hero = basicHero();
  hero.weapons[0] = { id: 2, stats: { crit: 999, speed: 50 } };
  scenario(hero, (a, m) => {
    const victim = target(a);
    victim.view.hp = 5;
    m.view.pitch = 0.06;
    a.world.tick = 88;
    pull(a, m, { fire: true, seq: 122 });
    const receipt = m.view.lastShot;
    assert.deepEqual(receipt, {
      tick: 88,
      seq: 122,
      weapon: 2,
      alt: false,
      charge: 0,
      interval: Math.round(weapons[2].interval / 1.5),
    });
    const spark = a.world.effects.find((x) => x.kind === 'spark')!;
    const death = a.world.effects.find((x) => x.kind === 'death')!;
    const trail = a.world.effects.find((x) => x.kind === 'shot')!;
    assert.ok(spark && death && trail);
    assert.equal(trail.weapon, 2);
    assert.equal(impactOf(trail), undefined);
    assert.equal(spark.owner, m.view.id);
    assert.equal(spark.amount, 5);
    assert.equal(spark.victim, victim.view.id);
    assert.equal(spark.crit, true);
    assert.equal(death.crit, true);
    assert.equal(spark.impact, death.impact);
    assert.equal(death.victim, spark.victim);
    assert.deepEqual(at(spark), trail.to);
    assert.ok(spark.z < victim.view.z && spark.y > 1.35);
    const impact = impactOf(spark)!;
    assert.equal(impact.source, 'weapon');
    assert.equal(impact.weapon, 2);
    assert.equal(impact.surface, 'flesh');
    assert.ok(impact.weak && impact.lethal && !impact.guard);
    assert.equal(impact.yaw, 0);
    assert.ok(Math.abs(impact.pitch - m.view.pitch) < 0.013);
    pull(a, m, { fire: true, seq: 123 });
    assert.equal(m.view.lastShot, receipt, 'cooldown has no shot confirmation');
    reconnect(m, false);
    assert.equal(m.view.lastShot, undefined);
  });
});

void test('weapon timing respects the magazine, recharge bonuses and affinity', () => {
  const damage: number[] = [];
  for (const classId of [1, 2]) {
    const hero = basicHero(classId);
    hero.weapons[0] = { id: 0, stats: { crit: -100, reload: 50, magazine: 50 } };
    scenario(hero, (a, m) => {
      const h = active(m);
      const e = target(a);
      assert.equal(h.capacity[0], weapons[0].ammo * 1.5);
      h.ammo[0] = 1;
      pull(a, m);
      damage.push(e.view.maxHp - e.view.hp);
      assert.equal(h.ammo[0], 0);
      const remaining = e.view.hp;
      pull(a, m);
      assert.equal(e.view.hp, remaining);
      advance(a, h.fire);
      pull(a, m);
      assert.equal(h.reload, Math.ceil(weapons[0].reload / 1.5));
      advance(a, h.reload);
      assert.equal(h.ammo[0], h.capacity[0]);
    });
  }
  assert.equal(damage[1], Math.round(damage[0] * 1.25));
});

void test('a capped effect list retains one real hit per shotgun discharge and every confirmed kill', () => {
  const hero = basicHero();
  hero.weapons[0] = { id: 1 };
  scenario(hero, (a, m) => {
    const enemy = target(a, point(0, -6.8));
    for (let i = 0; i < 220; i++) a.fx('warn', point(0, -2), 0.5, 50, { hostile: true });
    m.view.yaw = Math.PI;
    pull(a, m);
    assert.ok(!a.world.effects.some((f) => f.victim === enemy.view.id), 'misses give no hit confirmation');
    active(m).fire = 0;
    m.view.yaw = 0;
    pull(a, m);
    const hits = a.world.effects.filter((f) => f.victim === enemy.view.id);
    assert.equal(hits.length, 1);
    assert.equal(impactOf(hits[0])?.weapon, 1);
    assert.ok(enemy.view.maxHp - enemy.view.hp > hits[0].amount!, 'the others still deal damage');
    enemy.view.hp = 1;
    active(m).fire = 0;
    pull(a, m);
    const death = a.world.effects.find((x) => x.kind === 'death')!;
    assert.ok(death && impactOf(death)?.lethal);
    assert.equal(death.victim, enemy.view.id);
  });
});

void test('launcher and staff rounds honor pierce once per target, obey reach and stop at solid cover', () => {
  for (const id of [4, 7, 14]) {
    const hero = basicHero(2);
    hero.weapons[0] = { id, stats: { crit: -100, pierce: 1 } };
    scenario(hero, (a, m) => {
      m.view.pitch = id === 14 ? -0.23 : 0;
      const first = target(a, point(0, -6)),
        next = target(a, point(0, 1.3));
      pull(a, m);
      advance(a, 4);
      assert.deepEqual(a.shells[0].pierced, [first.view.id], weapons[id].name);
      const hp = first.view.hp;
      assert.ok(hp < first.view.maxHp);
      advance(a, 23);
      assert.equal(first.view.hp, hp, 'A multi-step collision must only hit once');
      assert.ok(next.view.hp < next.view.maxHp, weapons[id].name);
      assert.equal(a.shells.length, 0);
    });
  }
  for (const reach of [-80, 0]) {
    const hero = basicHero(1);
    hero.weapons[0] = { id: 7, stats: { crit: -100, range: reach, pierce: 3 } };
    scenario(hero, (a, m) => {
      m.view.pitch = 0;
      const outOfReach = target(a, point(0, 6)),
        behindWall = target(a, point(0, 18));
      pull(a, m);
      advance(a, 70);
      assert.equal(outOfReach.view.hp < outOfReach.view.maxHp, reach === 0);
      assert.equal(behindWall.view.hp, behindWall.view.maxHp);
      assert.equal(a.shells.length, 0);
    });
  }
});

void test('follow through pushes on a direct hit while elemental ticks do not replay the impulse', () => {
  const hero = basicHero(1);
  hero.weapons[0] = { id: 8, element: 1, stats: { knockback: 20 } };
  scenario(hero, (a, m) => {
    const e = target(a);
    pull(a, m);
    const z = e.view.z,
      hp = e.view.hp;
    assert.ok(z > -2.9);
    a.world.tick = 20;
    ageEnemy(a, e);
    assert.ok(e.view.hp < hp);
    assert.equal(e.view.z, z);
  });
});

void test('duration scales once and overlapping roots, slows, stuns and taunts credit only their extensions', () => {
  const hero = basicHero(4);
  hero.abilities[2].stats = { duration: 50 };
  scenario(hero, (a, m) => {
    const e = target(a);
    assert.equal(cast(a, m, 2), null);
    assert.equal(e.marked, 240);
    assert.equal(e.slow, 240);
    assert.equal(m.data.report.control, 240);
    const ally = addPlayer(a, 'ally', 'Ally', [basicHero(0)]);
    Object.assign(ally.view, point(1, -6));
    assert.equal(cast(a, ally, 1), null);
    assert.equal(ally.data.report.control, 0);
    const attack = originAttack(ally, 'spell', { id: 13 }, 0, ally.view);
    attack.stun = 90;
    attack.root = 300;
    hit(a, attack, e, 1);
    assert.equal(ally.data.report.control, 60);
    assert.equal(m.data.report.control, 240);
  });
  for (const id of [24, 27]) {
    const hero = basicHero(id - 24);
    hero.ultimate.stats = { duration: 25 };
    scenario(hero, (a, m) => {
      const e = target(a);
      active(m).charge = 100;
      assert.equal(cast(a, m, 4), null);
      assert.equal(id === 24 ? e.corrosion : e.marked, 200);
    });
  }
});

void test('all active and ultimate abilities make a distinct world change and honor recharge and costs', () => {
  for (const [id, ability] of abilities.entries()) {
    const ultimate = id >= 24;
    const hero = basicHero(ultimate ? id - 24 : Math.floor(id / 4));
    const slot = ultimate ? 4 : id % 4;
    scenario(hero, (a, m) => {
      const h = active(m);
      const friend = addPlayer(a, 'friend', 'Friend', [basicHero()]);
      Object.assign(friend.view, point(-1, -7));
      active(friend).hp -= 80;
      if (id === 28) friend.view.state = 'down';
      const t = place(a, m);
      t.view.hp -= 70;
      t.view.disabled = 16;
      const e = target(a);
      const side = target(a, point(2, -2.5));
      const hp = (h.hp -= 100);
      if (id === 19) e.view.hp = 3400;
      h.resource = h.charge = 0;
      assert.ok(cast(a, m, slot), ability.name + ' refused without fuel');
      assert.equal(h.cooldowns[slot], 0);
      h.resource = h.charge = 100;
      assert.equal(cast(a, m, slot), null, ability.name);
      assert.ok(h.cooldowns[slot] > 0, ability.name);
      assert.equal(cast(a, m, slot), 'Recharging.', ability.name);
      if (ultimate) assert.ok(h.charge < 100, ability.name);
      if (id === 25) assert.ok(e.view.frozen && a.delayed.length === 1);
      if (id === 26 || id === 11) assert.equal(a.delayed.length, id === 26 ? 12 : 5);
      if (id === 29) assert.equal(a.delayed.length, 4);
      if (id === 15) assert.ok(m.view.vy > 0 && m.view.z < -8);
      if (id === 0 || id === 17) assert.ok(m.view.dodgeTicks > 0 && m.view.z > -4);
      advance(a, 65);
      if (![2, 9, 23].includes(id)) assert.ok(m.data.report.damage > 0, ability.name + ' damaged no foe');
      switch (id) {
        case 0:
        case 3:
          assert.ok(e.stunned > 0, ability.name);
          break;
        case 1:
          assert.ok(m.guard && e.lure === m);
          break;
        case 2:
          assert.ok(friend.power && active(friend).hp > active(friend).maxHp - 80);
          break;
        case 4:
          assert.ok(e.view.frozen);
          break;
        case 5:
        case 22:
          assert.ok(side.view.hp < side.view.maxHp);
          break;
        case 6:
        case 8:
        case 21:
          assert.ok(e.burn);
          break;
        case 7:
          assert.ok(side.view.x < 1 && side.rooted > 0);
          break;
        case 9:
          assert.ok(t.view.hp === t.view.maxHp && !t.view.disabled);
          break;
        case 10:
          assert.ok(t.boost && friend.boost);
          break;
        case 12:
          assert.ok(m.data.report.damage > ability.power);
          break;
        case 13:
          assert.ok(e.rooted > 0);
          break;
        case 14:
          assert.ok(e.marked > 0 && e.reveal > 0);
          break;
        case 16:
        case 17:
          assert.ok(h.hp > hp + 5);
          break;
        case 18:
          assert.ok(e.marked && e.slow);
          break;
        case 19:
          assert.equal(e.view.hp, 0);
          break;
        case 20:
          assert.ok(e.poison);
          break;
        case 23:
          assert.ok(friend.guard && active(friend).hp > active(friend).maxHp - 80);
          break;
        case 24:
          assert.ok(friend.guard && e.lure === m && e.corrosion);
          break;
        case 27:
          assert.ok(e.marked && side.marked);
          break;
        case 28:
          assert.equal(friend.view.state, 'alive');
          assert.equal(m.data.report.revives, 1);
          break;
        case 29:
          assert.ok(e.burn && e.poison);
          break;
      }
    });
  }
});

void test('all companion commands use the intended targets and respect cooldowns', () => {
  for (const [id, spec] of pets.entries()) {
    const hero = basicHero();
    hero.pet = { id, stage: 2, rare: true, accessory: 2 };
    scenario(hero, (a, m) => {
      const h = active(m);
      h.resource = 10;
      h.hp -= 80;
      m.earned = true;
      const t = place(a, m);
      t.view.hp -= 150;
      const e = target(a);
      const other = target(a, point(2, -2));
      if (id === 4) m.view.state = 'down';
      if (id === 10) e.view.hidden = true;
      if (id === 12) {
        const effect = a.fx('gas', e.view, 4, 125, { element: 4 });
        a.zones.push({ kind: 'gas', effect, hp: 1, due: 100, lane: 0 });
      }
      const mana = m.view.mana;
      assert.equal(cast(a, m, 5), null, spec.name);
      assert.ok(h.cooldowns[5] > 0, spec.name);
      assert.equal(cast(a, m, 5), 'Recharging.', spec.name);
      switch (id) {
        case 0:
          assert.ok(e.burn && e.view.hp < e.view.maxHp);
          break;
        case 1:
          assert.ok(e.marked && other.marked);
          break;
        case 2:
          assert.ok(m.view.mana > mana && h.resource > 10);
          break;
        case 3:
          assert.ok(e.lure === m && m.guard);
          break;
        case 4:
          assert.equal(m.view.state, 'alive');
          assert.equal(h.hp, h.maxHp);
          break;
        case 5: {
          const view = {
            id: a.uid(),
            kind: 'shell' as const,
            ...at(m.view, 1),
            vx: 1,
            vy: 0,
            vz: 3,
            element: 0,
            hostile: true,
          };
          a.addShot({ view, damage: 100, radius: 3, age: 0, duration: 20, bounces: 0, remote: false });
          const hp = h.hp;
          advance(a, 1);
          assert.equal(a.shells.length, 0);
          assert.equal(h.hp, hp);
          assert.equal(m.data.report.support, 100);
          assert.ok(h.charge > 0, 'Absorbing a hostile shot grants support charge.');
          break;
        }
        case 6:
          assert.ok(e.view.hp < e.view.maxHp && other.view.hp < other.view.maxHp);
          break;
        case 7:
          assert.ok(m.earn.essence && m.view.mana > mana);
          break;
        case 8:
          assert.equal(h.hp, h.maxHp);
          break;
        case 9:
          assert.equal(t.view.hp, t.view.maxHp);
          break;
        case 10:
          assert.ok(!e.view.hidden && e.reveal);
          break;
        case 11:
          assert.ok(e.wet && other.wet);
          break;
        case 12:
          assert.equal(a.zones[0].effect.end, a.tick);
          break;
        case 13:
          assert.ok(e.view.frozen && e.stunned);
          break;
        case 14:
          assert.ok(other.view.x < 1);
          break;
      }
    });
  }
});

void test('all 192 defense upgrade paths pay for five tiers and resolve a full attack, repair or taunt', () => {
  let checked = 0;
  for (const [id, spec] of defenses.entries())
    for (const branch of [0, 1])
      for (const evolution of [0, 1, 2, 3]) {
        const hero = basicHero();
        hero.defenses[0] = { id };
        const label = spec.name + ' ' + branch + ' / ' + evolution;
        scenario(
          hero,
          (a, m) => {
            const ceiling = id === 14;
            const site = ceiling ? point(-3, 20, 4.3) : point(0, -6);
            const du = a.world.du;
            const t = place(a, m, 0, site, ceiling ? 'ceiling' : 'ground');
            assert.equal(a.world.du, du - spec.du, label);
            const v = t.view;
            const e = target(a, point(site.x, site.z + (id === 10 ? 5 : 1.75)));
            const other = target(a, point(site.x + 0.1, site.z + (id === 10 ? 6 : 1.95)));
            let hp = v.maxHp,
              range = v.range,
              spent = v.spent;
            for (let tier = 1; tier < 5; tier++) {
              assert.equal(
                build(a, m, {
                  type: 'upgrade',
                  requestId: 'level-' + tier,
                  id: v.id,
                  tier,
                  branch: tier === 2 ? branch : tier === 4 ? evolution : undefined,
                }),
                null,
                label,
              );
              assert.equal(v.tier, tier + 1, label);
              assert.equal(a.world.du, du - spec.du, label);
              assert.ok(v.maxHp > hp && v.hp === v.maxHp && v.spent > spent, label);
              if (tier === 3) assert.ok(v.range > range, label);
              hp = v.maxHp;
              range = v.range;
              spent = v.spent;
            }
            assert.equal(v.branch, branch);
            assert.equal(v.evolution, evolution);
            assert.equal(m.data.report.deployments?.[0].spent, v.spent, label);
            if (evolution === 2) assert.equal(v.element, 3);
            const h = active(m);
            h.hp -= 75;
            v.hp -= 100;
            a.world.tick = 10;
            runDefenses(a);
            assert.equal(v.activated, a.tick, label + ' server activation');
            assert.ok(
              a.world.effects.some((f) => f.tower === v.id && f.owner === v.owner && f.start === a.tick),
              label + ' source',
            );
            if (id === 3) pull(a, m);
            advance(a, id === 10 ? 36 : 28);
            const report = m.data.report.deployments?.[0];
            assert.ok(report && report.kind === id && report.placed === 1);
            if (id === 3) {
              assert.ok(m.data.report.support > 0 && h.charge > 0, label);
              assert.equal(report.assists, m.data.report.support, label);
            } else if (id === 11) assert.ok(report.healing > 0 && report.repairs > 0, label);
            else if (id === 15) {
              assert.ok(e.lure === t && other.lure === t && m.data.report.control > 0, label);
              assert.equal(report.control, m.data.report.control, label);
            } else {
              assert.ok(report.damage > 0 && v.damage === m.data.report.defenseDamage, label);
              if ([4, 7, 22].includes(id)) assert.ok(e.slow || other.slow, label);
              if (id === 13) assert.ok(e.rooted && other.rooted, label);
              if (id === 16) assert.ok(report.repairs > 0, label);
              if (id === 17) assert.ok(report.healing > 0, label);
              if (evolution === 3) assert.ok(e.corrosion || other.corrosion, label);
            }
            assert.ok(m.earn.defenses[id] > 0, label + ' should earn proficiency');
            checked++;
          },
          { map: 10, mode: 7 },
        );
      }
  assert.equal(checked, 192);
});

void test('a lethal fractional hit destroys a decoy, refunds DU and detonates just once', () => {
  const hero = basicHero(3);
  scenario(hero, (a, m) => {
    const du = a.world.du;
    const t = place(a, m, 3);
    const e = target(a);
    hurtTower(a, t, t.view.hp - 0.2, e);
    assert.equal(t.view.hp, 0);
    assert.equal(a.world.du, du);
    assert.ok(e.view.hp < e.view.maxHp);
    const damaged = e.view.hp;
    hurtTower(a, t, 20, e);
    assert.equal(e.view.hp, damaged);
    assert.equal(a.world.du, du);
    assert.ok(m.earn.defenses[15] > 0);
  });
});

void test('rally bonuses do not stack and interrupted standards earn no free support', () => {
  scenario(basicHero(0), (a, m) => {
    const marksman = basicHero();
    marksman.stats = { crit: -100 };
    const ally = addPlayer(a, 'ally', 'Ally', [marksman]);
    Object.assign(ally.view, point(0, -8));
    ally.invuln = 0;
    const e = target(a);
    function shot() {
      const hp = e.view.hp;
      pull(a, ally);
      advance(a, 5);
      return hp - e.view.hp;
    }
    const normal = shot();
    const t = place(a, m, 3);
    const boosted = shot();
    assert.ok(boosted > normal);
    const u = place(a, m, 3, point(-1, -5));
    assert.equal(shot(), boosted);
    const support = m.data.report.support;
    hurt(a, ally, 30, e.view);
    assert.ok(m.data.report.support > support);
    assert.ok(active(m).charge > 0 && m.earn.defenses[3] > 0);
    t.view.disabled = u.view.disabled = 55;
    const previous = m.data.report.support;
    assert.equal(shot(), normal);
    assert.equal(m.data.report.support, previous);
  });
});

void test('ally buffs credit damage and protection after caps, with no free credit for casting or overkill', () => {
  const support = basicHero(0);
  support.abilities[3] = { id: 23 };
  scenario(support, (a, m) => {
    const marksman = basicHero();
    marksman.stats = { crit: -100 };
    const ally = addPlayer(a, 'ally', 'Ally', [marksman]);
    Object.assign(ally.view, point(0, -8));
    ally.invuln = 0;
    ally.view.pitch = -0.085;
    const e = target(a);
    assert.equal(cast(a, m, 2), null);
    assert.equal(cast(a, m, 3), null);
    assert.ok(ally.power > 0 && ally.guard > 0);
    assert.equal(m.data.report.support, 0);
    const charge = active(m).charge;
    pull(a, ally);
    assert.equal(m.data.report.support, e.view.maxHp - e.view.hp - Math.round(21 * 1.25));
    assert.ok(active(m).charge > charge);
    const amount = m.data.report.support;
    advance(a, 4);
    e.view.hp = 1;
    pull(a, ally);
    assert.equal(m.data.report.support, amount);
    hurt(a, ally, 100, e.view);
    assert.equal(m.data.report.support, amount + 60);
    assert.equal(active(ally).hp, active(ally).maxHp - 40);
    advance(a, 165);
    assert.ok(!ally.guard && !ally.power);
    hurt(a, ally, 20, e.view);
    assert.equal(m.data.report.support, amount + 60);
  });
});

void test('Overclock only earns support when the next weapon or tower attack lands ahead of schedule', () => {
  scenario(basicHero(), (a, m) => {
    const marksman = basicHero();
    marksman.stats = { crit: -100 };
    const ally = addPlayer(a, 'ally', 'Ally', [marksman]);
    Object.assign(ally.view, point(0, -8));
    const t = place(a, ally, 0, point(1, -6));
    assert.equal(cast(a, m, 2), null);
    target(a);
    pull(a, ally);
    assert.equal(active(ally).fire, 3);
    assert.equal(m.data.report.support, 0);
    advance(a, 3);
    pull(a, ally);
    const first = m.data.report.support;
    assert.ok(first > 0);
    advance(a, 5);
    pull(a, ally);
    assert.equal(m.data.report.support, first);
    runDefenses(a);
    advance(a, 3);
    assert.ok(t.view.damage > 0);
    assert.equal(m.data.report.support, first);
    advance(a, t.due - a.tick);
    runDefenses(a);
    advance(a, 3);
    assert.ok(m.data.report.support > first);
  });
});

void test('all six cross-player elemental reactions work in either order and yield the listed effect', () => {
  for (const [id, rule] of reactions.entries())
    for (const reverse of [false, true])
      scenario(basicHero(), (a, m) => {
        const other = addPlayer(a, 'second', 'Conductor', [basicHero(5)]);
        const [one, two] = reverse ? [...rule.elements].reverse() : rule.elements;
        const e = target(a),
          near = target(a, point(2, -3));
        const attack = (m: Member, element: number) =>
          originAttack(m, 'weapon', { id: 0, stats: { crit: -100 } }, element, m.view);
        if (id === 3) e.view.shield = true;
        hit(a, attack(m, one), e, 50);
        hit(a, attack(other, two), e, 50);
        assert.ok(
          a.world.effects.some((f) => f.text === rule.name && f.owner === other.view.id),
          rule.name,
        );
        assert.equal(e.element, 0);
        assert.ok(active(other).resource > 70);
        switch (id) {
          case 0:
            assert.equal(a.zones[0].kind, 'gas');
            hit(a, attack(m, 1), e, 20);
            assert.equal(a.zones[0].effect.end, a.tick);
            assert.ok(near.view.hp < near.view.maxHp);
            break;
          case 1:
            assert.ok(e.corrosion > 0);
            break;
          case 2:
          case 4:
            assert.ok(near.view.hp < near.view.maxHp);
            break;
          case 3:
            assert.ok(e.magnetic && !e.view.shield);
            break;
          case 5:
            assert.ok(hit(a, attack(m, 0), e, 50) > 50);
            break;
        }
      });
});

void test('wet chains, heavy shatters, damage-over-time ownership and proc limits remain independent', () => {
  scenario(basicHero(), (a, m) => {
    const second = addPlayer(a, 'second', 'Blade', [basicHero(4)]);
    const tertiary = addPlayer(a, 'third', 'Fire', [basicHero(5)]);
    const attack = (m: Member, element: number) =>
      originAttack(m, 'weapon', { id: element + 1, stats: { crit: -100 } }, element, m.view);
    const e = target(a),
      near = target(a, point(2, -3));
    e.wet = 100;
    hit(a, attack(m, 3), e, 60);
    assert.ok(near.view.hp < near.view.maxHp);
    assert.equal(e.wet, 0);
    const frozen = target(a, point(0, -2));
    hit(a, { ...attack(second, 2), freeze: 60 }, frozen, 32);
    assert.ok(frozen.view.frozen);
    assert.ok(hit(a, { ...attack(second, 0), heavy: true }, frozen, 100) > 140);
    assert.ok(!frozen.view.frozen);
    const victim = target(a, point(-3, -7));
    hit(a, attack(tertiary, 1), victim, 25);
    hit(a, attack(m, 4), victim, 22);
    hit(a, attack(second, 0), victim, 38);
    const before = [m, second, tertiary].map((p) => p.data.report.damage);
    a.world.tick = 20;
    ageEnemy(a, victim);
    assert.deepEqual(
      [m, second, tertiary].map((p, i) => p.data.report.damage - before[i]),
      [6, 0, 8],
    );
    for (let i = 0; i < 32; i++) target(a, point(i * 0.1, -3));
    const proc = originAttack(
      m,
      'weapon',
      {
        id: 1,
        stats: { ricochet: 5, split: 4, echoes: 3, chainOnCrit: 1, summonOnCrit: 1, critBlast: 2, crit: 100 },
      },
      3,
      m.view,
    );
    const du = a.world.du;
    area(a, proc, e.view, 8, 90);
    assert.equal(proc.budget.left, 0);
    assert.equal(a.structures.filter((t) => t.view.temporary).length, 1);
    assert.equal(a.world.du, du);
    const damage = m.data.report.damage;
    area(a, proc, e.view, 8, 90);
    assert.equal(m.data.report.damage, damage);
    a.world.tick += 121;
    runDefenses(a);
    a.sweep();
    assert.equal(a.structures.length, 0);
    assert.equal(a.world.du, du);
  });
});

void test('larger parties change the kill threshold alone and a teammate’s cache and join order never shift rolls', () => {
  function rolls(ids: string[], cache = false) {
    const a = new Arena(config());
    try {
      const members = ids.map((id) => addPlayer(a, id, id, [basicHero()]));
      const killer = members[0];
      a.playersAtStart = members.length;
      if (cache) foundSecret(a, killer, 0);
      for (const m of members) closeWave(a, m);
      a.world.wave++;
      const attack = originAttack(killer, 'weapon', { id: 0 }, 0, killer.view);
      const drops = members.map(() => new Map<number, number>());
      for (let i = 0; i <= 64; i++) {
        const foe = i === 64 ? spawn(a, -1, 0, 0) : spawn(a, 0, 0, -1, i % 2 === 0);
        creditKill(a, foe, attack);
        for (const [index, m] of members.entries()) {
          const drop = m.data.drops.pop();
          if (drop) drops[index].set(i, drop.loot.seed);
        }
      }
      return drops;
    } finally {
      a.dispose();
    }
  }
  const [first, second] = rolls(['first', 'second']);
  assert.ok(first.has(64) && second.has(64));
  assert.notEqual(first.get(64), second.get(64));
  assert.notDeepEqual([...first.keys()], [...second.keys()]);
  assert.deepEqual(rolls(['first', 'second'], true)[1], second);
  assert.deepEqual(rolls(['second', 'first']), [second, first]);
  const larger = rolls(['first', 'second', 'third', 'fourth']);
  for (const [n, pair] of [first, second].entries()) {
    assert.equal(larger[n].get(64), pair.get(64));
    for (const [serial, seed] of larger[n]) assert.equal(seed, pair.get(serial));
  }
  assert.ok(larger[0].size + larger[1].size < first.size + second.size);
});

void test('private drops land on a playable floor after elevated and airborne kills', () => {
  scenario(basicHero(), (a, m) => {
    const lane = a.scene.lanes.findIndex((path) => path[0].y > 0);
    const attack = originAttack(m, 'weapon', { id: 0 }, 0, m.view);
    for (const p of [a.scene.lanes[lane][0], point(0, 1.35, 3.8), point(7, 1.35, 3.8)]) {
      const boss = spawn(a, -1, lane, 0, false, p);
      creditKill(a, boss, attack);
      const d = m.data.drops.at(-1)!;
      assert.equal(d.y, groundAt(a.scene, d.x, d.z));
      const water = waterAt(a.scene, d.x, d.z);
      assert.ok(!water || d.y > water.y);
      if (p === a.scene.lanes[lane][0]) assert.equal(d.y, p.y);
      Object.assign(m.view, at(d));
      assert.equal(claim(a, m, d.loot.id), null);
    }
  });
});

void test('a secret claim survives risk waves exactly once and survival rejects all casts', () => {
  const hero = basicHero();
  hero.pet = { id: 1, stage: 0, accessory: 0, rare: false };
  scenario(
    hero,
    (a, m) => {
      assert.equal(foundSecret(a, m, 0), true);
      assert.equal(foundSecret(a, m, 0), false);
      for (let i = 1; i < 5; i++) {
        a.world.wave = i;
        closeWave(a, m);
        assert.equal(m.data.risk.filter((l) => l.source === 'cache').length, 1);
        assert.equal(m.data.risk.filter((l) => l.source === 'wave').length, 4 * i);
      }
      a.world.wave = 5;
      closeWave(a, m);
      assert.equal(m.data.risk.length, 0);
      assert.equal(a.rewards.length, 1);
      assert.equal(a.rewards[0].loot.filter((l) => l.source === 'cache').length, 1);
      assert.equal(a.rewards[0].loot.filter((l) => l.source === 'wave').length, 20);
      assert.equal(m.view.mana, 0);
      assert.equal(a.world.du, 0);
      const e = target(a);
      const proc = originAttack(m, 'weapon', { id: 1, stats: { crit: 100, summonOnCrit: 1 } }, 3, m.view);
      for (let i = 0; i < 5; i++) hit(a, proc, e, 25);
      assert.ok(m.data.report.crits > 0);
      assert.equal(a.structures.length, 0, 'no rune or item can summon a defense in Survival');
      for (let slot = 0; slot <= 5; slot++) assert.match(cast(a, m, slot)!, /weapons only/);
    },
    { mode: 1 },
  );
});

void test('finding a hidden room cannot bank practice proficiency and unopened caches stay sealed on a loss', () => {
  scenario(
    basicHero(),
    (a, m) => {
      const e = target(a);
      hit(a, originAttack(m, 'weapon', { id: 0 }, 0, m.view), e, 144);
      assert.ok(m.earn.weapons[0] > 0);
      assert.ok(foundSecret(a, m, 1));
      assert.ok(foundSecret(a, m, 2));
      assert.deepEqual(
        a.rewards.map((r) => r.secrets),
        [[1], [2]],
      );
      for (const r of a.rewards) {
        assert.deepEqual(r.weapons, {});
        assert.deepEqual(r.defenses, {});
        assert.equal(r.xp, 0);
        assert.equal(r.essence, 0);
      }
    },
    { map: 10, mode: 7 },
  );
  scenario(basicHero(), (a, m) => {
    assert.ok(foundSecret(a, m, 0));
    settle(a, m, 'defeat');
    assert.deepEqual(a.rewards[0].secrets, []);
    assert.equal(a.rewards[0].essence, 0);
  });
});

void test('The active deck preview follows reach and guidance runes and the moved tower retains both upgrades', () => {
  const hero = basicHero(1);
  hero.stats = { towerRange: 9, homing: 1 };
  hero.defenses[0] = { id: 6, stats: { towerRange: 16, homing: 8 }, element: 2 };
  scenario(
    hero,
    (a, m) => {
      const preview = m.data.placement![0];
      const t = place(a, m, 0, point(0, -6)).view;
      assert.equal(t.range, defenses[6].range * 1.25);
      assert.equal(t.arc, (defenses[6].arc * Math.PI) / 180 + 1.2);
      assert.equal(t.element, 2);
      assert.deepEqual(preview, { kind: t.kind, range: t.range, arc: t.arc, element: t.element });
      for (let tier = 1; tier < 5; tier++)
        assert.equal(
          build(a, m, {
            type: 'upgrade',
            requestId: 'tier' + tier,
            id: t.id,
            tier,
            branch: tier === 2 ? 1 : tier === 4 ? 2 : undefined,
          }),
          null,
        );
      const pos = point(2, -6);
      t.activated = 9;
      assert.equal(
        build(a, m, { type: 'move', requestId: 'move', id: t.id, ...pos, surface: 'ground', yaw: 1.6 }),
        null,
      );
      assert.equal(t.range, preview.range * 1.22);
      assert.equal(t.arc, preview.arc);
      assert.equal(t.tier, 5);
      assert.equal(t.branch, 1);
      assert.equal(t.evolution, 2);
      assert.equal(t.element, 3);
      assert.equal(t.activated, undefined);
      assert.equal(t.aim, 1.6);
    },
    { map: 10, mode: 7 },
  );
});

void test('Mortars hold fire inside the blind zone and shells converge on the marked floor', () => {
  const hero = basicHero();
  scenario(hero, (a, m) => {
    const { view: t } = place(a, m, 2, point(0, -6));
    const foe = target(a, point(0, t.z + mortarDeadZone - 0.01, 1));
    a.world.tick = 10;
    runDefenses(a);
    assert.equal(t.activated, undefined);
    foe.view.z += 0.02;
    a.world.tick = 15;
    runDefenses(a);
    assert.equal(t.activated, 15);
    const shot = a.world.effects.find((f) => f.tower === t.id && f.kind === 'shot')!;
    const mark = a.world.effects.find((f) => f.kind === 'mark')!;
    assert.ok(shot && mark);
    assert.deepEqual(shot.to, at(mark));
    assert.equal(shot.end, mark.end);
  });
});

void test('Delayed ultimate visuals follow actual strikes, including hybrid builds', () => {
  for (const id of [25, 26, 29]) {
    const hero = basicHero(0);
    hero.ultimate.id = id;
    scenario(hero, (a, m) => {
      active(m).charge = 100;
      target(a);
      for (let i = 0; i < 220; i++) a.fx('warn', point(0, -2), 0.5, 65, { hostile: true });
      assert.equal(cast(a, m, 4), null);
      const strikes = [];
      for (let tick = 0; tick <= 60; tick++) {
        for (const f of a.world.effects) {
          if (f.ultimate !== id || f.start !== a.tick || f.kind !== 'explosion') continue;
          strikes.push(tick);
          if (id === 29) assert.equal(f.element, [4, 1, 2, 3][strikes.length - 1]);
          else
            assert.ok(
              a.world.effects.some(
                (b) =>
                  b.ultimate === id &&
                  b.kind === 'beam' &&
                  b.start === f.start &&
                  b.to?.x === f.x &&
                  b.to.z === f.z,
              ),
            );
        }
        advance(a, 1);
      }
      assert.deepEqual(
        strikes,
        id === 25 ? [22] : id === 26 ? Array.from({ length: 12 }, (_, i) => 10 + i * 4) : [1, 7, 13, 19],
      );
    });
  }
});
void test('Wild hunt still hits the entire pack when only a small volley can be sent', () => {
  scenario(basicHero(3), (a, m) => {
    active(m).charge = 100;
    const pack = Array.from({ length: 20 }, () => target(a));
    for (let i = 0; i < 220; i++) a.fx('warn', point(0, -2), 0.5, 65, { hostile: true });
    assert.equal(cast(a, m, 4), null);
    const shots = a.world.effects.filter((f) => f.ultimate === 27 && f.kind === 'shot');
    assert.equal(shots.length, 8);
    assert.ok(pack.every((e) => e.view.hp < e.view.maxHp && e.marked > 0));
  });
});

void test('A wave-ending ultimate keeps its release and clears unspent targeting marks', () => {
  scenario(basicHero(1), (a, m) => {
    active(m).charge = 100;
    target(a).view.hp = 1;
    assert.equal(cast(a, m, 4), null);
    a.sweep();
    assert.equal(a.foes.length, 0);
    resolveWave(a);
    assert.equal(a.world.phase, 'prep');
    assert.deepEqual(
      a.world.effects.filter((f) => f.ultimate === 25).map((f) => f.kind),
      ['summon'],
    );
    assert.equal(a.delayed.length, 0);
  });
});
