import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { abilities } from '../packages/content';
import { contactMix } from '../apps/client/play/combatMix';
import { effectTakes } from '../apps/client/play/effectTakes';
import { RecordedBank } from '../apps/client/play/recordedBank';
import { samples } from '../apps/client/play/weaponBank';
import type { Effect } from '../packages/sim/types';
import { combatState } from './client.fixture';

const folder = 'apps/client/public/audio/effects/';

void test('every weapon, contact and ability has published recordings within the download budget', () => {
  const files = Object.entries(effectTakes).flatMap(([name, takes]) =>
    Array.from({ length: takes }, (_, i) => `${name}-${i}.mp3`),
  );
  assert.deepEqual(readdirSync(folder).sort(), files.sort());
  for (const name of samples) assert.ok(effectTakes[name], name);
  for (const id of abilities.keys()) assert.ok(effectTakes['ability' + id], abilities[id].name);
  const bytes = files.reduce((sum, file) => sum + statSync(folder + file).size, 0);
  assert.ok(bytes < 2.5e6, 'effects download ' + bytes);
});

void test('every source recording names its author, page and CC0 release', () => {
  const packs = JSON.parse(readFileSync('assets/effects.json', 'utf8')) as Record<
    string,
    { author: string; license: string; page: string; files: Record<string, string> }
  >;
  for (const [id, pack] of Object.entries(packs)) {
    assert.ok(pack.author && pack.page.startsWith('https://'), id);
    assert.equal(pack.license, 'CC0 1.0', id);
    assert.ok(Object.keys(pack.files).length, id + ' is unused');
    for (const hash of Object.values(pack.files)) assert.match(hash, /^[0-9a-f]{64}$/);
  }
});

const summon = (extra: Partial<Effect>): Effect => ({
  id: 3,
  start: 20,
  end: 30,
  x: 0,
  y: 0,
  z: 0,
  kind: 'summon',
  cueKind: 'ability',
  owner: 'a',
  element: 0,
  radius: 1,
  hostile: false,
  ...extra,
});

void test('each ability casts with its own recording and keeps a generated fallback', () => {
  const listener = Object.assign(combatState().players[0], { x: 0, y: 0, z: 0, yaw: 0 });
  const heard = (fx: Effect) => contactMix(listener, [fx], 0, 20);
  assert.equal(heard(summon({ ability: 0 }))[0].recording, 'ability0');
  assert.equal(heard(summon({ ability: 0 }))[0].sample, 'orb');
  assert.equal(heard(summon({ ultimate: 28 }))[0].recording, 'ability28');
  assert.equal(heard(summon({ cueKind: 'companion' }))[0].recording, undefined);
  // A frost cast and the frost explosion it causes are different recordings, so both play.
  const pair = [summon({ ability: 4, element: 2 }), summon({ id: 4, kind: 'explosion', element: 2 })];
  assert.equal(contactMix(listener, pair, 0, 20).length, 2);
});

async function bank(available: (url: string) => boolean) {
  const original = globalThis.fetch;
  let incomplete = 0,
    decoded = 0;
  globalThis.fetch = (url: string | URL | Request) =>
    Promise.resolve(
      available(url as string) ? new Response(new Uint8Array(8)) : new Response('', { status: 404 }),
    );
  const context = {
    decodeAudioData: () => Promise.resolve({ take: decoded++ }),
  } as unknown as BaseAudioContext;
  try {
    const recorded = new RecordedBank(context, () => incomplete++);
    await new Promise((done) => setTimeout(done, 150));
    return { recorded, missing: () => incomplete, decoded: () => decoded };
  } finally {
    globalThis.fetch = original;
  }
}

void test('takes rotate and casts unpack once, on first use', async () => {
  const { recorded, missing, decoded } = await bank(() => true);
  assert.equal(missing(), 0);
  const eager = decoded();
  const heard = Array.from({ length: effectTakes.rifle }, () => recorded.take('rifle'));
  assert.equal(new Set(heard).size, effectTakes.rifle);
  assert.equal(recorded.take('rifle'), heard[0]);
  assert.ok(recorded.holds('ability4') && !recorded.take('ability4'));
  const cast = await recorded.unpack('ability4');
  assert.ok(cast && !recorded.holds('ability4'));
  assert.equal(recorded.take('ability4'), cast);
  assert.equal(decoded(), eager + 1);
});

void test('a failed download asks for the generated effects and keeps the rest', async () => {
  const { recorded, missing } = await bank((url) => !url.includes('/rifle-'));
  assert.equal(missing(), 1);
  assert.equal(recorded.take('rifle'), undefined);
  assert.ok(recorded.take('shotgun'));
});
