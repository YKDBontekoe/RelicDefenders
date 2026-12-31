import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { FacilityId } from '../packages/content';
import { elevation } from '../packages/content/frontier/land';
import { ClassId, ModeId, RegionId, DefenseId } from '../packages/content/ids';
import type { FrontierIntent } from '../packages/sim/types';
import { Bot, waitFor } from './network';
import { engage } from './party.driver';

/** Enter the shared world as a new party, using the same resident and travel vote as a player. */
export async function leaveThroughRowan(index: number, prepare?: (bot: Bot) => Promise<void>) {
  const bot = await new Bot().create(index, ClassId.Engineer);
  await prepare?.(bot);
  await bot.join({
    choice: { map: RegionId.Headquarters, mode: ModeId.Headquarters, difficulty: 0, modifiers: [] },
  });
  const room = bot.room!;
  try {
    const travel = () =>
      room.send('propose', {
        mode: ModeId.Frontier,
        map: RegionId.EmberfallKeep,
        difficulty: 0,
        modifiers: [],
        scaling: 'open',
      });
    travel();
    await waitFor(() => bot.errors.length, 'Rowan gate');
    assert.match(bot.errors.pop()!, /Talk to Rowan/);
    bot.action({ type: 'visit', facility: FacilityId.Outskirts });
    await waitFor(() => bot.own?.promptResident === FacilityId.Outskirts, 'Outskirts');
    bot.input({ interact: true });
    await waitFor(() => bot.own?.talkingTo === FacilityId.Outskirts, 'Rowan');
    bot.input({ interact: false });
    travel();
    await waitFor(() => bot.s?.frontier && bot.own?.frontier, 'helper entering Greenvale', 15000);
    assert.equal(bot.s!.frontier!.group.length, 1);
    assert.equal(bot.own!.frontier!.estate.castle, undefined);
    assert.equal(bot.own!.frontier!.spoils, undefined);
    assert.deepEqual(bot.errors, []);
    return bot;
  } catch (error) {
    await room.leave();
    throw error;
  }
}

/** Claim the ground in front of this guest, then buy both flanks from the actual starter wallet. */
export async function buildPair(bot: Bot, at = { x: 0, z: 0 }) {
  const opening = bot.profile.money.gold;
  await estateOrder(bot, { type: 'claim', x: at.x, z: at.z });
  const seed = bot.s!.frontier!.land.seed;
  const height = elevation(seed, at.x, at.z);
  const defense = {
    hero: bot.profile.heroes[0].id,
    kind: DefenseId.BoltTurret,
    surface: 'ground' as const,
  };
  await estateOrder(bot, {
    type: 'order',
    pieces: [-4.5, 4.5].map((x) => ({
      kind: 'defense',
      x,
      y: elevation(seed, at.x + x, at.z) - height,
      z: 0,
      yaw: 0,
      defense,
    })),
  });
  await waitFor(() => bot.profile.money.gold === opening - 150, 'a core and two purchased turrets');
}

/** Issue one authenticated order and wait for its private revision to arrive before the next. */
export async function estateOrder(bot: Bot, action: FrontierIntent, expected = true) {
  const room = bot.room!;
  const info = () => bot.own!.frontier!;
  const request = randomUUID();
  let answer: { ok: boolean; message: string; revision: number } | undefined;
  const off = room.onMessage(
    'frontier',
    (m: { request: string; ok: boolean; message: string; revision: number }) => {
      if (m.request === request) answer = m;
    },
  );
  try {
    room.send('frontier', { action, request, revision: info().estate.revision });
    await waitFor(() => answer, action.type);
    const result = answer!;
    assert.equal(result.ok, expected, action.type + ' · ' + result.message);
    if (expected && result.revision != null)
      await waitFor(() => info().estate.revision >= result.revision, 'committed estate');
    return result.message;
  } finally {
    off();
  }
}

/** A separate party using the public admission, resident, combat and reward paths. */
export async function joinAlly() {
  const bot = await leaveThroughRowan(1);
  const gold = bot.profile.money.gold;
  const room = bot.room!;
  let firing: ReturnType<typeof setInterval> | undefined;
  function stop() {
    clearInterval(firing);
    return room.leave();
  }
  try {
    console.log('Second party reached Greenvale through Rowan.');
    return {
      stop,
      async reinforce() {
        await waitFor(() => bot.s?.frontier?.assaults.length, 'public siege', 120000);
        const q = bot.s!.frontier!.assaults[0];
        assert.notEqual(q.owner, bot.profile.id);
        assert.equal(bot.own?.frontier?.active, undefined);
        const request = randomUUID();
        let rejection: string | undefined;
        room.onMessage('frontier', (m: { ok: boolean; message: string; request: string }) => {
          if (m.request === request && !m.ok) rejection = m.message;
        });
        room.send('frontier', { request, revision: q.revision, action: { type: 'reinforce', siege: q.id } });
        await waitFor(() => bot.own?.frontier?.active === q.id || rejection, 'reinforcement');
        assert.equal(rejection, undefined);
        firing = setInterval(() => {
          if (bot.own?.frontier?.active === q.id && bot.me && bot.s?.phase === 'combat') engage([bot]);
        }, 33);
        console.log('Independent helper joined the live assault.');
      },
      async verifyPool() {
        clearInterval(firing);
        bot.input({});
        await waitFor(() => bot.own?.frontier?.spoils?.waves === 1, 'first helper reward');
        assert.equal(bot.own!.frontier!.spoils!.gold, 13);
        assert.equal(bot.profile.money.gold, gold);
      },
      async verifyCashout() {
        await waitFor(
          () => bot.profile.money.gold === gold + 13 && !bot.own?.frontier?.active,
          'independent helper payout',
        );
        assert.equal(bot.own!.frontier!.estate.castle, undefined);
        assert.equal(bot.own!.frontier!.spoils, undefined);
        const slip = bot.own!.frontier!.recent!;
        assert.equal(slip.gold, 13);
        assert.equal(slip.received?.gold, 13);
        assert.equal(slip.received?.waves, 1);
        assert.equal(slip.repairs + slip.rebuilt, 0);
        console.log('Confirmed 13 gold awarded separately to the helper after owner settlement.');
      },
    };
  } catch (error) {
    await stop();
    throw error;
  }
}
