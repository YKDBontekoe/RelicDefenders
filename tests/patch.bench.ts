/**
 * Run with node --import tsx tests/patch.bench.ts [seconds per scene] [--crowd].
 * Compare full and delta payload on the same sequence of snapshots.
 * CPU timers exclude simulation, cloning, transport and the full-frame
 * comparator. The observer decodes and applies packets like the game client.
 */
import assert from 'node:assert/strict';
import { cpus, platform, arch } from 'node:os';
import { decode, encode } from '@msgpack/msgpack';
import { packPrivate, unpackPrivate, type PrivateFrame } from '../packages/contracts/private';
import {
  applyDelta,
  applyPrivateDelta,
  delta,
  privateDelta,
  type Patch,
  type PrivatePatch,
} from '../packages/contracts/patch';
import { HZ, initPhysics, type PrivateState, type Snapshot } from '../packages/sim';
import { revision } from '../scripts/revision';
import { raidFrames, type Frame } from './patch.fixture';

await initPhysics();
const seconds = Number(process.argv[2] ?? 30);
assert.ok(Number.isInteger(seconds) && seconds >= 10);
const warmup = 2;
const percentile = (v: number[], p: number) => Number(v[Math.floor(p * (v.length - 1))].toFixed(3));
const scenarios = [
  [1, 25, 0],
  [4, 100, 0],
  [8, 100, 0],
  [8, 200, 0],
  [8, 200, 96],
];
const crowds = [350, 500, 1000].map((foes) => [8, foes, 0]);

function bench(players: number, foes: number, receipts: number) {
  let previous: Frame | undefined, client: Snapshot | undefined, pocket: PrivateState | undefined;
  const assemble: number[] = [],
    receive: number[] = [];
  let publicBytes = 0,
    privateBytes = 0,
    fullBytes = 0,
    peakBytes = 0;
  let fullCount = 0,
    silent = 0,
    packets = 0;
  const frameCount = (seconds * HZ) / 2;
  for (const frame of raidFrames(((seconds + warmup) * HZ) / 2, foes, players, receipts)) {
    const { world, pockets } = frame;
    const measured = world.tick > warmup * HZ;
    const first = world.players[0].id;
    const start = performance.now();
    const keyframe = !previous || world.tick % 300 === 0;
    const common = previous && !keyframe ? encode(delta(previous.world, world)) : undefined;
    let baseline: Uint8Array | undefined,
      publicPacket: Uint8Array | undefined,
      privatePacket: Uint8Array | undefined;
    for (const [id, value] of pockets) {
      const before = keyframe ? undefined : previous?.pockets.get(id);
      const pub = before && common ? common : (baseline ??= encode(world));
      const change = before ? privateDelta(before, value) : packPrivate(value);
      const priv = change ? encode(change) : undefined;
      if (first === id) {
        publicPacket = pub;
        privatePacket = priv;
      }
      if (measured) {
        packets++;
        if (!before) fullCount++;
        if (!priv) silent++;
        publicBytes += pub.byteLength;
        privateBytes += priv?.byteLength ?? 0;
        peakBytes = Math.max(peakBytes, pub.byteLength + (priv?.byteLength ?? 0));
      }
    }
    const done = performance.now();
    assert.ok(publicPacket);
    const data = decode(publicPacket);
    if (keyframe) client = data as Snapshot;
    else {
      const next = applyDelta(client!, data as Patch);
      assert.ok(next);
      client = next;
    }
    if (privatePacket) {
      const value = decode(privatePacket);
      pocket = keyframe
        ? unpackPrivate(value as PrivateFrame)
        : applyPrivateDelta(pocket!, value as PrivatePatch);
    }
    const read = performance.now();
    if (measured) {
      assemble.push(done - start);
      receive.push(read - done);
      // Transmit one full public and one full private state to each connected
      // player on each sample for the comparison, using the exact same combat.
      fullBytes += encode(world).byteLength * pockets.size;
      for (const state of pockets.values()) fullBytes += encode(packPrivate(state)).byteLength;
    }
    if (world.tick % HZ === 0) {
      assert.deepEqual(client, decode(encode(world)));
      assert.deepEqual(pocket, decode(encode(pockets.get(first))));
    }
    previous = frame;
  }
  assert.equal(assemble.length, frameCount);
  assert.equal(receive.length, frameCount);
  assert.equal(fullCount, players * Math.floor((seconds + warmup) / 10) + (players > 1 ? 1 : 0));
  assert.ok(privateBytes > 0 && publicBytes > 0 && privateBytes + publicBytes < fullBytes);
  for (const values of [assemble, receive]) values.sort((a, b) => a - b);
  const rate = (bytes: number) => Number((bytes / (1024 * players * seconds)).toFixed(1));
  return {
    players,
    foes,
    receipts,
    frames: frameCount,
    fullCount,
    full: rate(fullBytes),
    public: rate(publicBytes),
    private: rate(privateBytes),
    combined: rate(publicBytes + privateBytes),
    savedPct: Number((100 * (1 - (privateBytes + publicBytes) / fullBytes)).toFixed(1)),
    peakKiB: Number((peakBytes / 1024).toFixed(1)),
    silentPct: Number(((100 * silent) / packets).toFixed(1)),
    send50: percentile(assemble, 0.5),
    send95: percentile(assemble, 0.95),
    send99: percentile(assemble, 0.99),
    read50: percentile(receive, 0.5),
    read95: percentile(receive, 0.95),
    read99: percentile(receive, 0.99),
  };
}
console.log({
  revision: revision(),
  host: cpus()[0]?.model,
  platform: platform() + ' ' + arch(),
  node: process.version,
  seconds,
  warmup,
  tickRate: HZ,
  replicationRate: HZ / 2,
  heroesPerPlayer: 4,
  units: 'milliseconds, KiB/s per viewer, peak KiB per update',
});
const data = (process.argv.includes('--crowd') ? crowds : scenarios).map(([players, foes, receipts]) =>
  bench(players, foes, receipts),
);
console.table(data);
