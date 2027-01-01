import { rewardBonus } from '../progression/economy';
import type { memberTimers, enemyTimers } from './timers';
import { BoonId, boonRules } from '../content/boons';
import { assault, rank } from '../content/assault';
import { DefenseId, ModeId } from '../content/ids';
import type { Decoration } from '../progression/types';
import { Navigation } from './navigation';
import {
  battlefield,
  daily,
  defenses,
  enemyShape,
  featured,
  heartstoneHp,
  maps,
  modes,
  twistScale,
  type FittedTwist,
} from '../content';
import { layout, openingState, type Layout, type Point } from '../content/layout';
import type { CoreState } from './cores';
import { missionStreams, type RewardInputs } from './streams';
import { buildPrice, defenseProfile } from './build';
import { clamp, dist2, distance2, HZ } from './move';
import { readySecondsSchema } from './schemas';
import { Geometry } from './physics';
import type {
  Body,
  Config,
  Effect,
  Enemy,
  HeroBuild,
  Input,
  Loot,
  PetPost,
  Player,
  PrivateState,
  Projectile,
  PurposeKind,
  Report,
  Reward,
  Snapshot,
  Stat,
  Stats,
  Tower,
} from './types';

/** Copy a world point, optionally offsetting its height by dy metres. Discard live entity fields. */
export const at = (p: Point, dy = 0): Point => ({ x: p.x, y: p.y + dy, z: p.z });
/** Return horizontal yaw from a to b in radians, measured from positive Z towards positive X. */
export const toward = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
/** Wrap the signed difference a minus b to the shortest turn in radians across the ±π seam. */
export const deltaAngle = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** Convert a percentage into a bounded multiplier. A missing stat contributes zero percent. */
export const bonus = (stats: Stats, key: Stat, min = 0.2, max = 6) =>
  clamp(1 + (stats[key] ?? 0) / 100, min, max);
/** Add stat contributions by key into a fresh record. Apply caps after all sources are combined. */
export function combine(...sources: (Stats | undefined)[]): Stats {
  const out: Stats = {};
  for (const s of sources)
    if (s) for (const stat of Object.keys(s) as Stat[]) out[stat] = (out[stat] ?? 0) + (s[stat] ?? 0);
  return out;
}
/** Look up enemy or boss dimensions in metres. Training dummies use the fallback dimensions. */
export function geometryOf(enemy: Enemy) {
  return enemyShape(enemy);
}
/** Aim just above half the target’s height using its catalog dimensions and current foot position. */
export const centerOf = (enemy: Enemy) => at(enemy, geometryOf(enemy).height * 0.54);
/** Create independent counters and history arrays for a newly joined player. */
export const blankReport = (): Report => ({
  deployments: [],
  damage: 0,
  defenseDamage: 0,
  bossDamage: 0,
  support: 0,
  control: 0,
  repairs: 0,
  crits: 0,
  kills: 0,
  deaths: 0,
  revives: 0,
  timeline: [],
});
type Earnings = Pick<
  Reward,
  | 'xp'
  | 'gold'
  | 'essence'
  | 'crystals'
  | 'shards'
  | 'valor'
  | 'weapons'
  | 'practice'
  | 'defenses'
  | 'kills'
  | 'bosses'
  | 'secrets'
  | 'cores'
  | 'shattered'
>;
/** Start a fresh set of incremental awards, leaving the previous grant’s arrays and counters intact. */
export const earnings = (): Earnings => ({
  gold: 0,
  essence: 0,
  xp: 0,
  crystals: 0,
  valor: 0,
  weapons: {},
  defenses: {},
  kills: {},
  bosses: [],
  secrets: [],
});
/** Stop movement and release actions without changing the last acknowledged sequence or look angles. */
export const still = (p: Player): Input => ({ seq: p.ack, x: 0, z: 0, pitch: p.pitch, yaw: p.yaw });
/** What a hero's mastery move is doing. Swapping weapons or heroes starts it afresh. */
export interface TechniqueState {
  /** Hero and weapon slot this belongs to. */
  key: string;
  held: boolean;
  /** Ticks a held move has been charging. */
  charge: number;
  /** Second press of the current move, open until a tick. */
  again?: { until: number; run: () => void };
  /** Runs when the button of a held move is let go. */
  release?: () => void;
  /** Runs when a flight ends on the ground. */
  land?: { until: number; run: () => void };
  /** Weapon in the air. It cannot be used until the shell is gone. */
  away?: Shell;
  tag?: { foe: EnemyState; until: number; effect: Effect };
  curtain?: number;
  focus?: { at: Point; until: number; effect: Effect };
  leash?: { foes: EnemyState[]; until: number };
}
/**
 * Server state for one seat. Only `view` belongs in the public player list. The loot stream and
 * request history survive a temporary disconnect. Reconnecting clears queued inputs.
 */
