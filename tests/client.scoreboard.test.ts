import assert from 'node:assert/strict';
import test from 'node:test';
import { combatTotals, sortBy, standings } from '../apps/client/ui/results/scoreboard';
import { combatState } from './client.fixture';

void test('the debrief sorts a copy of the party and counts each hit only once', () => {
  const snapshot = combatState();
  assert.deepEqual(combatTotals(standings(snapshot)), { damage: 0, kills: 0 });
  const reports = {
    a: { ...snapshot.reports.a, damage: 500, defenseDamage: 230, bossDamage: 350, kills: 2 },
    b: { ...snapshot.reports.b, damage: 220, defenseDamage: 600, bossDamage: 90, kills: 12 },
  };
  const party = { players: snapshot.players, reports };
  const byKills = sortBy(undefined, 'kills');
  const rows = standings(party, byKills);
  assert.deepEqual(
    rows.map((r) => r.player.id),
    ['b', 'a'],
  );
  assert.equal(rows[0].stats.kills, 12);
  assert.deepEqual(combatTotals(rows), { damage: 1550, kills: 14 });
  assert.equal(standings(party, sortBy(byKills, 'kills'))[0].player.id, 'a');
  assert.equal(standings(party, sortBy(byKills, 'name'))[0].player.name, 'Isen');
  assert.deepEqual(
    standings(party).map((r) => r.player.id),
    ['a', 'b'],
  );
});
