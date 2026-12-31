import { DefenseId } from '../../packages/content/ids';
import { TwistId, coreCharge, coreRules, defenses, twists } from '../../packages/content';
import { point } from '../../packages/content/layout';
import { runEnemies } from '../../packages/sim/ai';
import { Arena, toward } from '../../packages/sim/arena';
import { build, runDefenses } from '../../packages/sim/defenses';
import { addPlayer } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { projectiles } from '../../packages/sim/weapons';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

const kinds: Readonly<Record<string, number>> = {
  cannon: DefenseId.SiegeCannon,
  mortar: DefenseId.Mortar,
  ballista: DefenseId.Ballista,
  turret: DefenseId.BoltTurret,
};

/** Six defenses side by side with the seal of one twist each: flightseals0 to flightseals9. The named
 * cores start at flightseals8. */
export function sealFrames(key: string) {
  const page = Number(key.match(/^flightseals(\d+)/)![1]);
  const frames = flightFrames('flighttwist20').slice(0, 20);
  for (const { snapshot } of frames) {
    const [first] = snapshot.towers;
    snapshot.enemies = [];
    snapshot.towers = Array.from({ length: Math.min(6, twists.length - page * 6) }, (_, i) => {
      const twist = page * 6 + i;
      const kind = twists[twist].defense;
      const [x, z] = [-6 + (i % 3) * 3.4, -12.5 - Math.floor(i / 3) * 3.8];
      return { ...first, ...point(x, z), id: 900 + i, kind, twist };
    });
  }
  return frames;
}

/** A Mortar charging through every grade, then a perfect Nova: flightcores. A key such as
 * flightcoredrop adds a core waiting on the ground. */
export function coreFrames(key: string) {
  const frames = flightFrames('flighttwist20').slice(0, 20);
  for (const view of frames) {
    const { snapshot } = view;
    const [first] = snapshot.towers;
    snapshot.enemies = [];
    snapshot.towers = [...coreCharge, 100].map((charge, i) => {
      const [ahead, right] = [3.2 + i * 0.35, 1.4 + i * 1.75];
      const [x, z] = [-4.2 + 0.565 * ahead - 0.825 * right, -8.5 - 0.825 * ahead - 0.565 * right];
      const working = i === 5 ? { perfect: true as const } : { core: charge };
      return { ...first, ...point(x, z), id: 900 + i, twist: 20, ...working };
    });
    if (!key.startsWith('flightcoredrop')) continue;
    snapshot.towers.length = 1;
    view.coreDrop = point(-1.2, -14);
  }
  return frames;
}

/** The named core of a fallen boss as the whole party sees it: flightrelic. */
export function relicFrames(key: string) {
  const frames = flightFrames('flighttwist50').slice(0, 24);
  const appeared = frames[0].snapshot.tick - (key.endsWith('late') ? 60 : 8);
  for (const { snapshot } of frames) {
    snapshot.enemies = [];
    snapshot.relic = {
      twist: TwistId.MawsTeeth,
      finders: [{ id: 'p0', name: 'Defender' }],
      at: point(-0.6, -17),
      start: appeared,
      end: appeared + coreRules.reveal,
    };
  }
  return frames;
}
/** One defense firing down the first gate at foes that keep walking, seen from the side of the lane.
 * Tick zero is the first shot. A key such as flighttwist20 fits that twist. */
export function flightFrames(key: string) {
  const twist = key.match(/^flighttwist(\d+)/)?.[1];
  const name = Object.keys(kinds).find((k) => key.startsWith('flight' + k));
  const kind = twist !== undefined ? twists[Number(twist)].defense : name ? kinds[name] : undefined;
  if (kind === undefined) throw Error('Unknown defense in ' + key);
  const a = new Arena(config({ runId: 'flight-' + key }));
  try {
    const hero = basicHero(2);
    hero.defenses[0] = { id: kind, ...(twist !== undefined && { twist: { id: Number(twist), grade: 5 } }) };
    const m = addPlayer(a, 'p0', 'Defender', [hero]);
    m.view.mana = 1000;
    const site = point(0, -7);
    Object.assign(m.view, point(1, -7));
    const reason = build(a, m, { type: 'place', requestId: 'tower', slot: 0, ...site, yaw: Math.PI });
    if (reason) throw Error(reason);
    a.world.phase = 'combat';
    a.structures[0].due = 0;
    const near = Math.min(16, Math.max(2.5, defenses[kind].range - 1));
    const foes = [near, near + 1.5, near + 3].map((d) => spawn(a, 0, 0, -1, false, point(0, site.z - d)));
    for (const e of foes) {
      e.view.hp = e.view.maxHp = 30000;
      while (e.waypoint < a.scene.lanes[0].length - 1 && a.scene.lanes[0][e.waypoint].z < e.view.z)
        e.waypoint++;
    }
    a.world.effects.length = 0;
    const seat = point(-4.2, -8.5);
    Object.assign(m.view, seat);
    const yaw = toward(seat, point(0.6, -15.5));
    const frames: CombatView[] = [];
    for (let t = -8; t < 60; t++) {
      a.world.tick = 200 + t;
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      if (t >= 0) runDefenses(a);
      projectiles(a);
      runEnemies(a);
      a.sweep();
      frames.push({
        mode: 'mission',
        snapshot: structuredClone(a.world),
        me: 'p0',
        distance: 5,
        fov: 66,
        pitch: -0.1,
        yaw,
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
