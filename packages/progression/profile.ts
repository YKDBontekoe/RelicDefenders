import { autoSalvage, salvageBatch, saveLootRules } from './recycle';
import { display, exchange, pin, purchaseMira, restock, sell, stockMira } from './mira';
import { economy, senses } from './economy';
import { unseal, vend } from './merchant';
import { registerActions } from './dispatch';
import { DecorationId } from '../content/props';
import { ArmorSkinId, RoomId, SlotId } from './catalog';
import { RegionId, ModeId } from '../content/ids';
import {
  ultimateFor,
  nativeTools,
  abilities,
  classes,
  defenses,
  formOf,
  formStage,
  masterySteps,
  modes,
  pets,
  weapons,
} from '../content';
import { inField } from '../content/footprint';
import { beneath, floorAt, layout } from '../content/layout';
import { random } from '../content/random';
import type { Loot, Reward } from '../sim/types';
import {
  accessoryCost,
  assignPet,
  masteryRequired,
  petGearCost,
  petPoints,
  petStage,
  proficiencyXP,
  restoreLoadout,
  runeXP,
  saveLoadout,
  setEquipment,
  xpRequired,
} from './build';
import {
  availableAppearance,
  buyCost,
  merchantLevel,
  canonicalSlots,
  currencies,
  decorationLimit,
  defaultAppearance,
  effects,
  petSkills,
  regions,
  roomCost,
  rooms,
  runeCost,
  runeTypes,
  styleUnlocked,
} from './catalog';
import {
  advance,
  challengeAction,
  codex,
  discover,
  hasBossTrophy,
  recipes,
  refreshChallenges,
  unlockSkin,
  updateCollection,
} from './collection';
import {
  bagSpace,
  craft,
  findById,
  pay,
  previewLoot,
  secondaryRewards,
  receive,
  requireRule,
  rollItem,
  socketOf,
} from './loot';
import { breakCores, fitCore, grantCores, openCore, rerollCore } from './cores';
import { chooseAttribute, heroXp } from './attributes';
import { resetUnavailable, skillBudget, skillPreview, unlocked } from './skills';
import type { Action, Appearance, Decoration, Hero, Pet, Profile, Realm, Rune } from './types';

/**
 * Inputs supplied by the caller for reproducible profile changes. Time is Unix milliseconds and random
 * draws are in [0, 1).
 */
export interface Source {
  now: number;
  uuid: () => string;
  rand: () => number;
  merchant: () => number;
  crafting: () => number;
  /** Rolls for core bonuses, apart from every other draw. */
  cores: () => number;
}
const zeros = (count: number): number[] => Array(count).fill(0);
/** Companion kind granted to the first hero in a realm, indexed by that hero's class. */
export const starterPets = [3, 2, 1, 0, 10, 5];
/**
 * Creates a revision-zero realm with starting balances, an empty deck and challenges for the supplied
 * Unix time in milliseconds.
 */
