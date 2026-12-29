import {
  ArmorSkinId,
  armorSkins,
  bodyTypes,
  canonicalSlots,
  celebrations,
  decorations,
  effects,
  hairStyles,
  lighting,
  markings,
  petAccessories,
  petGear,
  petSkills,
  poses,
  regions,
  rooms,
  runeTypes,
  slots,
  species,
  styleEffects,
  themes,
  voices,
  weaponSkins,
  weather,
} from '../progression/catalog';
import { classes, maps, weapons, pets, abilities, defenses } from '../content';
import { z } from 'zod';
import type { Action, SocialAction } from '../progression/types';
const integer = (max: number, min = 0) => z.int().min(min).max(max);
const id = z.uuid();
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const name = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .regex(/^[\p{L}\p{M}\p{N} _.'’–-]+$/u);
const appearance = z
  .strictObject({
    species: integer(species.length - 1),
    body: integer(bodyTypes.length - 1),
    face: integer(15),
    hair: integer(hairStyles.length - 1),
    skin: color,
    hairColor: color,
    eyes: color,
    dye: color,
    trim: color,
    mark: integer(markings.length - 1),
    voice: integer(voices.length - 1),
    idle: integer(poses.length - 1),
    celebration: integer(celebrations.length - 1),
    aura: integer(styleEffects.length - 1),
    trail: integer(styleEffects.length - 1),
    armor: integer(armorSkins.length - 1),
    cape: integer(5),
  })
  .partial();
const position = z.number().min(-64).max(64);
const decor = z.strictObject({
  id: id.optional(),
  kind: integer(decorations.length - 1),
  x: position,
  y: position,
  z: position,
  yaw: z.number().min(-10000).max(10000),
  variant: integer(Math.max(maps.length, weapons.length, 4) - 1),
});
const kind = <T extends string>(type: T) => ({ type: z.literal(type) });
const action = z.discriminatedUnion('type', [
  z.strictObject({ ...kind('name'), name }),
  z.strictObject({
    ...kind('create'),
    classId: integer(classes.length - 1),
    name,
    appearance: appearance.optional(),
  }),
  z.strictObject({ ...kind('appearance'), hero: id, appearance, name: name.optional() }),
  z.strictObject({ ...kind('deck'), deck: z.array(id).min(1).max(4) }),
  z.strictObject({ ...kind('equip'), hero: id, slot: integer(slots.length - 1), item: id.nullable() }),
  z.strictObject({
    ...kind('loadout'),
    hero: id,
    op: z.enum(['save', 'apply', 'delete']),
    index: integer(7),
    name: name.optional(),
  }),
  z.strictObject({ ...kind('skills'), hero: id, skills: z.array(integer(9999)).max(105) }),
  z.strictObject({
    ...kind('tool'),
    hero: id,
    kind: z.enum(['ability', 'defense', 'ultimate']),
    slot: integer(3),
    id: integer(Math.max(abilities.length, defenses.length) - 1),
  }),
  z.strictObject({ ...kind('prestige'), hero: id, confirm: z.literal(true) }),
  z.strictObject({ ...kind('favorite'), item: id }),
  z.strictObject({ ...kind('store'), item: id, location: z.enum(['bag', 'vault']) }),
  z.strictObject({ ...kind('lock'), item: id, affix: integer(7) }),
  z.strictObject({
    ...kind('craft'),
    item: id,
    op: z.enum([
      'upgrade',
      'reforge',
      'ascend',
      'enchant',
      'extract',
      'imprint',
      'unlock',
      'masterwork',
      'transmog',
      'salvage',
      'infuse',
    ]),
    option: integer(
      Math.max(40, effects.length - 1, armorSkins.length - 1, weaponSkins.length - 1),
    ).optional(),
    replace: integer(1).optional(),
    sacrifice: id.optional(),
  }),
  z.strictObject({ ...kind('socket'), item: id, slot: integer(5), rune: id.nullable() }),
  z.strictObject({ ...kind('rune'), kind: integer(runeTypes.length - 1) }),
  z.strictObject({ ...kind('fuse'), rune: id, consume: id }),
  z.strictObject({ ...kind('specialize'), rune: id, spec: integer(3) }),
  z.strictObject({ ...kind('hatch'), kind: integer(pets.length - 1) }),
  z.strictObject({ ...kind('pet'), hero: id, pet: id.nullable() }),
  z.strictObject({ ...kind('petSkill'), pet: id, skills: z.array(integer(petSkills.length - 1)).max(5) }),
  z.strictObject({
    ...kind('petGear'),
    pet: id,
    gear: integer(petGear.length - 1).optional(),
    accessory: integer(petAccessories.length - 1).optional(),
  }),
  z.strictObject({
    ...kind('buy'),
    kind: z.enum(['egg', 'weapon', 'cosmetic', 'armor']),
    id: integer(Math.max(weapons.length - 1, pets.length - 1, ArmorSkinId.CrownGuard, ...canonicalSlots)),
  }),
  z.strictObject({
    ...kind('home'),
    theme: integer(themes.length - 1).optional(),
    light: integer(lighting.length - 1).optional(),
    weather: integer(weather.length - 1).optional(),
    music: integer(10).optional(),
  }),
  z.strictObject({ ...kind('room'), room: integer(rooms.length - 1) }),
  z.strictObject({ ...kind('decorate'), decor }),
  z.strictObject({ ...kind('remove'), id }),
  z.strictObject({ ...kind('map'), map: integer(maps.length - 1) }),
  z.strictObject({ ...kind('track'), id: z.string().min(1).max(80) }),
  z.strictObject({
    ...kind('challenge'),
    op: z.enum(['claim', 'pin', 'reroll']),
    id: z.string().min(1).max(80),
  }),
  z.strictObject({
    ...kind('options'),
    salvage: integer(3, -1).optional(),
    pickup: integer(8).optional(),
    target: integer(slots.length - 1, -1).optional(),
  }),
  z.strictObject({ ...kind('shop'), name: z.union([name, z.literal('')]) }),
]);
const price = integer(1_000_000_000, 1);
const offer = z.strictObject({
  gold: integer(1_000_000_000).optional(),
  item: id.optional(),
  rune: id.optional(),
  material: integer(regions.length - 1).optional(),
  quantity: integer(1_000_000, 1).optional(),
});
const order = z.strictObject({
  kind: z.enum(['weapon', 'armor', 'rune', 'material']),
  id: integer(Math.max(weapons.length - 1, runeTypes.length - 1, regions.length - 1, ...canonicalSlots)),
  tier: integer(6).optional(),
  quantity: integer(1_000_000, 1).optional(),
});
const revision = integer(1_000_000);
const social = z.discriminatedUnion('type', [
  z.strictObject({
    ...kind('request'),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{10}$/),
  }),
  z.strictObject({ type: z.enum(['accept', 'remove', 'block', 'unblock']), player: id }),
  z.strictObject({
    ...kind('message'),
    player: id,
    body: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .regex(/^[^\p{Cc}]+$/u),
  }),
  z.strictObject({ ...kind('trade'), player: id }),
  z.strictObject({ ...kind('offer'), trade: id, revision, offer }),
  z.strictObject({ type: z.enum(['confirm', 'cancel']), trade: id, revision }),
  z.strictObject({
    ...kind('list'),
    offer,
    price,
    reserve: price.optional(),
    hours: integer(168, 1).optional(),
  }),
  z.strictObject({ ...kind('bid'), listing: id, amount: price }),
  z.strictObject({ ...kind('order'), order, price }),
  z.strictObject({ ...kind('purchase'), listing: id, offer: offer.optional() }),
  z.strictObject({ ...kind('withdraw'), listing: id }),
]);
/**
 * Validate a progression request’s shape and bounds. Invalid inputs throw a Zod error. The mutation
 * still checks ownership, resources and current state.
 */
export function parseAction(input: unknown): Action {
  return action.parse(input);
}
/**
 * Validate a social or trading request before opening a transaction. Reject extra fields and invalid
 * offer shapes. Check counterparties and revisions under lock.
 */
export function parseSocial(input: unknown): SocialAction {
  return social.parse(input);
}
/**
 * Require a UUID for player, run and operation identifiers. Malformed strings throw before they reach
 * a query.
 */
export const parseId = (value: string) => id.parse(value);
/**
 * Accept only the two persisted realm names. Never silently route an invalid selection to another
 * save.
 */
export const parseRealm = (value: string) => z.enum(['eternal', 'seasonal']).parse(value);
/**
 * Trim a proposed public name and fall back to Defender when it is missing or invalid. Login names
 * use a separate validation path.
 */
export function displayName(raw: string | undefined) {
  const n = name.safeParse(raw);
  return n.success ? n.data : 'Defender';
}
