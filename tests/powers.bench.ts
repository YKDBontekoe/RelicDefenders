/**
 * Cost of boss powers while 400 enemies crowd one hero and two defenses.
 * Run with node --import tsx tests/powers.bench.ts [enemies]. Enemies stand still and the fallen are
 * replaced, so each row times input, defenses, shots and powers, not enemy thinking.
 */
import { BossId, powers, WeaponId } from '../packages/content';
import { point } from '../packages/content/layout';
import { initPhysics, type HeroBuild } from '../packages/sim';
import { Arena, geometryOf } from '../packages/sim/arena';
import { cast } from '../packages/sim/abilities';
import { build, runDefenses } from '../packages/sim/defenses';
import { dist2 } from '../packages/sim/move';
import { enqueue, readInput } from '../packages/sim/input';
import { addPlayer, hurt } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const crowd = Number(process.argv[2] ?? 400);
const arms: Record<number, number> = {
  [BossId.CinderMarshal]: WeaponId.SwordAndShield,
  [BossId.QuartzMaw]: WeaponId.SniperRifle,
  [BossId.MoltenColossus]: WeaponId.Hammer,
  [BossId.ChainSovereign]: WeaponId.Scythe,
};
function battle(power: keyof typeof powers, on: boolean) {
  const { source } = powers[power];
  const carried = on ? power : undefined;
  const hero: HeroBuild = basicHero();
  hero.weapons = [
    { id: arms[power] ?? WeaponId.Hammer, power: source === 'weapon' ? carried : undefined },
    hero.weapons[1],
  ];
  hero.defenses = hero.defenses.map((t, i) =>
    i ? t : { id: 0, power: source === 'defense' ? carried : undefined },
  );
  if (on && source === 'worn') hero.powers = [power];
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'hero', 'Hero', [hero]);
    m.view.mana = 9000;
    Object.assign(m.view, point(-26, 11), { yaw: 0, pitch: -0.1 });
    for (const dx of [-4, 4])
      build(a, m, { type: 'place', requestId: 'r' + dx, slot: 0, ...point(-26 + dx, 14), yaw: 0 });
    a.world.phase = 'combat';
    const costs: number[] = [];
    const shown = new Set<number>();
    for (let i = 0; i < 1500; i++) {
      for (let n = a.foes.length; n < crowd; n++) {
        const e = spawn(a, 0, 0, -1, false, point(-26 + ((n * 7) % 24) - 12, 8 + ((n * 5) % 20)));
        e.view.hp = e.view.maxHp = 60 + (n % 40) * 60;
      }
      const [slot] = m.view.deck;
      slot.hp = slot.maxHp;
      Object.assign(m.view, { x: -26, z: 11 }, i % 150 === 140 && { y: 5, jumps: 2, grounded: false });
      slot.cooldowns.fill(0);
      slot.resource = 100;
      a.world.tick++;
      const target = a.foes.reduce((x, y) => (dist2(x.view, m.view) < dist2(y.view, m.view) ? x : y)).view;
      const aim = {
        yaw: Math.atan2(target.x - m.view.x, target.z - m.view.z),
        pitch: Math.atan2(geometryOf(target).height * 0.92 - 1.35, Math.hypot(target.x + 26, target.z - 11)),
      };
      const start = performance.now();
      const due = a.delayed.filter((d) => d.at <= a.tick);
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      for (const entry of due) entry.run();
      const alt = power === BossId.CinderMarshal && i % 60 < 40;
      const dodge = i % 90 === 0;
      enqueue(a, 'hero', { seq: i + 1, x: 0, z: 0, ...aim, fire: !alt, alt, dodge });
      readInput(a, m);
      if (i % 10 === 5) hurt(a, m, 5, point(-26, 14));
      if (i % 30 === 0) cast(a, m, 1);
      runDefenses(a);
      projectiles(a);
      a.sweep();
      costs.push(performance.now() - start);
      for (const f of a.world.effects) if (f.power !== undefined) shown.add(f.id);
    }
    costs.splice(0, 300);
    costs.sort((x, y) => x - y);
    return [
      costs.reduce((x, y) => x + y) / costs.length,
      costs[Math.floor(costs.length * 0.99)],
      costs.at(-1)!,
      shown.size,
    ];
  } finally {
    a.dispose();
  }
}
battle(BossId.CinderMarshal, true);
console.log('Milliseconds: mean / 99th percentile / worst / power effects shown in 50 seconds');
for (const power of Object.values(BossId)) {
  const text = [false, true].map((on) =>
    battle(power, on)
      .map((ms) => Number(ms.toFixed(2)))
      .join(' / '),
  );
  console.log([powers[power].name.padEnd(16), 'without ' + text[0], 'with ' + text[1]].join('\t'));
}