export function freshProfile(
  id: string,
  code: string,
  name: string,
  realm: Realm,
  season: string,
  now: number,
): Profile {
  const p: Profile = {
    id,
    name,
    code,
    realm,
    season,
    revision: 0,
    heroes: [],
    deck: [],
    items: [],
    runes: [],
    pets: [],
    eggs: zeros(pets.length),
    materials: zeros(regions.length),
    effects: zeros(effects.length),
    money: { ...economy.start.money },
    home: { theme: 0, light: 1, weather: 0, music: 0, decor: [], rooms: zeros(rooms.length), secrets: [] },
    mastery: 0,
    masteryXp: 0,
    weapons: zeros(weapons.length),
    defenses: zeros(defenses.length),
    pity: zeros(regions.length),
    cosmetics: [0],
    favorites: [],
    challenges: [],
    pinned: [],
    rerolls: 1,
    discovered: [],
    tracked: [],
    achievements: [],
    stats: {},
    records: [],
    bests: {},
    salvage: -1,
    pickup: 0,
    target: -1,
    shop: '',
  };
  refreshChallenges(p, now);
  return p;
}
function newRune(id: string, kind: number): Rune {
  return { id, kind, level: 1, xp: 0, spec: -1, favorite: false, escrow: false };
}
function newPet(id: string, kind: number, rare: boolean): Pet {
  return { id, kind, stage: 0, xp: 0, skills: [], gear: 0, accessory: 0, rare };
}
function addHero(p: Profile, a: Extract<Action, { type: 'create' }>, ctx: Source) {
  requireRule(p.heroes.length < 24, 'Hero roster full.');
  const c = a.classId;
  const hero: Hero = {
    id: ctx.uuid(),
    classId: c,
    name: a.name,
    appearance: { ...defaultAppearance(c), ...a.appearance },
    level: 1,
    xp: 0,
    prestige: 0,
    gear: Array(16).fill(null),
    pet: null,
    skills: [],
    abilities: nativeTools('ability', c),
    defenses: nativeTools('defense', c),
    ultimate: ultimateFor(c),
    loadouts: [],
  };
  checkAppearance(p, hero.appearance);
  const first = !p.heroes.length;
  p.heroes.push(hero);
  if (p.deck.length < 4) p.deck.push(hero.id);
  // Repeated creation never yields sellable goods or salvage materials.
  for (const [slot, weapon] of classes[c].weapons.entries()) {
    const item = rollItem(
      ctx.uuid(),
      random(weapon + 372),
      0,
      weapon,
      first && slot === SlotId.MainHand ? 2 : 0,
      1,
      0,
    );
    item.name = 'Recruit’s ' + weapons[weapon].name;
    item.set = -1;
    item.element = 0;
    item.starter = item.bound = true;
    item.location = 'equipped';
    item.skin = 0;
    p.items.push(item);
    hero.gear[slot] = item.id;
  }
  if (first) {
    const pet = newPet(ctx.uuid(), starterPets[c], false);
    p.pets.push(pet);
    hero.pet = pet.id;
    p.runes.push(newRune(ctx.uuid(), c % 4), newRune(ctx.uuid(), 5));
    p.eggs[(pet.kind + 1) % pets.length]++;
    p.materials[0] += economy.start.material;
    stockMira(p, ctx);
  }
}
function checkAppearance(p: Profile, appearance: Appearance) {
  requireRule(p.cosmetics.includes(appearance.armor), 'That armor style is locked.');
  requireRule(styleUnlocked(p, 'aura', appearance.aura), 'That aura is locked.');
  requireRule(styleUnlocked(p, 'trail', appearance.trail), 'That trail is locked.');
}
function changeSkills(p: Profile, h: Hero, skills: number[]) {
  const issue = skillPreview(h, skills, skillBudget(p, h));
  requireRule(!issue, issue);
  h.skills = [...skills];
  resetUnavailable(h);
}
function wearTool(p: Profile, h: Hero, a: Extract<Action, { type: 'tool' }>) {
  requireRule(unlocked(h, a.kind, a.id), 'Learn this tool in the skill tree first.');
  if (a.kind === 'ultimate') h.ultimate = a.id;
  else {
    const list = a.kind === 'defense' ? h.defenses : h.abilities;
    const old = list.indexOf(a.id);
    if (old !== -1) list[old] = list[a.slot];
    list[a.slot] = a.id;
  }
  if ((a.kind === 'defense' ? defenses : abilities)[a.id].classId !== h.classId) advance(p, 'hybrid');
}
function addRuneXP(r: Rune, xp: number) {
  r.xp += xp;
  while (r.level < 10 && r.xp >= runeXP(r.level)) {
    r.xp -= runeXP(r.level);
    r.level++;
  }
  if (r.level === 10) r.xp = 0;
}
function fuse(p: Profile, rune: string, consume: string) {
  const keep = findById(p.runes, rune, 'rune'),
    use = findById(p.runes, consume, 'duplicate rune');
  requireRule(keep.id !== use.id && keep.kind === use.kind, 'Choose a duplicate rune.');
  requireRule(
    !use.favorite && !use.escrow && !keep.escrow && !socketOf(p, use.id),
    'Unsocket, withdraw and unlock the duplicate first.',
  );
  requireRule(keep.level < 10, 'Rune is already at maximum level.');
  addRuneXP(keep, runeXP(keep.level) + use.xp + Math.max(0, use.level - 1) * 100);
  p.runes.splice(p.runes.indexOf(use), 1);
  advance(p, 'fusions');
}
function socket(p: Profile, a: Extract<Action, { type: 'socket' }>) {
  const item = findById(p.items, a.item, 'item');
  requireRule(item.location !== 'escrow', 'Withdraw this item first.');
  requireRule(a.slot < item.sockets.length, 'Unlock this socket first.');
  if (a.rune) {
    const rune = findById(p.runes, a.rune, 'rune');
    requireRule(!rune.escrow, 'Withdraw this rune first.');
    // Elemental and attack runes only affect weapons and defense relics.
    requireRule(
      item.slot === SlotId.MainHand || item.slot === SlotId.RelicI || !runeTypes[rune.kind].element,
      'Elemental runes need a weapon or relic.',
    );
    const old = socketOf(p, rune.id);
    if (old) old.sockets[old.sockets.indexOf(rune.id)] = null;
  }
  item.sockets[a.slot] = a.rune;
}
function toggle<T>(values: T[], value: T, max = Infinity) {
  if (values.includes(value)) values.splice(values.indexOf(value), 1);
  else {
    requireRule(values.length < max, 'Tracking list full.');
    values.push(value);
  }
}
function petTalent(pet: Pet, skills: number[]) {
  requireRule(
    new Set(skills).size === skills.length && skills.length <= petPoints(pet),
    'Insufficient companion points.',
  );
  requireRule(
    skills.every((id) => petSkills[id].parent < 0 || skills.includes(petSkills[id].parent)),
    'Connect each companion skill to its parent.',
  );
  pet.skills = [...skills];
}
function purchase(p: Profile, a: Extract<Action, { type: 'buy' }>, ctx: Source) {
  const { kind, id } = a;
  if (kind === 'egg') requireRule(pets[id], 'Unknown egg.');
  if (kind === 'weapon') requireRule(weapons[id], 'Unknown weapon.');
  if (kind === 'armor') requireRule(id !== 0 && canonicalSlots.includes(id), 'Unknown armor.');
  if (kind === 'cosmetic')
    requireRule(
      id >= ArmorSkinId.Sunfire && id <= ArmorSkinId.CrownGuard && !p.cosmetics.includes(id),
      'That appearance is unavailable.',
    );
  if (kind === 'weapon' || kind === 'armor') requireRule(p.heroes.length, 'Recruit a hero before shopping.');
  pay(p, buyCost(p, kind, id));
  if (kind === 'egg') p.eggs[id]++;
  else if (kind === 'cosmetic') unlockSkin(p, id);
  else {
    const level = merchantLevel(p);
    const item = rollItem(
      ctx.uuid(),
      ctx.merchant,
      kind === 'weapon' ? 0 : id,
      kind === 'weapon' ? id : -1,
      economy.mira.commission,
      level,
      0,
    );
    receive(p, item);
  }
}
const fortress = layout(10);
/**
 * Checks a new or moved decoration against fortress geometry, clearances and unlocks. Returns an empty
 * string on success or the first player-facing issue.
 */
