import assert from 'node:assert/strict';
import { circuitGates, circuitPost, circuitRules } from '../packages/content/frontier/circuits';
import { setTimeout as delay } from 'node:timers/promises';
import { siteAt, villageTrail, type Cell } from '../packages/content/frontier/land';
import { rite, wardenAt } from '../packages/content/frontier/trails';
import { tales } from '../packages/content/frontier/tales';
import type { FrontierIntent } from '../packages/sim/types';
import { estateOrder, leaveThroughRowan } from './frontier.ally';
import { waitFor } from './network';
import { engage } from './party.driver';

const hero = await leaveThroughRowan(3);
let room = hero.room!;
const info = () => hero.own!.frontier!;
const pos = () => hero.me!;
const distance = (q: Cell) => Math.hypot(pos().x - q.x, pos().z - q.z);

const ask = (action: FrontierIntent, expected = true) => estateOrder(hero, action, expected);

async function reach(q: Cell, tolerance = 1.04) {
  const time = Date.now();
  try {
    while (distance(q) > tolerance) {
      if (Date.now() - time > 21000)
        throw Error(
          'Road blocked at ' +
            Math.round(pos().x) +
            ',' +
            Math.round(pos().z) +
            ' heading to ' +
            q.x +
            ',' +
            q.z,
        );
      assert.equal(pos().state, 'alive');
      const d = Math.max(2.4, distance(q));
      hero.input({ x: (q.x - pos().x) / d, z: (q.z - pos().z) / d, sprint: d > 6 });
      await delay(33);
    }
  } finally {
    hero.input({});
  }
  await delay(220);
}
async function findKey() {
  const coffer = siteAt(hero.s!.frontier!.land.seed, { x: -1, z: 0 })!;
  const search = { type: 'search', site: coffer.id } as const;
  await ask(search, false);
  assert.equal(info().estate.seals, undefined);
  await reach(coffer);
  const before = hero.profile.money.gold;
  assert.match(await ask(search), /Key seal 1\/6/);
  await waitFor(() => hero.profile.money.gold >= before + 10, 'coffer payout');
  const reward = hero.profile.money.gold;
  assert.equal(info().estate.seals, 1);
  const id = room.roomId;
  await room.leave(false);
  await hero.join({ room: id });
  room = hero.room!;
  await waitFor(() => hero.own?.frontier?.estate.seals === 1, 'seal on return');
  assert.ok(distance(coffer) < 4);
  assert.match(await ask(search, false), /already/);
  assert.equal(hero.profile.money.gold, reward);
  await reach({ x: 0, z: -6 });
  console.log('The coffer awarded one Key seal. Returning kept both the mark and the search cooldown.');
}

async function story() {
  const start = hero.profile.money.gold;
  const seed = hero.s!.frontier!.land.seed;
  const village = siteAt(seed, { x: 0, z: -4 })!;
  assert.equal(village.name, tales[0].home);
  const { hunt, shrine } = villageTrail(seed, village);
  const warden = wardenAt(seed, village);
  const street = village.z - 2;
  const talk = { type: 'warden', site: village.id } as const;
  await ask(talk, false);
  await ask({ type: 'ride', mount: 0 });
  await reach({ x: 7.89, z: village.z + 24 }, 2.1);
  if (pos().riding != null) await ask({ type: 'ride', mount: null });
  await reach({ x: 8.21, z: street });
  await reach({ x: village.x, z: street });
  await ask({ type: 'discover', site: village.id });
  await reach({ x: warden.x + 1, z: warden.z });
  assert.match(await ask(talk), /Last Chime/);
  console.log('Rode from Greenvale, earned the marker and accepted the errand.');
  await reach({ x: 8, z: street });
  await reach({ x: shrine.x + 7, z: street });
  for (const r of rite(seed, shrine)) {
    await reach(r);
    await ask({ type: 'attune', site: shrine.id, stone: r.stone });
  }
  assert.ok(info().estate.errands?.[0].shrine);
  assert.ok(!info().estate.errands?.[0].hunt);
  console.log('All three runes lit and the shrine reward committed.');
  await ask({ type: 'travel', to: village.id });
  await waitFor(() => distance(village) < 6, 'return to the market');
  await reach({ x: village.x, z: street });
  await reach({ x: hunt.x - 8, z: street });
  const cache = () => info().caches?.some((q) => q.id === hunt.id);
  const fight = setInterval(() => engage([hero]), 33);
  try {
    await waitFor(() => cache() || pos().state === 'dead', 'clearing the Bell Thieves', 42000);
  } finally {
    clearInterval(fight);
    hero.input({});
  }
  assert.equal(pos().state, 'alive');
  assert.ok(cache());
  await reach(hunt);
  await waitFor(() => !info().combat, 'securing the strongbox', 15000);
  await ask({ type: 'plunder', site: hunt.id });
  await waitFor(() => !cache(), 'cache claimed');
  await ask({ type: 'plunder', site: hunt.id }, false);
  assert.ok(info().estate.errands?.[0].hunt);
  console.log('Cleared the camp through weapon input and claimed the strongbox once.');
  await ask({ type: 'travel', to: village.id });
  await waitFor(() => distance(village) < 6, 'return to Hearthcross');
  await reach({ x: warden.x + 1, z: warden.z });
  const purse = hero.profile.money.gold;
  assert.match(await ask(talk), /bell can ring/);
  await waitFor(() => hero.profile.money.gold === purse + tales[0].gold, 'quest payout');
  assert.ok(info().estate.rewards.includes('bell'));
  assert.equal(info().estate.errands?.length, 0);
  await ask(talk, false);
  assert.equal(hero.profile.money.gold, start + 8 + 12 + tales[0].gold);
  console.log('Tamsin handed over the bell design. Earned 44 gold from the shrine, camp and hand-in.');
  const flag = circuitPost(seed, village);
  const gates = circuitGates(seed, village);
  await reach({ x: flag.x, z: street });
  await reach(flag);
  const wallet = hero.profile.money.gold;
  const record = { type: 'finishCircuit', site: village.id } as const;
  await ask({ type: 'circuit', site: village.id, mount: 1 });
  await waitFor(() => info().circuit && pos().riding === 1, 'saddled up');
  await ask(record, false);
  for (const [i, gate] of gates.entries()) {
    await reach(gate, 1.3);
    await waitFor(() => info().circuit?.gate === i + 1, 'gate ' + (i + 1));
  }
  assert.ok(info().circuit?.finish);
  await ask(record);
  await waitFor(() => hero.profile.money.gold === wallet + circuitRules.gold, 'rider payout');
  await ask(record, false);
  assert.equal(info().estate.rides?.[0]?.mount, 1);
  assert.equal(info().circuit, undefined);
  console.log(
    'Completed Windmill Dash on the Frost elk. The server accepted the time and paid the first-clear reward once.',
  );
}
try {
  await findKey();
  await story();
} finally {
  await room.leave();
}
