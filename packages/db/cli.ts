import { existsSync } from 'node:fs';
import { Pool } from 'pg';
import { GameStore } from './index';

/**
 * Open the configured PostgreSQL pool, migrate before running the CLI task and close the pool even if
 * migration or the task fails. Errors propagate to the caller.
 */
export async function withStore(run: (store: GameStore) => Promise<void>) {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgres://relic:relic_local@127.0.0.1:55473/relic',
  });
  try {
    const store = new GameStore(pool);
    await store.migrate();
    await run(store);
  } finally {
    await pool.end();
  }
}
