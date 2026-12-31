import assert from 'node:assert/strict';
import { elevation, field, sitesNear, type Cell } from '../packages/content/frontier/land';
import { anchor, landProblem } from '../packages/content/frontier/placement';
import { type Risk, siegeMultiplier, waveGold } from '../packages/content/frontier/siege';
import { buildPair, estateOrder, leaveThroughRowan } from './frontier.ally';
import { localFrontier } from './frontier.browser-fixture';
import { type Bot, waitFor } from './network';
import { engage } from './party.driver';

// Give one guest a previous position outside the other guest's view. Both players
// must still claim the land, pay for every item and earn their own rewards.
function outpost(seed: number) {
  for (const district of [1, -1, 2, -2]) {
    const center = field.districts * district;
    for (let x = center - 56; x <= center + 56; x += 14) {
      for (let z = -55; z <= 55; z += 10) {
        const q = anchor(seed, { x, z });
        if (landProblem(seed, q, []) || sitesNear(seed, q, 42).length) continue;
        if (Math.abs(elevation(seed, x, z - 5) - q.y) > 1) continue;
        if ([-6, -4.5, 4.5, 6].some((dx) => Math.abs(elevation(seed, x + dx, z) - q.y) > 0.47)) continue;
        return { x, z };
      }
    }
  }
  throw Error('Could not find a clear second site');
}

const players: Bot[] = [];
const fieldState = (bot: Bot) => bot.s!.frontier!;
const pocket = (bot: Bot) => bot.own!.frontier!;
const cash = { type: 'secure', wave: 1, confirm: true } as const;

async function build(bot: Bot, at: Cell) {
  await buildPair(bot, at);
  await waitFor(
    () => pocket(bot).estate.castle?.parts.filter((q) => !q.unfinished).length === 2,
    'two finished guns',
    62000,
  );
  assert.equal(bot.profile.money.gold, 250);
}

function checkArea(bot: Bot, other: Bot, risks: Risk[]) {
  const view = fieldState(bot);
  assert.equal(view.assaults.length, 1);
  const own = view.assaults[0];
  assert.ok(own.combat && own.owner === bot.profile.id);
  assert.equal(own.participants.length, 1);
  assert.deepEqual(own.risks, risks);
  assert.ok(own.id === pocket(bot).active);
  assert.ok(!view.holdings.some((c) => c.owner === other.profile.id));
  assert.ok(!bot.s!.players.some((p) => p.id === other.profile.id));
  assert.ok(!bot.s!.towers.some((p) => p.owner === other.profile.id));
  assert.equal(pocket(bot).estate.history.secured, 0);
}

async function defend(bot: Bot, risks: Risk[]) {
  const expected = waveGold(1, siegeMultiplier(0, risks));
  const play = setInterval(() => {
    if (fieldState(bot).assaults[0]?.combat) engage([bot]);
  }, 50);
  try {
    await waitFor(() => pocket(bot).spoils?.waves === 1, 'first wave', 120000);
  } finally {
    clearInterval(play);
    bot.input({});
  }
  assert.equal(pocket(bot).spoils!.gold, expected);
  assert.equal(bot.profile.money.gold, 250);
  return expected;
}

async function paidOnce(bot: Bot, gold: number, risks: Risk[]) {
  await waitFor(() => bot.profile.money.gold === 250 + gold && !pocket(bot).active, 'private settlement');
  assert.equal(pocket(bot).recent?.received?.gold, gold);
  await estateOrder(bot, cash, false);
  const room = bot.room!.roomId;
  await bot.room!.leave(false);
  await bot.join({ room });
  const { history, castle } = pocket(bot).estate;
  assert.ok(castle && castle.owner === bot.profile.id);
  assert.equal(history.secured, 1);
  assert.equal(history.earnings, gold);
  assert.equal(history.records.length, 1);
  assert.deepEqual(history.records[0].risks, risks);
  assert.deepEqual(history.records[0].teammates, []);
  assert.equal(pocket(bot).spoils, undefined);
  assert.equal(fieldState(bot).assaults.length, 0);
  assert.equal((await bot.api('session', {})).profile.money.gold, 250 + gold);
}

try {
  const first = await leaveThroughRowan(0);
  players.push(first);
  const seed = fieldState(first).land.seed;
  const remote = outpost(seed);
  const second = await leaveThroughRowan(1, (bot) =>
    localFrontier((store) => store.frontier.position(bot.profile.id, { x: remote.x, z: remote.z - 5 })),
  );
  players.push(second);
  assert.equal(fieldState(second).land.seed, seed);
  await Promise.all([build(first, { x: 0, z: 0 }), build(second, remote)]);
  console.log('Both owners bought their own castle and two bolt turrets in the shared world.');
  const presets: Risk[][] = [[], ['fog']];
  await Promise.all(
    players.map((bot, i) =>
      estateOrder(bot, { type: 'siege', confirm: true, difficulty: 0, risks: presets[i] }),
    ),
  );
  await waitFor(
    () => players.every((q) => fieldState(q).assaults.some((a) => a.combat) && pocket(q).active),
    'concurrent assaults',
  );
  players.forEach((bot, i) => checkArea(bot, players[1 - i], presets[i]));
  assert.ok(pocket(first).active !== pocket(second).active);
  console.log('Simultaneous battles showed distinct weather, garrisons and approaches.');
  const payments = await Promise.all(players.map((bot, i) => defend(bot, presets[i])));
  assert.notEqual(payments[0], payments[1]);
  await Promise.all(players.map((bot) => estateOrder(bot, cash)));
  await Promise.all(players.map((bot, i) => paidOnce(bot, payments[i], presets[i])));
  console.log(
    'Concurrent cash-outs paid ' +
      payments.join(' and ') +
      ' gold. Both histories and wallets survived replay and reconnect.',
  );
} finally {
  for (const bot of players) await bot.room?.leave().catch(() => {});
}