export interface Member extends ReturnType<typeof memberTimers> {
  view: Player;
  decor?: readonly Decoration[];
  build: HeroBuild[];
  data: PrivateState;
  lootContext?: (loot?: Loot) => NonNullable<Loot['roll']>;
  queue: Input[];
  frame: Input;
  lastInput: number;
  consumedAt?: number;
  /** Steps guessed since the last input, and the confirmed body before them. */
  late?: { from: Body; guess: Body; ticks: number };
  /** Set once a gap is too long to correct. The next input clears it. */
  settled?: boolean;
  /** Ticks returned by rewinds that a backlog may still spend on movement. */
  owed: number;
  seq: number;
  requests: Map<string, string | null>;
  earn: Earnings;
  /** Damage dealt with each weapon this wave. */
  struck: Record<number, number>;
  manaRemainder?: number;
  waveHurt?: boolean;
  foughtBoss?: boolean;
  recovery: boolean;
  deaths: number;
  boostFrom?: Supporter;
  powerFrom?: Supporter;
  guardFrom?: Supporter;
  cadence?: Cadence;
  combo: number;
  comboEnd: number;
  technique: TechniqueState;
  /** Highest point of the current flight, and whether it had a second jump. */
  flight?: { peak: number; doubled: boolean };
  slam: boolean;
  summon: number;
  lastPing: number;
  lastVisit: number;
  secrets: Set<number>;
  /** Each newly discovered cache pays out once, even between risk checkpoints. */
  pendingCaches: number;
  /** Boon choices earned and not yet taken, including the open offer. */
  boonsOwed: number;
  /** Stop this seat voted for on the route map. */
  vote?: number;
  /** The one core this player can have in a run at a time. */
  core?: CoreState;
  /** Wave of the last core drop, and cleared waves since then without one. */
  coreWave?: number;
  coreMisses: number;
  /** Ticks the owner has held interact to seal a working core. */
  sealing: number;
  /** First tick at which Live Wire can fire again. */
  wireAt: number;
  /** First tick at which the companion can act by itself again. */
  petReady: number;
  /** Abilities cast since the last free one. */
  petCasts: number;
  /** Second Wind already spent this wave. */
  risen?: boolean;
  /** Charge already earned this second from gun, towers and support. */
  charged: number[];
  budgetTick: number;
  earned: boolean;
}
/** Return the live hero at the selected deck index. The deck must contain that slot. */
export const active = (m: Member) => m.view.deck[m.view.active];
/** Resolve the active hero’s combat build using the same index as the public deck. */
export const buildOf = (m: Member) => m.build[m.view.active];
/** Check a boon chosen by this seat during the current run. */
export const hasBoon = (m: Member, id: number) => !!m.data.boons?.includes(id);
/** Select the current weapon tool from the active build by slot, independent of its catalog ID. */
export const equipped = (m: Member) => buildOf(m).weapons[active(m).weapon];
/** Apply any active slow. Treat the result as read-only because it may alias the build’s stats. */
export const movementStats = (m: Member) =>
  m.slow > 0 ? combine(buildOf(m).stats, { move: -45 }) : (buildOf(m).stats ?? {});
