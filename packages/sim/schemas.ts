import { EnemyId, RegionId, ModeId } from '../content/ids';
import { boons, journeyRules, enemyById, modes, facilities, priorities, modifiers } from '../content';
import { z } from 'zod';
import { indoorSiege, indoorSites } from '../content/indoor';

/**
 * Run identity and starting rules supplied by the server. Keep the initial map and chosen mode here
 * even when travel changes the live map or a Daily selects another activity.
 */
export interface Config {
  /** UUID supplied by the authoritative server. */
  runId: string;
  seed: number;
  map: number;
  mode: number;
  difficulty: number;
  modifiers: number[];
  scaling?: 'open' | 'sync' | 'mentor';
}

const n = z.number();
const i = z.number().int().nonnegative();
const axis = n.min(-1).max(1);
const coord = n.min(-128).max(128);
const yaw = n.min(-100000).max(100000);
const slot = i.max(3);
const key = z.string().min(1).max(100);
/** Host policy in whole seconds. A party cannot override the server's timer. */
export const readySecondsSchema = z.int().min(1).max(300).default(45);
/**
 * Parse a bounded run configuration. Reject extra fields, duplicate modifiers and incompatible map
 * and mode pairs. Party eligibility is checked separately at admission.
 */
export const configSchema = z
  .strictObject({
    runId: key,
    seed: i.max(0xffffffff),
    map: i.max(RegionId.Headquarters),
    mode: i.max(modes.length - 1),
    difficulty: i.max(10005),
    modifiers: z.array(i.max(modifiers.length - 1)).max(modifiers.length),
    scaling: z.enum(['open', 'sync', 'mentor']).optional(),
  })
  .refine(
    (c) =>
      (c.map === RegionId.Headquarters) === (c.mode === ModeId.Headquarters) &&
      (c.mode !== ModeId.Frontier ||
        (c.map === RegionId.EmberfallKeep &&
          !c.difficulty &&
          !c.modifiers.length &&
          (!c.scaling || c.scaling === 'open'))) &&
      (c.mode !== indoorSiege || c.map < indoorSites.length) &&
      new Set(c.modifiers).size === c.modifiers.length,
  );

/** One fixed step. Out of sequence inputs are rejected. Send at 30 Hz. */
export const inputSchema = z.strictObject({
  seq: i,
  x: axis,
  z: axis,
  yaw,
  pitch: n.min(-1.56).max(1.56),
  sprint: z.boolean().optional(),
  slide: z.boolean().optional(),
  jump: z.boolean().optional(),
  dodge: z.boolean().optional(),
  fire: z.boolean().optional(),
  alt: z.boolean().optional(),
  aim: z.boolean().optional(),
  interact: z.boolean().optional(),
  /** Explicit choice for one interaction, never authority over distance or ownership. */
  pickupId: key.optional(),
  reload: z.boolean().optional(),
  /** Mastery move of the weapon in hand, held to charge or steer. */
  technique: z.boolean().optional(),
  /** Special mobility skill held. */
  moveSkill: z.enum(['airDash', 'wallRun', 'glide', 'grapple', 'slam', 'teleport']).optional(),
});
/** One sequenced movement sample. Axes are normalized to −1 through 1 and look angles use radians. */
export type Input = z.infer<typeof inputSchema>;
const pos = { x: coord, z: coord };
const build = { ...pos, y: coord, yaw, surface: z.enum(['ground', 'wall', 'ceiling']).optional() };
const requestId = key;
/**
 * Validate discrete commands by type. Bound slots, world coordinates in metres and the number of
 * drawing points. The mission still checks the current phase, ownership and available resources.
 */
export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('switch'), requestId, slot }),
  z.strictObject({ type: z.literal('weapon'), requestId, slot: i.max(1) }),
  z.strictObject({ type: z.literal('cast'), requestId, slot: i.max(5) }), // 4 ultimate, 5 pet
  z.strictObject({ type: z.literal('place'), requestId, slot, ...build }),
  z.strictObject({ type: z.literal('move'), requestId, id: i, ...build }),
  z.strictObject({ type: z.literal('sell'), requestId, id: i }),
  z.strictObject({ type: z.literal('repair'), requestId, id: i }),
  z.strictObject({ type: z.literal('repairAll'), requestId }),
  z.strictObject({ type: z.literal('upgrade'), requestId, id: i, tier: i.max(4), branch: slot.optional() }),
  z.strictObject({ type: z.literal('target'), requestId, id: i, priority: i.max(priorities.length - 1) }),
  z.strictObject({
    type: z.literal('ready'),
    requestId,
    wave: i,
    // Missing phase means preparation only. A delayed wave vote can never finish a run.
    phase: z.enum(['prep', 'postmatch']).optional(),
    choice: z.boolean(),
  }),
  z.strictObject({
    type: z.literal('route'),
    requestId,
    wave: i,
    stop: i.max(journeyRules.first + journeyRules.second + 1),
  }),
  // The wave keeps a delayed press from answering the next stop.
  z.strictObject({ type: z.literal('deal'), requestId, wave: i, choice: slot }),
  z.strictObject({ type: z.literal('boon'), requestId, boon: i.max(boons.length - 1) }),
  z.strictObject({ type: z.literal('slotCore'), requestId, id: i }),
  z.strictObject({ type: z.literal('sealCore'), requestId }),
  z.strictObject({ type: z.literal('extract'), requestId }),
  z.strictObject({ type: z.literal('claim'), requestId, id: key, nearby: z.boolean().optional() }),
  z.strictObject({ type: z.literal('protect'), requestId, id: key }),
  z.strictObject({ type: z.literal('ping'), requestId, ...pos }),
  z.strictObject({ type: z.literal('draw'), requestId, points: z.array(z.strictObject(pos)).min(2).max(32) }),
  z.strictObject({ type: z.literal('skip'), requestId }),
  z.strictObject({ type: z.literal('pause'), requestId, paused: z.boolean() }),
  z.strictObject({
    type: z.literal('train'),
    requestId,
    kind: i.refine((kind) => kind === EnemyId.TrainingDummy || !!enemyById[kind]),
  }),
  z.strictObject({ type: z.literal('visit'), requestId, facility: i.max(facilities.length - 1) }),
  z.strictObject({ type: z.literal('dismiss'), requestId }),
]);
/** One discrete command. Reuse `requestId` on retry so the seat can replay a cached result. */
export type Action = z.infer<typeof actionSchema>;
export { frontierSchema, type FrontierCommand, type FrontierIntent } from './frontier/schema';
