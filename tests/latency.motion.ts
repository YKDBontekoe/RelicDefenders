import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { dist2, HZ } from '../packages/sim/move';
import type { Bot } from './network';

import { loadPrediction } from './client.prediction';
const game = await loadPrediction();
export class Motion {
  readonly ack: number[] = [];
  readonly correction: number[] = [];
  readonly gaps: number[] = [];
  readonly settled: number[] = [];
  readonly rtt: number[] = [];
  private pinging = new Set<Bot>();
  private ping(bot: Bot) {
    if (this.pinging.has(bot)) return;
    this.pinging.add(bot);
    bot.room!.ping((ms) => {
      this.pinging.delete(bot);
      this.rtt.push(ms);
    });
  }
  async move(guest: Bot, leader: Bot, count: number) {
    const room = guest.room!;
    const issued = new Map<number, number>();
    let lastAck = guest.me!.ack;
    let lastUpdate = 0;
    let regression = false;
    let travelled = 0;
    let previous = guest.me!;
    game.resetPrediction();
    game.corrections.length = 0;
    game.profile.value = guest.profile;
    game.pocket.value = guest.own;
    game.receive(guest.s!);
    // Bot has already decoded and applied the ordered public and private
    // patches by the time these additional SDK callbacks run.
    const snapshot = () => {
      const now = performance.now();
      const player = guest.me!;
      game.receive(guest.s!);
      travelled += Math.sqrt(dist2(player, previous));
      previous = player;
      if (lastUpdate) this.gaps.push(now - lastUpdate);
      lastUpdate = now;
      if (player.ack < lastAck) regression = true;
      lastAck = player.ack;
      for (const [seq, when] of issued) {
        if (seq > lastAck) break;
        this.ack.push(now - when);
        issued.delete(seq);
      }
    };
    const personal = () => {
      game.pocket.value = guest.own;
    };
    const remove = [
      room.onMessage('s', snapshot),
      room.onMessage('d', snapshot),
      room.onMessage('p', personal),
      room.onMessage('q', personal),
    ];
    const start = performance.now();
    let frameTime = start;
    const position = () => {
      const now = performance.now();
      const view = game.renderState(guest.s!, now - frameTime, 0, 0);
      frameTime = now;
      return game.localPlayer(view)!;
    };
    try {
      const before = this.ack.length;
      for (let frame = 0; frame < count * 2; frame++) {
        const remaining = start + (frame * 1000) / (HZ * 2) - performance.now();
        if (remaining > 0) await delay(remaining);
        if (frame % 2 === 0) {
          const i = frame / 2;
          const leg = Math.floor(i / 16) % 4;
          const resting = i >= count - 18;
          const x = resting ? 0 : [1, 0, -1, 0][leg];
          const z = resting ? 0 : [0, 1, 0, -1][leg];
          const cmd = game.predict(
            {
              x,
              z,
              yaw: 0,
              pitch: 0,
              sprint: !resting && i % 45 < 24,
              jump: !resting && i % 90 === 8,
              dodge: !resting && i % 90 === 38,
              slide: !resting && i % 90 === 60,
              fire: guest.s!.phase === 'combat' && !resting,
            },
            guest.s!,
          );
          issued.set(cmd.seq, performance.now());
          room.send('i', cmd);
          leader.input({ x: -x, z: -z });
          if (i % 3 === 0) {
            this.ping(guest);
            this.ping(leader);
          }
        }
        const view = position();
        assert.ok(Number.isFinite(view.x + view.y + view.z));
      }
      const deadline = performance.now() + 5000;
      for (;;) {
        const local = Math.sqrt(dist2(position(), guest.me!));
        const peer = leader.s!.players.find((p) => p.id === guest.profile.id)!;
        if (!issued.size && !this.pinging.size && local < 0.01 && dist2(peer, guest.me!) < 0.01 ** 2) {
          this.settled.push(local);
          break;
        }
        assert.ok(performance.now() < deadline, 'Movement did not converge after stopping');
        await delay(16);
      }
      this.correction.push(...game.corrections);
      assert.equal(this.ack.length - before, count);
      assert.ok(!regression && travelled > 1, 'Expected monotonic feedback and authoritative movement');
    } finally {
      for (const off of remove) off();
    }
  }
}
