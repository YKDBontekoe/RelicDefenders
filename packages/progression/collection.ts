import { economy } from './economy';
import { defenses, enemies, maps, pets, weapons } from '../content';
import { random } from '../content/random';
import { armorSkins, canonicalSlots, currencies, runeTypes, slotNames, uniques } from './catalog';
import { proficiency } from './build';
import { findById, requireRule } from './loot';
import type { Action, Challenge, CraftOperation, Discovery, Profile } from './types';

type Criterion = Pick<Challenge, 'id' | 'name' | 'description' | 'category' | 'goal' | 'metric'>;
type Template = [string, string, string, number];
const path = (category: Challenge['category'], values: Template[]): Criterion[] =>
  values.map(([name, description, metric, goal]) => ({
    id: category + '-' + metric,
    name,
    description,
    metric,
    goal,
    category,
  }));
/**
 * Permanent challenges keyed by category and metric. Their positions also identify achievement entries
 * in the codex.
 */
export const milestones: Criterion[] = [
  ...path('career', [
    ['A spark at dusk', 'Create your first hero', 'heroes', 1],
    ['Hold the line', 'Complete a mission', 'wins', 1],
    ['Guardian', 'Defeat 500 enemies', 'kills', 500],
    ['Master of the field', 'Defeat a boss in each region', 'bossesSeen', 10],
    ['A full company', 'Field a deck of four heroes', 'fullDeck', 1],
    ['Finest steel', 'Masterwork an affix', 'craft-masterwork', 1],
    ['Unbroken', 'Complete 25 missions', 'wins25', 25],
  ]),
  ...path('weapon', [
    ['Fluent in fire', 'Use five weapon categories in battle', 'weaponsUsed', 5],
    ['Trick shot', 'Land 100 critical hits', 'crits', 100],
    ['Weapons master', 'Reach proficiency 50 with one weapon', 'bestWeapon', 50],
  ]),
  ...path('defense', [
    ['City planner', 'Use ten different defenses in battle', 'defensesUsed', 10],
    ['Master builder', 'Reach proficiency 50 with a defense', 'bestDefense', 50],
    ['Maintenance crew', 'Repair 1000 health', 'repairs', 1000],
  ]),
  ...path('exploration', [
    ['First steps', 'Visit three maps', 'mapsSeen', 3],
    ['Cartographer', 'Visit every map', 'allMaps', 10],
    ['A hidden path', 'Find a secret in any mission', 'secrets', 1],
  ]),
  ...path('cooperative', [
    ['Better together', 'Win in a group', 'partyWins', 1],
    ['Second chance', 'Revive five allies', 'revives', 5],
    ['Assembly', 'Complete a raid', 'raids', 1],
  ]),
  ...path('hardcore', [
    ['Last light', 'Complete a hardcore run', 'hardcore', 1],
    ['Untouchable', 'Win a hardcore run without dying', 'flawless', 1],
  ]),
  ...path('experimental', [
    ['Mixed traditions', 'Equip a tool from a different class', 'hybrid', 1],
    ['Etched in stone', 'Fuse two runes', 'fusions', 1],
    ['Architect', 'Place five fortress decorations', 'decorations', 5],
    ['Three signs', 'Win with three or more modifiers', 'modded', 1],
  ]),
  ...path('hidden', [
    ['Above the hall', 'Find a secret in the fortress', 'homeSecrets', 1],
    ['A rare friend', 'Hatch a rare companion', 'rare', 1],
    ['One more wave', 'Reach wave 20 in an endless mission', 'endless', 20],
  ]),
];
const contracts: Template[] = [
  ['Gatekeeper', 'Defeat 30 enemies', 'kills', 30],
  ['Paid in full', 'Collect 200 gold from missions', 'gold', 200],
  ['Crack the seal', 'Secure ' + economy.challenges.daily + ' loot drops', 'drops', economy.challenges.daily],
  ['Under the hammer', 'Use the blacksmith twice', 'craft', 2],
  ['Staunch', 'Defeat one boss', 'bosses', 1],
  ['True aim', 'Land ten critical hits', 'crits', 10],
  ['Research grant', 'Craft a rune', 'createdRunes', 1],
  ['Bear the standard', 'Win a mission', 'wins', 1],
];
const weekly: Template[] = [
  ['Veteran', 'Complete 6 missions', 'wins', 6],
  ['Warden', 'Defeat 250 enemies', 'kills', 250],
  ['High bounty', 'Defeat 4 bosses', 'bosses', 4],
  ['Hunter', 'Secure ' + economy.challenges.weekly + ' loot drops', 'drops', economy.challenges.weekly],
];
/** Forge operations in codex order. Saved recipe discoveries refer to these positions. */
export const recipes: { op: CraftOperation; name: string }[] = [
  { op: 'upgrade', name: 'Upgrade' },
  { op: 'reforge', name: 'Reforge' },
  { op: 'ascend', name: 'Ascend' },
  { op: 'enchant', name: 'Enchant' },
  { op: 'extract', name: 'Extract' },
  { op: 'imprint', name: 'Imprint' },
  { op: 'unlock', name: 'Unlock socket' },
  { op: 'masterwork', name: 'Masterwork' },
  { op: 'transmog', name: 'Transmog' },
  { op: 'salvage', name: 'Salvage' },
  { op: 'infuse', name: 'Infuse' },
];
/**
 * Discoverable entries indexed by category and kind in saves. A negative map points outside the
 * battlefields.
 */
