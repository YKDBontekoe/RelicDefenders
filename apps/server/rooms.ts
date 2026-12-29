import { log } from './log';
import { ModeId } from '../../packages/content/ids';
import { RuleError } from '../../packages/progression/loot';
import { randomBytes } from 'node:crypto';
import { Room, matchMaker, type Client, type AuthContext, CloseCode } from '@colyseus/core';
import { roomLimit } from '../../packages/content';
import type { Party, RoomInfo, RunChoice, Proposal } from '../../packages/contracts';
import { Delivery, sendMessage } from './delivery';
import { Relay } from './relay';
import { active, rooms, type Host, type Ticket, type Member, type Service } from './registry';
import { validateChoice } from './admission';
import {
  inspection,
  campaignAccess,
  campaignLock,
  previewLoot,
  toLoadout,
  type Inspection,
  type Profile,
  type Realm,
} from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { inputSchema, actionSchema, type Reward, type Snapshot } from '../../packages/sim/types';
import { metrics } from './metrics';
import { startFixedSteps } from './timestep';
import { allowed, content, reconnectGraceMs } from './config';

export { active, rooms } from './registry';
export { validateChoice } from './admission';
export { requireStation, validateStation } from './stations';

const inviteLifetime = 30 * 60_000;
let service: Service;
/** Bind the room dependencies once before allowing the matchmaker to accept seats. */
export function registerGame(s: Service) {
  service = s;
  matchMaker.defineRoomType('siege', Siege);
}
const invitation = () => randomBytes(20).toString('base64url');
function canTravel(state: Snapshot) {
  return (
    state.phase === 'fortress' ||
    state.phase === 'victory' ||
    state.phase === 'defeat' ||
    (state.phase === 'prep' && state.wave === 1)
  );
}
/** Own the authoritative mission, per-viewer baselines and travel votes for a single party. Keep reservations and recovery state across socket changes. */
export class Siege extends Room {
  host!: Host;
  invite = invitation();
  private rotateAt = Date.now() + inviteLifetime;
  members = new Map<string, Member>();
  private sim!: Mission;
  private home?: Inspection;
  private last?: Snapshot;

  private readonly relay = new Relay(this.members, () => this.party());
  private readonly delivery = new Delivery(
    this.members,
    (c) => this.party(c),
    (id) => this.game.settlements.blocked(id, this.host.realm),
  );
  private proposal?: Proposal;
  private transitioning = false;
  private commits = new Set<Promise<void>>();
  private previousStep = 0;
  private stopSteps?: () => void;
  private phaseEnded = false;
  private disposed = false;
  private starting = Date.now();
  private closeAt?: number;
  private maintenance = false;
  private travelEpoch = 0;
  private occupied = new Set<string>();

  constructor(
    private readonly game: Service = service,
    private readonly startSteps = startFixedSteps,
  ) {
    super();
  }