export function decorationIssue(p: Profile, d: Omit<Decoration, 'id'> & { id?: string }): string {
  const near = (q: { x: number; z: number; y: number }, radius: number) =>
    Math.hypot(d.x - q.x, d.z - q.z, d.y - q.y) < radius;
  if (d.id && !p.home.decor.some((v) => v.id === d.id)) return 'Unknown decoration.';
  if (!d.id && p.home.decor.length >= decorationLimit(p)) return 'Upgrade the Great Hall for more space.';
  if (!inField(fortress, d.x, d.z, 1)) return 'Choose a location inside the fortress.';
  if (
    fortress.facilities.some((q) => near(q, 2.45)) ||
    fortress.npcs.some((q) => near(q, 2.45)) ||
    fortress.visits.some((q) => near(q, 1.25)) ||
    [...fortress.targets, ...fortress.pads, fortress.spawn, ...fortress.secrets].some((q) => near(q, 2))
  )
    return 'Leave this area clear.';
  if (p.home.decor.some((q) => d.id !== q.id && near(q, 1.3))) return 'Another decoration is too close.';
  const solids = fortress.solids.filter((s) => beneath(s, d.x, d.z, 0.45));
  if (solids.some((s) => s.y < d.y + 1 && floorAt(s, d.x, d.z) > d.y + 0.01)) return 'Clear the wall.';
  if (Math.abs(d.y) > 0.01 && !solids.some((s) => Math.abs(floorAt(s, d.x, d.z) - d.y) < 0.01))
    return 'Place on a floor or roof.';
  if (d.kind === DecorationId.Trophy && !hasBossTrophy(p, d.variant))
    return 'Defeat this boss to display its trophy.';
  if (d.kind === DecorationId.WeaponStand && !p.discovered.includes('Weapons-' + d.variant))
    return 'Collect this weapon first.';
  if (d.kind === DecorationId.RuneCircle && !p.achievements.includes('collection-50'))
    return 'Complete half the codex first.';
  if (d.kind !== DecorationId.Trophy && d.kind !== DecorationId.WeaponStand && d.variant > 3)
    return 'Unknown decoration color.';
  return '';
}

