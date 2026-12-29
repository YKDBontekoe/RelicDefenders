import type { Client } from '@colyseus/core';
import { indoorMaps, maps, battlefield, defenses, difficulties, ModeId } from '../../../packages/content';
import { HZ, type Config, type Mission, type Snapshot } from '../../../packages/sim';
import { log } from '../log';
import { rooms } from '../registry';
import { measure } from './measurements';
import { participants, pseudonym } from './tracing';
import { trackTraffic } from './traffic';

for (const { name: map } of [...maps, ...indoorMaps]) measure.visits.initialize({ map });
for (const { name: difficulty } of difficulties) {
  for (const { name: map } of [...maps, ...indoorMaps]) measure.starts.initialize({ map, difficulty });
  for (const result of ['victory', 'defeat', 'aborted']) measure.results.initialize({ result, difficulty });
}
for (const { name: defence } of defenses) measure.towers.initialize({ defence });

function entities() {
  return { enemies: 0, towers: 0, projectiles: 0, drops: 0, effects: 0 };
}

/** Summarize the latest successful replication. A scrape must never step or clone a live mission. */
export function currentBattles() {
  const totals = entities();
  let connected = 0,
    parties = 0,
    matches = 0;
  for (const { diagnostics, members } of rooms.values()) {
    if (!members.size) continue;
    parties++;
    connected += diagnostics.seats.size;
    if (diagnostics.running) matches++;
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += diagnostics.counts[key];
  }
  const total = Object.values(totals).reduce((a, b) => a + b, connected);
  return { ...totals, entities: total, connected, parties, matches };
}

function placements(s: Snapshot, prev?: Snapshot) {
  for (const [id, report] of Object.entries(s.reports)) {
    const before = prev?.reports[id]?.deployments;
    for (const { kind, placed } of report.deployments ?? []) {
      const count = placed - (before?.find((row) => row.kind === kind)?.placed ?? 0);
      if (count > 0) measure.towers.record(count, { defence: defenses[kind]?.name ?? 'other' });
    }
  }
}

/** Per-room diagnostics keep only numeric workload and short-lived session aliases.
 * Match IDs identify missions, while the party stays intact through travel. */
export class Battle {
  readonly seats = new Map<Client, { session: string; detach: () => void }>();
  counts = entities();
  running = false;
  private identity = { room: '', match: '' };
  private traffic = { incoming: 0, outgoing: 0 };
  private startTick?: number;
  private waveTick?: number;
  private labels = { map: '', difficulty: '' };
  private lastMap?: number;
  private tick = 0;
  private tickMax = 0;
  private sampled = 0;

  begin(room: string, config: Config) {
    this.finish('aborted');
    this.identity = { room, match: config.runId };
    this.lastMap = undefined;
    this.counts = entities();
    this.traffic.incoming = this.traffic.outgoing = 0;
    this.sampled = this.tickMax = this.tick = 0;
    this.running = config.mode !== ModeId.Headquarters;
    this.labels = {
      map: battlefield(config.map, config.mode)?.name ?? 'Headquarters',
      difficulty: difficulties[Math.min(config.difficulty, difficulties.length - 1)].name,
    };
    for (const { session } of this.seats.values()) {
      participants.set(session, this.identity);
      log('member_join', { ...this.identity, session });
    }
  }

  join(client: Client, authId: string, reconnect: boolean) {
    const session = pseudonym(authId);
    this.seats.set(client, { session, detach: trackTraffic(client, this.traffic) });
    participants.set(session, this.identity);
    measure.connection.record(1, { event: reconnect ? 'reconnected' : 'joined' });
    log(reconnect ? 'reconnected' : 'member_join', {
      ...this.identity,
      session,
      tick: this.tick,
      players: this.seats.size,
    });
  }

  leave(client: Client, interrupted: boolean) {
    const seat = this.seats.get(client);
    if (!seat) return;
    seat.detach();
    this.seats.delete(client);
    if (participants.get(seat.session) === this.identity) participants.delete(seat.session);
    measure.connection.record(1, { event: interrupted ? 'interrupted' : 'left' });
    log(interrupted ? 'interrupted' : 'member_leave', {
      ...this.identity,
      session: seat.session,
      tick: this.tick,
      players: this.seats.size,
    });
  }

  step(sim: Mission, hold: boolean, tick: number) {
    if (tick % 17 || sim.status.phase !== 'combat') return sim.step(hold);
    const sample = { now: () => performance.now(), spawn: 0, ai: 0, path: 0, towers: 0, projectiles: 0 };
    sim.step(hold, sample);
    for (const stage of ['spawn', 'ai', 'path', 'towers', 'projectiles'] as const)
      measure.stage.record(sample[stage], { stage });
  }

  elapsed(duration: number) {
    this.tickMax = Math.max(this.tickMax, duration);
  }

  frame(s: Snapshot, prev: Snapshot | undefined, drops: number) {
    this.tick = s.tick;
    this.counts.enemies = s.enemies.length;
    this.counts.towers = s.towers.length;
    this.counts.projectiles = s.projectiles.length;
    this.counts.effects = s.effects.length;
    this.counts.drops = drops;
    if (s.config.mode === ModeId.Headquarters) return;
    placements(s, prev);
    const changed = s.phase !== prev?.phase || s.wave !== prev?.wave || s.map !== prev?.map;
    if (changed || s.tick - this.sampled >= 10 * HZ) {
      this.timeline(s, changed);
      this.tickMax = 0;
      this.traffic.incoming = this.traffic.outgoing = 0;
      this.sampled = s.tick;
    }
  }

  private timeline(s: Snapshot, changed: boolean) {
    const { tick, wave, phase, map } = s;
    if (changed && this.waveTick !== undefined) {
      measure.wave.record((tick - this.waveTick) / HZ);
      this.waveTick = undefined;
    }
    if (phase === 'combat' && this.waveTick === undefined) {
      this.waveTick = tick;
      if (map !== this.lastMap) {
        this.lastMap = map;
        measure.visits.record(1, { map: battlefield(map, s.config.mode)?.name ?? 'other' });
      }
      if (this.startTick === undefined) {
        this.startTick = tick;
        measure.starts.record(1, this.labels);
      }
    }
    log(changed ? 'match_phase' : 'match_sample', {
      ...this.identity,
      ...this.counts,
      ...this.traffic,
      tick,
      wave,
      map,
      phase,
      mode: s.config.mode,
      difficulty: s.config.difficulty,
      players: this.seats.size,
      tickMax: this.tickMax,
      elapsed: (tick - this.sampled) / HZ,
    });
    if (phase === 'postmatch' || phase === 'victory') this.finish('victory');
    if (phase === 'defeat') this.finish('defeat');
  }

  private finish(result: 'victory' | 'defeat' | 'aborted') {
    this.running = false;
    this.waveTick = undefined;
    if (this.startTick === undefined) return;
    const elapsed = (this.tick - this.startTick) / HZ;
    measure.duration.record(elapsed);
    measure.results.record(1, { result, difficulty: this.labels.difficulty });
    log('match_end', { ...this.identity, phase: result, elapsed, tick: this.tick, players: this.seats.size });
    this.startTick = undefined;
  }

  close() {
    this.finish('aborted');
    for (const client of this.seats.keys()) this.leave(client, false);
  }
}
