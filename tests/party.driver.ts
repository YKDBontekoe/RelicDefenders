import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Bot } from './network';
import { LootRoute, nextDrop } from './loot.driver';
import { defenses } from '../packages/content';
import { approachHeight, layout } from '../packages/content/layout';
import { geometryOf } from '../packages/sim/arena';
import { dist2, clamp } from '../packages/sim/move';
import { improveCost } from '../packages/sim/build';
const offsets = [
  [3, 3],
  [-3, 3],
  [3, 0],
  [-3, 0],
  [0, 4.2],
  [5, 5],
  [-5, 5],
  [0, -3],
  [3, -3],
  [-3, -3],
  [6, 0],
  [-6, 0],
];

/** Walk each socket to its own boss roll after the clear. No ready votes until all claims commit. */
export async function collectBoss(party: Bot[]) {
  const route = new LootRoute(party[0].s!);
  const targets = new Map<Bot, string>();
  const sent = new Map<Bot, number>();
  for (let n = 0; n < 750; n++) {
    for (const p of party) {
      if (p.s?.phase !== 'postmatch' || !p.own || !p.me) continue;
      const drop = targets.has(p)
        ? p.own.drops.find((d) => d.loot.id === targets.get(p))
        : nextDrop(p.me, p.own);
      if (!drop) continue;
      if (!targets.has(p)) targets.set(p, drop.loot.id);
      if (p.own.pickupIds?.includes(drop.loot.id)) {
        p.input({});
        if (p.s.tick - (sent.get(p) ?? -Infinity) > 15) {
          p.action({ type: 'claim', id: drop.loot.id });
          sent.set(p, p.s.tick);
        }
      } else p.input(route.approach(p.me, drop, p.s.tick));
    }
    if (
      party.every(
        (p) =>
          sent.has(p) &&
          p.own?.banked.some((d) => d.id === targets.get(p)) &&
          p.receipts.some((r) => r.result === 'pickup'),
      )
    )
      return;
    await delay(80);
  }
  assert.fail('Timed out collecting private boss drops after victory.');
}

/** The owner can change equipment after victory and before returning to camp. */
export async function equipAfterVictory(p: Bot) {
  const hero = p.profile.heroes[0];
  const initial = hero.gear[0];
  assert.ok(initial);
  for (const item of [null, initial]) {
    const updated = await p.api('act', {
      request: randomUUID(),
      action: { type: 'equip', hero: hero.id, slot: 0, item },
    });
    assert.equal(updated.heroes[0].gear[0], item);
  }
}

export async function defend(party: Bot[]) {
  const count = party.length,
    s = party[0].s!,
    scene = layout(s.map, s.config.seed, s.state, s.config.mode);
  let du = s.du;
  for (const [index, [x, z]] of offsets.entries()) {
    const i = index % count;
    const p = party[i];
    const me = p.me!;
    const cost = defenses[me.deck[me.active].defenses[0]].du;
    if (du < cost) continue;
    const core = s.objectives[i % s.objectives.length];
    const px = core.x + x,
      pz = core.z + z;
    if (s.towers.some((tower) => Math.hypot(tower.x - px, tower.z - pz) < 0.01)) continue;
    p.action({ type: 'place', slot: 0, x: px, y: approachHeight(scene, px, pz), z: pz, yaw: 0 });
    du -= cost;
  }
  await delay(350);
  for (const p of party) {
    let mana = p.me!.mana;
    for (const tower of p.s!.towers.filter((t) => t.owner === p.profile.id)) {
      if (tower.hp < tower.maxHp) p.action({ type: 'repair', id: tower.id });
      for (let tier = tower.tier; tier < 5; tier++) {
        const cost = improveCost({ ...tower, tier });
        if (mana < cost) break;
        mana -= cost;
        p.action({ type: 'upgrade', id: tower.id, branch: 1, tier });
      }
    }
  }
}
export function engage(party: Bot[]) {
  const s = party[0].s!;
  for (const p of party) {
    const me = p.me!;
    const h = me.deck[me.active];
    const enemy = p
      .s!.enemies.filter((e) => !e.hidden && e.hp > 0)
      .sort((a, b) => dist2(me, a) - dist2(me, b))[0];
    if (enemy) {
      const { height } = geometryOf(enemy);
      const dx = enemy.x - me.x,
        dz = enemy.z - me.z,
        dy = enemy.y + height * 0.67 - me.y - 1.35;
      p.input({
        yaw: Math.atan2(dx, dz),
        pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.55, 1.55),
        fire: true,
      });
      if (s.tick % 16 === 0 && h.resource > 25 && !h.cooldowns[0]) p.action({ type: 'cast', slot: 0 });
      if (h.charge >= 100 && h.cooldowns[4] === 0 && s.tick % 8 === 0) p.action({ type: 'cast', slot: 4 });
    } else p.input({ reload: h.ammo[0] < 10 });
  }
}