type Requests = { [A in Action as A['type']]: A };
type Handler<K extends keyof Requests> = (p: Profile, a: Requests[K], ctx: Source) => void;
type Handlers = { [K in keyof Requests]: Handler<K> };

// Select from the authenticated player's inventory before mutating. Compound
// operations such as crafting verify their additional inputs inside the rule.
function on<K extends keyof Requests, T>(
  select: (p: Profile, a: Requests[K]) => T,
  change: (target: T, a: Requests[K], p: Profile, ctx: Source) => void,
): Handler<K> {
  return (p, a, ctx) => change(select(p, a), a, p, ctx);
}

const self = (p: Profile) => p;
const hero = (p: Profile, a: { hero: string }) => findById(p.heroes, a.hero, 'hero');
const gear = (p: Profile, a: { item: string }) => findById(p.items, a.item, 'item');
const item = (p: Profile, a: { item: string }) => findById([...p.items, ...p.runes], a.item, 'item');
const companion = (p: Profile, a: { pet: string }) => findById(p.pets, a.pet, 'companion');
const rune = (p: Profile, a: { rune: string }) => findById(p.runes, a.rune, 'rune');

const roster: Pick<
  Handlers,
  | 'name'
  | 'create'
  | 'appearance'
  | 'deck'
  | 'equip'
  | 'loadout'
  | 'skills'
  | 'tool'
  | 'prestige'
  | 'attribute'
