import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Page } from 'playwright-core';
import { Pool } from 'pg';
import { GameStore } from '../packages/db';
import { campaignAccess, type Profile } from '../packages/progression';
import { blankReport } from '../packages/sim/arena';
import { reward } from './progress.fixture';

/** A prerequisite that pays nothing and mints no equipment. */
export function campaignWin(p: Profile, map = 0) {
  const runId = randomUUID();
  return reward(p, {
    key: 'win-' + runId,
    config: { ...reward(p).config, runId, map, difficulty: 0 },
    loot: [],
    xp: 0,
    gold: 0,
    crystals: 0,
    essence: 0,
    valor: 0,
    weapons: {},
    defenses: {},
    kills: {},
    bosses: [],
    secrets: [],
    stats: blankReport(),
    partySize: 1,
  });
}

/** Seed only the prerequisites of non-Campaign test scenarios. Use the
 * ordinary settlement path in the disposable integration database. */
export async function unlockCampaign(players: Profile[], maps: number[]) {
  assert.equal(process.env.NODE_ENV, 'test');
  const url = new URL(process.env.DATABASE_URL!);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.match(url.pathname, /^\/relic_ci_[a-f0-9]{16}_game$/);
  const pool = new Pool({ connectionString: url.href });
  try {
    const store = new GameStore(pool);
    for (const p of players) {
      const cleared = campaignAccess(p).cleared;
      for (const map of maps) {
        if (cleared.includes(map)) continue;
        const prior = campaignWin(p, map);
        const saved = await store.settle(p.id, p.realm, prior);
        assert.ok(campaignAccess(saved).cleared.includes(map));
        assert.equal(saved.items.length, p.items.length);
      }
    }
  } finally {
    await pool.end();
  }
}

export async function browserProfile(p: Page, origin: string): Promise<Profile> {
  const res = await p.request.post(origin + '/api/session', {
    headers: { origin },
    data: { realm: 'eternal' },
  });
  assert.equal(res.status(), 200);
  return (await res.json()).profile;
}
