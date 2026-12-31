import { BossId, DefenseId } from './ids';

/** Two behavior twists per defense, then one named unique per boss. IDs are stored in saves. The first
 * range is `defense * 2 + variant` and the second is {@link firstUnique} plus the boss, so append new
 * variants in a separate range instead of inserting rows. */
export const TwistId = {
  LastStand: 0,
  BatteringWall: 1,
  BarbedHooks: 2,
  SpringSpikes: 3,
  ClusterShell: 4,
  RollingBall: 5,
  MendingColors: 6,
  DreadBanner: 7,
  BrittleIce: 8,
  LingeringFrost: 9,
  Overload: 10,
  Capacitor: 11,
  FocusLens: 12,
  SplitPrism: 13,
  CrushingCore: 14,
  Undertow: 15,
  Spotter: 16,
  SuppressingFire: 17,
  RepairDrones: 18,
  Swarm: 19,
  ScorchedEarth: 20,
  TwinLoad: 21,
  EmergencyCrew: 22,
  FieldPlating: 23,
  Harpoon: 24,
  LongShot: 25,
  BearTrap: 26,
  SkyNet: 27,
  FallingStones: 28,
  TarDrip: 29,
  Grudge: 30,
  FlashPowder: 31,
  GraveFeast: 32,
  ScythingGuard: 33,
  SoulJar: 34,
  BindingLight: 35,
  BacklineAmbush: 36,
  GraveProcession: 37,
  Whirlwind: 38,
  ThrownBlades: 39,
  CreepingMiasma: 40,
  Contagion: 41,
  Afterburn: 42,
  BlueFlame: 43,
  Dissolve: 44,
  Geyser: 45,
  Implosion: 46,
  DaisyChain: 47,
  MarshalsOath: 48,
  RegentsGarden: 49,
  BreakerWheel: 50,
  MawsTeeth: 51,
  MatronsWinter: 52,
  ColossusHeart: 53,
  RocsBrood: 54,
  LastStar: 55,
  SovereignsChain: 56,
  ArchitectsDoor: 57,
} as const;
export type TwistId = (typeof TwistId)[keyof typeof TwistId];

/** Shared by the simulation and the descriptions below. Times are in seconds, distances in metres
 * and shares are fractions of the ordinary hit. */
export const twistRules = {
  /** A foe shoved, dragged or jolted by any twist resists the next one for this long. */
  resist: 3,
  standHealth: 0.25,
  shove: 1.6,
  hooks: 1.2,
  spring: 2.2,
  bomblets: 3,
  bombletShare: 0.45,
  bombletRadius: 2,
  mendShare: 0.35,
  dread: 1.4,
  /** Extra hero damage against a spotted foe, in percent. */
  spotted: 28,
  brittle: 1.5,
  linger: 4,
  jolt: 0.5,
  overload: 1,
  overloadJumps: 2,
  charges: 6,
  chargeEvery: 1,
  focusStep: 0.1,
  focusMax: 2,
  splitTargets: 3,
  splitShare: 0.5,
  coreReach: 0.4,
  coreShare: 1.6,
  rimShare: 0.8,
  undertow: 4,
  spotEvery: 10,
  spot: 2.5,
  suppress: 1.2,
  droneMend: 0.5,
  droneMendRange: 8,
  swarmShots: 2,
  swarmBase: 0.75,
  swarmShare: 0.3,
  scorchSeconds: 4,
  scorchShare: 0.07,
  scorchRadius: 3,
  twinShare: 0.43,
  twinGap: 5,
  crewPower: 2.6,
  plateEvery: 3,
  plate: 1.5,
  harpoon: 4,
  nearShare: 0.6,
  farShare: 1.5,
  nearRange: 5,
  farRange: 16,
  longShot: 10,
  bearRoot: 4,
  bearShare: 3,
  netHeight: 9,
  netSlow: 1.2,
  tar: 1,
  grudgeShare: 0.8,
  grudgeMax: 2,
  flash: 1.5,
  flashShare: 0.35,
  feastRange: 6,
  feast: 0.08,
  scytheTargets: 4,
  scytheShare: 0.32,
  jarMax: 120,
  jarBelow: 0.4,
  bindTargets: 3,
  bind: 2,
  ambush: 0.8,
  processionTargets: 3,
  processionShare: 0.41,
  whirl: 0.7,
  thrownTargets: 4,
  miasmaEvery: 6,
  contagionRadius: 4,
  contagion: 8,
  burnEvery: 6,
  burnSeconds: 3,
  burnShare: 0.5,
  burnRadius: 2.4,
  blueStrip: 3,
  dissolveStart: 0.6,
  dissolveStep: 0.3,
  dissolveMax: 2,
  geyserEvery: 4,
  geyserReach: 1.7,
  geyserShare: 1.6,
  implosionReach: 1.6,
  implosionDelay: 0.35,
  daisyRange: 8,
  daisyEvery: 8,
  oathRange: 7,
  oathShare: 0.5,
  gardenRadius: 3,
  garden: 2.4,
  /** Shots until the wheel reaches full speed, the shots it then lasts and the rest after them. */
  wheelRise: 20,
  wheelShots: 32,
  wheelSpeed: 2,
  wheelRest: 2.5,
  teethRadius: 2.6,
  teethShare: 0.6,
  teethTargets: 5,
  winterEvery: 8,
  winter: 1.4,
  heartDelay: 1.5,
  heartShare: 0.34,
  heartReach: 1.35,
  broodEvery: 6,
  broodTargets: 5,
  broodShare: 0.6,
  brood: 0.5,
  starEvery: 5,
  starReach: 1.6,
  starRadius: 3.4,
  starShare: 0.24,
  starDelay: 0.9,
  chainTargets: 4,
  chainShare: 0.1,
  chainHold: 2.5,
  doorEvery: 6,
  door: 14,
};
const r = twistRules;

