import { EnemyId, DefenseId } from '../../packages/content/ids';
import { point, type Point } from '../../packages/content/layout';
import { Arena } from '../../packages/sim/arena';
import { hostileArea, hurtTower } from '../../packages/sim/damage';
import { build, runDefenses } from '../../packages/sim/defenses';
import { addPlayer } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { projectiles } from '../../packages/sim/weapons';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

const target = point(3.4, -3.2);

function siegeShell(a: Arena, from: Point, to: Point, damage = 39) {
  const dx = to.x - from.x,
    dy = to.y + 0.6 - from.y - 1.5,
    dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  const speed = 11 / length;
  a.addShot({
    view: {
      id: a.uid(),
      kind: 'shell',
      ...point(from.x, from.z, from.y + 1.5),
      vx: dx * speed,
      vy: dy * speed,
      vz: dz * speed,
      hostile: true,
      element: 0,
    },
    damage,
    radius: 3.5,
    age: 0,
    duration: Math.ceil((length / 11) * 30),
    bounces: 0,
    remote: false,
  });
}

/** Attacks on a defense and the explosions of the defenses themselves. The
 * simulation creates every event. Tick zero is the first explosion. */
const scenes: Record<string, { tower?: number; foes?: boolean; run: (a: Arena, t: number) => void }> = {
  siege: {
    run: (a, t) => {
      if (t === 0) siegeShell(a, point(5.2, 5), target);
    },
  },
  mortar: {
    run: (a, t) => {
      if (t === 0) hostileArea(a, target, 3.7, 20);
    },
  },
  breach: {
    run: (a, t) => {
      if (t === 0) hostileArea(a, point(target.x, target.z - 1), 1.8, 20);
    },
  },
  thunder: {
    run: (a, t) => {
      if (t === 0) hostileArea(a, target, 6.5, 20);
    },
  },
  frost: {
    run: (a, t) => {
      if (t === 0) hostileArea(a, target, 3.6, 20, undefined, true);
    },
  },
  break: {
    run: (a, t) => {
      if (t === 0) siegeShell(a, point(5.2, 5), target, 9999);
    },
  },
  fall: {
    run: (a, t) => {
      if (t === 0) hurtTower(a, a.structures[0], 9999);
    },
  },
  barrage: {
    run: (a, t) => {
      if (t % 5 || t > 40) return;
      const i = t / 5;
      hostileArea(a, point(target.x + ((i * 3) % 7) - 3, target.z + ((i * 5) % 6) - 1), 3.5, 5);
    },
  },
  decoy: {
    tower: DefenseId.Decoy,
    foes: true,
    run: (a, t) => {
      if (t === 0) hurtTower(a, a.structures[0], 9999);
    },
  },
  cannon: { tower: DefenseId.SiegeCannon, foes: true, run: (a) => runDefenses(a) },
  bombard: { tower: DefenseId.Mortar, foes: true, run: (a) => runDefenses(a) },
  mine: { tower: DefenseId.VolatileMine, foes: true, run: (a) => runDefenses(a) },
};
export const blastScenes = Object.keys(scenes);

export function blastFrames(key: string) {
  const name = blastScenes.find((s) => key.startsWith('blast' + s));
  if (!name) throw Error('Unknown explosion scene');
  const scene = scenes[name];
  const a = new Arena(config({ runId: 'vfx-' + key }));
  try {
    const hero = basicHero(2);
    hero.defenses[0] = { id: scene.tower ?? DefenseId.IronWall };
    const m = addPlayer(a, 'p0', 'Defender', [hero]);
    m.view.mana = 1000;
    Object.assign(m.view, point(target.x, target.z - 3));
    const reason = build(a, m, { type: 'place', requestId: 'tower', slot: 0, yaw: 0, ...target });
    if (reason) throw Error(reason);
    Object.assign(m.view, point(2, -8.6), { yaw: 0.2, pitch: 0.008 });
    a.world.phase = 'combat';
    const artillery = scene.tower === DefenseId.SiegeCannon || scene.tower === DefenseId.Mortar;
    const spots: [number, number, number][] = scene.foes
      ? [
          [1, 1.1, 1.3],
          [0, -1.2, 1.2],
          [8, 0.2, 2.4],
        ]
      : [[EnemyId.SiegeBeast, 1.8, 8.2]];
    for (const [kind, x, z] of spots) {
      const e = spawn(a, kind, 0, -1, false, point(target.x + x, target.z + z + (artillery ? 4 : 0)));
      e.view.hp = e.view.maxHp = 30000;
      e.view.yaw = Math.PI;
    }
    a.world.effects.length = 0;
    a.structures[0].due = 0;
    const all: CombatView[] = [];
    let first = -1;
    for (let t = -9; t < 150 && (first < 0 || t <= first + 55); t++) {
      a.world.tick = 200 + t;
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      if (t >= 0 && (first < 0 || !artillery)) scene.run(a, t);
      projectiles(a);
      a.sweep();
      if (
        first < 0 &&
        a.world.effects.some((f) => f.kind === 'explosion' || f.kind === 'death' || f.kind === 'freeze')
      )
        first = t;
      all.push({
        mode: 'mission',
        snapshot: structuredClone(a.world),
        me: 'p0',
        distance: 4.7,
        fov: 61,
        pitch: -0.125,
        yaw: 0.2,
        smoothing: 0,
        effectQuality: key.includes('med') ? 'medium' : 'high',
        lowEffects: key.includes('low'),
        reducedMotion: key.includes('still'),
      });
    }
    if (first < 0) throw Error('No explosion in ' + key);
    return all.slice(first + 1);
  } finally {
    a.dispose();
  }
}