/** List the boss powers of the active hero, keeping what each has stored and its rest. */
function refreshPowers(m: Member) {
  const { powers = [], weapons } = buildOf(m);
  const held: { id: number; slot?: number }[] = [];
  for (const [slot, { power }] of weapons.entries()) {
    const twin = held.find((p) => p.id === power);
    // The same weapon in both hands shares one power that either can use.
    if (twin) delete twin.slot;
    else if (power !== undefined) held.push({ id: power, slot });
  }
  const list = [...held, ...powers.map((id) => ({ id }))];
  if (!list.length) delete m.data.powers;
  else
    m.data.powers = list.map((power) => {
      const { ready = 0, stacks } = m.data.powers?.find((old) => old.id === power.id) ?? {};
      return { ...power, ready, ...(stacks && { stacks }) };
    });
}
/** Refresh private placement, movement and per-slot reload bonuses after the active build changes. */
export function refreshPrivate(m: Member) {
  const build = buildOf(m);
  m.data.weaponReload = build.weapons.map((tool) => tool.stats?.reload ?? 0);
  m.data.costs = build.defenses.map((t) =>
    buildPrice(
      t.id,
      (build.stats?.towerCost ?? 0) +
        (t.stats?.towerCost ?? 0) -
        (defenses[t.id].trap && hasBoon(m, BoonId.DoubleTrigger) ? boonRules.trapPrice : 0),
    ),
  );
  m.data.placement = build.defenses.map((t) =>
    defenseProfile(t.id, combine(build.stats, t.stats), t.element, t.twist),
  );
  m.data.mobility = build.mobility ?? [];
  refreshPowers(m);
  m.data.stats = movementStats(m);
}
/**
 * Server state for a tower. Retain the builder and placement stats after a hero swap. `due` and
 * summon expiry are absolute ticks. `boost` counts remaining ticks.
 */
export interface Structure {
  view: Tower;
  owner: Member;
  /** At most four paid upgrades. Never transfer an ally's investment to the seller. */
  contributors?: Map<string, number>;
  stats: Stats;
  due: number;
  boost: number;
  boostFrom?: Supporter;
  cadence?: Cadence;
  expires: number;
  twist?: FittedTwist;
  /** Twist the defense was built with, kept while a slotted core replaces it. */
  fitted?: FittedTwist;
  /** Boss whose power its relic carries, the tick it is ready and the foes fallen nearby. */
  power?: number;
  powerAt?: number;
  fallen?: number;
  /** Progress a twist keeps between attacks: volleys, stored bolts, healing or damage taken. */
  tally?: number;
  /** Tick of the last shot of a spinning turret. */
  spunAt?: number;
  /** Foe a focused beam is holding. */
  focus?: number;
  /** Pulses each foe has spent in the acid. Forgotten when the foe leaves the arena. */
  soaked?: WeakMap<EnemyState, number>;
  /** Wave in which Last stand was spent. */
  stoodWave?: number;
  /** First tick at which another mine may set this one off early. */
  sparkAt?: number;
}
/** A companion posing as its hero. Foes chase it but cannot hurt it. */
export interface Double {
  view: Point & { id: string; hp: number };
}
/** Work a companion does away from its hero. */
export interface Post {
  owner: Member;
  /** Active deck slot when it left. Switching heroes calls it back. */
  hero: number;
  kind: number;
  view: PetPost;
  /** Confirmed command, so every pulse keeps its origin. */
  cast: number;
  power: number;
  due: number;
  /** Damage or hops kept between pulses. */
  tally: number;
  /** Foes the post has met, with ticks held or metres carried. */
  met: Map<EnemyState, number>;
  double?: Double;
  /** Lane and next waypoint of a companion travelling up a road, and its exact place. */
  route?: { lane: number; next: number };
  road?: Point;
  /** Cast bearing for a wave on open ground without lanes. */
  heading?: number;
}
/** An assist can credit a player directly or a permanent defense and its owner. */
export type Supporter = Member | Structure;
/** A faster cooldown is an assist only if the next attack actually fires early. */
interface Cadence {
  source: Supporter;
  ready: number;
  interval: number;
}

interface Rally {
  standard: Structure;
  bonus: number;
}
/** Only the strongest nearby standard contributes to a given action.
 * Snapshot its potency when the action begins, including travelling shots. */
export function rallyAt(a: Arena, point: Point, base: number) {
  let best: Rally | undefined;
  for (const standard of a.frontier?.allies(point, Infinity) ?? a.structures) {
    const t = standard.view;
    if (
      t === point ||
      t.kind !== DefenseId.RallyStandard ||
      t.hp <= 0 ||
      t.disabled > 0 ||
      !close(t, point, t.range)
    )
      continue;
    const strength = bonus(standard.stats, 'towerDamage') * bonus(standard.stats, 'elemental');
    const power =
      clamp(0.65 + 0.35 * strength + 0.07 * (t.tier - 1), 0.6, 2.5) *
      base *
      twistScale(standard.twist, 'power');
    if (!best || power > best.bonus) best = { standard, bonus: power };
  }
  return best;
}
/** Find or create the builder’s cumulative row by defense kind. Mutating it updates the run report. */
export function defenseReport(t: Structure) {
  const rows = (t.owner.data.report.deployments ??= []);
  let row = rows.find((d) => d.kind === t.view.kind);
  if (!row) {
    row = { kind: t.view.kind, placed: 0, spent: 0, damage: 0, kills: 0, healing: 0, repairs: 0 };
    rows.push(row);
  }
  return row;
}
/**
 * Server AI state for a public foe. Keep navigation, cast targets and damage sources private. Status
 * countdowns run in ticks and the linked warning belongs to the current cast.
 */
