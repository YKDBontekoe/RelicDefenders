import { BossId, EnemyId, RegionId, ModeId } from './ids';
import { random } from './random';
import { npcs } from './npcs';
import { indoorMaps, maps } from './maps';
import { abilities, ultimateFor } from './abilities';
import { modes, modifiers } from './modes';
export { indoorSiege } from './indoor';
export { npcs, type Npc, type Topic } from './npcs';
import { elements } from './elements';
import { classes } from './classes';
import { weapons } from './weapons';
import { defenses } from './defenses';
import { pets } from './pets';
import { enemies, enemyById } from './enemies';
import { maxEnemyKind } from './impact';
import { facilities } from './facilities';
import { twists, uniques } from './twists';
export * from './elements';
export * from './classes';
export * from './weapons';
export * from './techniques';
export * from './boons';
export * from './powers';
export * from './journey';
export * from './defenses';
export * from './twists';
export * from './cores';
export * from './pets';
export * from './forms';
export * from './enemies';
export * from './facilities';
export * from './maps';
export * from './abilities';
export * from './modes';
export * from './ids';
/**
 * Resolve a UTC day number since the Unix epoch to a map, underlying activity and two distinct
 * modifiers. Pass the original day when replaying a run.
 */
export function daily(day = Math.floor(Date.now() / 86400000)) {
  const rand = random(day ^ 0x136b);
  const map = Math.floor(rand() * maps.length);
  const mode = [ModeId.Campaign, ModeId.BossHunt, ModeId.Expedition][Math.floor(rand() * 3)];
  const mod = Math.floor(rand() * modifiers.length);
  return {
    map,
    mode,
    modifiers: [mod, (mod + 1 + Math.floor(rand() * (modifiers.length - 1))) % modifiers.length],
  };
}
/** Select the featured outdoor region deterministically from the UTC day number since the Unix epoch. */
export function featured(day = Math.floor(Date.now() / 86400000)) {
  return Math.floor(random(day ^ 0x7d36)() * maps.length);
}

function validateEnemies() {
  const ids = new Set<number>(Object.values(EnemyId));
  ids.delete(EnemyId.TrainingDummy);
  for (const entry of enemies) {
    const id = entry.kind;
    if (!ids.delete(id) || !Number.isInteger(id) || id < 0 || id > maxEnemyKind || enemyById[id] !== entry)
      throw Error('Invalid enemy ID for ' + entry.name);
  }
  if (ids.size) throw Error('Missing enemy catalog entry');
}

function validateLimits() {
  if (facilities.length !== npcs.length || modifiers.length < 2)
    throw Error('Invalid service or rotation catalog');
  if (weapons.length > 28 || maps.length > RegionId.Headquarters)
    throw Error('Catalog overlaps reserved headquarters or impact codes');
  for (const tool of [...abilities, ...defenses])
    if (!classes[tool.classId]) throw Error('Invalid class for ' + tool.name);
  for (const id of classes.keys()) if (ultimateFor(id) < 0) throw Error('Missing Ultimate');
}
function validateTwists() {
  for (const [id, twist] of twists.entries()) {
    const losses = Object.values(twist.drawback);
    if (twist.id !== id || !defenses[twist.defense] || !losses.length)
      throw Error('Invalid twist ' + twist.name);
    if (twist.boss !== undefined && uniques[twist.boss] !== twist)
      throw Error('Unique core on the wrong boss ' + twist.name);
    // A better core may only soften the drawback.
    if (losses.some(([spark, nova]) => nova <= 0 || nova >= spark || spark >= 100))
      throw Error('Invalid drawback for ' + twist.name);
  }
  if (defenses.some((_, id) => !twists.some((t) => t.defense === id))) throw Error('Defense without a twist');
  if (
    uniques.length !== Object.keys(BossId).length ||
    new Set(uniques.map((t) => t.defense)).size !== uniques.length
  )
    throw Error('Every boss needs one named core for its own defense');
}
/**
 * Check catalog sizes, unique names within each table, loadouts, resident dialogue and combat
 * references. Throws on the first invalid entry during startup.
 */
export function validateContent() {
  const tables = [
    classes,
    weapons,
    defenses,
    abilities,
    pets,
    enemies,
    maps,
    modes,
    facilities,
    npcs,
    elements,
    modifiers,
    indoorMaps,
    twists,
  ];
  validateLimits();
  validateEnemies();
  validateTwists();
  for (const [index, table] of tables.entries()) {
    if (!table.length || new Set(table.map((x) => x.name)).size !== table.length)
      throw Error('Invalid catalog ' + index);
  }
  for (const c of classes) {
    if (c.weapons.length !== 2 || [...c.weapons, ...c.affinity].some((w) => !weapons[w]))
      throw Error('Invalid loadout for ' + c.name);
  }
  for (const npc of npcs) {
    if (
      !classes[npc.classId] ||
      !npc.greeting ||
      !npc.action ||
      npc.topics.some((t) => !t.question || !t.reply)
    )
      throw Error('Incomplete steward ' + npc.name);
  }
  for (const entry of [...weapons, ...defenses, ...abilities, ...pets]) {
    if (!elements[entry.element]) throw Error('Element mismatch for ' + entry.name);
  }
  for (const m of [...maps, ...indoorMaps])
    if (m.roster.some((k) => !enemyById[k])) throw Error('Unknown enemy in ' + m.name);
  for (const d of defenses)
    if (d.cost < 1 || d.du < 1 || d.range <= 0 || d.interval <= 0) throw Error('Invalid defense ' + d.name);
}

/** Default four slots in catalog order. Other tools can still be learned through the skill web. */
export function nativeTools(kind: 'ability' | 'defense', classId: number) {
  const entries = kind === 'ability' ? abilities : defenses;
  return entries
    .flatMap((entry, id) =>
      entry.classId === classId && (kind === 'defense' || !abilities[id].ultimate) ? [id] : [],
    )
    .slice(0, 4);
}

/** Combat bounds in metres. The training dummy has no catalog entry. */
export function enemyShape({ boss, kind }: { boss: number; kind: number }): {
  height: number;
  radius: number;
} {
  return (boss >= 0 ? maps[boss] : enemyById[kind]) ?? dummyBounds;
}
const dummyBounds = { height: 1.8, radius: 0.5 };
