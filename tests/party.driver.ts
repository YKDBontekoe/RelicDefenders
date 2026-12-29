import { setTimeout as delay } from 'node:timers/promises';
import type { Bot } from './network';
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
