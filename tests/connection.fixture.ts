import { decode, encode } from '@msgpack/msgpack';
import { applyDelta, delta, type Patch } from '../packages/contracts/patch';
import { Mission, type Input, type Snapshot } from '../packages/sim';
import { HZ } from '../packages/sim/move';
import { basicHero, config } from './sim.fixture';
import { fixture } from './progress.fixture';
import type { loadPrediction } from './client.prediction';

/** A repeatable random stream so every connection profile replays exactly. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Connection {
  /** One-way delay and uniform extra delay in milliseconds. */
  delay: number;
  jitter: number;
  /** Chance per message of a retransmission stall, and its length in milliseconds. */
  stall?: number;
  stallMs?: number;
  /** Browser clock speed relative to the server. */
  drift?: number;
  seconds?: number;
  seed?: number;
  fps?: number;
}

/** An ordered WebSocket: a late message holds up everything behind it. */
class Link<T> {
  private readonly queue: { at: number; data: T }[] = [];
  private last = 0;
  constructor(
    private readonly net: Connection,
    private readonly roll: () => number,
  ) {}
  send(now: number, data: T) {
    const { delay, jitter, stall = 0, stallMs = 0 } = this.net;
    const at = now + delay + this.roll() * jitter + (this.roll() < stall ? stallMs : 0);
    this.last = Math.max(this.last, at);
    this.queue.push({ at: this.last, data });
  }
  receive(now: number) {
    const ready: T[] = [];
    while (this.queue.length && this.queue[0].at <= now) ready.push(this.queue.shift()!.data);
    return ready;
  }
}

const percentile = (rows: number[], p: number) =>
  rows.length ? rows.toSorted((a, b) => a - b)[Math.min(rows.length - 1, Math.floor(rows.length * p))] : 0;

/** Play a real mission through a simulated connection on a virtual clock. The
 * local hero steers in turns and a peer runs in a straight line and back. */
export function playConnection(game: Awaited<ReturnType<typeof loadPrediction>>, net: Connection) {
  const { drift = 1, seconds = 60, fps = 60 } = net;
  const roll = random(net.seed ?? 7);
  const mission = new Mission(config());
  mission.join('p', 'Ash', [basicHero()]);
  mission.join('peer', 'Rowan', [basicHero(1)]);
  const up = new Link<Input>(net, roll);
  const down = new Link<Uint8Array>(net, roll);
  game.resetPrediction();
  game.profile.value = { ...fixture().p, id: 'p' };
  game.pocket.value = mission.privateState('p');
  let base = mission.roomSnapshot();
  let shown: Snapshot = structuredClone(base);
  game.receive(shown, 0);
  const sent = new Map<number, number>();
  const waits: number[] = [];
  const snaps: number[] = [];
  const peerSpeeds: number[] = [];
  let tick = 0,
    peerSeq = 0,
    inputs = 0,
    fraction = 0,
    lastFrame = 0;
  let prior: { x: number; z: number } | undefined;
  const steer = (n: number): Omit<Input, 'seq'> => {
    // Run, turn, stop and look around as a player does. Every rest trims the
    // server queue, so each new run has to cope with the connection again.
    const turn = Math.floor(n / 24) % 5;
    return {
      x: [1, 0, -1, 0, 0][turn],
      z: [0, 1, 0, -1, 0][turn],
      yaw: Math.sin(n / 17) * 0.6,
      pitch: 0,
      sprint: n % 96 < 48,
      jump: n % 100 === 40,
      dodge: n % 140 === 90,
      fire: n % 70 > 50,
    };
  };
  try {
    for (let ms = 1; ms <= seconds * 1000; ms++) {
      for (const input of up.receive(ms)) {
        mission.input('p', input);
        sent.set(input.seq, sent.get(input.seq) ?? ms);
      }
      if (Math.floor((ms * HZ) / 1000) > tick) {
        tick++;
        const lane = Math.floor(tick / 60) % 2 ? 1 : -1;
        mission.input('peer', { seq: ++peerSeq, x: lane, z: 0, yaw: 0, pitch: 0 });
        mission.step();
        if (tick % 2 === 0) {
          const next = mission.roomSnapshot();
          const ack = next.players[0].ack;
          for (const [seq, at] of sent)
            if (seq <= ack) {
              waits.push(ms - at);
              sent.delete(seq);
            }
          down.send(ms, encode(delta(base, next)));
          base = next;
        }
      }
      for (const bytes of down.receive(ms)) {
        shown = applyDelta(shown, decode(bytes) as Patch)!;
        game.receive(shown, ms);
        snaps.push(game.corrections.at(-1) ?? 0);
      }
      if (Math.floor((ms * fps) / 1000) === Math.floor(((ms - 1) * fps) / 1000)) continue;
      const dt = ms - lastFrame;
      lastFrame = ms;
      const due = game.advanceInputs(fraction, dt * drift);
      fraction = due.fraction;
      for (let i = 0; i < due.count; i++) up.send(ms, game.predict(steer(inputs++), shown));
      const view = game.renderState(shown, dt, 0, 0, { fraction, input: steer(inputs) }, ms);
      const peer = view.players.find((p) => p.id === 'peer')!;
      if (prior && ms > 3000) {
        peerSpeeds.push((Math.hypot(peer.x - prior.x, peer.z - prior.z) * 1000) / dt);
      }
      prior = { x: peer.x, z: peer.z };
    }
  } finally {
    mission.dispose();
  }
  return {
    /** Metres of prediction correction: the total, and the largest single one. */
    corrected: snaps.reduce((a, b) => a + b, 0),
    largest: Math.max(...snaps),
    /** Milliseconds an input waits on the server before it is confirmed. */
    waitP95: percentile(waits, 0.95),
    /** Share of display frames where the running peer stood still, and their top speed. */
    frozen: peerSpeeds.filter((v) => v < 0.5).length / peerSpeeds.length,
    peerSpeed: Math.max(...peerSpeeds),
  };
}
