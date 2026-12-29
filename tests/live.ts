import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { verifyVesper } from './network.vesper';
import { Bot, origin, waitFor } from './network';
import { unlockCampaign } from './campaign.fixture';
import { collectBoss, defend, engage, equipAfterVictory } from './party.driver';
import { ModeId, RegionId } from '../packages/content/ids';

async function returnTogether(party: Bot[]) {
  const [host, member] = party;
  const current = host.party!;
  const home = {
    mode: ModeId.Headquarters,
    map: RegionId.Headquarters,
    modifiers: [],
    difficulty: 0,
    scaling: current.choice.scaling ?? 'open',
  };
  host.room!.send('propose', home);
  await waitFor(() => member.party?.proposal?.by === host.profile.id, 'leader proposes headquarters');
  member.room!.send('vote', false);
  await waitFor(() => party.every((p) => !p.party?.proposal), 'declined trip');
  assert.ok(party.every((p) => p.s?.phase === 'victory'));
  member.room!.send('propose', home);
  await waitFor(
    () => party.every((p) => p.party?.proposal?.by === member.profile.id),
    'member proposes headquarters',
  );
  for (const p of party) if (p !== member) p.room!.send('vote', true);
  await waitFor(
    () => party.every((p) => p.s?.phase === 'fortress' && p.party?.home?.id === current.leader),
    'returning to headquarters',
  );
  for (const p of party) {
    assert.equal(p.party!.id, current.id);
    assert.equal(p.party!.visibility, current.visibility);
    assert.equal(p.party!.size, party.length);
    assert.equal(p.s!.players.length, party.length);
  }
  console.log('Verified leader and teammate votes, decline and unanimous return to Headquarters');
}

const count = Number(process.argv[2] || 4),
  mode = Number(process.argv[3] || 2);
const party = await Promise.all(Array.from({ length: count }, (_, i) => new Bot().create(i)));
const a = party[0];
const choice = { mode, map: 0, difficulty: 0, modifiers: [] };
try {
  if (mode !== 0)
    await unlockCampaign(
      party.map((p) => p.profile),
      mode === 3 || mode === 4 ? [0, 3, 7] : [0],
    );
  await a.join({ choice: count === 8 ? { ...choice, mode: 7, map: 10 } : choice });
  const room = a.room!.roomId;
  await Promise.all(party.slice(1).map((p) => p.join({ room, invite: a.party!.invite })));
  await waitFor(() => party.every((p) => p.s?.players.length === count), 'party');
  if (count === 8) {
    assert.ok(party.every((p) => p.party?.home?.id === a.profile.id));
    console.log('Eight players at HQ');
    a.room!.send('propose', choice);
    await waitFor(() => party.every((p) => p.party?.proposal), 'proposal');
    party.slice(1).forEach((p) => p.room!.send('vote', true));
    await waitFor(() => party.every((p) => p.s?.phase === 'prep'), 'vote and transfer');
  }
  const runId = a.s!.config.runId;
  let wave = 0,
    batched = 0,
    quietSince = 0;
  const start = Date.now();
  while (Date.now() - start < 1000 * 60 * (mode === 0 ? 25 : mode === 4 ? 65 : 10)) {
    const s = a.s!;
    if (s.phase === 'victory' || s.phase === 'defeat') break;
    if (s.phase === 'prep' && s.wave !== wave) {
      wave = s.wave;
      console.log({
        wave,
        map: s.map,
        tick: s.tick,
        health: s.objectives.map((o) => o.hp),
        cores: s.objectives.length,
        errors: a.errors.slice(-3),
      });
      await defend(party);
      party.forEach((p) => p.action({ type: 'ready', wave, choice: true }));
    } else if (s.phase === 'postmatch') {
      await collectBoss(party);
      await equipAfterVictory(a);
      party.forEach((p) => p.action({ type: 'ready', phase: 'postmatch', wave: s.wave, choice: true }));
      await waitFor(() => party.every((p) => p.s?.phase === 'victory'), 'everyone ready for victory', 10000);
    } else if (s.phase === 'combat') {
      engage(party);
    }
    if (s.phase !== 'combat' || s.toSpawn || !s.enemies.length) quietSince = s.tick;
    if (++batched % 500 === 0 && s.tick - quietSince > 1200)
      console.log(
        'Wave tail',
        s.map,
        s.enemies.slice(0, 12).map((e) => [e.kind, e.boss, e.lane, e.x, e.z, e.hp, e.hidden]),
      );
    if (batched % 500 === 0)
      console.log(
        'Tick',
        s.tick,
        'live enemies',
        s.enemies.length,
        'still to spawn',
        s.toSpawn,
        'HP',
        s.objectives.map((o) => o.hp),
      );
    await delay(66);
  }
  const elapsed = (Date.now() - start) / 1000;
  console.log({
    phase: a.s!.phase,
    elapsed,
    simHz: a.s!.tick / elapsed,
    patchHz: a.patches / elapsed,
    bytesPerSec: a.bytes / elapsed,
  });
  await waitFor(
    () => party.every((p) => p.receipts.some((r) => r.result === a.s!.phase)),
    'durable settlements',
    10000,
  );
  assert.equal(a.s!.phase, 'victory');
  if (party.length > 1) await returnTogether(party);
  if (party.length > 1) await verifyVesper(party[1], party[0]);
  const items = new Set<string>();
  for (const p of party) {
    const { profile } = await p.api('session', {});
    assert.equal(profile.records.filter((r: { runId: string }) => r.runId === runId).length, 1);
    assert.ok(profile.items.length >= 4);
    assert.equal(p.receipts.filter((r) => r.result === 'victory').length, 1);
    assert.ok(p.receipts.some((r) => r.result === 'pickup'));
    for (const g of profile.items) {
      assert.ok(!items.has(g.id));
      items.add(g.id);
    }
  }
  console.log(
    'Verified private rewards for ' +
      count +
      ' players. ' +
      items.size +
      ' distinct gear IDs including starters.',
  );
  console.log(await (await fetch(origin + '/metrics')).text());
} finally {
  await Promise.all(party.flatMap((p) => (p.room ? [p.room.leave()] : [])));
}
