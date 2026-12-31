import test from 'node:test';
import assert from 'node:assert/strict';
import { canTravel, type RoomInfo } from '../packages/contracts';
import { indoorMaps, indoorSiege, maps, ModeId } from '../packages/content';
import { lockReason, matches, noFilters, roomLocation, roomStatus } from '../apps/client/ui/party/filters';
import { isParty } from '../apps/client/validate';

const group: RoomInfo = {
  id: 'abc',
  name: 'Flame Watch',
  host: 'Fern',
  leader: 'captain',
  realm: 'eternal',
  visibility: 'friends',
  phase: 'prep',
  wave: 1,
  size: 2,
  limit: 4,
  choice: { mode: 0, map: 0, difficulty: 2, modifiers: [] },
};
void test('party browser combines case-insensitive leader or name search with map, activity, difficulty and free seats', () => {
  const query = { ...noFilters, search: '  WATch  ', mode: 0, map: maps[0].name, difficulty: 2, seats: 2 };
  assert.ok(matches(group, query));
  assert.ok(matches(group, { ...query, search: 'ferN' }));
  for (const change of [
    { search: 'no match' },
    { mode: 1 },
    { map: maps[1].name },
    { difficulty: 3 },
    { seats: 3 },
  ])
    assert.ok(!matches(group, { ...query, ...change }));
  const full = { ...group, size: 4 };
  assert.ok(matches(full, noFilters));
  assert.ok(!matches(full, { ...noFilters, seats: 1 }));
  const indoor = { ...group, choice: { ...group.choice, mode: indoorSiege } };
  assert.equal(roomLocation(indoor), indoorMaps[0].name);
  assert.ok(!matches(indoor, { ...noFilters, map: maps[0].name }));
  const home = { ...group, choice: { ...group.choice, mode: 7, map: 10, difficulty: 0 } };
  assert.ok(matches(home, { ...noFilters, map: 'Headquarters' }));
  assert.ok(!matches(home, { ...noFilters, difficulty: 0 }));
});

void test('Open World parties have no mission difficulty or campaign map requirement', () => {
  const field = { ...group, choice: { ...group.choice, mode: ModeId.Frontier, difficulty: 0 } };
  assert.equal(roomLocation(field), 'Open World');
  assert.equal(roomStatus(field), 'Open World · Exploring');
  assert.equal(roomStatus({ ...field, phase: 'combat' }), 'Open World · Siege in progress');
  assert.equal(roomStatus(group), 'Preparation · Wave 1');
  assert.ok(matches(field, { ...noFilters, map: 'Open World' }));
  assert.ok(matches(field, { ...noFilters, mode: ModeId.Frontier, search: 'Open World' }));
  assert.ok(!matches(field, { ...noFilters, difficulty: 0 }));
  assert.ok(!matches(field, { ...noFilters, map: maps[0].name }));
  assert.equal(lockReason(field, { cleared: [], available: [0] }), undefined);
});

void test('a moving party shows the current region and checks campaign access before joining', () => {
  const expedition = { ...group, currentMap: 4, choice: { ...group.choice, mode: 3, difficulty: 0 } };
  assert.equal(roomLocation(expedition), maps[4].name);
  assert.match(lockReason(expedition, { cleared: [0, 1, 2], available: [0, 1, 2, 3] })!, /current region/);
  assert.equal(lockReason(expedition, { cleared: [0, 1, 2, 4], available: [0, 1, 2, 3, 4, 5] }), undefined);
});

void test('live room updates accept post-match status and permit switching only at safe boundaries', () => {
  const after = {
    ...group,
    phase: 'postmatch' as const,
    voice: [],
    invite: 'invitation',
    currentMap: 0,
    joinable: false,
  };
  assert.ok(isParty(after));
  assert.ok(isParty({ ...after, reconnecting: [{ id: 'one', remainingMs: 5000 }] }));
  assert.ok(!isParty({ ...after, reconnecting: [{ id: 'one', remainingMs: -1 }] }));
  const reservation = { id: 'one', remainingMs: 5000 };
  assert.ok(!isParty({ ...after, reconnecting: Array(9).fill(reservation) }));
  assert.ok(!isParty({ ...after, size: 3, reconnecting: [reservation, reservation] }));
  assert.ok(!isParty({ ...after, size: 1, reconnecting: [reservation] }));
  assert.ok(!isParty({ ...after, reconnecting: [{ ...reservation, id: '' }] }));
  assert.ok(!isParty({ ...after, joinable: 1 }));
  assert.ok(!isParty({ ...after, visibility: 'any' }));
  assert.ok(!canTravel(after));
  assert.ok(!canTravel({ ...group, wave: 2 }));
  assert.ok(!canTravel({ ...group, phase: 'combat' }));
  assert.ok(canTravel(group));
  for (const phase of ['victory', 'defeat', 'fortress'] as const) assert.ok(canTravel({ ...group, phase }));
});
