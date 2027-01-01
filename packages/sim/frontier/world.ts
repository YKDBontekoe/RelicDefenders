import { ModeId, RegionId } from '../../content/ids';
import {
  field,
  sitesNear,
  cellKey,
  terrainSeed,
  type Cell,
  type Land,
  type Site,
} from '../../content/frontier/land';
import { surveyRules } from '../../content/frontier/survey';
import { roadRules, traveling } from '../../content/frontier/roads';
import { sightsee, takeRoad } from './roads';
import { crossroads } from './crossroads';
import { beginTrial, followTrial, recordTrial } from './circuits';
import { FieldGrid } from '../../content/frontier/grid';
import { cores } from '../../content/frontier/rules';
import { Settlements } from './settlements';
import { protectedPlace, Wilderness } from './wilderness';
import { PracticeYards } from './services';
import { Sieges } from './sieges';
import { channel } from './emergency';
import { beginSiege, advance } from './stakes';
import { construct } from './construction';
import type { EstateAccount } from '../../progression/types';
import { requireRule } from '../../content/rule';
import { groundAt } from '../../content/layout';
import { Arena, type Member, within } from '../arena';
import { addPlayer, reconnect } from '../party';
import { enqueue, readInput } from '../input';
import { confirmedBody } from '../catchup';
import { HZ, bodyAt, distance2 } from '../move';
import { privateView } from '../private';
import { submitAction } from '../actions';
import { projectiles } from '../weapons';
import { recallPet } from '../companions';
import type { RewardInputs } from '../streams';
import type {
  Action,
  Config,
  FrontierCommand,
  FrontierSave,
  HeroBuild,
  Input,
  Player,
  PrivateState,
  FrontierPocket,
  Snapshot,
} from '../types';

function occupiedSite(q: Site, holdings: ReturnType<Settlements['nearby']>['claims'], sites: Site[]) {
  if (q.signal || q.kind === 'rift' || q.kind === 'boss' || q.kind === 'fort' || q.kind === 'camp')
    return protectedPlace(q, holdings, sites);
  const margin = q.kind === 'ruins' ? 10 : 8;
  return holdings.some((c) => !c.ruinsUntil && distance2(q, c) < (cores[c.level - 1].radius + margin) ** 2);
}

interface Explorer {
  member: Member;
  arena: Arena;
  party: string;
  blocked: Set<string>;
  combatUntil: number;
  rideAt?: number;
  travelAt?: number;
  surveyAt?: number;
  trial?: ReturnType<typeof beginTrial>;
  lastRoad?: string;
  deck: HeroBuild[];
  recent?: FrontierPocket['recent'];
  sites?: { key: string; list: Site[] };
}