export const codex: Discovery[] = [];
function entry(category: Discovery['category'], kind: number, name: string, map: number, source?: string) {
  codex.push({
    id: category + '-' + kind,
    category,
    kind,
    name,
    map,
    source: source ?? maps[map]?.name ?? 'Headquarters',
  });
}
weapons.forEach((v, i) =>
  entry('Weapons', i, v.name, i % maps.length, maps[i % maps.length].name + ' or Mira at the Marketplace'),
);
canonicalSlots
  .filter((i) => i > 0)
  .forEach((i) =>
    entry(
      'Armor',
      i,
      slotNames[i],
      i % 10,
      'Target this slot in loot settings or buy from Mira at the Marketplace',
    ),
  );
runeTypes.forEach((v, i) => entry('Runes', i, v.name, i % 10, 'Rune Laboratory or ' + maps[i % 10].name));
pets.forEach((v, i) =>
  entry(
    'Pets',
    i,
    v.name,
    i % 10,
    'Find an egg in ' + maps[i % 10].name + ' or buy one at the Marketplace. Hatch it in the Pet Sanctuary.',
  ),
);
enemies.forEach((v) =>
  entry(
    'Bestiary',
    v.kind,
    v.name,
    maps.findIndex((m) => m.roster.includes(v.kind)),
  ),
);
maps.forEach((v, i) => {
  entry('Bosses', i, v.boss, i);
  entry('Maps', i, v.name, i);
  entry('Uniques', i, uniques[i].name, i, v.boss + ' · target in Boss hunt');
  entry('Cosmetics', i + 1, armorSkins[i + 1], i, 'Defeat ' + v.boss);
});
for (const i of [12, 13, 14]) entry('Cosmetics', i, armorSkins[i], -1, 'Spend Valor in the Marketplace');
milestones.forEach((v, i) => entry('Achievements', i, v.name, -1, v.description));
recipes.forEach((v, i) => entry('Recipes', i, v.name, -1, 'Use ' + v.name + ' at the Blacksmith'));
defenses.forEach((v, i) => entry('Defenses', i, v.name, i % 10, 'Use ' + v.name + ' in battle'));
/** Completion thresholds in whole percentages. Once earned, each award is recorded by threshold. */
export const collectionAwards = [
  { percent: 25, name: 'Wayfinder', description: 'Title' },
  { percent: 50, name: 'Rune circle', description: 'Fortress decoration' },
  { percent: 75, name: 'Runebound', description: 'Armor appearance' },
  { percent: 100, name: 'Astral regalia', description: 'Animated armor' },
];
/**
 * Whole percent discovered, rounded down, optionally within one category. Falls back to realm
 * discoveries on older profiles.
 */
