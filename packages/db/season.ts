import { ModeId } from '../content/ids';
import { and, eq, sql } from 'drizzle-orm';
import { masteryRequired, proficiencyXP } from '../progression/build';
import { currencies } from '../progression/catalog';
import { updateCollection } from '../progression/collection';
import { requireRule } from '../progression/loot';
import { freshProfile } from '../progression/profile';
import { mergeCores } from '../progression/cores';
import type { Profile } from '../progression/types';
import { reclaimExpired } from './market';
import * as db from './schema';
import {
  activeSeason,
  enteredRealm,
  lockPlayers,
  marketLock,
  readProfile,
  seasonLock,
  writeProfiles,
  type Tx,
} from './storage';

const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];
function merge(p: Profile, season: Profile) {
  p.heroes.push(...season.heroes);
  if (!p.deck.length) p.deck = [...season.deck];
  for (const item of season.items) {
    requireRule(item.location !== 'escrow', 'Escrow must be closed before rollover.');
    p.items.push({ ...item, location: item.location === 'equipped' ? 'equipped' : 'season' });
  }
  p.pets.push(...season.pets);
  p.runes.push(...season.runes);
  for (const key of currencies)
    if (season.money[key]) p.money[key] = (p.money[key] ?? 0) + (season.money[key] ?? 0);
  for (const field of ['eggs', 'materials', 'effects'] as const)
    season[field].forEach((value, i) => (p[field][i] += value));
  for (const field of ['weapons', 'defenses'] as const)
    season[field].forEach((value, i) => (p[field][i] = Math.min(proficiencyXP(50), p[field][i] + value)));
  p.masteryXp += season.masteryXp;
  p.mastery += season.mastery + Math.floor(p.masteryXp / masteryRequired);
  p.masteryXp %= masteryRequired;
  mergeCores(p, season);
  p.pity = p.pity.map((failures, i) => Math.max(failures, season.pity[i]));
  p.discovered = union(p.discovered, season.discovered);
  p.achievements = union(p.achievements, season.achievements);
  p.favorites = union(p.favorites, season.favorites);
  p.cosmetics = union(p.cosmetics, season.cosmetics);
  p.home.rooms = p.home.rooms.map((v, i) => Math.max(v, season.home.rooms[i]));
  p.home.secrets = union(p.home.secrets, season.home.secrets);
  // Never overwrite an existing Eternal design. All placements are free to
  // reconstruct and the original design is also archived in season_transfers.
  if (!p.home.decor.length) {
    p.home = { ...season.home, rooms: p.home.rooms, secrets: p.home.secrets };
  }
  for (const [key, n] of Object.entries(season.stats))
    p.stats[key] = ['fullDeck', 'endless', 'decorations'].includes(key)
      ? Math.max(p.stats[key] ?? 0, n)
      : (p.stats[key] ?? 0) + n;
  p.records = [...season.records, ...p.records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  for (const [key, n] of Object.entries(season.bests)) {
    const mode = Number(key.split('-')[1]);
    const max = mode === ModeId.Survival || mode === ModeId.EndlessRift;
    p.bests[key] = max ? Math.max(p.bests[key] ?? 0, n) : Math.min(p.bests[key] ?? Infinity, n);
  }
  for (const c of season.challenges) {
    if (c.category === 'daily') continue;
    const twin = p.challenges.find((other) => c.id === other.id);
    if (twin) {
      twin.claimed ||= c.claimed;
      twin.progress = Math.min(twin.goal, Math.max(c.progress, twin.progress));
    } else if (!c.claimed) p.challenges.push(c);
  }
  updateCollection(p);
}
/** Run after draining rooms. The season fence excludes profile writes throughout
 * refund, merge, inbox creation and opening the next season. A crash rolls the
 * entire transaction back. A retry of an already closed season does nothing. */
export async function rollSeason(tx: Tx, season: string, next = season + ' II') {
  requireRule(
    season.length > 0 && next.length > 0 && next.length <= 80 && next !== 'eternal' && season !== next,
    'Choose distinct season names.',
  );
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${seasonLock})`);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${marketLock})`);
  const active = await activeSeason(tx);
  if (active !== season) {
    const previous = await tx
      .select()
      .from(db.seasons)
      .where(and(eq(db.seasons.name, season), eq(db.seasons.active, false)));
    requireRule(previous.length, 'Unknown season.');
    return 0;
  }
  const [unsettled] = await tx
    .select({ id: db.pendingRewards.sequence })
    .from(db.pendingRewards)
    .where(eq(db.pendingRewards.realm, 'seasonal'))
    .limit(1);
  requireRule(!unsettled, 'Settle all seasonal rewards before changing seasons.');
  const now = Date.now();
  await reclaimExpired(tx, 'seasonal', now, true);
  const ids = await tx
    .select({ id: db.realms.owner })
    .from(db.realms)
    .where(and(eq(db.realms.realm, 'seasonal'), enteredRealm));
  for (const { id } of ids) {
    const [player] = await lockPlayers(tx, [id]);
    const seasonal = await readProfile(tx, player, 'seasonal', now);
    requireRule(seasonal.season === season, 'Profile belongs to a different season.');
    const eternal = await readProfile(tx, player, 'eternal', now);
    const reset = freshProfile(id, player.code, player.name, 'seasonal', next, now);
    // Never mint a new starter allowance for a player who skips the next season.
    // Their first explicit entry starts a fresh ledger credit under the new name.
    for (const key of currencies) reset.money[key] = 0;
    reset.cosmetics = [...seasonal.cosmetics];
    const before = structuredClone(eternal);
    merge(eternal, seasonal);
    const details = {
      season,
      next,
      home: seasonal.home,
      heroes: seasonal.heroes.length,
      items: seasonal.items.length,
    };
    await tx.insert(db.rollovers).values({ owner: id, season, details });
    await writeProfiles(
      tx,
      [
        { before: seasonal, after: reset, awaitingEntry: true },
        { before, after: eternal },
      ],
      'rollover:' + season,
      'rollover',
      details,
    );
  }
  await tx.update(db.seasons).set({ active: false }).where(eq(db.seasons.name, season));
  await tx.insert(db.seasons).values({ name: next, active: true });
  return ids.length;
}