/** One shared clock per process. Colyseus rooms remain invitation and party boundaries. */
export class FrontierWorld {
  /** Local key for terrain queries. Frames still carry the unmodified saved land. */
  readonly terrain: number;
  readonly field: Arena;
  readonly explorers = new Map<string, Explorer>();
  readonly estates = new Map<string, FrontierSave>();
  readonly nearbyPlayers = new FieldGrid<Explorer>(field.chunk);
  readonly activeCells = new Set<string>();
  readonly towns = new Settlements();
  private readonly wild: Wilderness;
  private readonly yards = new PracticeYards();
  readonly sieges: Sieges;
  now = 0;
  private serial = 0;
  private streets = -1;
  constructor(
    readonly land: Land,
    runId: string,
    rewards?: RewardInputs,
  ) {
    this.terrain = terrainSeed(land);
    const config: Config = {
      map: RegionId.EmberfallKeep,
      mode: ModeId.Frontier,
      seed: this.terrain,
      runId,
      difficulty: 0,
      modifiers: [],
    };
    this.field = new Arena(config, undefined, undefined, rewards);
    this.field.world.phase = 'combat';
    this.field.world.wave = 1;
    this.wild = new Wilderness(this.field, this.explorers);
    this.field.nextId = () => ++this.serial;
    this.sieges = new Sieges(this.field, this.towns, this.explorers, rewards ?? {});
  }
  get tick() {
    return this.field.tick;
  }
  /** Replace a dormant observation only with a strictly newer revision. */
  load(save: FrontierSave) {
    const prior = this.estates.get(save.owner);
    if (prior && prior.estate.revision >= save.estate.revision) {
      if (save.estate.rewards.some((kind) => !prior.estate.rewards.includes(kind))) {
        prior.estate.rewards = [...new Set([...prior.estate.rewards, ...save.estate.rewards])];
        this.towns.touch(save.owner);
      }
      return;
    }
    const rider = this.explorers.get(save.owner);
    if (rider?.trial?.run.finish != null) {
      const index = rider.trial.run.village.biome;
      if (save.estate.rides?.[index]?.ticks !== prior?.estate.rides?.[index]?.ticks) delete rider.trial;
    }
    this.estates.set(save.owner, save);
    this.towns.refresh(save, this.terrain, this.now);
    this.sieges.load(save);
  }
  unload(id: string) {
    this.estates.delete(id);
    this.towns.remove(id);
  }
  /** Spread arrivals along the road, without pushing anyone already there or crossing a wall. */
  private arrival(id: string, at: Cell) {
    const nav = this.field.nav;
    if (at === field.spawn) at = crossroads(this.field);
    const start = nav.nearest({ x: at.x, z: at.z, y: nav.height(at.x, at.z) });
    const crowd = this.nearbyPlayers
      .nearby(start, 9)
      .map((q) => q.member.view)
      .filter((q) => q.id !== id && q.connected);
    const clear = (p: Cell) => crowd.every((q) => distance2(p, q) >= 1.9 ** 2);
    if (clear(start)) return start;
    for (let ring = 1; ring <= 3; ring++) {
      const n = ring * 6;
      for (let i = 0; i < n; i++) {
        const angle = (i * Math.PI * 2) / n;
        const x = start.x + 2.25 * ring * Math.cos(angle),
          z = start.z + 2.25 * ring * Math.sin(angle);
        if (Math.max(Math.abs(x), Math.abs(z)) > field.bounds || !clear({ x, z }) || nav.blocked(x, z))
          continue;
        const dest = { x, z, y: nav.height(x, z) };
        if (Math.abs(dest.y - start.y) > 1.4) continue;
        if (this.field.physics.clear({ ...start, y: start.y + 0.82 }, { ...dest, y: dest.y + 0.82 }))
          return dest;
      }
    }
    // Crowding must never lock a travel point or exile a new explorer.
    return start;
  }
  /** Start a private land search at this hero's current position. This only provides
   * directions. Construction still requires an on-foot visit and a new claim. */
  surveyOrigin(party: string, id: string, command: FrontierCommand) {
    const seat = this.explorers.get(id),
      e = this.estates.get(id)?.estate;
    requireRule(
      command.action.type === 'survey' && seat?.party === party && e && seat.member.view.connected,
      'Return to the Open World.',
    );
    requireRule(
      !e.castle && !e.ruins && e.revision === command.revision,
      'Check your current territory first.',
    );
    const { state, x, z } = seat.member.view;
    requireRule(
      state === 'alive' && seat.arena === this.field && seat.combatUntil <= this.tick,
      'Leave combat before surveying.',
    );
    requireRule((seat.surveyAt ?? 0) <= this.tick, 'Wait a moment before surveying again.');
    seat.surveyAt = this.tick + surveyRules.cooldown;
    return { x, z };
  }
  private startCircuit(seat: Explorer, save: FrontierSave, site: string, mount: number) {
    const player = seat.member.view;
    const village = this.getSites(player, seat, this.towns.nearby(player).claims).find((q) => q.id === site);
    const trial = beginTrial(this.terrain, player, village, player.riding ?? mount, this.tick);
    if (player.riding == null) {
      requireRule((seat.rideAt ?? 0) <= this.tick, 'Wait a moment before mounting.');
      takeRoad(this.field, seat.member, save.estate, { type: 'ride', mount }, (at) =>
        this.arrival(player.id, at),
      );
    }
    seat.trial = trial;
    seat.rideAt = this.tick + roadRules.rideDelay;
    return 'Ride through the gold gates. The clock starts at the first one.';
  }
  /** Recheck this seat after warming the destination. A transfer cannot leave a live siege. */
  travel(party: string, id: string, command: FrontierCommand) {
    const seat = this.explorers.get(id),
      save = this.estates.get(id);
    const { action, revision, request } = command;
    requireRule(
      seat?.party === party && save && seat.arena === this.field && !this.sieges.byMember.has(id),
      'Finish the siege before traveling.',
    );
    requireRule(
      action.type === 'ride' || action.type === 'travel' || action.type === 'circuit',
      'Choose a destination.',
    );
    requireRule(save.estate.revision === revision, 'Refresh your destinations.');
    requireRule(seat.lastRoad !== request, 'Already traveling.');
    const dismount = action.type === 'ride' && action.mount == null;
    requireRule(dismount || seat.combatUntil <= this.tick, 'Leave combat before traveling.');
    if (action.type === 'circuit') {
      requireRule(!seat.trial || seat.trial.run.finish != null, 'Dismount before starting a new trial.');
      const message = this.startCircuit(seat, save, action.site, action.mount);
      seat.lastRoad = request;
      return message;
    }
    const next = action.type === 'ride' ? seat.rideAt : seat.travelAt;
    requireRule(dismount || (next ?? 0) <= this.tick, 'Wait a moment before traveling again.');
    const { x, z } = seat.member.view;
    const message = takeRoad(this.field, seat.member, save.estate, action, (at) => this.arrival(id, at));
    if (action.type === 'travel' || seat.trial?.run.finish == null) delete seat.trial;
    if (action.type === 'ride') seat.rideAt = this.tick + roadRules.rideDelay;
    else {
      seat.travelAt = this.tick + roadRules.travelDelay;
      this.nearbyPlayers.remove(seat, { x, z });
      this.nearbyPlayers.insert(seat, seat.member.view);
      this.towns.surroundings(this.field, [...this.discoveries()]);
    }
    seat.lastRoad = request;
    return message;
  }
  private writable(party: string, id: string, command: FrontierCommand) {
    const seat = this.explorers.get(id);
    const { action } = command;
    const owner = this.sieges.target(id, action);
    const live = this.estates.get(owner);
    requireRule(
      live && seat && seat.party === party && seat.member.view.connected,
      'Return to the Open World.',
    );
    requireRule(live.estate.revision === command.revision, 'The castle changed. Check the latest cost.');
    requireRule(seat.combatUntil <= this.tick, 'Leave combat first.');
    const active = this.sieges.owners.get(owner);
    requireRule(!active?.lost, 'Saving the result of this siege.');
    requireRule(
      !this.sieges.byMember.has(id) || this.sieges.owners.has(id),
      'Only the defending owner can manage a castle.',
    );
    const save = active?.capture() ?? structuredClone(live);
    return { owner, seat, active, save };
  }
  /** Validate against the live position under the profile lock. Nothing is published by this function. */
  change(
    party: string,
    id: string,
    command: FrontierCommand,
    profile: EstateAccount,
    now: number,
    run = command.request,
  ) {
    const { action } = command;
    const { owner, seat, active, save } = this.writable(party, id, command);
    const actor = seat.member.view;
    const occupied = this.towns.nearby(actor).claims;
    requireRule(profile.id === owner && profile.realm === 'eternal', 'Wrong castle or realm.');
    let message;
    switch (action.type) {
      case 'survey':
      case 'circuit':
      case 'ride':
      case 'travel':
        throw Error('Use the movement channel.');
      case 'finishCircuit':
        requireRule(!active && seat.arena === this.field, 'Finish the siege first.');
        message = recordTrial(save.estate, profile, actor, seat.trial, action.site, this.tick);
        break;
      case 'plunder':
        requireRule(!active && seat.arena === this.field, 'Finish the siege before collecting.');
        message = this.wild.claim(seat.member, save.estate, profile, action.site, now);
        break;
      case 'discover':
      case 'forget':
      case 'search':
      case 'supplies':
      case 'warden':
      case 'attune':
        requireRule(!active && seat.arena === this.field, 'Finish the siege before exploring.');
        message = sightsee(
          this.field,
          seat.member,
          save.estate,
          profile,
          action,
          this.getSites(actor, seat, occupied),
          now,
        );
        break;
      case 'siege':
        message = beginSiege(save, seat.member, action, run, this.terrain, this.tick, now);
        break;
      case 'advance':
        requireRule(save.battle && save.owner === id, 'Only the owner can start the next wave.');
        message = advance(save.battle, action.wave);
        break;
      case 'emergency':
        message = channel(save, seat.member, action.part, action.limit);
        break;
      case 'reinforce':
        message = this.sieges.join(seat, save, action.siege, this.estates.get(id)!.estate.rewards);
        break;
      case 'secure':
        throw Error('Use an atomic siege settlement.');
      default:
        message = construct(
          {
            seed: this.terrain,
            now,
            actor,
            deck: seat.member.build,
            profile,
            occupied,
            save,
            identity: command.request,
          },
          action,
        );
    }
    if (id === owner) save.estate.position = { x: actor.x, z: actor.z };
    return { save, message };
  }
  join(party: string, id: string, name: string, deck: HeroBuild[], blocked: string[]) {
    const saved = this.estates.get(id);
    if (!saved) throw Error('Land is still loading.');
    saved.name = name;
    const old = this.explorers.get(id);
    if (old) {
      old.party = party;
      old.blocked = new Set(blocked);
      this.connect(id, true);
      return;
    }
    const member = addPlayer(this.field, id, name, deck);
    const p = saved.estate.position ?? field.spawn;
    this.towns.step(this.field, this.estates, this.now);
    const y = groundAt(this.field.scene, p.x, p.z);
    Object.assign(member.view, bodyAt({ ...p, y }));
    const explorer = { member, party, blocked: new Set(blocked), combatUntil: 0, arena: this.field, deck };
    this.sieges.restore(explorer);
    this.explorers.set(id, explorer);
    this.towns.surroundings(this.field, [...this.discoveries()]);
    if (explorer.arena === this.field && (!saved.estate.position || this.field.nav.blocked(p.x, p.z)))
      Object.assign(member.view, this.arrival(id, p));
    this.nearbyPlayers.insert(explorer, explorer.member.view);
  }
  connect(id: string, online: boolean) {
    const seat = this.explorers.get(id);
    if (!seat) throw Error('Please rejoin the frontier.');
    if (!online) {
      delete seat.trial;
      recallPet(seat.arena, seat.member);
    }
    reconnect(seat.member, online);
  }
  leave(party: string, id: string) {
    const seat = this.explorers.get(id);
    if (!seat || seat.party !== party) return;
    this.nearbyPlayers.remove(seat, seat.member.view);
    this.explorers.delete(id);
    this.sieges.leave(seat);
  }
  input(id: string, frame: Input) {
    const seat = this.explorers.get(id);
    return !!seat && enqueue(seat.arena, id, frame);
  }
  action(id: string, cmd: Action) {
    const seat = this.explorers.get(id);
    if (!seat) return 'Reconnect first.';
    if (seat.member.view.riding != null && cmd.type === 'cast') return 'Dismount before attacking.';
    if (!['weapon', 'switch', 'cast', 'skip', 'ping', 'draw'].includes(cmd.type))
      return 'Use Castle Defense for this action.';
    // A retried cast retains its original receipt and cannot cancel a later repair.
    const cast = cmd.type === 'cast' && !seat.member.requests.has(cmd.requestId);
    const siege = cast ? this.sieges.owners.get(id) : undefined;
    if (siege?.pending) return 'Wait for the current order to finish.';
    const result = submitAction(seat.arena, id, cmd);
    if (result === null && siege?.b.healing) {
      delete siege.b.healing;
      siege.instalment = false;
      siege.dirty = true;
    }
    return result;
  }
  /** Never use a wall clock for motion or a display timer for a server-owned purchase. */
  step(now: number) {
    this.now = Math.max(this.now, now);
    const a = this.field;
    a.world.tick++;
    this.towns.step(a, this.estates, this.now);
    for (const siege of this.sieges.owners.values()) siege.step(this.tick, this.now);
    this.towns.sync(a);
    this.nearbyPlayers.clear();
    this.activeCells.clear();
    for (const seat of this.explorers.values()) {
      if (!seat.member.view.connected) continue;
      if (seat.arena === a) readInput(a, seat.member);
      if (seat.trial && (seat.arena !== a || !followTrial(seat.trial, seat.member.view, this.tick)))
        delete seat.trial;
      this.nearbyPlayers.insert(seat, seat.member.view);
      const { x, z } = seat.member.view;
      this.activeCells.add(cellKey({ x: Math.floor(x / field.chunk), z: Math.floor(z / field.chunk) }));
    }
    for (const task of a.delayed) if (task.at <= a.tick) task.run();
    if (a.delayed.length) a.delayed = a.delayed.filter((d) => d.at > a.tick);
    if (this.tick % 12 === 0 || this.streets !== this.towns.version) {
      const visits = [...this.discoveries()];
      this.towns.surroundings(a, visits);
      this.streets = this.towns.version;
      if (this.tick % 12 === 0) {
        this.yards.step(a, this.practiceSites());
        this.wild.refresh(visits);
      }
    }
    this.wild.step();
    projectiles(a);
    a.sweep();
  }
  private *discoveries() {
    for (const seat of this.explorers.values()) {
      const p = seat.member.view;
      if (seat.arena !== this.field || !p.connected) continue;
      const castles = this.towns.nearby(p).claims;
      yield { p, castles, sites: this.getSites(p, seat, castles, true) };
    }
  }
  private *practiceSites() {
    for (const save of this.estates.values())
      if (save.estate.castle && !save.battle) yield save.estate.castle;
  }
  private getSites(
    p: Cell,
    seat: Explorer,
    holdings: ReturnType<Settlements['nearby']>['claims'],
    guards = false,
  ) {
    const key = cellKey({ x: Math.floor(p.x / field.chunk), z: Math.floor(p.z / field.chunk) });
    if (seat.sites?.key !== key)
      seat.sites = { key, list: sitesNear(this.terrain, p, field.view + field.chunk * 1.5) };
    const sites = seat.sites.list;
    const mobile = traveling(this.terrain, p, this.now, field.view);
    const nearby = [...sites, ...mobile].filter(
      (q) =>
        (q.kind !== 'hollow' ||
          distance2(p, q) < (guards ? field.glade : field.moths) ** 2 ||
          (guards && this.wild.awake(q.id))) &&
        distance2(p, q) < field.view ** 2 &&
        !occupiedSite(q, holdings, sites),
    );
    return guards ? nearby : nearby.map((q) => this.wild.publicSite(q));
  }
  private group(seat: Explorer) {
    const list = [];
    for (const e of this.explorers.values())
      if (e.party === seat.party) {
        const { id, name, connected, state } = e.member.view;
        const h = e.member.view.deck[e.member.view.active];
        list.push({
          id,
          name,
          connected,
          state,
          ready: false,
          active: 0,
          deck: [
            { name: h.name, classId: h.classId, level: h.level, ...(h.prestige && { prestige: h.prestige }) },
          ],
        });
      }
    return list;
  }
  private actors(seat: Explorer, previous?: Snapshot) {
    const result: Player[] = [],
      p = seat.member.view;
    const self = structuredClone(p);
    const confirmed = confirmedBody(seat.member);
    if (confirmed) self.confirmed = confirmed;
    result.push(self);
    for (const other of this.nearbyPlayers.nearby(p, field.view)) {
      const q = other.member.view;
      if (
        q === p ||
        !q.connected ||
        !within(p, q, field.view) ||
        other.blocked.has(p.id) ||
        seat.blocked.has(q.id)
      )
        continue;
      const slow =
        !within(p, q, field.active) &&
        Math.floor(this.tick / field.farUpdate) === Math.floor((previous?.tick ?? -1) / field.farUpdate);
      result.push((slow && previous?.players.find((old) => old.id === q.id)) || structuredClone(q));
    }
    return result;
  }
  /** Isolate the audience before encoding. Each socket gets its own delta baseline. */
  frame(id: string, config: Config, previous?: Snapshot): Snapshot {
    const seat = this.explorers.get(id)!;
    const a = this.field,
      w = a.world,
      p = seat.member.view;
    const { claims: holdings, towers } = this.towns.nearby(p);
    const sites = this.getSites(p, seat, holdings);
    const near = (q: Cell) => distance2(p, q) <= field.view * field.view;
    const players = this.actors(seat, previous);
    const frame: Snapshot = {
      config: { ...config, seed: this.land.seed },
      map: w.map,
      activity: w.activity,
      tick: this.tick,
      frontier: {
        land: this.land,
        group: this.group(seat),
        now: this.now,
        sites,
        holdings,
        assaults: [],
        geometry: this.towns.version,
      },
      state: 0,
      phase: seat.combatUntil > this.tick ? 'combat' : 'prep',
      wave: 1,
      waves: 0,
      remaining: -1,
      toSpawn: 0,
      forecast: [],
      bossIntro: w.bossIntro,
      objectives: holdings
        .filter((c) => !c.ruinsUntil && near(c))
        .map(({ x, y, z, hp, maxHp }) => ({ x, y, z, hp, maxHp, hit: 0 })),
      players,
      du: 0,
      towers,
      enemies: w.enemies.filter(near).map((v) => ({ ...v })),
      effects: structuredClone(w.effects.filter(near)),
      projectiles: w.projectiles.filter(near).map((v) => ({ ...v })),
      signals: structuredClone(w.signals.filter((s) => this.explorers.get(s.owner)?.party === seat.party)),
      notice: '',
      heat: [],
      reports: {},
    };
    a.statusCues(frame, near);
    this.sieges.observe(seat, holdings, frame, previous);
    return frame;
  }
  privateState(id: string, prev?: PrivateState) {
    const seat = this.explorers.get(id)!;
    const state = privateView(seat.member.data, prev);
    const estate = this.estates.get(id)!.estate;
    const stamp = this.towns.stamp(id);
    const prior = prev?.frontier;
    state.frontier = {
      stamp,
      estate: prior && prior.stamp === stamp ? prior.estate : this.towns.privateState(id, estate),
      combat: Math.max(0, Math.ceil((seat.combatUntil - this.tick) / HZ)),
    };
    if (seat.trial && seat.arena === this.field) state.frontier.circuit = { ...seat.trial.run };
    const caches = this.wild.rewards(id, estate, this.now);
    if (seat.arena === this.field && caches?.length) state.frontier.caches = caches;
    this.sieges.privateState(id, state, prev);
    return state;
  }
  dispose() {
    this.sieges.dispose();
    this.field.dispose();
  }
}
