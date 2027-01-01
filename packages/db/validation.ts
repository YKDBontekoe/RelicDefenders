import { economy, senses } from '../progression/economy';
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
import { classes, maps, weapons, pets, abilities, defenses, coreRolls, FormId } from '../content';
import { categories, seals } from '../progression/merchant';
import { attributes } from '../progression/attributes';
import { skillTree } from '../progression/skills';
import { z } from 'zod';
import type { Action, SocialAction, Sense } from '../progression/types';
const integer = (max: number, min = 0) => z.int().min(min).max(max);
const id = z.uuid();
const attribute = integer(attributes.length - 1);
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
type Station = 'portable' | 'smith' | 'forge' | 'market' | 'cursed' | 'workshop';
type Rules<A extends { type: string }> = {
  [K in A['type']]: {
    station: Station;
    schema: z.ZodType<Extract<A, { type: K }>>;
  };
};

// Validation belongs at the database boundary. The matching pure handler
// declares how to select its subject from the actor's locked profile.
const revision = integer(2_147_483_647);
const tradeRevision = integer(1_000_000);
const batch = z.array(id).min(1).max(economy.storage.batch);
const tier = integer(economy.base.length - 1);
const confirmTier = tier.optional();
const category = integer(slots.length - 1).refine((i) => canonicalSlots.includes(i));
const level = integer(economy.gear.cap + economy.gear.riftLimit, 1);
const actions = {
  restock: { station: 'market', schema: z.strictObject({ ...kind('restock'), revision }) },
  purchase: { station: 'market', schema: z.strictObject({ ...kind('purchase'), item: id, revision }) },
  display: {
    station: 'market',
    schema: z.strictObject({
      ...kind('display'),
      tier: integer(economy.base.length - 1, economy.storage.protectFrom),
      slot: category,
      weapon: integer(weapons.length - 1).optional(),
      level: integer(economy.gear.cap, 1),
      revision,
    }),
  },
  pin: { station: 'market', schema: z.strictObject({ ...kind('pin'), item: id, pinned: z.boolean() }) },
  exchange: {
    station: 'market',
    schema: z.strictObject({
      ...kind('exchange'),
      from: integer(regions.length - 1),
      to: integer(regions.length - 1),
      quantity: integer(1_000_000, 1),
      revision,
    }),
  },
  salvage: { station: 'portable', schema: z.strictObject({ ...kind('salvage'), items: batch, revision }) },
  sell: {
    station: 'market',
    schema: z.strictObject({ ...kind('sell'), items: batch, revision, confirmTier }),
  },
  lootRules: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('lootRules'),
      rules: z.strictObject({
        tiers: z.array(tier).max(economy.base.length),
        slots: z.array(category).min(1).max(canonicalSlots.length).optional(),
        minLevel: level.optional(),
        maxLevel: level.optional(),
        minQuality: integer(100).optional(),
        maxQuality: integer(100).optional(),
      }),
      confirmTier,
    }),
  },
  unseal: {
    station: 'cursed',
    schema: z.strictObject({
      ...kind('unseal'),
      category: integer(categories.length - 1),
      band: integer(seals.length - 1),
      price: integer(1_000_000, 1),
      revision: integer(2_147_483_647),
    }),
  },
  vend: { station: 'cursed', schema: z.strictObject({ ...kind('vend'), item: id }) },
  name: { station: 'portable', schema: z.strictObject({ ...kind('name'), name }) },
  create: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('create'),
      classId: integer(classes.length - 1),
      name,
      appearance: appearance.optional(),
    }),
  },
  appearance: {
    station: 'portable',
    schema: z.strictObject({ ...kind('appearance'), hero: id, appearance, name: name.optional() }),
  },
  deck: { station: 'portable', schema: z.strictObject({ ...kind('deck'), deck: z.array(id).min(1).max(4) }) },
  equip: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('equip'),
      hero: id,
      slot: integer(slots.length - 1),
      item: id.nullable(),
    }),
  },
  loadout: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('loadout'),
      hero: id,
      op: z.enum(['save', 'apply', 'delete']),
      index: integer(7),
      name: name.optional(),
    }),
  },
  skills: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('skills'),
      hero: id,
      skills: z.array(integer(9999)).max(skillTree.length),
    }),
  },
  tool: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('tool'),
      hero: id,
      kind: z.enum(['ability', 'defense', 'ultimate']),
      slot: integer(3),
      id: integer(Math.max(abilities.length, defenses.length) - 1),
    }),
  },
  prestige: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('prestige'),
      hero: id,
      confirm: z.literal(true),
      attribute: attribute.optional(),
    }),
  },
  attribute: {
    station: 'portable',
    schema: z.strictObject({ ...kind('attribute'), hero: id, attribute }),
  },
  favorite: { station: 'portable', schema: z.strictObject({ ...kind('favorite'), item: id }) },
  store: {
    station: 'portable',
    schema: z.strictObject({ ...kind('store'), item: id, location: z.enum(['bag', 'vault']) }),
  },
  lock: { station: 'smith', schema: z.strictObject({ ...kind('lock'), item: id, affix: integer(7) }) },
  craft: {
    station: 'forge',
    schema: z.strictObject({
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
      confirmTier,
    }),
  },
  socket: {
    station: 'portable',
    schema: z.strictObject({ ...kind('socket'), item: id, slot: integer(5), rune: id.nullable() }),
  },
  rune: {
    station: 'portable',
    schema: z.strictObject({ ...kind('rune'), kind: integer(runeTypes.length - 1) }),
  },
  fuse: { station: 'portable', schema: z.strictObject({ ...kind('fuse'), rune: id, consume: id }) },
  specialize: {
    station: 'portable',
    schema: z.strictObject({ ...kind('specialize'), rune: id, spec: integer(3) }),
  },
  hatch: {
    station: 'portable',
    schema: z.strictObject({ ...kind('hatch'), kind: integer(pets.length - 1) }),
  },
  pet: { station: 'portable', schema: z.strictObject({ ...kind('pet'), hero: id, pet: id.nullable() }) },
  petSkill: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('petSkill'),
      pet: id,
      skills: z.array(integer(petSkills.length - 1)).max(5),
    }),
  },
  petForm: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('petForm'),
      pet: id,
      form: z.union([z.literal(FormId.Partner), z.literal(FormId.Ranger)]),
    }),
  },
  petGear: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('petGear'),
      pet: id,
      gear: integer(petGear.length - 1).optional(),
      accessory: integer(petAccessories.length - 1).optional(),
    }),
  },
  buy: {
    station: 'market',
    schema: z.strictObject({
      ...kind('buy'),
      kind: z.enum(['egg', 'weapon', 'cosmetic', 'armor']),
      id: integer(Math.max(weapons.length - 1, pets.length - 1, ArmorSkinId.CrownGuard, ...canonicalSlots)),
    }),
  },
  home: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('home'),
      theme: integer(themes.length - 1).optional(),
      light: integer(lighting.length - 1).optional(),
      weather: integer(weather.length - 1).optional(),
      music: integer(10).optional(),
    }),
  },
  room: { station: 'portable', schema: z.strictObject({ ...kind('room'), room: integer(rooms.length - 1) }) },
  decorate: { station: 'portable', schema: z.strictObject({ ...kind('decorate'), decor }) },
  remove: { station: 'portable', schema: z.strictObject({ ...kind('remove'), id }) },
  map: { station: 'portable', schema: z.strictObject({ ...kind('map'), map: integer(maps.length - 1) }) },
  track: { station: 'portable', schema: z.strictObject({ ...kind('track'), id: z.string().min(1).max(80) }) },
  challenge: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('challenge'),
      op: z.enum(['claim', 'pin', 'reroll']),
      id: z.string().min(1).max(80),
    }),
  },
  options: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('options'),
      salvage: integer(economy.storage.protectFrom - 1, -1).optional(),
      sense: z.enum(Object.keys(senses) as Sense[]).optional(),
      target: integer(slots.length - 1, -1).optional(),
    }),
  },
  shop: {
    station: 'market',
    schema: z.strictObject({ ...kind('shop'), name: z.union([name, z.literal('')]) }),
  },
  openCore: { station: 'workshop', schema: z.strictObject({ ...kind('openCore'), id }) },
  breakCores: {
    station: 'workshop',
    schema: z.strictObject({
      ...kind('breakCores'),
      ids: z
        .array(id)
        .min(1)
        .max(economy.cores.limit)
        .refine((list) => new Set(list).size === list.length),
    }),
  },
  rerollCore: {
    station: 'workshop',
    schema: z.strictObject({ ...kind('rerollCore'), id, roll: integer(Math.max(...coreRolls) - 1) }),
  },
  fitCore: {
    station: 'portable',
    schema: z.strictObject({
      ...kind('fitCore'),
      defense: integer(defenses.length - 1),
      id: id.nullable(),
    }),
  },
} satisfies Rules<Action>;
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

