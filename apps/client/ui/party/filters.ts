import { battlefield, difficulties } from '../../../../packages/content';
import { ModeId } from '../../../../packages/content/ids';
import { campaignLock, type CampaignAccess } from '../../../../packages/progression';
import type { RoomInfo, Visibility } from '../../../../packages/contracts';

export const privacyLabels: Record<Visibility, string> = {
  public: 'Public',
  friends: 'Friends only',
  private: 'Private',
};
const phases: Record<RoomInfo['phase'], string> = {
  fortress: 'Headquarters',
  prep: 'Preparation',
  combat: 'In battle',
  postmatch: 'Victory secured',
  victory: 'Victory',
  defeat: 'Defeat',
};
export const noFilters = { search: '', mode: -1, map: '', difficulty: -1, seats: 0 };
export function roomLocation(room: RoomInfo) {
  if (room.choice.mode === ModeId.Frontier) return 'Open World';
  return room.choice.mode === ModeId.Headquarters
    ? 'Headquarters'
    : battlefield(room.currentMap ?? room.choice.map, room.choice.mode).name;
}
/** A party shares the field but its members can defend separate castles and waves. */
export function roomStatus(room: RoomInfo) {
  if (room.choice.mode === ModeId.Frontier)
    return room.phase === 'combat' ? 'Open World · Siege in progress' : 'Open World · Exploring';
  return phases[room.phase] + (room.choice.mode === ModeId.Headquarters ? '' : ' · Wave ' + room.wave);
}
/** Outdoor and indoor sites share numeric indices. Compare their catalog names in the map filter. */
export function matches(room: RoomInfo, filters: typeof noFilters) {
  const { mode, map, difficulty, seats } = filters;
  const c = room.choice;
  if (mode >= 0 && c.mode !== mode) return false;
  if (map && map !== roomLocation(room)) return false;
  if (room.limit - room.size < seats) return false;
  if (
    difficulty >= 0 &&
    (c.mode === ModeId.Headquarters ||
      c.mode === ModeId.Frontier ||
      Math.min(c.difficulty, difficulties.length - 1) !== difficulty)
  )
    return false;
  const query = filters.search.trim().toLowerCase();
  return !query || [room.name, room.host, roomLocation(room)].join(' ').toLowerCase().includes(query);
}
export function lockReason(room: RoomInfo, access: CampaignAccess) {
  const required = campaignLock(access, room.choice);
  if (required) return required;
  if (
    room.currentMap != null &&
    room.currentMap !== room.choice.map &&
    !access.cleared.includes(room.currentMap)
  )
    return 'Clear the party’s current region in Campaign first.';
}
