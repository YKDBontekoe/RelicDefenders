import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { abilities, defenses } from '../packages/content';
import { DefenseId } from '../packages/content/ids';
import { contactMix } from '../apps/client/play/combatMix';
import { soundFor } from '../apps/client/play/audioEffects';
import { DefenseSound } from '../apps/client/play/defenseSound';
import { effectTakes } from '../apps/client/play/effectTakes';
import { RecordedBank } from '../apps/client/play/recordedBank';
import { samples } from '../apps/client/play/weaponBank';
import type { Effect, Tower } from '../packages/sim/types';
import { combatState } from './client.fixture';

const folder = 'apps/client/public/audio/effects/';

void test('every weapon, contact, ability and defense has published recordings within the download budget', () => {
  const files = Object.entries(effectTakes).flatMap(([name, takes]) =>
    Array.from({ length: takes }, (_, i) => `${name}-${i}.mp3`),
  );
  assert.deepEqual(readdirSync(folder).sort(), files.sort());
  for (const name of samples) assert.ok(effectTakes[name], name);
  for (const id of abilities.keys()) assert.ok(effectTakes['ability' + id], abilities[id].name);
  for (const id of defenses.keys()) assert.ok(effectTakes['defense' + id], defenses[id].name);
  const bytes = files.reduce((sum, file) => sum + statSync(folder + file).size, 0);
  assert.ok(bytes < 3.5e6, 'effects download ' + bytes);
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

const post = (id: number, kind: number, x = 3, owner = 'a') => ({ id, kind, x, y: 0, z: 0, owner }) as Tower;
const report = (id: number, tower: number, kind: Effect['kind'] = 'shot', start = 20): Effect =>
  summon({ id, tower, kind, start, cueKind: undefined });
/** What the listener hears from these defenses in one update. */
function hear(towers: Tower[], effects: Effect[], tick = 20, sound = new DefenseSound()) {
  const s = combatState();
  const listener = Object.assign(s.players[0], { x: 0, y: 0, z: 0, yaw: 0, id: 'a' });
  return sound.sample(listener, { ...s, tick, towers, effects }, 0);
}

void test('each defense fires with its own recording from where it stands', () => {
  for (const kind of defenses.keys()) {
    const effect = kind === DefenseId.VolatileMine ? 'explosion' : 'shot';
    const [event, ...rest] = hear([post(1, kind)], [report(5, 1, effect)]);
    assert.equal(event.recording, 'defense' + kind);
    assert.ok(event.pan > 0 && !rest.length);
    assert.equal(soundFor(report(5, 1, effect)), undefined, 'the general cue stays silent');
  }
  // A spire discharges with a bolt. That is not a spell cast by a hero.
  const listener = Object.assign(combatState().players[0], { x: 0, y: 0, z: 0, yaw: 0 });
  assert.deepEqual(contactMix(listener, [report(5, 1, 'bolt')], 0, 20), []);
  assert.equal(contactMix(listener, [summon({ kind: 'bolt' })], 0, 20)[0].sample, 'lightning');
});

void test('a crowded base keeps to the nearest of each kind and three kinds at a time', () => {
  const towers = [8, 8, 12, 5, 4].map((kind, i) => post(i + 1, kind, 14 - 2 * i));
  const effects = towers.map((t, i) => report(i + 5, t.id));
  const heard = hear(towers, effects);
  assert.deepEqual(
    heard.map((e) => e.recording),
    ['defense4', 'defense5', 'defense12'],
  );
  assert.ok(heard[0].gain > heard[1].gain && heard[1].gain > heard[2].gain);
  assert.ok(hear([post(1, 8, 3, 'b')], [report(5, 1)])[0].gain < hear([post(1, 8)], [report(5, 1)])[0].gain);
  assert.deepEqual(hear([post(1, 8, 60)], [report(5, 1)]), [], 'out of earshot');
  // The shell sounds when it leaves. Its blast belongs to the place it lands.
  assert.deepEqual(hear([post(1, DefenseId.Mortar)], [report(5, 1, 'explosion')]), []);
});

void test('the same kind of defense rests briefly, and a new battle starts fresh', () => {
  const sound = new DefenseSound();
  const at = (tick: number) => hear([post(1, 8)], [report(tick, 1, 'shot', tick)], tick, sound).length;
  assert.deepEqual([at(200), at(202), at(204)], [1, 0, 1]);
  sound.reset();
  assert.equal(at(20), 1);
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
  // Two shots in the same frame wait for one unpacking, then alternate.
  const pair = await Promise.all([recorded.unpack('defense8'), recorded.unpack('defense8')]);
  assert.ok(pair[0] && pair[1] && pair[0] !== pair[1]);
  assert.equal(decoded(), eager + 1 + effectTakes.defense8);
});

void test('a failed download asks for the generated effects and keeps the rest', async () => {
  const { recorded, missing } = await bank((url) => !url.includes('/rifle-'));
  assert.equal(missing(), 1);
  assert.equal(recorded.take('rifle'), undefined);
  assert.ok(recorded.take('shotgun'));
});
