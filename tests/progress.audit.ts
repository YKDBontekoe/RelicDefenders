import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { Pool } from 'pg';

/** Exercise the operator's recovery checks against the disposable fixture.
 * The pg driver needs the SQL without psql's client directive. */
export async function audit(pool: Pool, invalid?: { statement: string; error: RegExp }) {
  const sql = (await readFile('infra/audit.sql', 'utf8')).replace(/^\\set ON_ERROR_STOP on$/m, '');
  await pool.query(sql);
  if (!invalid) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const changed = await client.query(invalid.statement);
    assert.ok(changed.rowCount);
    await assert.rejects(client.query(sql), invalid.error);
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
}
