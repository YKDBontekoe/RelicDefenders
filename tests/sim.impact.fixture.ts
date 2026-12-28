import type { Snapshot, Enemy, Effect } from '../packages/sim/types';
import { packImpact, type Impact } from '../packages/content/impact';

export function sampleImpact(mob: Enemy, tick: number, patch: Partial<Impact> = {}, crit = false): Effect {
  const packed: Impact = {
    kind: mob.kind,
    boss: mob.boss,
    weapon: 2,
    source: 'weapon',
    yaw: 1.04,
    pitch: 0.16,
    guard: false,
    weak: false,
    broken: false,
    interrupt: false,
    lethal: false,
    ...patch,
  };
  return {
    id: mob.id + 15000,
    x: mob.x,
    y: mob.y + 0.65,
    z: mob.z,
    kind: packed.lethal ? 'death' : 'spark',
    radius: packed.lethal ? 1.2 : 0.6,
    element: 1,
    hostile: false,
    start: tick,
    end: tick + (packed.lethal ? 21 : 10),
    owner: 'me',
    victim: mob.id,
    impact: packImpact(packed),
    crit,
    amount: packed.lethal ? undefined : 51,
  };
}

export function sampleFrame(tick: number, effects: Effect[] = []): Snapshot {
  return {
    config: { runId: 'actors', seed: 256, map: 0, mode: 0, modifiers: [], difficulty: 0 },
    tick,
    map: 0,
    state: 0,
    phase: 'combat',
    wave: 1,
    waves: 5,
    remaining: 0,
    toSpawn: 0,
    forecast: [],
    bossIntro: 0,
    objectives: [],
    players: [],
    du: 42,
    towers: [],
    enemies: [],
    effects,
    projectiles: [],
    signals: [],
    notice: '',
    heat: [],
    reports: {},
  };
}