export function collectionPercent(p: Profile, category?: Discovery['category']): number {
  const values = category ? codex.filter((c) => c.category === category) : codex;
  const known = p.collection ?? p.discovered;
  return values.length
    ? Math.floor((100 * values.filter((c) => known.includes(c.id)).length) / values.length)
    : 0;
}
/**
 * Adds a known codex key once to this realm's discoveries. Unknown category and kind pairs are
 * ignored.
 */
export function discover(p: Profile, category: Discovery['category'], id: number) {
  const key = category + '-' + id;
  if (!p.discovered.includes(key) && codex.some((c) => c.id === key)) p.discovered.push(key);
}
/** Boss spoils must have been secured in this realm before its effigy can be exhibited. */
export function hasBossTrophy(p: Pick<Profile, 'discovered'>, boss: number) {
  return Number.isInteger(boss) && !!maps[boss] && p.discovered.includes('Bosses-' + boss);
}
/** Grants a cosmetic once and records its codex discovery when one exists. */
export function unlockSkin(p: Profile, index: number) {
  if (!p.cosmetics.includes(index)) p.cosmetics.push(index);
  discover(p, 'Cosmetics', index);
}
function dailyContract(day: string, index: number, choice: number): Challenge {
  const [name, description, metric, goal] = contracts[choice];
  return {
    id: 'daily-' + day + '-' + index + '-' + choice,
    name,
    description,
    metric,
    goal,
    category: 'daily',
    reward: { ...economy.challenges.dayReward },
    progress: 0,
    claimed: false,
    expires: day,
  };
}
const dayNumber = (at: number) => Math.floor(at / 86400000);
const isoDay = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10);
/**
 * Uses Unix milliseconds to rotate UTC daily and weekly goals. Preserves unclaimed weeklies and
 * removes pins for spent or missing goals.
 */
export function refreshChallenges(p: Profile, now: number) {
  const day = dayNumber(now),
    date = isoDay(day),
    week = Math.floor((day + 3) / 7);
  const weekId = 'weekly-' + week + '-';
  p.challenges = p.challenges.filter((c) =>
    c.category === 'daily'
      ? c.expires === date
      : c.category !== 'weekly' || !c.claimed || c.id.startsWith(weekId),
  );
  if (!p.challenges.some((c) => c.category === 'daily')) {
    const next = random(day ^ 0x90bee);
    const choices = contracts.map((_, i) => i);
    for (let i = 0; i < 3; i++) {
      const n = choices.splice(Math.floor(next() * choices.length), 1)[0];
      p.challenges.push(dailyContract(date, i, n));
    }
    p.rerolls = 1;
  }
  if (!p.challenges.some((c) => c.id.startsWith(weekId))) {
    const [name, description, metric, goal] = weekly[week % weekly.length];
    p.challenges.push({
      id: weekId + metric,
      name,
      description,
      metric,
      goal,
      category: 'weekly',
      reward: { ...economy.challenges.weekReward },
      progress: 0,
      claimed: false,
    });
  }
  for (const m of milestones)
    if (!p.challenges.some((c) => c.id === m.id)) {
      p.challenges.push({ ...m, progress: 0, claimed: false, reward: { ...economy.challenges.milestone } });
    }
  p.pinned = p.pinned.filter((id) => p.challenges.some((c) => id === c.id && !c.claimed));
}
/**
 * Adds a positive increment to a realm metric and its rotating goals. Permanent milestones are
 * reconciled in updateCollection.
 */
export function advance(p: Profile, metric: string, value = 1) {
  if (value <= 0) return;
  p.stats[metric] = (p.stats[metric] ?? 0) + value;
  for (const c of p.challenges)
    if (c.metric === metric && ['daily', 'weekly'].includes(c.category)) {
      c.progress = Math.min(c.goal, c.progress + value);
    }
}
/**
 * Toggles a pin, rerolls a daily using Unix milliseconds, or credits a finished challenge once.
 * Invalid selections raise RuleError.
 */