/** Multiplied after gear and skills, so a strong build cannot outgrow a drawback. */
export type TwistTrait = 'power' | 'rate' | 'reach' | 'health';
/** Percent lost by a Spark core and by a Nova core. The grades between them share the way evenly. */
type Losses = readonly [number, number];
interface TwistRow {
  name: string;
  description: string;
  drawback: Partial<Record<TwistTrait, Losses>>;
  /** Percent gained at every grade. */
  gain?: Partial<Record<TwistTrait, number>>;
}
/** A power with its catalog ID and the defense it belongs to. */
export interface Twist extends TwistRow {
  id: number;
  defense: number;
  /** Boss that carries this one-of-a-kind power. Absent on the ordinary twists. */
  boss?: number;
}

const heavy: Losses = [45, 30];
const firm: Losses = [35, 20];
const fair: Losses = [25, 12];
const light: Losses = [20, 8];

const rows: Record<number, [TwistRow, TwistRow]> = {
  [DefenseId.IronWall]: [
    {
      name: 'Last stand',
      description: `Once per wave, a blow that would break the wall leaves it at ${100 * r.standHealth}% health.`,
      drawback: { health: fair },
    },
    {
      name: 'Battering wall',
      description: `Its strikes shove the attacker ${r.shove} m back up the lane.`,
      drawback: { power: heavy },
    },
  ],
  [DefenseId.SpikeTrench]: [
    {
      name: 'Barbed hooks',
      description: `Struck enemies stay slowed for ${r.hooks} seconds.`,
      drawback: { power: heavy },
    },
    {
      name: 'Spring spikes',
      description: `Each strike throws enemies ${r.spring} m back up the lane.`,
      drawback: { rate: firm },
    },
  ],
  [DefenseId.SiegeCannon]: [
    {
      name: 'Cluster shell',
      description: `The shell scatters ${r.bomblets} small charges that blast the ground around it.`,
      drawback: { power: heavy },
    },
    {
      name: 'Rolling ball',
      description: 'A solid ball rolls through every enemy in its path instead of exploding.',
      drawback: { rate: fair },
    },
  ],
  [DefenseId.RallyStandard]: [
    {
      name: 'Mending colors',
      description: 'Each pulse also repairs nearby defenses.',
      drawback: { power: firm },
    },
    {
      name: 'Dread banner',
      description: 'Enemies in its reach are slowed.',
      drawback: { reach: fair },
    },
  ],
  [DefenseId.FrostAura]: [
    {
      name: 'Brittle ice',
      description: `Frozen enemies take ${r.spotted}% more damage from heroes.`,
      drawback: { reach: fair },
    },
    {
      name: 'Lingering frost',
      description: `Enemies stay slowed for ${r.linger} seconds after a pulse.`,
      drawback: { power: firm },
    },
  ],
  [DefenseId.LightningSpire]: [
    {
      name: 'Overload',
      description: `The bolt stuns its first target for ${r.overload} second but makes only ${r.overloadJumps} jumps.`,
      drawback: { rate: light },
    },
    {
      name: 'Capacitor',
      description: `Stores up to ${r.charges} bolts while no enemy is near, then releases them in a burst.`,
      drawback: { rate: fair },
    },
  ],
  [DefenseId.PrismBeam]: [
    {
      name: 'Focus lens',
      description: `The beam grows up to ${100 * (r.focusMax - 1)}% stronger while it holds one target.`,
      drawback: { power: heavy },
    },
    {
      name: 'Split prism',
      description: `Splits into ${r.splitTargets} weaker beams, each at a different enemy. They no longer pierce.`,
      drawback: { reach: fair },
    },
  ],
  [DefenseId.GravityWell]: [
    {
      name: 'Crushing core',
      description: 'Enemies near the center take more damage. Those at the edge take less.',
      drawback: { reach: fair },
    },
    {
      name: 'Undertow',
      description: `Drags enemies ${r.undertow} m back up the lane instead of pulling them in.`,
      drawback: { power: fair },
    },
  ],
  [DefenseId.BoltTurret]: [
    {
      name: 'Spotter',
      description: `Every ${r.spotEvery}th volley marks an enemy. Heroes deal ${r.spotted}% more damage to it for ${r.spot} seconds.`,
      drawback: { rate: fair },
    },
    {
      name: 'Suppressing fire',
      description: 'Bolts slow the enemies they hit.',
      drawback: { power: fair },
    },
  ],
  [DefenseId.DroneNest]: [
    {
      name: 'Repair drones',
      description: `Each launch also repairs the most damaged defense within ${r.droneMendRange} m.`,
      drawback: { power: firm },
    },
    {
      name: 'Swarm',
      description: `Launches ${r.swarmShots} more drones, but every shot is weaker.`,
      drawback: { reach: fair },
    },
  ],
  [DefenseId.Mortar]: [
    {
      name: 'Scorched earth',
      description: `Shells leave burning ground for ${r.scorchSeconds} seconds.`,
      drawback: { power: firm },
    },
    {
      name: 'Twin load',
      description: 'Fires two half-size loads, the second at another part of the crowd.',
      drawback: { rate: light },
    },
  ],
  [DefenseId.RepairStation]: [
    {
      name: 'Emergency crew',
      description: 'Puts all its work into the most damaged hero or defense and ignores the rest.',
      drawback: { reach: fair },
    },
    {
      name: 'Field plating',
      description: `Every ${r.plateEvery}rd pulse shields nearby heroes from 60% of damage for ${r.plate} seconds.`,
      drawback: { power: heavy },
    },
  ],
  [DefenseId.Ballista]: [
    {
      name: 'Harpoon',
      description: `Bolts drag their target ${r.harpoon} m back up the lane.`,
      drawback: { rate: firm },
    },
    {
      name: 'Long shot',
      description: `Hits harder beyond ${r.longShot} m and weaker up close.`,
      drawback: { rate: light },
    },
  ],
  [DefenseId.Snare]: [
    {
      name: 'Bear trap',
      description: `Closes on the toughest enemy only, hits it ${r.bearShare} times as hard and holds it for ${r.bearRoot} seconds.`,
      drawback: { rate: light },
    },
    {
      name: 'Sky net',
      description: 'Also catches flying enemies and slows them.',
      drawback: { power: heavy },
    },
  ],
  [DefenseId.CeilingVolley]: [
    {
      name: 'Falling stones',
      description: `Drops rubble that stuns for ${r.jolt} seconds.`,
      drawback: { rate: firm },
    },
    {
      name: 'Tar drip',
      description: 'Tar slows enemies and weakens their armor.',
      drawback: { power: heavy },
    },
  ],
  [DefenseId.Decoy]: [
    {
      name: 'Grudge',
      description: 'Its final explosion grows with all the damage it took. Repair it to feed the grudge.',
      drawback: { health: firm },
    },
    {
      name: 'Flash powder',
      description: `Its final explosion stuns for ${r.flash} seconds but deals little damage.`,
      drawback: { health: fair },
    },
  ],
  [DefenseId.BoneGuard]: [
    {
      name: 'Grave feast',
      description: `Regains ${100 * r.feast}% health when an enemy dies within ${r.feastRange} m instead of with each strike.`,
      drawback: { power: fair },
    },
    {
      name: 'Scything guard',
      description: `Sweeps up to ${r.scytheTargets} enemies with a weaker strike.`,
      drawback: { rate: fair },
    },
  ],
  [DefenseId.SoulLantern]: [
    {
      name: 'Soul jar',
      description: `Stores healing nobody needs and releases it when a hero falls below ${100 * r.jarBelow}% health.`,
      drawback: { power: fair },
    },
    {
      name: 'Binding light',
      description: `Drained enemies are slowed, but it holds only ${r.bindTargets} at a time.`,
      drawback: { reach: light },
    },
  ],
  [DefenseId.GraveGate]: [
    {
      name: 'Backline ambush',
      description: 'The guard rises behind the rearmost enemy in reach and stuns it longer.',
      drawback: { power: light },
    },
    {
      name: 'Grave procession',
      description: `Raises ${r.processionTargets} smaller guards against different enemies.`,
      drawback: { rate: fair },
    },
  ],
  [DefenseId.SpectralBlades]: [
    {
      name: 'Whirlwind',
      description: 'The spin drags back enemies that slip past the blades.',
      drawback: { power: fair },
    },
    {
      name: 'Thrown blades',
      description: `Reaches much farther but strikes only ${r.thrownTargets} enemies.`,
      drawback: { power: light },
      gain: { reach: 70 },
    },
  ],
  [DefenseId.PoisonVent]: [
    {
      name: 'Creeping miasma',
      description: `Every ${r.miasmaEvery}th release leaves a gas cloud that any fire can ignite.`,
      drawback: { power: heavy },
    },
    {
      name: 'Contagion',
      description: 'Enemies that die poisoned infect everyone around them.',
      drawback: { power: firm },
    },
  ],
  [DefenseId.FlameJet]: [
    {
      name: 'Afterburn',
      description: `Regularly sets the ground alight for ${r.burnSeconds} seconds.`,
      drawback: { power: firm },
    },
    {
      name: 'Blue flame',
      description: 'A hotter flame weakens armor.',
      drawback: { reach: fair },
    },
  ],
  [DefenseId.AcidBath]: [
    {
      name: 'Dissolve',
      description: 'Damage starts low and grows the longer an enemy stays in the acid.',
      drawback: { reach: fair },
    },
    {
      name: 'Geyser',
      description: `Every ${r.geyserEvery}th pulse erupts across a wider area and reaches flying enemies.`,
      drawback: { power: firm },
    },
  ],
  [DefenseId.VolatileMine]: [
    {
      name: 'Implosion',
      description: 'Pulls enemies in from farther away just before it explodes.',
      drawback: { rate: heavy },
    },
    {
      name: 'Daisy chain',
      description: `The blast sets off your other mines within ${r.daisyRange} m early.`,
      drawback: { rate: firm },
    },
  ],
};

