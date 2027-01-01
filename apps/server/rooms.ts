import { gridEnemies } from '../../packages/contracts/patch';
import { overflowLock } from '../../packages/progression/recycle';
import { publicError } from './security';
import { Battle } from './observability/battle';
import { measure } from './observability/measurements';
import { log } from './log';
import { ModeId } from '../../packages/content/ids';
import { missionLoot, RuleError } from '../../packages/progression/loot';
import { randomBytes } from 'node:crypto';
import { Room, matchMaker, type Client, type AuthContext, CloseCode } from '@colyseus/core';
import { FacilityId, roomLimit } from '../../packages/content';
import {
  canTravel,
  switchedParty,
  type Party,
  type RoomInfo,
  type RunChoice,
  type Proposal,
} from '../../packages/contracts';
import { Delivery, sendMessage } from './delivery';
import { Relay } from './relay';
import { active, rooms, type Host, type Ticket, type Member, type Service } from './registry';
import { FrontierParty } from './frontier';
import { validateChoice, partySettings, worldLock } from './admission';
import {
  inspection,
  campaignAccess,
  campaignLock,
  toLoadout,
  type Inspection,
  type Profile,
  type Realm,
} from '../../packages/progression';
import type { Mission } from '../../packages/sim';
import { liveMission } from './mission';
import {
  inputSchema,
  actionSchema,
  frontierSchema,
  type Config,
  type Input,
  type Reward,
  type Snapshot,
} from '../../packages/sim/types';
import { metrics } from './metrics';
import { startFixedSteps } from './timestep';
import { stirs, idleAfterMs } from './playtime';
import { allowed, content, readySeconds, reconnectGraceMs } from './config';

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
/** Own the authoritative mission, per-viewer baselines and travel votes for a single party. Keep reservations and recovery state across socket changes. */
export class Siege extends Room {
  readonly diagnostics = new Battle();
  host!: Host;
  invite = invitation();
  private rotateAt = Date.now() + inviteLifetime;
  members = new Map<string, Member>();
  private sim!: Mission | FrontierParty;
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
  private timedAt = Date.now();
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