export function challengeAction(p: Profile, a: Extract<Action, { type: 'challenge' }>, now: number) {
  const c = findById(p.challenges, a.id, 'challenge');
  requireRule(!c.claimed, 'Already claimed.');
  if (a.op === 'pin') {
    if (p.pinned.includes(a.id)) {
      p.pinned = p.pinned.filter((i) => i !== a.id);
      return;
    }
    requireRule(p.pinned.length < 3, 'Unpin a challenge first.');
    p.pinned.push(a.id);
  } else if (a.op === 'reroll') {
    requireRule(c.category === 'daily' && p.rerolls > 0, 'No daily rerolls left today.');
    const selected = p.challenges.filter((v) => v.category === 'daily').map((v) => v.metric);
    const candidates = contracts
      .map((v, i) => ({ i, metric: v[2] }))
      .filter((x) => !selected.includes(x.metric));
    const choice = candidates[dayNumber(now) % candidates.length].i;
    const next = dailyContract(isoDay(dayNumber(now)), 3, choice);
    p.challenges[p.challenges.indexOf(c)] = next;
    p.pinned = p.pinned.map((id) => (id === a.id ? next.id : id));
    p.rerolls--;
  } else {
    requireRule(c.progress >= c.goal, 'Finish the challenge first.');
    for (const key of currencies)
      if (c.reward[key]) p.money[key] = (p.money[key] ?? 0) + (c.reward[key] ?? 0);
    c.claimed = true;
    p.pinned = p.pinned.filter((id) => id !== a.id);
  }
}
/**
 * Reconciles inventory discoveries, permanent achievements and account collection rewards. Realm
 * milestones use local discoveries only.
 */
export function updateCollection(p: Profile) {
  for (const i of p.items) {
    if (i.weapon >= 0) discover(p, 'Weapons', i.weapon);
    else discover(p, 'Armor', i.slot);
    if (i.unique >= 0) discover(p, 'Uniques', i.unique);
  }
  for (const r of p.runes) discover(p, 'Runes', r.kind);
  for (const pet of p.pets) discover(p, 'Pets', pet.kind);
  for (const skin of p.cosmetics) discover(p, 'Cosmetics', skin);
  const count = (prefix: string) => p.discovered.filter((s) => s.startsWith(prefix + '-')).length;
  Object.assign(p.stats, {
    heroes: p.heroes.length,
    fullDeck: Math.max(p.stats.fullDeck ?? 0, +(p.deck.length === 4)),
    wins25: p.stats.wins ?? 0,
    mapsSeen: count('Maps'),
    allMaps: count('Maps'),
    bossesSeen: count('Bosses'),
    defensesUsed: count('Defenses'),
    weaponsUsed: p.weapons.filter(Boolean).length,
    bestWeapon: proficiency(Math.max(...p.weapons)),
    bestDefense: proficiency(Math.max(...p.defenses)),
    decorations: Math.max(p.stats.decorations ?? 0, p.home.decor.length),
    homeSecrets: p.home.secrets.length,
    rare: p.pets.filter((pet) => pet.rare).length,
  });
  for (const c of p.challenges) {
    if (c.category === 'weekly' || c.category === 'daily') continue;
    c.progress = Math.min(c.goal, Math.max(c.progress, p.stats[c.metric] ?? 0));
    if (c.progress >= c.goal) {
      if (!p.achievements.includes(c.id)) p.achievements.push(c.id);
      discover(
        p,
        'Achievements',
        milestones.findIndex((m) => m.id === c.id),
      );
    }
  }
  if (p.collection) p.collection = [...new Set([...p.collection, ...p.discovered])];
  const completion = collectionPercent(p);
  for (const { percent } of collectionAwards)
    if (completion >= percent && !p.achievements.includes('collection-' + percent))
      p.achievements.push('collection-' + percent);
  if (completion >= 75) unlockSkin(p, 15);
  if (completion >= 100) unlockSkin(p, 11);
}