> = {
  name: on(self, (p, a) => {
    p.name = a.name;
  }),
  create: on(self, (p, a, _p, ctx) => {
    addHero(p, a, ctx);
  }),
  appearance: on(hero, (h, a, p) => {
    const next = { ...availableAppearance(p, h.appearance), ...a.appearance };
    checkAppearance(p, next);
    h.appearance = next;
    if (a.name) h.name = a.name;
  }),
  deck: on(self, (p, a) => {
    requireRule(
      a.deck.length > 0 && a.deck.length <= 4 && new Set(a.deck).size === a.deck.length,
      'Choose one to four different heroes.',
    );
    for (const id of a.deck) findById(p.heroes, id, 'hero');
    p.deck = [...a.deck];
  }),
  equip: on(hero, (h, a, p) => {
    setEquipment(p, h, a.slot, a.item);
  }),
  loadout: on(hero, (h, a, p) => {
    if (a.op === 'save') saveLoadout(h, a.index, a.name);
    else {
      const selected = h.loadouts[a.index];
      requireRule(selected, 'Unknown loadout.');
      if (a.op === 'delete') h.loadouts.splice(a.index, 1);
      else restoreLoadout(p, h, selected);
    }
  }),
  skills: on(hero, (h, a, p) => {
    changeSkills(p, h, a.skills);
  }),
  tool: on(hero, (h, a, p) => {
    wearTool(p, h, a);
  }),
  prestige: on(hero, (h, a, p) => {
    requireRule(a.confirm && h.level === 100, 'Only a level 100 hero can prestige.');
    h.level = 1;
    h.xp = 0;
    h.prestige++;
    // The choice stays open when a request leaves it out.
    if (a.attribute !== undefined) chooseAttribute(h, a.attribute);
    h.abilities = nativeTools('ability', h.classId);
    h.defenses = nativeTools('defense', h.classId);
    h.ultimate = ultimateFor(h.classId);
    changeSkills(p, h, []);
    unlockSkin(p, ArmorSkinId.Sunfire);
  }),
  attribute: on(hero, (h, a) => {
    chooseAttribute(h, a.attribute);
  }),
};

const inventory: Pick<
  Handlers,
  'favorite' | 'store' | 'lock' | 'craft' | 'socket' | 'rune' | 'fuse' | 'specialize'
> = {
  favorite: on(item, (entry) => {
    requireRule(
      'location' in entry ? entry.location !== 'escrow' : !entry.escrow,
      'Withdraw this item first.',
    );
    entry.favorite = !entry.favorite;
  }),
  store: on(gear, (i, a, p) => {
    requireRule(i.location !== 'equipped' && i.location !== 'escrow', 'Unequip or withdraw this item first.');
    if (a.location === 'bag' && i.location !== 'bag') requireRule(bagSpace(p) > 0, 'Bag full.');
    i.location = a.location;
  }),
  lock: on(gear, (i, a) => {
    requireRule(i.location !== 'escrow' && i.affixes[a.affix], 'Unknown or unavailable affix.');
    i.affixes[a.affix].locked = !i.affixes[a.affix].locked;
  }),
  craft: on(self, (p, a, _p, ctx) => {
    craft(p, a, ctx.crafting);
    advance(p, 'craft');
    advance(p, 'craft-' + a.op);
    discover(
      p,
      'Recipes',
      recipes.findIndex((r) => r.op === a.op),
    );
  }),
  socket: on(self, (p, a) => {
    socket(p, a);
  }),
  rune: on(self, (p, a, _p, ctx) => {
    requireRule(runeTypes[a.kind], 'Unknown rune.');
    pay(p, runeCost(p));
    p.runes.push(newRune(ctx.uuid(), a.kind));
    advance(p, 'createdRunes');
  }),
  fuse: on(self, (p, a) => {
    fuse(p, a.rune, a.consume);
  }),
  specialize: on(rune, (r, a) => {
    requireRule(!r.escrow && r.level === 10, 'Choose an available level 10 rune.');
    r.spec = a.spec;
  }),
};