  private createMission(config: Config) {
    const locked = worldLock(this.game, this.host.realm, config);
    if (locked) throw new RuleError(locked);
    if (config.mode === ModeId.Frontier) return new FrontierParty(this.game.frontier!, config);
    return liveMission(config, readySeconds);
  }
  talkingTo(player: string, realm: Realm) {
    if (
      this.disposed ||
      this.transitioning ||
      this.host.realm !== realm ||
      this.sim instanceof FrontierParty ||
      this.host.config.mode !== ModeId.Headquarters ||
      !this.members.get(player)?.client
    )
      return;
    return this.sim.talkingTo(player);
  }
  info(viewer?: string): RoomInfo {
    const { owner, realm, config, visibility } = this.host;
    const { mode, map, difficulty, modifiers, scaling } = config;
    const host = this.members.get(owner)?.profile.name || 'Party';
    const status = this.sim.status;
    return {
      id: this.roomId,
      name: this.host.name || host + '’s party',
      host,
      leader: owner,
      realm,
      visibility,
      choice: { mode, map, difficulty, modifiers, scaling },
      size: this.members.size,
      limit: roomLimit(mode),
      phase: status.phase,
      wave: status.wave,
      currentMap: status.map,
      joinable:
        this.openForEntry() &&
        this.members.size < roomLimit(mode) &&
        (!viewer || !this.sim.hasDeparted(viewer)),
    };
  }
  private openForEntry() {
    const { phase } = this.sim.status;
    return (
      !this.disposed &&
      !this.game.draining() &&
      !this.transitioning &&
      phase !== 'postmatch' &&
      phase !== 'victory' &&
      phase !== 'defeat'
    );
  }
  /** A reservation cannot evict a different tab, cross realms or move an active combatant. */
  checkTransfer(player: string, realm: Realm, from: NonNullable<Ticket['from']>) {
    const member = this.members.get(player);
    if (
      this.disposed ||
      this.occupied.has(player) ||
      realm !== this.host.realm ||
      from.room !== this.roomId ||
      active.get(player) !== this ||
      !member ||
      member.expires <= Date.now() ||
      (member.client ? !from.seat || from.seat !== member.client.sessionId : from.seat != null)
    )
      throw new RuleError('Your party connection changed. Rejoin it first.');
    if (this.transitioning || !canTravel(this.sim.status))
      throw new RuleError('Finish this encounter before switching parties.');
    if (member.pending || this.game.settlements.blocked(player, realm))
      throw new RuleError('Your rewards are still being saved.');
    return member;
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
      !this.openForEntry() ||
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
    const invited = Date.now() < this.rotateAt && ticket.invite === this.invite;
    if (
      !invited &&
      this.host.visibility === 'friends' &&
      !social.friends.some((p) => p.id === this.host.owner)
    )
      throw new RuleError('This party is open to friends of the leader or invited players.');
    if (!invited && this.host.visibility === 'private')
      throw new RuleError('Ask the party for a current invitation to join.');
    if (this.sim.hasDeparted(playerId))
      throw new RuleError('You already left this mission. Wait for the next run to rejoin.');
    if (this.members.size >= roomLimit(this.host.config.mode))
      throw new RuleError('Unable to join. This party is full.');
  }
  private access(extra?: Profile) {
    const roster = Array.from(this.members.values(), (m) => m.profile);
    if (extra) roster.push(extra);
    return campaignAccess(...roster);
  }
  checkCampaign(joiner: Profile) {
    const access = this.access(joiner);
    const config = this.host.config;
    const locked =
      worldLock(this.game, this.host.realm, config) ||
      campaignLock(access, config, this.members.size > 0) ||
      overflowLock(joiner, config.mode);
    if (locked) throw new RuleError(locked);
    // A late seat may join a different stronghold than the starting one.
    // Re-check the current region at both reservation and socket admission.
    const current = this.sim.status.map;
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
    if (this.sim instanceof FrontierParty) this.sim.blocks(player, ids);
  }
  private party(target?: Client) {
    const info = this.info();
    const campaign = this.access();
    const now = Date.now();
    const reconnecting = [...this.members].flatMap(([id, member]) =>
      member.client ? [] : [{ id, remainingMs: Math.max(0, member.expires - now) }],
    );
    for (const [id, { client }] of this.members) {
      if (!client || (target && client !== target)) continue;
      const data: Party = {
        ...info,
        ...(reconnecting.length ? { reconnecting } : {}),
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
      if (!(this.sim instanceof FrontierParty) && this.host.config.mode === ModeId.Headquarters)
        this.sim.setDecor(id, data.home?.home.decor);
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
  private prepareLoot(id: string, member: Member) {
    const read = () => member.profile;
    const context = this.sim instanceof FrontierParty ? this.sim.host.rolls(id, read) : missionLoot(read);
    this.sim.setLootContext(id, context);
  }

  private estateCommand(c: Client, data: unknown) {
    const sim = this.sim,
      id = this.player(c),
      member = this.members.get(id);
    const parsed = frontierSchema.safeParse(data);
    if (!(sim instanceof FrontierParty) || !parsed.success || !member)
      return this.reject(c, 'Invalid Open World action.');
    const { request, revision } = parsed.data;
    const respond = (message: string, ok = false, updated = revision, plot?: { x: number; z: number }) => {
      if (member.client === c)
        sendMessage(c, 'frontier', { request, revision: updated, ok, message, ...(plot ? { plot } : {}) });
    };
    if (
      this.transitioning ||
      this.game.draining() ||
      member.pending ||
      this.game.settlements.blocked(id, this.host.realm)
    )
      return respond('Wait for travel, maintenance or saving to finish.');
    this.stir(id);
    member.pending++;
    const work = sim.host
      .execute(sim.config.runId, id, parsed.data)
      .then((result) => {
        for (const profile of result.profiles) active.get(profile.id)?.refresh(profile, true);
        respond(result.message, true, result.revision, result.plot);
      })
      .catch((error: unknown) => {
        const failure = publicError(error);
        if (failure.status >= 500) log('frontier_save_error', { error });
        respond(failure.message);
      })
      .finally(() => {
        member.pending--;
        this.commits.delete(work);
      });
    this.commits.add(work);
  }
  override onCreate(options: { host: Host }) {
    this.host = options.host;
    this.maxClients = 8;
    this.maxMessagesPerSecond = 100;
    this.autoDispose = false;
    this.sim = this.createMission(options.host.config);
    this.diagnostics.begin(this.roomId, this.host.config);
    rooms.set(this.roomId, this);
    log('room_open', { room: this.roomId });

    const receive = this.relay.bind(
      (name, handler) => this.onMessage(name, handler),
      () => this.disposed,
    );
    receive('i', (c, data) => {
      const r = inputSchema.safeParse(data);
      if (!r.success || this.transitioning || !this.sim.input(this.player(c), r.data)) metrics.rejected++;
      else this.stir(this.player(c), r.data);
    });
    receive('a', (c, data) => {
      const r = actionSchema.safeParse(data);
      if (!r.success || this.transitioning) return this.reject(c, 'Invalid command.');
      if (this.game.draining() && this.sim.beforeFirstWave && r.data.type === 'ready')
        return this.reject(c, 'Update pending. Return to headquarters or camp.');
      this.stir(this.player(c));
      const error = this.sim.action(this.player(c), r.data);
      if (error) return this.reject(c, error);
      this.settle();
    });
    receive('frontier', (c, data) => this.estateCommand(c, data));
    receive('resync', (c) => this.delivery.request(c));
    receive('privacy', (c, data) => {
      if (this.player(c) !== this.host.owner)
        return this.reject(c, 'Only the leader can change party settings.');
      const request = partySettings.safeParse(data);
      if (!request.success || (!request.data.visibility && request.data.name === undefined))
        return this.reject(c, 'Choose a privacy setting or a party name of up to 24 characters.');
      if (request.data.visibility) this.host.visibility = request.data.visibility;
      if (request.data.name !== undefined) this.host.name = request.data.name || undefined;
      this.party();
    });
    receive('propose', (c, options) => {
      if (this.transitioning || this.proposal || this.commits.size)
        return this.reject(c, 'A vote or reward is still pending.');
      if (!canTravel(this.sim.status))
        return this.reject(c, 'Finish this encounter or leave the party first.');
      try {
        const config = validateChoice(options);
        if (this.game.draining() && config.mode !== ModeId.Headquarters)
          return this.reject(c, 'Update pending. Only travel to headquarters is available.');
        const { mode, map, difficulty, modifiers, scaling } = config;
        if (mode === ModeId.Frontier && !this.atTrailhead(this.player(c)))
          return this.reject(c, 'Talk to Rowan in the Outskirts at Headquarters.');
        const locked =
          worldLock(this.game, this.host.realm, config) ||
          campaignLock(this.access(), config, this.members.size > 1) ||
          groupStorage(
            Array.from(this.members.values(), (m) => m.profile),
            mode,
          );
        if (locked) return this.reject(c, locked);
        if (
          mode !== ModeId.Frontier &&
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
    measure.connection.record(1, { event: this.members.has(options.playerId) ? 'retry' : 'attempt' });
    const denied = () => {
      measure.connection.record(1, { event: 'auth_failure' });
      return false;
    };
    if (
      !allowed(ctx.headers.get('origin')) ||
      !Number.isFinite(options.expires) ||
      options.expires <= Date.now() ||
      this.host.realm !== options.realm
    )
      return denied();
    const user = await this.game.authenticate(ctx.headers).catch(() => undefined);
    if (!user || user.authId !== options.authId || user.playerId !== options.playerId) return denied();
    return { player: options.playerId };
  }
  private validateSource(id: string, realm: Realm, options: Ticket) {
    const origin = active.get(id);
    const source = origin && origin !== this ? origin : undefined;
    if (this.occupied.has(id) || this.members.get(id)?.client || !!options.from !== !!source)
      throw Error('You already have an active connection.');
    if (source) source.checkTransfer(id, realm, options.from!);
    const saved = this.members.get(id);
    if (saved && saved.expires <= Date.now()) {
      this.expire(id);
      this.party();
      throw Error('Reconnect reservation expired.');
    }
    return source;
  }
  override async onJoin(c: Client, options: Ticket) {
    const id = options.playerId,
      realm = this.host.realm;
    const source = this.validateSource(id, realm, options);
    this.occupied.add(id);
    // A transfer keeps the previous seat fully usable through all asynchronous validation.
    if (!source) active.set(id, this);
    try {
      await this.game.settlements.wait(id, realm, this.members.has(id));
      const [loaded, social] = await Promise.all([
        this.game.store.profile(id, realm),
        this.game.store.social(id, realm),
        this.sim instanceof FrontierParty ? this.sim.host.prepare(id) : undefined,
      ]).catch(() => {
        // Colyseus may forward a join exception's message to the socket.
        throw Error('Could not load this character. Try again shortly.');
      });
      const old = this.members.get(id);
      const existing = source ? source.checkTransfer(id, realm, options.from!) : old;
      const profile = existing && existing.profile.revision > loaded.revision ? existing.profile : loaded;
      if (
        this.disposed ||
        this.transitioning ||
        !profile.deck.length ||
        active.get(id) !== (source ?? this) ||
        options.realm !== realm ||
        options.expires <= Date.now()
      )
        throw Error('Cannot enter this party.');
      if (old) {
        this.sim.reconnect(id);
        this.sim.rename(id, profile.name);
        if (!(this.sim instanceof FrontierParty) && this.sim.canEquipAfterVictory(id))
          this.sim.updateDeck(id, toLoadout(profile));
      } else {
        this.checkEntry(options, social);
        const access = this.checkCampaign(profile);
        this.sim.join(id, profile.name, toLoadout(profile));
        if (!(this.sim instanceof FrontierParty)) this.sim.shareRegions(access.cleared);
      }
      // No awaits from the last roster check through the handoff. A competing socket
      // must see the new active room and reject its stale source seat.
      if (source) {
        active.set(id, this);
        source.releaseTransfer(id);
      }
      const member: Member = old ?? {
        profile,
        blocked: [],
        expires: Infinity,
        pending: 0,
        dirty: true,
        receipts: [],
        stirred: 0,
      };
      member.client = c;
      member.expires = Infinity;
      member.blocked = social.blocked.map((x) => x.id);
      if (this.sim instanceof FrontierParty) this.sim.blocks(id, member.blocked);
      member.profile = profile;
      member.dirty = true;
      member.previous = undefined;
      member.lastResync = undefined;
      member.stirred = Date.now();
      c.userData = id;
      this.members.set(id, member);
      this.diagnostics.join(c, options.authId, !!old);
      if (!old) this.prepareLoot(id, member);
      if (this.host.owner === id) this.updateHome();
      this.delivery.keyframe(c);
      this.party();
      this.delivery.deliver(member);
    } finally {
      if (!this.members.has(id) && active.get(id) === this) active.delete(id);
      this.occupied.delete(id);
    }
  }
  private releaseTransfer(id: string) {
    const c = this.members.get(id)?.client;
    if (!c) {
      this.expire(id);
      this.party();
      return;
    }
    this.onLeave(c, CloseCode.CONSENTED);
    // Ignore a failed close on a dead transport. The relay has already revoked this seat.
    try {
      c.leave(switchedParty);
    } catch {
      metrics.deliveryFailures++;
    }
  }
  // A fresh seat repeats authentication on reconnect. Keep the simulation slot
  // and towers during the grace period independently of the transport.
  override onLeave(c: Client, code?: number) {
    const id = this.player(c),
      m = this.members.get(id);
    if (!m || m.client !== c) return;
    this.diagnostics.leave(c, code !== CloseCode.CONSENTED && code !== CloseCode.SERVER_SHUTDOWN);
    this.relay.leave(id);
    this.delivery.forget(c);
    this.proposal = undefined;
    m.client = undefined;
    m.previous = undefined;
    if (code === CloseCode.CONSENTED || code === CloseCode.SERVER_SHUTDOWN) this.expire(id);
    else {
      m.expires = Date.now() + reconnectGraceMs;
      this.sim.disconnect(id);
      this.refreshResultRoster();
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
      this.host.owner = [...this.members].find(([, m]) => m.client)?.[0] ?? this.members.keys().next().value!;
      this.rotateInvite();
      this.updateHome();
    }
    if (!this.members.size) this.starting = 0;
    this.refreshResultRoster();
  }
  private refreshResultRoster() {
    // Results stop normal snapshots. Refresh the connected flags and departed
    // seats on the next delivery tick, without advancing the simulation.
    if (this.phaseEnded)
      for (const { client } of this.members.values()) if (client) this.delivery.keyframe(client);
  }
  private updateHome() {
    const profile = this.members.get(this.host.owner)?.profile;
    this.home = profile && this.host.config.mode === ModeId.Headquarters ? inspection(profile) : undefined;
  }
  canEquipAfterVictory(id: string) {
    return !this.transitioning && !(this.sim instanceof FrontierParty) && this.sim.canEquipAfterVictory(id);
  }
  refresh(p: Profile, notify = false) {
    const m = this.members.get(p.id);
    if (!m || this.host.realm !== p.realm || m.profile.revision >= p.revision) return;
    const renamed = m.profile.name !== p.name;
    m.profile = p;
    if (renamed) this.sim.rename(p.id, p.name);
    this.sim.raiseLevels(p.id, p.heroes);
    if (notify) {
      m.dirty = true;
      if (this.phaseEnded && m.client) this.delivery.keyframe(m.client);
    }
    if (this.sim instanceof FrontierParty) {
      if (renamed) this.party();
      return;
    }
    let homeChanged = false;
    if (this.canEquipAfterVictory(p.id)) this.sim.updateDeck(p.id, toLoadout(p));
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
    if (this.commits.size || this.occupied.size || !canTravel(this.sim.status)) {
      this.proposal = undefined;
      this.party();
      return this.reject(c, 'The party or encounter changed. Start another vote when ready.');
    }
    if (vote.choice.mode === ModeId.Frontier && !this.atTrailhead(vote.by)) {
      this.proposal = undefined;
      this.party();
      return this.notice('Return to Rowan to open the road.');
    }
    void this.travel(vote.choice);
  }
  private atTrailhead(player: string) {
    return this.talkingTo(player, this.host.realm) === FacilityId.Outskirts;
  }
  private async travel(choice: RunChoice) {
    const epoch = this.travelEpoch;
    this.transitioning = true;
    this.proposal = undefined;
    const roster = [...this.members.entries()].map(([id, m]) => ({ id, client: m.client }));
    let next: Mission | FrontierParty | undefined;
    try {
      const config = validateChoice(choice);
      const closed = worldLock(this.game, this.host.realm, config);
      if (closed) return this.notice(closed);
      const profiles = await Promise.all(
        roster.map(async ({ id }) => {
          await this.game.settlements.wait(id, this.host.realm);
          if (config.mode === ModeId.Frontier) await this.game.frontier!.prepare(id);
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
        !canTravel(this.sim.status)
      )
        throw Error('Party changed.');
      const current = profiles.map((p) => {
        const member = this.members.get(p.id)!;
        if (!this.delivery.deliver(member)) throw Error('Delivery pending.');
        return member.profile.revision > p.revision ? member.profile : p;
      });
      const access = campaignAccess(...current);
      const locked = campaignLock(access, config, current.length > 1) || groupStorage(current, config.mode);
      if (locked) return this.notice(locked);
      next = this.createMission(config);
      for (const p of current) next.join(p.id, p.name, toLoadout(p));
      if (!(next instanceof FrontierParty)) next.shareRegions(access.cleared);
      this.sim.dispose();
      this.sim = next;
      next = undefined;
      this.host.config = config;
      this.diagnostics.begin(this.roomId, config);
      this.last = undefined;
      this.phaseEnded = false;
      for (const p of current) {
        const m = this.members.get(p.id)!;
        if (this.sim instanceof FrontierParty) this.sim.blocks(p.id, m.blocked);
        m.profile = p;
        m.previous = undefined;
        m.confirmed = undefined;
        m.dirty = true;
        this.prepareLoot(p.id, m);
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
      this.sim.raiseLevels(p.id, p.heroes);
    }
    // The victory snapshot waits for outstanding writes. A held reward can
    // recover later without another phase change, so republish shared
    // access when settlement succeeds, including on recovery.
    if (reward.config.mode === ModeId.Campaign && reward.result === 'victory') this.party();
    const { key, result, xp, gold, crystals, essence, valor } = reward;
    m.receipts.push({
      key,
      result,
      xp,
      gold,
      crystals,
      essence,
      valor,
      ...(reward.shards ? { shards: reward.shards } : {}),
      count: reward.loot.length,
    });
  }
  private stir(id: string, input?: Input) {
    const m = this.members.get(id);
    if (!m) return;
    if (input) {
      const look = input.yaw + '/' + input.pitch;
      if (look === m.look && !stirs(input)) return;
      m.look = look;
    }
    m.stirred = Date.now();
  }
  /** Credit connected, active seats about once a second. Results, a solo pause and idling do not count. */
  private countPlaytime(now: number) {
    const elapsed = now - this.timedAt;
    if (elapsed >= 0 && elapsed < 1000) return;
    this.timedAt = now;
    if (this.phaseEnded || this.transitioning || this.last?.paused) return;
    const { mode } = this.host.config;
    // The Open World sends per-viewer frames and has no room-wide player list.
    if (this.sim instanceof FrontierParty) {
      for (const [id, m] of this.members) {
        if (!m.client || now - m.stirred >= idleAfterMs) continue;
        const place = this.sim.played(id);
        if (place) this.game.playtime?.add(id, { mode, ...place }, elapsed, now);
      }
      return;
    }
    const { map } = this.sim.status;
    for (const { id, deck, active } of this.last?.players ?? []) {
      const m = this.members.get(id);
      if (m?.client && now - m.stirred < idleAfterMs)
        this.game.playtime?.add(id, { mode, map, hero: deck[active]?.classId ?? -1 }, elapsed, now);
    }
  }
  updateMaintenance(now = Date.now()) {
    if (this.disposed) return;
    const draining = this.game.draining();
    const eligible =
      draining &&
      (this.host.config.mode === ModeId.Headquarters ||
        this.phaseEnded ||
        this.sim.beforeFirstWave ||
        (this.last?.phase === 'postmatch' && (!this.commits.size || this.closeAt !== undefined)));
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
    this.countPlaytime(now);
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
    this.simulate(tick);
    const duration = performance.now() - start;
    this.diagnostics.elapsed(duration);
    metrics.measure(duration);
  }
  private simulate(tick: number) {
    const sim = this.sim;
    if (sim instanceof FrontierParty) {
      if (tick % 2 === 0) this.delivery.spatial(tick, sim);
      return;
    }
    if (!this.phaseEnded) {
      this.diagnostics.step(sim, this.maintenance, tick);
      if (tick % 2 !== 0) this.delivery.hits(sim.weaponHits());
      this.settle();
    }
    if (tick % 2 === 0 && (!this.phaseEnded || this.delivery.needsFrame)) this.patch(tick, sim);
  }
  private patch(tick: number, sim: Mission) {
    const current = gridEnemies(sim.roomSnapshot()),
      prev = this.last;
    const end = current.phase === 'defeat' || current.phase === 'victory';
    if (end && this.commits.size) return;
    this.phaseEnded = end;
    this.delivery.patch(tick, sim, current, prev, end);
    this.diagnostics.frame(current, prev, sim.dropCount);
    this.last = current;
    if (this.proposal && !canTravel(current)) this.proposal = undefined;
    if (prev?.phase !== current.phase || current.wave !== prev?.wave) this.party();
  }
  override async onDispose() {
    this.disposed = true;
    this.stopSteps?.();
    this.stopSteps = undefined;
    rooms.delete(this.roomId);
    this.diagnostics.close();
    log('room_close', { room: this.roomId });
    // Shutdown also owns disconnected seats still inside the reconnect grace
    // period. Finalize them before releasing their room or disposing physics.
    for (const id of this.members.keys()) this.expire(id);
    await Promise.all(this.commits);
    this.sim.dispose();
  }
}

function groupStorage(roster: Profile[], mode: number) {
  const blocked = roster.find((p) => overflowLock(p, mode));
  return blocked ? 'A party member needs to clear inventory overflow before travel.' : '';
}