export interface EnemyState extends ReturnType<typeof enemyTimers> {
  /** Foes bound by Sovereign's Chain. They share a part of every blow until this tick. */
  chained?: { foes: readonly EnemyState[]; until: number; attack: Attack };
  serial: number;
  view: Enemy;
  speed: number;
  reach: number;
  attack: number;
  /** Fraction of baseline kill earnings after changing scheduled troop density. */
  credit: number;
  waypoint: number;
  /** Ground covered by the last step in metres, used to aim shots that take time to arrive. */
  step?: { x: number; z: number };
  /** Target locations are recorded at windup so players can evade. */
  target: Point;
  /** Private link to this cast's area or tether. Other hazards may outlive the caster. */
  warning?: Effect;
  aimId: string | number;
  purposeKind?: PurposeKind;
  /** Diagnostic label only. Never dispatch an impact by this text. */
  purpose: string;
  started: number;
  air: number;
  chill: number;
  lure?: Member | Structure | Double;
  /** Ticks spent walking to a core without landing a blow. */
  chase?: number;
  burning?: Attack;
  poisoned?: Attack;
  /** Last element and expiration tick for reactions. */
  element: number;
  until: number;
  ability: number;
  casts: number;
  phaseStart: number;
  aid: number;
  secret: boolean;
  hunting?: boolean;
  /** Came through a rift for a charging core. */
  hunter?: true;
  bonusSpawn: boolean;
  disengage: number;
  /** Ground pursuers can call a short-lived breach under a stationary,
   * inaccessible target in weapons-only survival. */
  pursuit?: Point & { hero: string; tick: number };
}
/** Every secondary hit shares the same budget with the attack that launched it. */
export interface Attack {
  owner: Member;
  /** Confirmed cast root for visual phases, never used to resolve attacks. */
  cast?: number;
  source: 'weapon' | 'defense' | 'spell' | 'pet' | 'environment';
  tower?: Structure;
  rally?: Rally;
  powerFrom?: Supporter;
  haste?: { source: Supporter; fraction: number };
  hero: number;
  weapon: number;
  origin: Point;
  stats: Stats;
  element: number;
  budget: { left: number; confirmed?: boolean };
  heavy?: boolean;
  knockback?: number;
  root?: number;
  freeze?: number;
  drain?: number;
  execute?: number;
  mark?: number;
  slow?: number;
  strip?: number;
  stun?: number;
  /** Twist effects on a direct hit. Shove is in metres up the lane, the others are ticks. */
  shove?: number;
  jolt?: number;
  spot?: number;
  /** The ball rolls through foes instead of bursting. */
  rolls?: boolean;
  /** Damage of the splinters when this attack kills. */
  shatter?: number;
  /** Boss whose power the tool behind this attack carries. */
  power?: number;
  /** Damage passed on by a named core or a boss power. It never spreads a second time. */
  echo?: true;
  /** Extra effect where a cannon or mortar shell lands. */
  aftermath?: (p: Point) => void;
}
/**
 * Server projectile state. Age and duration use ticks, splash radius uses metres and pierced tracks
 * prior targets. Keep the originating attack for delayed attribution.
 */