const companions: Pick<Handlers, 'hatch' | 'pet' | 'petSkill' | 'petForm' | 'petGear'> = {
  hatch: on(self, (p, a, _p, ctx) => {
    requireRule(p.eggs[a.kind] > 0, 'Find or buy this egg first.');
    p.eggs[a.kind]--;
    p.pets.push(newPet(ctx.uuid(), a.kind, ctx.rand() < 0.08));
  }),
  pet: on(hero, (h, a, p) => {
    assignPet(p, h, a.pet);
  }),
  petSkill: on(companion, (pet, a) => {
    petTalent(pet, a.skills);
  }),
  petForm: on(companion, (pet, a) => {
    requireRule(pet.stage >= formStage, 'Raise this companion to Mature first.');
    requireRule(formOf(pet.kind, a.form), 'Unknown companion form.');
    pet.form = a.form;
  }),
  petGear: on(companion, (pet, a, p) => {
    if (a.gear !== undefined && a.gear !== pet.gear) {
      if (a.gear) pay(p, petGearCost(p));
      pet.gear = a.gear;
    }
    if (a.accessory !== undefined && a.accessory !== pet.accessory) {
      if (a.accessory) pay(p, accessoryCost);
      pet.accessory = a.accessory;
    }
  }),
};

const fortressActions: Pick<Handlers, 'buy' | 'home' | 'room' | 'decorate' | 'remove' | 'shop'> = {
  buy: on(self, (p, a, _p, ctx) => {
    purchase(p, a, ctx);
  }),
  home: on(self, (p, a) => {
    for (const field of ['theme', 'light', 'weather', 'music'] as const)
      if (a[field] !== undefined) p.home[field] = a[field];
  }),
  room: on(self, (p, a) => {
    requireRule(p.home.rooms[a.room] < economy.forge.roomCap, 'Already fully restored.');
    pay(p, roomCost(p, a.room));
    p.home.rooms[a.room]++;
  }),
  decorate: on(self, (p, a, _p, ctx) => {
    const issue = decorationIssue(p, a.decor);
    requireRule(!issue, issue);
    const item = { ...a.decor, id: a.decor.id ?? ctx.uuid() };
    if (a.decor.id) p.home.decor[p.home.decor.findIndex((d) => d.id === a.decor.id)] = item;
    else p.home.decor.push(item);
  }),
  remove: on(self, (p, a) => {
    findById(p.home.decor, a.id, 'decoration');
    p.home.decor = p.home.decor.filter((d) => d.id !== a.id);
  }),
  shop: on(self, (p, a) => {
    p.shop = a.name;
  }),
};

const journal: Pick<Handlers, 'map' | 'track' | 'challenge' | 'options'> = {
  map: on(self, (p, a) => {
    toggle(p.favorites, a.map);
  }),
  track: on(self, (p, a) => {
    requireRule(
      codex.some((c) => c.id === a.id),
      'Unknown collection entry.',
    );
    toggle(p.tracked, a.id, 12);
  }),
  challenge: on(self, (p, a, _p, ctx) => {
    challengeAction(p, a, ctx.now);
  }),
  options: on(self, (p, a) => {
    if (a.target !== undefined) p.target = a.target;
    if (a.salvage !== undefined) {
      p.salvage = a.salvage;
      delete p.lootRules;
    }
    if (a.sense !== undefined) {
      const choice = senses[a.sense];
      requireRule(choice && (!choice.unlock || choice.unlock(p)), 'This Sense is unavailable.');
      p.sense = a.sense;
    }
  }),
};

const handlers: Handlers = {
  openCore: (p, a, ctx) => openCore(p, a, ctx.cores),
  rerollCore: (p, a, ctx) => rerollCore(p, a, ctx.cores),
  breakCores,
  fitCore,
  display,
  restock,
  pin,
  purchase: purchaseMira,
  exchange,
  sell,
  lootRules: saveLootRules,
  salvage: on(self, (p, a) => {
    salvageBatch(p, a);
    advance(p, 'craft', a.items.length);
    advance(p, 'craft-salvage', a.items.length);
    discover(
      p,
      'Recipes',
      recipes.findIndex((r) => r.op === 'salvage'),
    );
  }),
  unseal,
  vend,
  ...roster,
  ...inventory,
  ...companions,
  ...fortressActions,
  ...journal,
};
const actionHandler = registerActions(handlers);
/**
 * Mutates a working profile for a validated action. The caller checks station access and must discard
 * the working copy on RuleError.
 */
