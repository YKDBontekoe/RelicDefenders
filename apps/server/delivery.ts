import type { WeaponHits } from '../../packages/contracts';
import { packPrivate } from '../../packages/contracts/private';
import { wireProfile } from '../../packages/db/profiles';
import type { Client } from '@colyseus/core';
import { encode } from '@msgpack/msgpack';
import { delta, gridEnemies, privateDelta } from '../../packages/contracts/patch';
import type { FrontierParty } from './frontier';
import type { Mission } from '../../packages/sim';
import type { Snapshot } from '../../packages/sim/types';
import type { Member } from './registry';
import { sentTraffic } from './observability/traffic';
import { metrics } from './metrics';

/** Unsent bytes at which a viewer stops receiving updates, and at which they resume. */
const congestedAt = 64 * 1024;
const drainedAt = 8 * 1024;

/** Control messages and private updates count application bytes only. A transport failure never retries a committed transaction. */
export function sendMessage(client: Client, type: string, payload: unknown): boolean {
  try {
    client.send(type, payload);
    const size = encode(payload).byteLength;
    metrics.sent(type === 'profile' || type === 'receipt' ? 'private' : 'control', size);
    sentTraffic(client, size);
    return true;
  } catch {
    metrics.deliveryFailures++;
    return false;
  }
}

/** Own keyframe requests and per-viewer replication for one room. Full frames reset the private baseline too. */
export class Delivery {
  private spatialFrames = new WeakMap<Client, Snapshot>();
  private full = new Set<Client>();
  private resync = new Set<Client>();
  private congested = new Set<Client>();
  /** Bytes of a full frame that may still be on their way to a viewer. */
  private catchingUp = new Map<Client, number>();

  constructor(
    private readonly members: Map<string, Member>,
    private readonly party: (c: Client) => void,
    private readonly blocked: (id: string) => boolean,
  ) {}
  get needsFrame() {
    return this.full.size > 0;
  }
  keyframe(c: Client) {
    this.full.add(c);
  }
  forget(c: Client) {
    this.spatialFrames.delete(c);
    this.full.delete(c);
    this.resync.delete(c);
    this.congested.delete(c);
    this.catchingUp.delete(c);
  }
  /** An ordered socket shows old updates before new ones, so a queue on a slow
   * connection becomes lag that never clears. Let it drain, then send one full frame.
   * With hundreds of enemies that frame alone exceeds the limit. Leave room for it, or
   * a slow viewer would trade every later update for yet another full frame. */
  private waiting(c: Client) {
    const unsent = (c.ref as { bufferedAmount?: number } | undefined)?.bufferedAmount ?? 0;
    if (unsent <= drainedAt) this.catchingUp.delete(c);
    const limit = congestedAt + (this.catchingUp.get(c) ?? 0);
    if (unsent <= (this.congested.has(c) ? drainedAt : limit)) {
      this.congested.delete(c);
      return false;
    }
    this.congested.add(c);
    this.full.add(c);
    metrics.congested++;
    return true;
  }
  request(c: Client) {
    const member = this.members.get(c.userData);
    const now = Date.now();
    if (!member || member.client !== c || this.resync.has(c) || now - (member.lastResync ?? 0) < 250) return;
    member.lastResync = now;
    metrics.resyncs++;
    this.full.add(c);
    this.resync.add(c);
  }
  private sendFrame(client: Client, type: 's' | 'd' | 'p' | 'q', bytes: Uint8Array) {
    try {
      client.sendBytes(type, bytes);
      if (type === 's') this.catchingUp.set(client, bytes.byteLength);
      sentTraffic(client, bytes.byteLength);
      metrics.sent(type === 's' || type === 'd' ? 'public' : 'private', bytes.byteLength);
      return true;
    } catch {
      metrics.deliveryFailures++;
      this.full.add(client);
      return false;
    }
  }
  deliver(m: Member) {
    const c = m.client;
    if (!c || m.pending) return false;
    // One authoritative profile covers every ordered receipt since the last frame.
    if (m.dirty) {
      if (!sendMessage(c, 'profile', wireProfile(m.profile))) return false;
      m.dirty = false;
    }
    while (m.receipts.length) {
      if (!sendMessage(c, 'receipt', m.receipts[0])) return false;
      m.receipts.shift();
    }
    return true;
  }

  hits(batches?: Map<string, WeaponHits>) {
    if (!batches) return;
    for (const [id, batch] of batches) {
      const client = this.members.get(id)?.client;
      // The next public update also contains these effects and remains the fallback.
      if (client && !this.full.has(client)) sendMessage(client, 'hits', batch);
    }
  }

  patch(tick: number, sim: Mission, current: Snapshot, prev: Snapshot | undefined, end: boolean) {
    const complete =
      !prev || tick % 300 === 0 || (end && prev?.phase !== current.phase) || prev.map !== current.map;
    let keyframe: Uint8Array | undefined;
    const update = !complete ? encode(delta(prev, current)) : undefined;
    for (const [id, m] of this.members) {
      const c = m.client;
      if (!c || this.waiting(c)) continue;
      if (this.resync.delete(c)) this.party(c);
      if (!m.pending && !this.deliver(m)) {
        this.full.add(c);
        continue;
      }
      const full = this.full.delete(c) || !update;
      const bytes = full ? (keyframe ??= encode(current)) : update;
      if (!this.sendFrame(c, full ? 's' : 'd', bytes)) continue;
      if (full) m.previous = undefined;

      this.privateFrame(id, m, c, sim);
    }
    metrics.patches++;
  }
  /** Shared land has no room-wide frame. Interest and visibility are evaluated per socket. */
  spatial(tick: number, sim: FrontierParty) {
    for (const [id, m] of this.members) {
      const c = m.client;
      if (!c || this.waiting(c)) continue;
      if (this.resync.delete(c)) this.party(c);
      if (!m.pending && !this.deliver(m)) {
        this.full.add(c);
        continue;
      }
      const prev = this.spatialFrames.get(c);
      const full =
        this.full.delete(c) || !prev || tick % 1800 === 0 || prev.config.runId !== sim.config.runId;
      const frame = gridEnemies(sim.frame(id, full ? undefined : prev));
      if (!full && prev?.tick === frame.tick) continue;
      if (!this.sendFrame(c, full ? 's' : 'd', encode(full ? frame : delta(prev, frame)))) continue;
      if (full) m.previous = undefined;
      this.spatialFrames.set(c, frame);
      this.privateFrame(id, m, c, sim);
    }
    metrics.patches++;
  }
  private privateFrame(id: string, m: Member, c: Client, sim: Pick<Mission, 'privateState'>) {
    const state = sim.privateState(id, m.previous);
    // Keep movement, NPC prompts and ability costs live through an outage.
    // Only a committed roll can increase the recipient's secured totals.
    if (m.pending || this.blocked(id)) {
      state.banked = m.confirmed?.banked ?? [];
      state.secured = m.confirmed?.secured;
    } else {
      m.confirmed = { banked: state.banked, secured: state.secured };
    }
    const change = m.previous ? privateDelta(m.previous, state) : packPrivate(state);
    if (change && !this.sendFrame(c, m.previous ? 'q' : 'p', encode(change))) return;
    m.previous = state;
  }
}
