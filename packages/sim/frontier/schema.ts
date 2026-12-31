import { z } from 'zod';
import { parts, castleRules, type PartKind } from '../../content/frontier/rules';
import { challenges, type Risk } from '../../content/frontier/siege';
import { mounts } from '../../content/frontier/roads';
import { field } from '../../content/frontier/land';
import { defenses, priorities, maps } from '../../content';

const site = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9,/-]+$/);
const risk = z.enum(Object.keys(challenges) as Risk[]);
const number = z.int().nonnegative();
const id = number.positive();
const signed = z.int().min(-field.bounds).max(field.bounds);
const offset = z.number().min(-castleRules.reserve).max(castleRules.reserve);
const anchor = { x: signed, z: signed };
const mount = z.enum(['ground', 'wall', 'ceiling']);
const position = {
  x: offset,
  y: offset,
  z: offset,
  yaw: z
    .number()
    .min(-Math.PI * 2)
    .max(Math.PI * 2),
};
const service = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('store'),
    item: z.string().min(1).max(100),
    location: z.enum(['bag', 'vault']),
  }),
  z.strictObject({ type: z.literal('rune'), kind: number.max(255) }),
  z.strictObject({ type: z.literal('display'), show: z.boolean() }),
  z.strictObject({ type: z.literal('trophy'), boss: number.max(maps.length - 1).nullable() }),
  z.strictObject({ type: z.literal('supplies'), buy: z.boolean() }),
]);
const choice = z.strictObject({
  hero: z.string().min(1).max(100),
  kind: number.max(defenses.length - 1),
  surface: mount,
});
const part = z.enum([...Object.keys(parts), 'defense'] as PartKind[]);
const order = z
  .strictObject({ ...position, kind: part, defense: choice.optional(), variant: number.max(31).optional() })
  .refine((p) => (p.kind === 'defense') === !!p.defense);
const name = z
  .string()
  .trim()
  .min(1)
  .max(30)
  .regex(/^[\p{L}\p{M}\p{N} _.'’–-]+$/u);
const ids = z
  .array(number)
  .min(1)
  .max(128)
  .refine((values) => new Set(values).size === values.length);

/** Strict, bounded owner intent. There is deliberately no field for price, owner, timers, damage or stats. */
export const frontierSchema = z.strictObject({
  request: z.uuid(),
  revision: number,
  action: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('survey') }),
    z.strictObject({ type: z.literal('circuit'), site, mount: number.max(mounts.length - 1) }),
    z.strictObject({ type: z.literal('finishCircuit'), site }),
    z.strictObject({ type: z.literal('ride'), mount: number.max(mounts.length - 1).nullable() }),
    z.strictObject({ type: z.literal('travel'), to: site }),
    z.strictObject({ type: z.literal('discover'), site }),
    z.strictObject({ type: z.literal('search'), site }),
    z.strictObject({ type: z.literal('warden'), site }),
    z.strictObject({ type: z.literal('attune'), site, stone: number.max(2) }),
    z.strictObject({ type: z.literal('plunder'), site }),
    z.strictObject({ type: z.literal('supplies'), site, buy: z.boolean() }),
    z.strictObject({ type: z.literal('forget'), site, confirm: z.literal(true) }),
    z.strictObject({
      type: z.literal('siege'),
      difficulty: number.max(10005),
      risks: z.array(risk).max(Object.keys(challenges).length),
      confirm: z.literal(true),
    }),
    z.strictObject({ type: z.literal('reinforce'), siege: z.uuid() }),
    z.strictObject({ type: z.literal('advance'), wave: id }),
    z.strictObject({ type: z.literal('secure'), wave: id, confirm: z.literal(true) }),
    z.strictObject({ type: z.literal('emergency'), part: number.nullable(), limit: id.optional() }),
    z.strictObject({ type: z.literal('claim'), ...anchor }),
    z.strictObject({ type: z.literal('relocate'), ...anchor, confirm: z.literal(true) }),
    z.strictObject({ type: z.literal('order'), pieces: z.array(order).min(1).max(castleRules.queueBatch) }),
    z.strictObject({ type: z.literal('move'), id, ...position }),
    z.strictObject({ type: z.literal('gate'), id }),
    z.strictObject({ type: z.literal('upgrade'), id: number, branch: number.max(3).optional() }),
    z.strictObject({ type: z.literal('priority'), id, priority: number.max(priorities.length - 1) }),
    z.strictObject({ type: z.literal('demolish'), id, confirm: z.literal(true) }),
    z.strictObject({
      type: z.literal('repair'),
      ids: z.union([ids, z.literal('affordable')]),
      limit: id.optional(),
      confirm: z.literal(true),
    }),
    z.strictObject({ type: z.literal('replace'), index: number }),
    z.strictObject({ type: z.literal('hire') }),
    z.strictObject({ type: z.literal('queue'), id, move: z.enum(['first', 'up', 'down', 'last', 'cancel']) }),
    z.strictObject({ type: z.literal('collect') }),
    z.strictObject({ type: z.literal('facility'), id, service, profile: number }),
    z.strictObject({ type: z.literal('savePlan'), name }),
    z.strictObject({ type: z.literal('renamePlan'), id, name }),
    z.strictObject({ type: z.literal('deletePlan'), id, confirm: z.literal(true) }),
    z.strictObject({
      type: z.literal('rebuild'),
      id: z.union([number, z.literal('preSiege')]),
      limit: id.optional(),
      confirm: z.literal(true),
    }),
  ]),
});
/** Reliable operation receipt and the estate revision displayed to this player. */
export type FrontierCommand = z.infer<typeof frontierSchema>;
/** A browser action before attaching the optimistic quote and operation ID. */
export type FrontierIntent = FrontierCommand['action'];