export function applyAction<K extends keyof Requests>(p: Profile, a: Requests[K] & { type: K }, ctx: Source) {
  const handle = actionHandler(a.type);
  refreshChallenges(p, ctx.now);
  handle(p, a, ctx);
  updateCollection(p);
}
/** A level cap converts excess hero XP to account mastery once per award. */
function progressDeck(p: Profile, r: Reward) {
  const heroes = p.heroes.filter((h) => r.heroes.includes(h.id));
  let overflow = 0;
  for (const h of heroes) {
    h.xp += heroXp(h, r.xp);
    while (h.level < 100 && h.xp >= xpRequired(h.level)) {
      h.xp -= xpRequired(h.level);
      h.level++;
    }
    if (h.level === 100) {
      overflow = Math.max(overflow, h.xp);
      h.xp = 0;
    }
    const pet = p.pets.find((item) => item.id === h.pet);
    if (pet) {
      pet.xp += r.xp;
      pet.stage = petStage(pet.xp);
    }
    const ids = new Set(p.items.filter((i) => h.gear.includes(i.id)).flatMap((i) => i.sockets));
    for (const rune of p.runes) if (ids.has(rune.id)) addRuneXP(rune, Math.ceil(r.xp * 0.25));
  }
  p.masteryXp += overflow;
  p.mastery += Math.floor(p.masteryXp / masteryRequired);
  p.masteryXp %= masteryRequired;
}
function grantLoot(
  p: Profile,
  loot: Loot,
  difficulty: number,
  ctx: Source,
  run: string,
  protectedId?: string,
) {
  const gear = previewLoot(p, loot, difficulty);
  gear.id = ctx.uuid();
  gear.sourceDrop = loot.id;
  if (loot.boss >= 0) p.pity[loot.boss] = gear.unique >= 0 ? 0 : p.pity[loot.boss] + 1;
  if (gear.weapon >= 0) discover(p, 'Weapons', gear.weapon);
  else discover(p, 'Armor', gear.slot);
  if (!autoSalvage(p, gear, run, protectedId)) receive(p, gear);
  const side = dropExtras(loot, difficulty, gear.unique >= 0);
  p.materials[loot.map] += side.materials;
  if (side.rune >= 0) p.runes.push(newRune(ctx.uuid(), side.rune));
  if (side.egg >= 0) p.eggs[side.egg]++;
  advance(p, 'drops');
}

/** Reproduce the side rolls of a committed drop without touching a profile. */
export function dropExtras(loot: Loot, difficulty: number, signature: boolean) {
  if (loot.source) return secondaryRewards(loot, difficulty, signature);
  const rand = random(loot.secondarySeed ?? loot.seed ^ 0xda9);
  const { gear: g, sides, legacy } = economy;
  const index = (n: number) => (rand() < g.localWeapon ? loot.map % n : Math.floor(rand() * n));
  return {
    materials: loot.boss >= 0 ? sides.signatureMaterials : legacy.material,
    rune: loot.boss >= 0 || rand() < legacy.rune ? index(runeTypes.length) : -1,
    egg: rand() < (loot.boss >= 0 ? sides.signatureEgg : legacy.egg) ? index(pets.length) : -1,
  };
}