export interface Shell {
  view: Projectile;
  attack?: Attack;
  target?: EnemyState;
  /** IDs of foes already passed by a piercing shot, up to six per shell. */
  pierced?: number[];
  damage: number;
  radius: number;
  age: number;
  duration: number;
  bounces: number;
  remote: boolean;
  /** A solid ball keeps going after each hit and never bursts. */
  rolls?: boolean;
  /** Flies the shell itself instead of the shared ballistics. */
  step?: (s: Shell) => void;
  /** Runs where a grenade touches the ground before it stops. */
  bounce?: (p: Point) => void;
  /** Resolve a defense's shell where it stops. Weapons and enemies use the shared blast. */
  land?: (p: Point) => void;
}
/** Server hazard linked to a timed public effect. Its owner may disappear before the effect ends. */
export interface Zone {
  effect: Effect;
  attack?: Attack;
  kind: 'gas' | 'portal' | 'anchor' | 'tether' | 'roots' | 'corpse' | 'rupture';
  owner?: EnemyState;
  hp: number;
  due: number;
  lane: number;
  /** Sets off a gas canister. Only its thrower's grenades do. */
  burst?: () => void;
}
/** Queued wave entry. `due` counts ticks from the start of combat for this wave. */
export interface Spawn {
  carrier?: true;
  /** A sealed cache's bonus boss, with reduced health and its own reward rules. */
  echo?: true;
  due: number;
  kind: number;
  lane: number;
  boss: number;
  elite: boolean;
}
/** Count participating seats, including disconnected reservations and excluding extracted players. */
export const playerCount = (a: Arena) =>
  a.members.size - [...a.members.values()].filter((m) => m.view.state === 'extracted').length;
/** Include downed, dead and disconnected members until they extract or leave the mission. */
export const inPlay = (m: Member) => m.view.state !== 'extracted';
/** Check the combat state only. The caller must separately check connection and input eligibility. */
export const alive = (m: Member) => m.view.state === 'alive';
/** Test inclusive three-dimensional distance against a nonnegative radius in metres. */
export const close = (a: Point, b: Point, r: number) => dist2(a, b) <= r * r;
/** Test inclusive horizontal distance in metres, ignoring elevation when following a lane. */
export const within = (a: Point, b: Point, r: number) => distance2(a, b) <= r * r;
// A single owner maintains both arrays. Other systems can update an entity but
// cannot change iteration order or forget its public view when removing it.
class Entities<T extends { view: unknown }> {
  private readonly items: T[] = [];
  readonly entries: readonly T[] = this.items;
  readonly views: T['view'][] = [];
  constructor(private readonly expired: (item: T) => boolean) {}
  add(item: T) {
    this.items.push(item);
    this.views.push(item.view);
  }
  clear() {
    this.items.length = this.views.length = 0;
  }
  sweep() {
    // Stable compaction keeps the original encounter and random draw order.
    let write = 0;
    for (let read = 0; read < this.items.length; read++) {
      const item = this.items[read];
      if (this.expired(item)) continue;
      if (write !== read) {
        this.items[write] = item;
        this.views[write] = item.view;
      }
      write++;
    }
    if (write < this.items.length) this.items.length = this.views.length = write;
  }
}

/**
 * Optional server-side timing sample in milliseconds. Profiling never changes
 * a simulation decision or enters a replicated or persisted view.
 */
export interface StepTiming {
  now(): number;
  spawn: number;
  ai: number;
  path: number;
  towers: number;
  projectiles: number;
}

/** Terrain encounters share the combat pipeline. A siege owns its spatial queries, wall targets
 * and participant restrictions. Ordinary missions never install these hooks. */
export interface FieldBattle {
  injury?(
    inside: (target: Point, padding: number) => boolean,
    damage: number,
    origin: Point,
    radius?: number,
  ): void;
  damage?: number;
  cooldown?: number;
  healing?: number;
  repair?: boolean;
  spawned?(enemy: EnemyState): void;
  fallen?(member: Member): void;
  killed?(enemy: EnemyState, attack: Attack): void;
  engaged?(hero: Member, enemy?: EnemyState): void;
  canPursue?(enemy: EnemyState, hero: Member): boolean;
  target(enemy: EnemyState, hero?: Member): { at: Point; attack?: string | number } | undefined;
  candidates(at: Point, reach: number): EnemyState[];
  allies(at: Point, reach: number): Structure[];
}