type SocialOwner = 'friendCode' | 'contact' | 'member' | 'party' | 'stall' | 'counterparty' | 'seller';
type SocialRules = Rules<SocialAction> & Record<SocialAction['type'], { owner: SocialOwner }>;
const interactions = {
  request: {
    station: 'portable',
    owner: 'friendCode',
    schema: z.strictObject({
      ...kind('request'),
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9]{10}$/),
    }),
  },
  accept: {
    station: 'portable',
    owner: 'contact',
    schema: z.strictObject({ ...kind('accept'), player: id }),
  },
  remove: {
    station: 'portable',
    owner: 'contact',
    schema: z.strictObject({ ...kind('remove'), player: id }),
  },
  block: { station: 'portable', owner: 'contact', schema: z.strictObject({ ...kind('block'), player: id }) },
  unblock: {
    station: 'portable',
    owner: 'contact',
    schema: z.strictObject({ ...kind('unblock'), player: id }),
  },
  message: {
    station: 'portable',
    owner: 'contact',
    schema: z.strictObject({
      ...kind('message'),
      player: id,
      body: z
        .string()
        .trim()
        .min(1)
        .max(300)
        .regex(/^[^\p{Cc}]+$/u),
    }),
  },
  trade: { station: 'portable', owner: 'member', schema: z.strictObject({ ...kind('trade'), player: id }) },
  offer: {
    station: 'portable',
    owner: 'party',
    schema: z.strictObject({ ...kind('offer'), trade: id, revision: tradeRevision, offer }),
  },
  confirm: {
    station: 'portable',
    owner: 'party',
    schema: z.strictObject({ ...kind('confirm'), trade: id, revision: tradeRevision }),
  },
  cancel: {
    station: 'portable',
    owner: 'party',
    schema: z.strictObject({ ...kind('cancel'), trade: id, revision: tradeRevision }),
  },
  list: {
    station: 'market',
    owner: 'stall',
    schema: z.strictObject({
      ...kind('list'),
      offer,
      price,
      reserve: price.optional(),
      hours: integer(168, 1).optional(),
    }),
  },
  bid: {
    station: 'market',
    owner: 'counterparty',
    schema: z.strictObject({ ...kind('bid'), listing: id, amount: price }),
  },
  order: { station: 'market', owner: 'stall', schema: z.strictObject({ ...kind('order'), order, price }) },
  purchase: {
    station: 'market',
    owner: 'counterparty',
    schema: z.strictObject({ ...kind('purchase'), listing: id, offer: offer.optional() }),
  },
  withdraw: {
    station: 'market',
    owner: 'seller',
    schema: z.strictObject({ ...kind('withdraw'), listing: id }),
  },
} satisfies SocialRules;
function nonempty<T>(entries: T[]): [T, ...T[]] {
  if (!entries.length) throw Error('Missing action registry.');
  return [entries[0], ...entries.slice(1)];
}
const action = z.discriminatedUnion('type', nonempty(Object.values(actions).map((rule) => rule.schema)));
const social = z.discriminatedUnion('type', nonempty(Object.values(interactions).map((rule) => rule.schema)));

/** Resolve resident access from the same route registry as the strict parser.
 * This only selects the station. Unknown operations still fail parsing.
 */
export function requiredStation(
  route: 'act' | 'social',
  request: { type: string; op?: unknown },
): 'smith' | 'market' | 'cursed' | 'workshop' | undefined {
  const rules: Record<string, { station: Station }> = route === 'act' ? actions : interactions;
  if (!Object.hasOwn(rules, request.type)) return;
  const { station } = rules[request.type];
  if (station === 'forge') return request.op === 'salvage' ? undefined : 'smith';
  if (station !== 'portable') return station;
}

/** Select the ownership proof required before dispatching a validated social action. */
export function socialOwner(request: SocialAction) {
  return interactions[request.type].owner;
}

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