/** The Portal Chamber rounds each committed grant independently. */
export function portalBonus(p: Profile, gold: number) {
  return Math.floor(gold * p.home.rooms[RoomId.PortalChamber] * economy.mission.portal);
}
function recordCombat(p: Profile, r: Reward) {
  for (const field of ['weapons', 'defenses'] as const) {
    for (const [index, value] of Object.entries(r[field])) {
      const id = Number(index);
      if (!Number.isFinite(p[field][id]) || !(value > 0)) continue;
      p[field][id] = Math.min(proficiencyXP(50), p[field][id] + value);
      discover(p, field === 'weapons' ? 'Weapons' : 'Defenses', id);
    }
  }
  for (const [index, value] of Object.entries(r.practice ?? {})) {
    if (!weapons[+index] || !(value > 0)) continue;
    const practice = (p.practice ??= weapons.map(() => 0));
    practice[+index] = Math.min(masterySteps.at(-1)!.practice, (practice[+index] ?? 0) + value);
  }
  for (const [index, value] of Object.entries(r.kills))
    if (value > 0) {
      discover(p, 'Bestiary', +index);
      advance(p, 'kills', value);
    }
  for (const boss of r.bosses) {
    discover(p, 'Bosses', boss);
    // A visiting boss comes to the player, so its home region stays undiscovered.
    if (!modes[r.config.mode].rules.rotateBosses) discover(p, 'Maps', boss);
    unlockSkin(p, boss + 1);
    advance(p, 'bosses');
  }
  for (const region of r.secrets) advance(p, 'secrets-' + region);
  advance(p, 'secrets', r.secrets.length);
}
/**
 * Applies one authoritative grant to its owner. Settlement must deduplicate checkpoints and drops
 * before calling. Only terminal outcomes enter recent history.
 */
export function applyReward(p: Profile, r: Reward & { contentRevision?: string }, ctx: Source) {
  refreshChallenges(p, ctx.now);
  requireRule(r.playerId === p.id, 'Wrong reward owner.');
  if (r.config.map === RegionId.Headquarters || r.config.mode === ModeId.Headquarters) {
    for (const index of r.secrets) if (!p.home.secrets.includes(index)) p.home.secrets.push(index);
    updateCollection(p);
    return;
  }
  discover(p, 'Maps', r.config.map);
  for (const key of currencies) if (r[key]) p.money[key] = (p.money[key] ?? 0) + (r[key] ?? 0);
  p.money.gold += portalBonus(p, r.gold);
  advance(p, 'gold', r.gold);
  for (const loot of r.loot) grantLoot(p, loot, r.config.difficulty, ctx, r.config.runId, r.protectedId);
  if (r.xp > 0) progressDeck(p, r);
  recordCombat(p, r);
  if (['extract', 'victory', 'defeat', 'leave'].includes(r.result)) {
    const { map, mode, difficulty, runId, modifiers } = r.config;
    const key = [map, mode, difficulty].join('-');
    const record = {
      runId,
      ...(r.contentRevision ? { contentRevision: r.contentRevision } : {}),
      map,
      mode,
      difficulty,
      modifiers,
      scaling: r.config.scaling ?? 'open',
      wave: r.wave,
      seconds: r.seconds,
      result: r.result,
      date: new Date(ctx.now).toISOString(),
      stats: r.stats,
    };
    p.records.unshift(record);
    p.records.length = Math.min(30, p.records.length);
    for (const stat of ['revives', 'repairs', 'crits'] as const) advance(p, stat, r.stats[stat]);
    if (mode === ModeId.Survival || mode === ModeId.EndlessRift) {
      p.bests[key] = Math.max(p.bests[key] ?? 0, r.wave);
      p.stats.endless = Math.max(p.stats.endless ?? 0, r.wave);
    }
    if (r.result === 'victory') {
      stockMira(p, ctx);
      p.bests[key] = Math.min(p.bests[key] ?? Infinity, r.seconds);
      advance(p, 'wins');
      if (r.partySize > 1) advance(p, 'partyWins');
      if (modifiers.includes(4)) {
        advance(p, 'hardcore');
        if (!r.stats.deaths) advance(p, 'flawless');
      }
      if (modifiers.length >= 3) advance(p, 'modded');
      if (mode === ModeId.Raid) advance(p, 'raids');
    }
  }
  grantCores(p, r.cores ?? [], r.shattered ?? [], ctx.uuid);
  updateCollection(p);
}
