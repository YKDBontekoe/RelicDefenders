import { DefenseId } from './ids';
import { twists } from './twists';

/** Grades from weakest to strongest. A core stores its grade as one through five. */
export const coreGrades = ['Spark', 'Ember', 'Flame', 'Blaze', 'Nova'] as const;
/** Charge at which each grade begins. A full core holds 100. */
export const coreCharge = [0, 10, 26, 55, 100] as const;
/** The highest grade, stored as five. */
export const novaGrade = coreGrades.length;
/** Grade reached at a charge, from one through five. */
export const coreGrade = (charge: number) =>
  Math.max(1, coreCharge.filter((needed) => charge >= needed).length);
/** Best grade a difficulty can charge. Nova needs Nightmare or harder. */
export const topGrade = (difficulty: number) => Math.min(novaGrade, 3 + difficulty);

/** What a core grows on. The first list feeds on every foe that falls in its reach, because those
 * defenses hold, slow or support and rarely land the last hit. */
export const helperDefenses: ReadonlySet<number> = new Set([
  DefenseId.IronWall,
  DefenseId.RallyStandard,
  DefenseId.FrostAura,
  DefenseId.GravityWell,
  DefenseId.RepairStation,
  DefenseId.Snare,
  DefenseId.Decoy,
  DefenseId.BoneGuard,
  DefenseId.SoulLantern,
]);

/** Rules of a core inside a mission. */
export const coreRules = {
  /** Charge for beating a whole wave alone on Normal, and the extra per difficulty step. */
  wave: 38,
  waveStep: 0.1,
  /** Share for a foe another source defeats within reach, and for a helper's own field. */
  nearby: 0.5,
  helper: 0.75,
  /** A helper feeds from at least this far, in metres. */
  helperReach: 7,
  /** Charge for every wave the defense survives with its core. */
  survive: 6,
  /** Weight of an elite and of a boss against one ordinary foe. */
  elite: 3,
  bossShare: 0.12,
  /** Drop chances. Clearing a wave without a core adds its chance until one falls. */
  boss: 0.7,
  carrier: 0.5,
  eliteDrop: 0.06,
  clear: 0.6,
  pickup: 3,
  /** Troops per grade that arrive as elites, and how far any elite notices the core, in metres. */
  hunters: 2,
  sight: 11,
  sightStep: 1.5,
  /** From Ember on, rifts open near the core at these points of the wave, this many metres away. Each
   * releases one elite per grade. */
  rifts: [0.3, 0.7],
  riftGap: 10,
  /** Extra damage a hunter deals to the defense that holds the core, per grade. */
  fury: 0.3,
} as const;

/** Bonus rolls. None of them adds damage. `best` is the value of a flawless roll. */
export const coreBonuses = [
  { name: 'Steady', text: (n: number) => n + '% weaker drawback', best: 40 },
  { name: 'Potent', text: (n: number) => '+' + n + '% effect strength', best: 20 },
  { name: 'Sturdy', text: (n: number) => '+' + n + '% defense health', best: 25 },
  { name: 'Thrifty', text: (n: number) => '−' + n + '% build cost', best: 20 },
  { name: 'Mending', text: (n: number) => '+' + n + '% repair for the same mana', best: 25 },
] as const;
/** Stable names for the positions in {@link coreBonuses}. Saves store these. */
export const CoreBonusId = { Steady: 0, Potent: 1, Sturdy: 2, Thrifty: 3, Mending: 4 } as const;
/** Different bonuses per grade. */
export const coreRolls = [1, 2, 2, 3, 3] as const;
/** Lowest and highest quality a roll can have per grade, in percent of its best value. */
export const coreQuality = [
  [1, 45],
  [10, 60],
  [25, 75],
  [40, 90],
  [55, 100],
] as const;
/** Quality every roll of a Nova core needs for the perfect look. */
export const perfectQuality = 90;
/** Value of a bonus roll from its quality. */
export const bonusValue = (kind: number, quality: number) =>
  Math.max(1, Math.round((coreBonuses[kind].best * quality) / 100));

/** Twists a sealed core for this defense can hold. */
export const twistsOf = (defense: number) => twists.filter((t) => t.defense === defense);