/** One named core per boss, in boss order. Every one belongs to a different defense. */
const uniqueRows: readonly (TwistRow & { boss: number; defense: number })[] = [
  {
    boss: BossId.CinderMarshal,
    defense: DefenseId.IronWall,
    name: "Marshal's Oath",
    description: `Takes half of every blow aimed at your party's defenses within ${r.oathRange} m.`,
    drawback: { power: heavy },
  },
  {
    boss: BossId.ThornRegent,
    defense: DefenseId.SpikeTrench,
    name: "Regent's Garden",
    description: `Every enemy that falls on it bursts into roots that hold others within ${r.gardenRadius} m for ${r.garden} seconds.`,
    drawback: { rate: light },
  },
  {
    boss: BossId.Millbreaker,
    defense: DefenseId.BoltTurret,
    name: 'Breaker Wheel',
    description: `Spins up to ${r.wheelSpeed} times its attack speed over ${r.wheelRise} shots, then stops to cool for ${r.wheelRest} seconds after ${r.wheelShots}.`,
    drawback: { power: firm },
  },
  {
    boss: BossId.QuartzMaw,
    defense: DefenseId.SpectralBlades,
    name: "Maw's Teeth",
    description: `Enemies it kills shatter into quartz that cuts up to ${r.teethTargets} others beside them.`,
    drawback: { power: firm },
  },
  {
    boss: BossId.RimeMatron,
    defense: DefenseId.FrostAura,
    name: "Matron's Winter",
    description: `Every ${r.winterEvery}th pulse freezes everything in its reach solid for ${r.winter} seconds.`,
    drawback: { reach: fair },
  },
  {
    boss: BossId.MoltenColossus,
    defense: DefenseId.VolatileMine,
    name: 'Heart of the Colossus',
    description: `The ground erupts a second time ${r.heartDelay} seconds after each blast, across a wider circle.`,
    drawback: { power: firm },
  },
  {
    boss: BossId.TempestRoc,
    defense: DefenseId.DroneNest,
    name: "Roc's Brood",
    description: `Every ${r.broodEvery}th launch calls lightning on up to ${r.broodTargets} enemies and jolts them.`,
    drawback: { power: firm },
  },
  {
    boss: BossId.PaleAstronomer,
    defense: DefenseId.Ballista,
    name: 'The Last Star',
    description: `Every ${r.starEvery}th bolt pulls a star down on the strongest enemy near it, even behind walls.`,
    drawback: { rate: fair },
  },
  {
    boss: BossId.ChainSovereign,
    defense: DefenseId.SoulLantern,
    name: "Sovereign's Chain",
    description: `Chains ${r.chainTargets} enemies together. Damage to one also hurts the others for ${100 * r.chainShare}%.`,
    drawback: { power: heavy },
  },
  {
    boss: BossId.RiftArchitect,
    defense: DefenseId.GravityWell,
    name: "The Architect's Door",
    description: `Every ${r.doorEvery}th pull drops the enemy closest to your Heartstone ${r.door} m back up its lane.`,
    drawback: { reach: fair },
  },
];
/** First ID of the named cores. */
export const firstUnique = 48;
const ordinary: readonly Twist[] = Object.keys(rows)
  .map(Number)
  .sort((a, b) => a - b)
  .flatMap((defense) => rows[defense].map((row, i) => ({ ...row, defense, id: defense * 2 + i })));