  talkingTo(player: string, realm: Realm) {
    if (
      this.disposed ||
      this.transitioning ||
      this.host.realm !== realm ||
      this.host.config.mode !== ModeId.Headquarters ||
      !this.members.get(player)?.client
    )
      return;
    return this.sim.talkingTo(player);
  }
  info(): RoomInfo {
    const { owner, realm, config, visibility } = this.host;
    const { mode, map, difficulty, modifiers, scaling } = config;
    return {
      id: this.roomId,
      host: this.members.get(owner)?.profile.name || 'Party',
      leader: owner,
      realm,
      visibility,
      choice: { mode, map, difficulty, modifiers, scaling },
      size: this.members.size,
      limit: roomLimit(mode),
      phase: this.last?.phase || (mode === ModeId.Headquarters ? 'fortress' : 'prep'),
      wave: this.last?.wave || 1,
    };
  }
  visibleTo(player: string, blocked: string[]) {
    return (
      this.members.has(player) ||
      ![...this.members].some(([id, m]) => m.blocked.includes(player) || blocked.includes(id))
    );
  }
  checkEntry(ticket: Ticket, social: { friends: { id: string }[]; blocked: { id: string }[] }) {
    const { playerId } = ticket;
    if (
      this.disposed ||
      this.game.draining() ||
      this.transitioning ||
      this.phaseEnded ||
      this.members.size >= roomLimit(this.host.config.mode) ||
      !this.visibleTo(
        playerId,
        social.blocked.map((p) => p.id),
      )
    )
      throw new RuleError('This party is unavailable.');
    if (!this.members.size) {
      if (this.host.owner !== playerId || !this.starting) throw new RuleError('Party expired.');
      return;
    }
    if (this.host.visibility === 'friends' && !social.friends.some((p) => p.id === this.host.owner))
      throw new RuleError('This party is open to friends of the leader.');
    if (this.host.visibility === 'private' && (Date.now() >= this.rotateAt || ticket.invite !== this.invite))
      throw new RuleError('Ask the party for a current invitation to join.');
  }
  private access(extra?: Profile) {
    const roster = Array.from(this.members.values(), (m) => m.profile);
    if (extra) roster.push(extra);
    return campaignAccess(...roster);
  }
  checkCampaign(joiner: Profile) {
    const access = this.access(joiner);
    const config = this.host.config;
    const locked = campaignLock(access, config, this.members.size > 0);
    if (locked) throw new RuleError(locked);
    // A late seat may join a different stronghold than the starting one.
    // Re-check the current region at both reservation and socket admission.
    const current = this.sim.snapshot().map;
    if (current !== config.map && !access.cleared.includes(current))
      throw new RuleError('Clear the party’s current region in Campaign first.');
    return access;
  }
  private rotateInvite() {
    this.invite = invitation();
    this.rotateAt = Date.now() + inviteLifetime;
  }
  updateBlocks(player: string, ids: string[]) {
    this.relay.updateBlocks(player, ids);
  }
  private party(target?: Client) {
    const info = this.info();
    const campaign = this.access();
    for (const [id, { client }] of this.members) {
      if (!client || (target && client !== target)) continue;
      const data: Party = {
        ...info,
        maintenance: this.maintenance
          ? {
              seconds:
                this.closeAt === undefined
                  ? undefined
                  : Math.max(0, Math.ceil((this.closeAt - Date.now()) / 1000)),
            }
          : undefined,
        campaign,
        invite: this.invite,
        proposal: this.proposal,
        home: this.relay.blocked(id, this.host.owner) ? undefined : this.home,
        voice: this.relay.peers(id),
      };
      if (this.host.config.mode === ModeId.Headquarters) this.sim.setDecor(id, data.home?.home.decor);
      sendMessage(client, 'party', data);
    }
  }
  private player(c: Client): string {
    return c.userData;
  }
  private reject(c: Client, message: string) {
    metrics.rejected++;
    sendMessage(c, 'reject', message);
  }
  private notice(message: string) {
    for (const { client } of this.members.values()) if (client) sendMessage(client, 'reject', message);
  }
  override onCreate(options: { host: Host }) {
    this.host = options.host;
    this.maxClients = 8;
    this.maxMessagesPerSecond = 100;
    this.autoDispose = false;
    this.sim = new Mission(options.host.config);
    rooms.set(this.roomId, this);
    log('room_open', { room: this.roomId });

    const receive = this.relay.bind(
      (name, handler) => this.onMessage(name, handler),
      () => this.disposed,
    );
    receive('i', (c, data) => {
      const r = inputSchema.safeParse(data);
      if (!r.success || this.transitioning || !this.sim.input(this.player(c), r.data)) metrics.rejected++;
    });
    receive('a', (c, data) => {
      const r = actionSchema.safeParse(data);
      if (!r.success || this.transitioning) return this.reject(c, 'Invalid command.');
      if (this.game.draining() && this.sim.beforeFirstWave && r.data.type === 'ready')
        return this.reject(c, 'Update pending. Return to headquarters or camp.');
      const error = this.sim.action(this.player(c), r.data);
      if (error) return this.reject(c, error);
      this.settle();
    });
    receive('resync', (c) => this.delivery.request(c));
    receive('propose', (c, options) => {
      if (this.transitioning || this.proposal || this.commits.size)
        return this.reject(c, 'A vote or reward is still pending.');
      if (!canTravel(this.sim.snapshot()))
        return this.reject(c, 'Finish this encounter or leave the party first.');
      try {
        const config = validateChoice(options);
        if (this.game.draining() && config.mode !== ModeId.Headquarters)
          return this.reject(c, 'Update pending. Only travel to headquarters is available.');
        const { mode, map, difficulty, modifiers, scaling } = config;
        const locked = campaignLock(this.access(), config, this.members.size > 1);
        if (locked) return this.reject(c, locked);
        if (
          this.player(c) !== this.host.owner &&
          (scaling ?? 'open') !== (this.host.config.scaling ?? 'open')
        )
          return this.reject(c, 'Only the party leader can change level scaling.');
        if (this.members.size > roomLimit(mode))
          return this.reject(c, 'This activity needs a smaller party.');
        this.proposal = {
          by: this.player(c),
          choice: { mode, map, difficulty, modifiers, scaling },
          yes: [],
          expires: Date.now() + 30000,
        };
        this.vote(c, true);
      } catch {
        this.reject(c, 'Invalid destination.');
      }
    });
    receive('vote', (c, data) => {
      if (typeof data === 'boolean') this.vote(c, data);
    });
    this.onMessage('*', (c) => this.reject(c, 'Unknown message.'));
    // This is the room's only mission loop. Colyseus continues to manage its
    // ordinary patch timer and clock independently of our binary snapshots.
    this.stopSteps = this.startSteps(
      (tick) => {
        if (this.autoBatchMessages) this.batchMessages(() => this.runTick(tick));
        else this.runTick(tick);
      },
      (count) => {
        if (this.previousStep) metrics.dropped += count;
      },
    );
  }
  override async onAuth(_c: Client, options: Ticket, ctx: AuthContext) {
    if (
      !allowed(ctx.headers.get('origin')) ||
      !Number.isFinite(options.expires) ||
      options.expires <= Date.now() ||
      this.host.realm !== options.realm
    )
      return false;
    const user = await this.game.authenticate(ctx.headers).catch(() => undefined);
    if (!user || user.authId !== options.authId || user.playerId !== options.playerId) return false;
    return { player: options.playerId };
  }
  override async onJoin(c: Client, options: Ticket) {
    const id = options.playerId,
      realm = this.host.realm;
    if (this.occupied.has(id) || this.members.get(id)?.client || (active.has(id) && active.get(id) !== this))
      throw Error('You already have an active connection.');
    const saved = this.members.get(id);
    if (saved && saved.expires <= Date.now()) {
      this.expire(id);
      this.party();
      throw Error('Reconnect reservation expired.');
    }
    this.occupied.add(id);
    active.set(id, this);
    try {
      await this.game.settlements.wait(id, realm, this.members.has(id));
      const [loaded, social] = await Promise.all([
        this.game.store.profile(id, realm),
        this.game.store.social(id, realm),
      ]).catch(() => {
        // Colyseus may forward a join exception's message to the socket.
        throw Error('Could not load this character. Try again shortly.');
      });
      const old = this.members.get(id);
      const profile = old && old.profile.revision > loaded.revision ? old.profile : loaded;
      if (this.disposed || this.transitioning || !profile.deck.length || active.get(id) !== this)
        throw Error('Cannot enter this party.');
      if (old) {
        this.sim.reconnect(id);
        this.sim.rename(id, profile.name);
      } else {
        this.checkEntry(options, social);
        const access = this.checkCampaign(profile);
        this.sim.join(id, profile.name, toLoadout(profile));
        this.sim.shareRegions(access.cleared);
      }
      const member: Member = old ?? {
        profile,
        blocked: [],
        expires: Infinity,
        pending: 0,
        dirty: true,
        receipts: [],
      };
      member.client = c;
      member.expires = Infinity;
      member.blocked = social.blocked.map((x) => x.id);
      member.profile = profile;
      member.dirty = true;
      member.previous = undefined;
      member.lastResync = undefined;
      c.userData = id;
      this.members.set(id, member);
      this.pickup(profile);
      if (this.host.owner === id) this.updateHome();
      this.delivery.keyframe(c);
      this.party();
      this.delivery.deliver(member);
    } finally {
      if (!this.members.has(id) && active.get(id) === this) active.delete(id);
      this.occupied.delete(id);
    }
  }
  private pickup(p: Profile) {
    this.sim.setAutoPickup(
      p.id,
      (loot) =>
        p.pickup === 0 ||
        (p.pickup < 8 && previewLoot(p, loot, this.host.config.difficulty).tier >= p.pickup),
    );
  }
  // A fresh seat repeats authentication on reconnect. Keep the simulation slot
  // and towers during the grace period independently of the transport.
  override onLeave(c: Client, code?: number) {
    const id = this.player(c),
      m = this.members.get(id);
    if (!m || m.client !== c) return;
    this.relay.leave(id);
    this.delivery.forget(c);
    this.proposal = undefined;
    m.client = undefined;
    m.previous = undefined;
    if (code === CloseCode.CONSENTED || code === CloseCode.SERVER_SHUTDOWN) this.expire(id);
    else {
      m.expires = Date.now() + reconnectGraceMs;
      this.sim.disconnect(id);
    }
    this.party();
  }
  private expire(id: string) {
    this.sim.leave(id);
    this.settle();
    this.members.delete(id);
    if (active.get(id) === this) active.delete(id);
    this.proposal = undefined;
    if (this.host.owner === id && this.members.size) {
      this.host.owner = this.members.keys().next().value!;
      this.rotateInvite();
      this.updateHome();
    }
    if (!this.members.size) this.starting = 0;
  }
  private updateHome() {
    const profile = this.members.get(this.host.owner)?.profile;
    this.home = profile && this.host.config.mode === ModeId.Headquarters ? inspection(profile) : undefined;
  }
  refresh(p: Profile, notify = false) {
    const m = this.members.get(p.id);
    if (!m || this.host.realm !== p.realm || m.profile.revision >= p.revision) return;
    const renamed = m.profile.name !== p.name;
    m.profile = p;
    if (renamed) this.sim.rename(p.id, p.name);
    this.pickup(p);
    if (notify) {
      m.dirty = true;
      if (this.phaseEnded && m.client) this.delivery.keyframe(m.client);
    }
    let homeChanged = false;
    if (this.host.config.mode === ModeId.Headquarters && !this.transitioning) {
      this.sim.updateDeck(p.id, toLoadout(p));
      if (p.id === this.host.owner) {
        const previous = this.home;
        this.updateHome();
        homeChanged = JSON.stringify(previous) !== JSON.stringify(this.home);
      }
    }
    if (p.id === this.host.owner && (renamed || homeChanged)) this.party();
  }
  private vote(c: Client, yes: boolean) {
    const vote = this.proposal;
    if (!vote || this.transitioning) return;
    if (
      !yes ||
      (this.game.draining() && vote.choice.mode !== ModeId.Headquarters) ||
      vote.expires <= Date.now()
    ) {
      this.proposal = undefined;
      this.party();
      return;
    }
    const id = this.player(c);
    if (vote.yes.includes(id)) return;
    vote.yes.push(id);
    if (![...this.members].every(([id, m]) => m.client && vote.yes.includes(id))) {
      this.party();
      return;
    }
    if (this.commits.size || this.occupied.size || !canTravel(this.sim.snapshot())) {
      this.proposal = undefined;
      this.party();
      return this.reject(c, 'The party or encounter changed. Start another vote when ready.');
    }
    void this.travel(vote.choice);
  }
  private async travel(choice: RunChoice) {
    const epoch = this.travelEpoch;
    this.transitioning = true;
    this.proposal = undefined;
    const roster = [...this.members.entries()].map(([id, m]) => ({ id, client: m.client }));
    let next: Mission | undefined;
    try {
      const config = validateChoice(choice);
      const profiles = await Promise.all(
        roster.map(async ({ id }) => {
          await this.game.settlements.wait(id, this.host.realm);
          return this.game.store.profile(id, this.host.realm);
        }),
      );
      if (
        this.disposed ||
        (config.mode !== ModeId.Headquarters && (this.game.draining() || epoch !== this.travelEpoch)) ||
        this.commits.size ||
        profiles.length > roomLimit(config.mode) ||
        profiles.length !== this.members.size ||
        roster.some(({ id, client }) => !client || client !== this.members.get(id)?.client) ||
        !canTravel(this.sim.snapshot())
      )
        throw Error('Party changed.');
      const current = profiles.map((p) => {
        const member = this.members.get(p.id)!;
        if (!this.delivery.deliver(member)) throw Error('Delivery pending.');
        return member.profile.revision > p.revision ? member.profile : p;
      });
      const access = campaignAccess(...current);
      const locked = campaignLock(access, config, current.length > 1);
      if (locked) return this.notice(locked);
      next = new Mission(config);
      for (const p of current) next.join(p.id, p.name, toLoadout(p));
      next.shareRegions(access.cleared);
      this.sim.dispose();
      this.sim = next;
      next = undefined;
      this.host.config = config;
      this.last = undefined;
      this.phaseEnded = false;
      for (const p of current) {
        const m = this.members.get(p.id)!;
        m.profile = p;
        m.previous = undefined;
        m.confirmed = undefined;
        m.dirty = true;
        this.pickup(p);
        this.delivery.keyframe(m.client!);
        this.delivery.deliver(m);
      }
      this.updateHome();
    } catch {
      next?.dispose();
      if (!this.disposed) this.notice('Party or vault changed. Try a new vote.');
    } finally {
      this.transitioning = false;
      if (!this.disposed) this.party();
    }
  }
  private settle() {
    for (const reward of this.sim.drainRewards()) {
      const member = this.members.get(reward.playerId);
      if (!member) throw Error('Reward has no participant.');
      member.pending++;
      const work = this.game.settlements
        .submit({
          realm: this.host.realm,
          season: member.profile.season,
          reward: { ...reward, contentRevision: content },
        })
        .then((p) => this.committed(member, reward, p))
        .catch(() => {
          // The database queue owns recovery. Never replay a transaction due
          // to a notification failure.
          metrics.deliveryFailures++;
          log('delivery_error', { room: this.roomId });
          if (member.client)
            sendMessage(member.client, 'reject', 'Refresh the vault to check your latest rewards.');
        })
        .finally(() => {
          member.pending--;
          this.commits.delete(work);
        });
      this.commits.add(work);
    }
  }
  recoverReward(reward: Reward, p: Profile) {
    if (this.host.realm !== p.realm || this.host.config.runId !== reward.config.runId) return;
    const member = this.members.get(p.id);
    if (!member) return;
    this.committed(member, reward, p);
    if (member.client) this.delivery.keyframe(member.client);
  }
  private committed(m: Member, reward: Reward, p: Profile | null) {
    if (this.disposed || m !== this.members.get(reward.playerId)) return;
    if (!p) {
      if (m.client)
        sendMessage(m.client, 'reject', 'The vault is recovering. Check your rewards after reconnecting.');
      return;
    }
    if (p.revision >= m.profile.revision) {
      m.profile = p;
      m.dirty = true;
      this.pickup(p);
    }
    // The victory snapshot waits for outstanding writes. A held reward can
    // recover later without another phase change, so republish shared
    // access when settlement succeeds, including on recovery.
    if (reward.config.mode === ModeId.Campaign && reward.result === 'victory') this.party();
    const { key, result, xp, gold, crystals, essence, valor } = reward;
    m.receipts.push({ key, result, xp, gold, crystals, essence, valor, count: reward.loot.length });
  }
  updateMaintenance(now = Date.now()) {
    if (this.disposed) return;
    const draining = this.game.draining();
    const eligible =
      draining &&
      (this.host.config.mode === ModeId.Headquarters || this.phaseEnded || this.sim.beforeFirstWave);
    if (this.maintenance === draining && eligible === (this.closeAt !== undefined)) return;
    if (draining && !this.maintenance) {
      this.travelEpoch++;
      if (this.proposal?.choice.mode !== ModeId.Headquarters) this.proposal = undefined;
    }
    this.maintenance = draining;
    this.closeAt = eligible ? now + 60_000 : undefined;
    this.party();
  }

