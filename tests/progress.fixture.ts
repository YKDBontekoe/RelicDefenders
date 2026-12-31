import { random } from '../packages/content/random';
import { applyAction, freshProfile, type Action, type Profile, type Source } from '../packages/progression';
import type { Loot, Reward } from '../packages/sim/types';
export function source(seed = 90122): Source {
  let n = 1;
  return {
    now: Date.UTC(2026, 11, 27, 17, 3),
    rand: random(seed),
    merchant: random(seed ^ 0x75ed),
    crafting: random(seed ^ 0x9fe5),
    cores: random(seed ^ 0x71b1),
    uuid: () => '00000000-0000-4000-8000-' + (n++).toString(16).padStart(12, '0'),
  };
}
export function fixture(classId = 2) {
  const ctx = source(),
    p = freshProfile(ctx.uuid(), 'ABC123FE90', 'Mira', 'eternal', 'eternal', ctx.now);
  const act = (a: Action) => applyAction(p, a, ctx);
  act({ type: 'create', name: 'Fern', classId });
  const h = p.heroes[0];
  return { ctx, p, act, h };
}
export function reward(p: Profile, overrides: Partial<Reward> = {}): Reward {
  return {
    key: 'victory-42',
    playerId: p.id,
    config: {
      runId: '9e321b79-595f-4bb3-9df5-bdacabd26d73',
      map: 0,
      seed: 90122,
      mode: 0,
      difficulty: 1,
      modifiers: [],
    },
    wave: 5,
    result: 'victory',
    loot: [drop(p)],
    xp: 350,
    gold: 100,
    essence: 15,
    crystals: 2,
    valor: 3,
    weapons: { 0: 200 },
    defenses: { 8: 300 },
    kills: { 0: 10, 1: 3 },
    bosses: [0],
    secrets: [],
    heroes: p.deck,
    stats: {
      damage: 10000,
      defenseDamage: 7000,
      bossDamage: 3000,
      support: 0,
      control: 0,
      repairs: 400,
      crits: 24,
      kills: 14,
      deaths: 0,
      revives: 1,
      timeline: [
        [8000, 2000],
        [2000, 5000],
      ],
    },
    seconds: 765,
    partySize: 2,
    ...overrides,
  };
}
export function drop(p: Profile, overrides: Partial<Loot> = {}): Loot {
  return {
    id: 'f77cbccb-70f8-425c-8fd5-49e348b1fb24',
    seed: 214748364,
    boss: -1,
    bonus: 30,
    wave: 5,
    map: 0,
    party: [p.id],
    ...overrides,
  };
}