/** The named cores, indexed by the boss that carries each one. */
export const uniques: readonly Twist[] = uniqueRows.map((row, i) => ({ ...row, id: firstUnique + i }));
/** Every twist in ID order. */
export const twists: readonly Twist[] = [...ordinary, ...uniques];
/** Whether a stored twist is one of the named cores. */
export const isUnique = (id: number) => id >= firstUnique;

/** A core at work in one defense tool or tower. */
export interface FittedTwist {
  id: number;
  /** Core grade from one through five. */
  grade: number;
  /** Percent of the drawback removed by bonus rolls. */
  steady?: number;
  /** Percent added to the strength of the effect by bonus rolls. */
  potent?: number;
  /** Every bonus roll is close to its best. Only changes the look. */
  perfect?: true;
}
const lossAt = ([spark, nova]: Losses, grade: number, steady = 0) =>
  (spark + ((nova - spark) * (Math.min(5, Math.max(1, grade)) - 1)) / 4) * (1 - steady / 100);
/** Multiplier for one trait. It stays 1 without a twist or when the twist leaves the trait alone. */
export function twistScale(fitted: FittedTwist | undefined, trait: TwistTrait): number {
  const twist = fitted && twists[fitted.id];
  if (!twist) return 1;
  const range = twist.drawback[trait];
  const lost = range ? lossAt(range, fitted.grade, fitted.steady) : 0;
  return (1 + (twist.gain?.[trait] ?? 0) / 100) * (1 - lost / 100);
}
/** How strong the special effect is, from 60% in a Spark core to 100% in a Nova core. */
export const twistForce = ({ grade, potent = 0 }: Pick<FittedTwist, 'grade' | 'potent'>) =>
  (0.5 + 0.1 * Math.min(5, Math.max(1, grade))) * (1 + potent / 100);