  private canClose(now: number) {
    // Keep stepping while writes are outstanding. In particular a held grant
    // can recover after its submit promise has resolved.
    return (
      this.closeAt !== undefined &&
      now >= this.closeAt &&
      !this.occupied.size &&
      !this.transitioning &&
      !this.commits.size &&
      !this.game.writing?.() &&
      ![...this.members.keys()].some((id) => this.game.settlements.blocked(id, this.host.realm))
    );
  }
  private runTick(tick: number) {
    const now = Date.now();
    if (this.disposed) return;
    this.updateMaintenance(now);
    if (this.canClose(now)) {
      this.disposed = true;
      void this.disconnect(CloseCode.SERVER_SHUTDOWN).catch(() => {
        metrics.deliveryFailures++;
        log('delivery_error', { room: this.roomId });
      });
      return;
    }
    for (const [id, m] of this.members)
      if (now >= m.expires && !this.occupied.has(id)) {
        this.expire(id);
        this.party();
      }
    if (!this.members.size && !this.occupied.size && !this.commits.size && now - this.starting > 20000) {
      this.disposed = true;
      void this.disconnect().catch(() => {
        metrics.deliveryFailures++;
        log('delivery_error', { room: this.roomId });
      });
      return;
    }
    if (!this.clients.length || !this.members.size || this.transitioning) {
      this.previousStep = 0;
      return;
    }
    if (now >= this.rotateAt) {
      this.rotateInvite();
      this.party();
    }
    if (this.proposal && this.proposal.expires <= now) {
      this.proposal = undefined;
      this.party();
    }
    const start = performance.now();
    if (this.previousStep && start - this.previousStep > 60) metrics.late++;
    this.previousStep = start;
    if (!this.phaseEnded) {
      this.sim.step(this.maintenance);
      this.settle();
    }
    if (tick % 2 === 0 && (!this.phaseEnded || this.delivery.needsFrame)) this.patch(tick);
    metrics.measure(performance.now() - start);
  }
  private patch(tick: number) {
    const current = this.sim.snapshot(),
      prev = this.last;
    const end = current.phase === 'defeat' || current.phase === 'victory';
    if (end && this.commits.size) return;
    this.phaseEnded = end;
    this.delivery.patch(tick, this.sim, current, prev, end);
    this.last = current;
    if (this.proposal && !canTravel(current)) this.proposal = undefined;
    if (prev?.phase !== current.phase || current.wave !== prev?.wave) this.party();
  }
  override async onDispose() {
    this.disposed = true;
    this.stopSteps?.();
    this.stopSteps = undefined;
    rooms.delete(this.roomId);
    log('room_close', { room: this.roomId });
    // Shutdown also owns disconnected seats still inside the reconnect grace
    // period. Finalize them before releasing their room or disposing physics.
    for (const id of this.members.keys()) this.expire(id);
    await Promise.all(this.commits);
    this.sim.dispose();
  }
}
