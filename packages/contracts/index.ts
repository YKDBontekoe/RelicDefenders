import type { Config, Snapshot, Action } from '../sim/types';
import type { CampaignAccess, Realm, Inspection } from '../progression/types';

/**
 * Wire compatibility version checked at room admission. Increment for incompatible message changes
 * and release both peers together.
 */
export const protocol = 11;

export type { WeaponHits } from '../sim/types';
/**
 * Player-selectable mission settings. The server assigns the run ID and seed and resolves Daily
 * choices.
 */
export type RunChoice = Omit<Config, 'seed' | 'runId'>;
/**
 * One discrete client command before the sender attaches a request ID. Preserve that ID across
 * retries.
 */
export type Intent = Action extends infer A ? (A extends unknown ? Omit<A, 'requestId'> : never) : never;
/**
 * Room discovery and admission policy. The server checks friendship or the invitation when a seat is
 * requested.
 */
export type Visibility = 'public' | 'private' | 'friends';
/** A leader may change either setting without replacing any seat. An empty name restores the default. */
export interface PartySettings {
  visibility?: Visibility;
  name?: string;
}
/** Travel and switching require a safe exit from the current encounter. */
export function canTravel(state: Pick<Snapshot, 'phase' | 'wave'>) {
  return (
    state.phase === 'fortress' ||
    state.phase === 'victory' ||
    state.phase === 'defeat' ||
    (state.phase === 'prep' && state.wave === 1)
  );
}
/** A committed switch closes the previous transport without triggering auto-reconnect. */
export const switchedParty = 4101;
/**
 * Discoverable room summary after visibility filtering. Host is a display name and leader is a player
 * ID. Keep invitations and private progression out of this view.
 */
export interface RoomInfo {
  id: string;
  name?: string;
  host: string;
  leader: string;
  size: number;
  limit: number;
  realm: Realm;
  choice: RunChoice;
  phase: Snapshot['phase'];
  wave: number;
  visibility: Visibility;
  /** Current region on a route can differ from the original mission choice. */
  currentMap?: number;
  /** False when closed to new players, even if a slot appears empty. */
  joinable?: boolean;
}
/**
 * Pending party travel vote. The yes list contains player IDs and expires is an absolute Unix
 * timestamp in milliseconds.
 */
export interface Proposal {
  by: string;
  choice: RunChoice;
  yes: string[];
  expires: number;
}
/**
 * Member-only room update. Home and voice participants depend on the receiving player’s blocks. Never
 * publish the invitation in room listings.
 */
export interface Party extends RoomInfo {
  /** Remaining seat reservations at send time. Never included in public listings. */
  reconnecting?: { id: string; remainingMs: number }[];
  /** Absent in normal play. Active missions have no close deadline. */
  maintenance?: { seconds?: number };
  /** Shared access only. Personal completion records stay in private profiles. */
  campaign?: CampaignAccess;
  invite: string;
  home?: Inspection;
  proposal?: Proposal;
  voice: string[];
}
/**
 * Request to host or join a room. Both the protocol version and shared content revision must match
 * before the server allocates a seat.
 */
export interface Admission extends PartySettings {
  version: number;
  content: string;
  realm: Realm;
  choice?: RunChoice;
  room?: string;
  invite?: string;
  /** Bind a switch to the current connection. A disconnected reservation has no seat token. */
  from?: { room: string; seat?: string };
}
/**
 * Browser-facing account details. The user ID identifies the authentication record, which the server
 * resolves to a persistent player.
 */
export type Session = {
  user: {
    id: string;
    name: string;
    username?: string | null;
    displayUsername?: string | null;
    isAnonymous?: boolean;
    twoFactorEnabled?: boolean;
  };
};
/**
 * Caller-specific online contacts and visible rooms. Recheck access when joining because presence can
 * change between polls.
 */
export interface SocialPresence {
  online: string[];
  rooms: RoomInfo[];
}
/**
 * Private settlement summary sent after a checkpoint commits. Count is the number of loot entries in
 * the reward and key identifies the checkpoint.
 */
export interface Receipt {
  key: string;
  result: string;
  gold: number;
  xp: number;
  count: number;
  essence: number;
  crystals: number;
  shards?: number;
  valor: number;
}
/**
 * Fresh default Campaign selection. Each call creates an independent modifier list for the mission
 * picker.
 */
export const startChoice = (): RunChoice => ({
  mode: 0,
  map: 0,
  difficulty: 0,
  modifiers: [],
  scaling: 'open',
});

/** A single recipient's purchase decision. Only a committed change advances the revision. */
export interface FrontierReceipt {
  plot?: { x: number; z: number };
  request: string;
  message: string;
  ok: boolean;
  revision: number;
}