/** Mutable per-room state. Public Snapshot contains only view objects and never owner links. */
export class Arena {
  frontier?: FieldBattle;
  timing?: StepTiming;
  readonly config: Config;
  readonly mode: number;
  readonly activity: (typeof modes)[number];
  /** Tick of the wave when its horde breaks in, or zero for an ordinary one. The prepared wave also
   * sets the live limit and troop strength. */
  surge = 0;
  maxActive: number = assault.maxActive;
  troop: ReturnType<typeof rank>;
  readonly featured: boolean;
  readonly streams: ReturnType<typeof missionStreams>;
  readonly rewardCopies: number;
  readonly onKill?: RewardInputs['onKill'];
  private nextReward = 1;
  private nextEnemy = 1;
  rewardId() {
    return this.nextReward++;
  }
  restoreSequence(rewards: number, enemies: number) {
    this.nextReward = rewards + 1;
    this.nextEnemy = enemies + 1;
  }
  enemySerial() {
    return this.nextEnemy++;
  }
  readonly world: Snapshot;
  readonly members = new Map<string, Member>();
  readonly departed = new Set<string>();
  private readonly enemies = new Entities<EnemyState>((e) => e.view.hp <= 0);
  private readonly towers = new Entities<Structure>((t) => t.view.hp <= 0);
  private readonly projectiles = new Entities<Shell>((s) => s.age >= s.duration);
  readonly foes = this.enemies.entries;
  readonly structures = this.towers.entries;
  readonly shells = this.projectiles.entries;
  readonly zones: Zone[] = [];
  /** Companions working away from their heroes. */
  readonly posts: Post[] = [];
  readonly rewards: Reward[] = [];
  scene: Layout;
  nav: Navigation;
  physics: Geometry;
  queue: Spawn[] = [];
  delayed: { at: number; run: () => void }[] = [];
  waveTime = 0;
  battleTime = 0;
  /** Damage every seat dealt this wave, from any source. */
  waveDamage = 0;
  modifier = -1;
  playersAtStart = 1;
  /** Largest group in combat at any point in the run. Departures never lower it. */
  peakParty = 1;
  coreDamaged = false;
  /** Combined weight of this wave's troops, the measure for charging a core. */
  waveWeight = 0;
  /** Rifts that will open beside a working core, in ticks of the wave clock. */
  rifts: { at: number; owner: Member }[] = [];
  danger = 0;
  /** Percent added to Heartstone health by shrines on this run. */
  vigor = 0;
  stage = 0;
  /** Server-selected destinations shared by everyone in a multi-region run. */
  routePool = maps.map((_, i) => i);
  /** Server-side assistants and encounter controls. */
  route: [number, number] = [0, 0];
  lastControl = -Infinity;
  lastCart = -Infinity;
  lastNotice = -Infinity;
  bonusSummoned = false;
  respawnMana = 0;
  private next = 1;
  readonly readyTicks: number;
  constructor(config: Config, day?: number, readySeconds?: number, rewards: RewardInputs = {}) {
    this.readyTicks = readySecondsSchema.parse(readySeconds) * HZ;
    this.config = { ...config, modifiers: [...config.modifiers] };
    this.mode = config.mode === ModeId.DailyChallenge ? daily(config.seed).mode : config.mode;
    this.activity = modes[this.mode];
    this.troop = rank(config.difficulty);
    this.featured = config.map === featured(day);
    this.streams = missionStreams(config.seed, config.runId, rewards.draw);
    this.rewardCopies = rewards.copies ?? 1;
    this.onKill = rewards.onKill;
    const state = openingState(config.map);
    this.scene = layout(config.map, config.seed, state, this.mode);
    this.physics = new Geometry(this.scene);
    this.nav = new Navigation(this.scene);
    this.world = {
      previousMaps: [],
      activity: this.mode,
      config: this.config,
      tick: 0,
      map: config.map,
      state,
      phase: this.mode === ModeId.Headquarters ? 'fortress' : 'prep',
      wave: 1,
      waves: this.activity.rules.waves ?? battlefield(config.map, this.mode).waves,
      remaining: -1,
      toSpawn: 0,
      forecast: [],
      bossIntro: 0,
      objectives: [],
      players: [],
      // Only live, permanent defenses occupy DU, even if their builder leaves.
      get du() {
        const mode = this.activity ?? this.config.mode;
        const rules = modes[mode].rules;
        if (rules.weaponsOnly) return 0;
        let free = rules.du(this.map);
        for (const t of this.towers) if (!t.temporary && t.hp > 0) free -= defenses[t.kind].du;
        return free;
      },
      towers: this.towers.views,
      enemies: this.enemies.views,
      effects: [],
      projectiles: this.projectiles.views,
      signals: [],
      notice: '',
      heat: Array(256).fill(0),
      reports: {},
    };
    this.setCores();
  }
  setCores() {
    const hp = Math.round(
      heartstoneHp(this.mode, this.world.map, this.config.difficulty) * (1 + this.vigor / 100),
    );
    this.world.objectives = this.activity.rules.weaponsOnly
      ? []
      : this.scene.objectives.map((p) => ({ ...p, hp, maxHp: hp, hit: 0 }));
  }
  newGeometry() {
    this.physics.free();
    this.scene = layout(this.world.map, this.config.seed, this.world.state, this.mode);
    this.physics = new Geometry(this.scene);
    this.nav = new Navigation(this.scene);
  }
  get tick() {
    return this.world.tick;
  }
  get risk() {
    return this.activity.risk;
  }
  get inBattle() {
    return this.world.phase === 'combat';
  }
  get training() {
    return this.mode === ModeId.Headquarters;
  }
  get rewardBonus() {
    return rewardBonus(this.config.mode, this.config.modifiers.length, this.featured, this.danger);
  }
  get syncLevel() {
    return 5 + this.world.map * 4 + this.config.difficulty * 7;
  }
  has(index: number) {
    return this.modifier === index || this.config.modifiers.includes(index);
  }
  /** Shared entity sequence across adjacent frontier battles. */
  nextId?: () => number;
  uid() {
    return this.nextId?.() ?? this.next++;
  }
  fx(
    kind: Effect['kind'],
    where: Point,
    radius: number,
    life: number,
    options: Partial<
      Pick<
        Effect,
        | 'element'
        | 'owner'
        | 'hostile'
        | 'crit'
        | 'amount'
        | 'to'
        | 'rubble'
        | 'cueKind'
        | 'text'
        | 'ultimate'
        | 'weapon'
        | 'technique'
        | 'power'
        | 'ability'
        | 'pet'
        | 'casterSlot'
        | 'mobility'
        | 'cast'
        | 'heading'
        | 'width'
        | 'tower'
        | 'victim'
        | 'impact'
      >
    > = {},
    required = false,
  ): Effect {
    const effect: Effect = {
      id: this.uid(),
      kind,
      ...at(where),
      radius,
      element: 0,
      hostile: false,
      start: this.tick,
      end: this.tick + life,
      ...options,
    };
    if (options.to) effect.to = at(options.to);
    // Keep warnings, map hazards and special interrupts even in crowded battles.
    if (required || this.world.effects.length < 220 || life >= 24 || effect.hostile || kind === 'death')
      this.world.effects.push(effect);
    return effect;
  }
  after(ticks: number, run: () => void) {
    this.delayed.push({ at: this.tick + ticks, run });
  }
  announce(text: string, life = 125, boss?: number) {
    if (boss === undefined) delete this.world.noticeBoss;
    else this.world.noticeBoss = boss;
    this.world.notice = text;
    this.lastNotice = this.tick + life;
  }
  addFoe(enemy: EnemyState) {
    this.frontier?.spawned?.(enemy);
    this.enemies.add(enemy);
  }
  addTower(t: Structure) {
    this.towers.add(t);
    if (!t.view.temporary) {
      const row = defenseReport(t);
      row.placed++;
      row.spent += t.view.spent;
    }
  }
  /** Rebinding a saved or unchanged weapon must not record a second purchase. */
  restoreTower(t: Structure) {
    this.towers.add(t);
  }
  addShot(s: Shell) {
    this.projectiles.add(s);
  }
  /** Attach sparse, public visual timers only on the outgoing frame. A
   * reconnect can show a root even when the initial burst is long gone. */
  statusCues(frame: Snapshot, near?: (v: Point) => boolean) {
    for (const enemy of this.foes) {
      const v = enemy.view;
      if (v.hidden || v.hp <= 0 || (near && !near(v))) continue;
      if (enemy.rooted > 0) (frame.rootedUntil ??= {})[v.id] = this.tick + enemy.rooted;
      const marked = Math.max(enemy.marked, enemy.spotted);
      if (marked > 0) (frame.markedUntil ??= {})[v.id] = this.tick + marked;
    }
  }
  clearTrainingTargets() {
    this.enemies.clear();
    this.clearShots();
  }
  clearShots() {
    this.projectiles.clear();
    this.delayed = [];
  }
  clearTowers() {
    this.towers.clear();
  }
  /** Remove expired entities only at a boundary between updates. */
  sweep() {
    this.enemies.sweep();
    this.towers.sweep();
    this.projectiles.sweep();
    this.world.effects = this.world.effects.filter((f) => f.end > this.tick);
    this.world.signals = this.world.signals.filter((f) => f.end > this.tick);
    for (let i = this.zones.length - 1; i >= 0; i--)
      if (this.zones[i].effect.end <= this.tick) this.zones.splice(i, 1);
  }
  dispose() {
    this.physics.free();
  }
}
