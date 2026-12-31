import { ModeId } from '../content/ids';
import { daily, indoorMaps, indoorSiege, maps } from '../content';
import type { CampaignAccess, Profile } from './types';

/** A Campaign best is written exclusively by victory settlement. It lasts
 * beyond the 30-entry recent history and already follows realm rollover
 * and guest linking, so older clears need no backfill or second save flag. */
export function campaignAccess(...players: Pick<Profile, 'bests'>[]): CampaignAccess {
  const won = players.map((p) => {
    const ids = new Set<number>();
    for (const [key, seconds] of Object.entries(p.bests)) {
      const match = /^(\d+)-0-\d+$/.exec(key);
      if (match && Number.isFinite(seconds) && seconds >= 0) ids.add(Number(match[1]));
    }
    return ids;
  });
  const cleared: number[] = [],
    available: number[] = [];
  for (let i = 0; i < maps.length; i++) {
    if (won.length && won.every((ids) => ids.has(i))) cleared.push(i);
    // Existing saves can have gaps. Keep a past victory and its immediate
    // successor accessible even when the earlier chapters are unfinished.
    if (!i || (won.length && won.every((ids) => ids.has(i) || ids.has(i - 1)))) available.push(i);
  }
  return { cleared, available };
}
/**
 * First available chapter without a shared clear. Falls back to chapter zero when the party has
 * cleared every available chapter.
 */
export function nextCampaign(access: CampaignAccess) {
  return access.available.find((i) => !access.cleared.includes(i)) ?? 0;
}

type Choice = { map: number; mode: number; seed?: number };
/** Only the server supplies the day for an admitted daily mission. */
export function campaignLock(access: CampaignAccess, choice: Choice, group = false) {
  const { mode, map } = choice;
  if (mode === ModeId.Headquarters || mode === ModeId.Frontier) return;
  // Indoor sites are stand-alone battles. Their records use mode 8 and
  // never satisfy a Campaign prerequisite or count toward a route pool.
  if (mode === indoorSiege) return indoorMaps[map] ? undefined : 'Choose an indoor map.';
  const { cleared, available } = access;
  const team = group ? 'Everyone must clear ' : 'Clear ';
  if (mode === ModeId.Campaign) {
    if (available.includes(map)) return;
    return team + maps[map - 1].name + ' in Campaign first.';
  }
  if (!cleared.includes(map)) return team + maps[map].name + ' in Campaign first.';
  const activity = mode === ModeId.DailyChallenge ? daily(choice.seed).mode : mode;
  if ((activity === 3 || activity === 4) && cleared.length < 3)
    return team + (group ? 'the same three' : 'three') + ' Campaign maps (' + cleared.length + '/3).';
}
