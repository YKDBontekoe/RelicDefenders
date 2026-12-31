import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { Atmosphere, loopSeconds } from '../apps/client/play/atmosphere';
import { margin } from '../apps/client/play/soundtrack';
import {
  beds,
  calls,
  landmarkCues,
  landscape,
  surroundings,
  type Surroundings,
} from '../apps/client/play/surroundings';
import { realms } from '../apps/client/render/core/realms';
import { maps } from '../packages/content';
import { biomeAt, terrainSeed } from '../packages/content/frontier/land';
import type { FrontierView } from '../packages/sim/types';
import { combatState } from './client.fixture';

const folder = 'apps/client/public/audio/places/';
const names = (plan: Surroundings) => Object.keys(plan.beds);

await test('every loop and call is published once, within the download budget', () => {
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.mp3'));
  const wanted = [
    ...beds.map((b) => b + '.mp3'),
    ...Object.entries(calls).flatMap(([name, takes]) =>
      Array.from({ length: takes }, (_, i) => `calls/${name}-${i}.mp3`),
    ),
  ];
  assert.deepEqual(files.sort(), wanted.sort());
  for (const bed of beds) assert.ok(statSync(`${folder}${bed}.mp3`).size < 400_000, bed);
});

await test('every place source has an author, a page, a free license and a digest', () => {
  const sources = JSON.parse(readFileSync('assets/places.json', 'utf8')) as Record<
    string,
    { author: string; page: string; license: string; files: Record<string, string> }
  >;
  for (const [id, { author, page, license, files }] of Object.entries(sources)) {
    assert.ok(author && page.startsWith('https://') && license.startsWith('CC0 1.0'), id);
    assert.ok(Object.values(files).length > 0, id);
    for (const digest of Object.values(files)) assert.match(digest, /^[0-9a-f]{64}$/);
  }
});

await test('each landscape and each mission has a place of its own', () => {
  assert.equal(landmarkCues.length, realms.length);
  assert.equal(new Set(realms.map((_, i) => names(landscape(i))[0])).size, realms.length);
  const s = combatState();
  s.phase = 'prep';
  const first = maps.slice(0, 10).map((_, map) => names(surroundings({ ...s, map }, s.players[0]))[0]);
  assert.ok(first.every(Boolean));
  assert.equal(new Set(first).size, 10);
});

await test('fighting lowers the place and stops the distant calls', () => {
  const s = combatState();
  s.phase = 'prep';
  const calm = surroundings(s, s.players[0]);
  assert.ok(calm.calls.length && calm.every > 0);
  s.phase = 'combat';
  const fight = surroundings(s, s.players[0]);
  assert.ok(fight.beds.meadow! < calm.beds.meadow! / 2 && fight.beds.meadow! > 0);
  assert.equal(fight.calls.length, 0);
  // Reading a place must not change the shared table.
  s.phase = 'prep';
  assert.deepEqual(surroundings(s, s.players[0]), calm);
});

await test('the fortress follows its weather setting', () => {
  const s = combatState();
  s.phase = 'fortress';
  assert.deepEqual(
    [0, 1, 2, 3, 99].map((weather) => names(surroundings(s, s.players[0], weather))[0]),
    ['courtyard', 'rain', 'frost', 'night', 'courtyard'],
  );
});

await test('the Open World follows the biome, the water and the weather of a siege', () => {
  const s = combatState();
  s.phase = 'prep';
  const p = s.players[0];
  const land = { seed: 4, version: 2 };
  const world = { land, assaults: [], holdings: [], sites: [] } as unknown as FrontierView;
  s.frontier = world;
  const seen = new Map<number, string[]>();
  const seed = terrainSeed(land);
  let banks = 0;
  for (let x = -1500; x <= 1500; x += 30)
    for (let z = -1500; z <= 1500; z += 30) {
      const found = names(surroundings(s, Object.assign(p, { x, z })));
      seen.set(biomeAt(seed, x, z), found.slice(0, 1));
      if (found.includes('river')) banks++;
    }
  assert.equal(new Set([...seen.values()].flat()).size, 6);
  assert.ok(banks > 0);
  const siege = { owner: 'x', combat: false, participants: [{ id: p.id }], risks: ['storm'] };
  s.frontier = { ...world, assaults: [siege] } as unknown as FrontierView;
  assert.deepEqual(names(surroundings(s, p)), ['storm']);
  siege.risks = ['night'];
  assert.deepEqual(names(surroundings(s, p)), ['night']);
  siege.combat = true;
  assert.equal(surroundings(s, p).calls.length, 0);
});

await test('moving on fades the old place, and a late download never starts', async () => {
  const started: { loop: boolean; at: number[] }[] = [];
  const stopped: number[] = [];
  const asked: string[] = [];
  const pending: (() => void)[] = [];
  const param = () => ({ value: 1, cancelScheduledValues() {}, setTargetAtTime() {} });
  const node = () => ({ gain: param(), pan: param(), connect: (n: unknown) => n, disconnect() {} });
  const context = {
    currentTime: 10,
    createGain: node,
    createStereoPanner: node,
    createBufferSource() {
      const source = {
        ...node(),
        loop: false,
        playbackRate: param(),
        start: (...at: number[]) => started.push({ loop: source.loop, at }),
        stop: (at: number) => stopped.push(at),
      };
      return source;
    },
    decodeAudioData: () => Promise.resolve({ duration: 30.2 }),
  };
  const timers = new Map<number, () => void>();
  let clock = 0;
  const before = { window: globalThis.window, fetch: globalThis.fetch };
  Object.assign(globalThis, {
    window: {
      setTimeout(run: () => void) {
        timers.set(++clock, run);
        return clock;
      },
      clearTimeout: (id: number) => timers.delete(id),
    },
    fetch(path: string) {
      asked.push(path);
      return new Promise((done) =>
        pending.push(() => done({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) })),
      );
    },
  });
  const settle = async () => {
    for (const done of pending.splice(0)) done();
    await new Promise((done) => setImmediate(done));
  };
  try {
    const sound = new Atmosphere(context as unknown as BaseAudioContext, {} as AudioNode);
    sound.update(landscape(0));
    sound.update(landscape(0));
    assert.deepEqual(asked, ['/audio/places/meadow.mp3']);
    sound.update(landscape(1));
    await settle();
    // Only the second landscape starts. The first arrived after the player had left.
    assert.equal(started.length, 1);
    const [, offset] = started[0].at;
    assert.ok(started[0].loop && offset >= margin && offset < margin + loopSeconds);
    assert.equal(timers.size, 1);
    [...timers.values()][0]();
    await settle();
    assert.equal(started.length, 2);
    assert.ok(!started[1].loop && asked.at(-1)!.startsWith('/audio/places/calls/'));
    sound.update();
    assert.equal(stopped.length, 1);
    assert.ok(stopped[0] > 12);
    timers.clear();
  } finally {
    Object.assign(globalThis, before);
  }
});
