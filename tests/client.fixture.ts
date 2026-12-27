import { initPhysics, Mission, type Enemy, type Snapshot } from '../packages/sim';
import { basicHero, config } from './sim.fixture';

await initPhysics();

export function combatState(): Snapshot {
  const match = new Mission(config());
  try {
    match.join('a', 'Isen', [basicHero()]);
    match.join('b', 'Mira', [basicHero(3)]);
    const snapshot = structuredClone(match.snapshot());
    snapshot.phase = 'combat';
    return snapshot;
  } finally {
    match.dispose();
  }
}

export function target(overrides: Partial<Enemy> = {}): Enemy {
  return {
    id: 3,
    kind: 0,
    boss: -1,
    lane: 0,
    elite: false,
    yaw: 0,
    hp: 100,
    maxHp: 100,
    phase: 0,
    part: 0,
    maxPart: 0,
    shield: false,
    flying: false,
    hidden: false,
    frozen: false,
    element: 0,
    tell: 0,
    hit: 0,
    x: 0,
    y: 0,
    z: 30,
    ...overrides,
  };
}
