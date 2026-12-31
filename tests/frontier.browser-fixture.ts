import assert from 'node:assert/strict';
import { Pool } from 'pg';
import type { Page } from 'playwright-core';
import { GameStore } from '../packages/db';
import type { Profile } from '../packages/progression';
import { browserProfile } from './campaign.fixture';

/** Allow authored initial conditions only inside a single disposable integration game. */
export async function expedition(
  page: Page,
  base: string,
  setup: (store: GameStore, profile: Profile) => Promise<void>,
) {
  await localFrontier(async (store) => setup(store, await browserProfile(page, base)));
}

/** Explicit loopback fence for the browser and socket playthroughs. */
export async function localFrontier(setup: (store: GameStore) => Promise<void>) {
  assert.equal(process.env.NODE_ENV, 'test');
  const url = new URL(process.env.DATABASE_URL!);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.match(url.pathname, /^\/relic_ci_[a-f0-9]{16}_game$/);
  const pool = new Pool({ connectionString: url.href });
  try {
    await setup(new GameStore(pool));
  } finally {
    await pool.end();
  }
}
