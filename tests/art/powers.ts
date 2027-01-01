import { BossId, powers, WeaponId } from '../../packages/content';
import { point } from '../../packages/content/layout';
import type { HeroBuild, Input } from '../../packages/sim';
import { Arena, type Member } from '../../packages/sim/arena';
import { cast } from '../../packages/sim/abilities';
import { hit, originAttack } from '../../packages/sim/damage';
import { build, runDefenses } from '../../packages/sim/defenses';
import { enqueue, readInput } from '../../packages/sim/input';
import { addPlayer, hurt } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { projectiles } from '../../packages/sim/weapons';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

interface Scene {
  weapon?: number;
  /** Enemy health, low where the power needs a kill. */
  hp?: number;
  input?: (t: number) => Partial<Input>;
  act?: (a: Arena, m: Member, t: number) => void;
}
/** What the hero does to set off each power. Tick zero is the trigger, give or take a swing. */
const scenes: Record<number, Scene> = {
  [BossId.CinderMarshal]: {
    weapon: WeaponId.SwordAndShield,
    input: (t) => ({ fire: t >= 0 && t < 4 }),
    act: (_a, m, t) => {
      if (t === -1) m.data.powers![0].stacks = 5;
    },
  },
  [BossId.ThornRegent]: { act: (a, m, t) => void (t === 0 && hurt(a, m, 5, a.foes[0].view)) },
  [BossId.Millbreaker]: {
    act: (a, m, t) => {
      if (t) return;
      a.structures[0].fallen = 11;
      hit(a, originAttack(m, 'weapon', m.build[0].weapons[0], 0, m.view), a.foes[1], 1e6);
    },
  },
  [BossId.QuartzMaw]: {
    weapon: WeaponId.SniperRifle,
    hp: 160,
    act: (a, m, t) => {
      if (t) return;
      const shot = originAttack(m, 'weapon', m.build[0].weapons[0], 0, m.view);
      hit(a, shot, a.foes[0], 150, 0, true);
    },
  },
  [BossId.RimeMatron]: { input: (t) => ({ dodge: t === 0, x: t >= 0 && t < 9 ? -1 : 0 }) },
  [BossId.MoltenColossus]: { weapon: WeaponId.Hammer, input: (t) => ({ fire: t >= 0 }) },
  [BossId.TempestRoc]: {
    act: (_a, m, t) => {
      if (t === 0) Object.assign(m.view, { y: 7, jumps: 2, grounded: false });
    },
  },
  [BossId.PaleAstronomer]: {
    act: (a, m, t) => {
      const [hero] = m.view.deck;
      hero.resource = 100;
      hero.cooldowns.fill(0);
      if (t === 0 || t === 92) cast(a, m, 1);
    },
  },
  [BossId.ChainSovereign]: { weapon: WeaponId.Scythe, hp: 150, input: (t) => ({ fire: t >= 0 }) },
  [BossId.RiftArchitect]: {},
};
/** Set off one boss power through the real rules, such as power6@24. */
export function powerFrames(key: string) {
  const id = Number(key.match(/power(\d+)/)?.[1] ?? 0);
  const { source } = powers[id];
  const scene = scenes[id];
  const a = new Arena(config({ runId: 'vfx-' + key }));
  try {
    const hero: HeroBuild = basicHero(id % 6);
    hero.weapons[0] = { id: scene.weapon ?? WeaponId.Staff, ...(source === 'weapon' && { power: id }) };
    hero.defenses[0] = { id: 0, ...(source === 'defense' && { power: id }) };
    if (source === 'worn') hero.powers = [id];
    const m = addPlayer(a, 'p0', 'Defender', [hero]);
    Object.assign(m.view, point(0, -9.5), { yaw: 0, pitch: -0.05 });
    if (source === 'defense') {
      m.view.mana = 9000;
      build(a, m, { type: 'place', requestId: 'tower', slot: 0, ...point(0, -5), yaw: 0 });
    }
    a.world.phase = 'combat';
    for (const [kind, x, z] of [
      [0, 0.2, -6.6],
      [1, 3.2, -4.6],
      [0, -2.8, -4.4],
      [1, 1.6, -1.6],
      [0, -1.4, -1.9],
    ]) {
      const e = spawn(a, kind, 0, -1, false, point(source === 'defense' ? x * 1.5 : x, z));
      e.view.hp = e.view.maxHp = scene.hp ?? 30000;
      e.view.yaw = Math.PI;
    }
    a.world.effects.length = 0;
    const frames: CombatView[] = [];
    for (let t = -8; t < 130; t++) {
      a.world.tick = 400 + t;
      const due = a.delayed.filter((d) => d.at <= a.tick);
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      for (const entry of due) entry.run();
      scene.act?.(a, m, t);
      const { yaw, pitch } = m.view;
      enqueue(a, 'p0', { seq: t + 100, x: 0, z: 0, yaw, pitch, ...scene.input?.(t) });
      readInput(a, m);
      if (t >= 0) runDefenses(a);
      projectiles(a);
      a.sweep();
      frames.push({
        mode: 'mission',
        snapshot: structuredClone(a.world),
        me: 'p0',
        distance: 5.4,
        fov: 61,
        pitch: -0.2,
        yaw: 0.16,
        smoothing: 0,
        effectQuality: key.includes('med') ? 'medium' : 'high',
        lowEffects: key.includes('low'),
        reducedMotion: key.includes('still'),
      });
    }
    return frames;
  } finally {
    a.dispose();
  }
}
