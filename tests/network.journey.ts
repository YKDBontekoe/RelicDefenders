import assert from 'node:assert/strict';
import { ModeId, StopId } from '../packages/content';
import { unlockCampaign } from './campaign.fixture';
import { Bot, waitFor } from './network';

/** Two clients split their votes, take the tied stop on the left, reconnect and answer in private. */
async function testJourney() {
  const [host, friend] = await Promise.all([new Bot().create(7), new Bot().create(8)]);
  await unlockCampaign([host.profile, friend.profile], [0, 1, 2]);
  try {
    await host.join({ choice: { mode: ModeId.Expedition, map: 0, modifiers: [], difficulty: 0 } });
    const room = host.room!.roomId;
    await friend.join({ room, invite: host.party!.invite });
    await waitFor(() => host.s!.players.length === 2, 'expedition party');
    const { stops } = host.s!.journey!;
    // The opening row always holds one encounter. Its neighbor makes the tie.
    const met = stops.findIndex((s) => s.row === 0 && s.kind === StopId.Encounter);
    const other = met === 2 ? 1 : met + 1;
    host.action({ type: 'route', wave: 1, stop: 7 });
    await waitFor(() => host.errors.some((e) => /road/.test(e)), 'unreachable stop');
    host.action({ type: 'route', wave: 1, stop: met });
    await waitFor(() => friend.s!.journey!.votes[host.profile.id] === met, 'replicated vote');
    assert.ok(friend.s!.journey!.closes);
    assert.deepEqual(friend.s!.journey!.path, []);
    friend.action({ type: 'route', wave: 1, stop: other });
    await waitFor(() => host.s!.journey!.path.length && friend.s!.journey!.path.length, 'party decision');
    const taken = Math.min(met, other);
    assert.deepEqual(friend.s!.journey!.path, [taken]);
    assert.deepEqual(friend.s!.journey!.votes, {});
    assert.equal(friend.s!.phase, 'prep');
    if (taken === met) {
      await waitFor(() => host.own!.stop?.encounter !== undefined && friend.own!.stop, 'private offers');
      host.action({ type: 'deal', wave: 1, choice: 2 });
      await waitFor(() => host.own!.stop!.taken === 2, 'answer');
      assert.equal(friend.own!.stop!.taken, undefined);
    }
    const visit = structuredClone(host.own!.stop);
    await host.room!.leave(false);
    await waitFor(() => friend.s!.players.some((m) => !m.connected), 'reserved seat');
    await host.join({ room });
    assert.deepEqual(host.own!.stop, visit);
    assert.deepEqual(host.s!.journey, friend.s!.journey);
    for (const bot of [host, friend]) bot.action({ type: 'ready', wave: 1, choice: true });
    await waitFor(() => host.s!.phase === 'combat' && friend.s!.phase === 'combat', 'the first fight');
    assert.deepEqual(friend.errors, []);
    console.log('Verified an Expedition vote, a private answer and a reconnect on the road');
  } finally {
    await Promise.all([host.room?.leave(), friend.room?.leave()]);
  }
}
// Clears are seeded in the runner's disposable database, never in an ordinary local game.
if (process.env.NODE_ENV === 'test') await testJourney();
else console.log('Skipped the Expedition vote. It needs the integration runner.');