/** Distances, times and healing that grow with the core. Damage shares are left out, so a better
 * core controls and supports more without hitting harder. */
const growing = [
  'shove',
  'hooks',
  'spring',
  'bombletRadius',
  'mendShare',
  'dread',
  'brittle',
  'linger',
  'jolt',
  'overload',
  'undertow',
  'spot',
  'suppress',
  'droneMend',
  'scorchRadius',
  'plate',
  'harpoon',
  'bearRoot',
  'netSlow',
  'tar',
  'flash',
  'feast',
  'jarMax',
  'bind',
  'ambush',
  'whirl',
  'contagionRadius',
  'burnRadius',
  'blueStrip',
  'oathShare',
  'garden',
  'winter',
  'brood',
  'starRadius',
  'chainHold',
  'door',
] as const satisfies readonly (keyof typeof twistRules)[];
const tables = new Map<number, typeof twistRules>();
/** Rules for one core. The numbers in a description belong to full strength. */
export function rulesFor(fitted: FittedTwist): typeof twistRules {
  const force = twistForce(fitted);
  let table = tables.get(force);
  if (!table) {
    table = { ...twistRules };
    for (const key of growing) table[key] *= force;
    tables.set(force, table);
  }
  return table;
}
const traitNames: Record<TwistTrait, string> = {
  power: 'power',
  rate: 'attack speed',
  reach: 'range',
  health: 'health',
};
/** Player-facing drawback of a core, such as "−25% range". */
export function drawbackText(id: number, grade: number, steady = 0) {
  return Object.entries(twists[id].drawback)
    .map(
      ([trait, lost]) =>
        '−' + Math.round(lossAt(lost, grade, steady)) + '% ' + traitNames[trait as TwistTrait],
    )
    .join(' · ');
}
