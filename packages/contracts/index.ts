import type { Config, Snapshot, Action } from '../sim/types';
import type { CampaignAccess, Realm, Inspection } from '../progression/types';

export const protocol = 6;
export type RunChoice = Omit<Config, 'seed' | 'runId'>;
export type Intent = Action extends infer A ? (A extends unknown ? Omit<A, 'requestId'> : never) : never;
export type Visibility = 'public' | 'private' | 'friends';
export interface RoomInfo {
  id: string;
  host: string;
  leader: string;
  size: number;
  limit: number;
  realm: Realm;
  choice: RunChoice;
  phase: Snapshot['phase'];
  wave: number;
  visibility: Visibility;
}
export interface Proposal {
  by: string;
  choice: RunChoice;
  yes: string[];
  expires: number;
}
export interface Party extends RoomInfo {
  /** Absent in normal play. Active missions have no close deadline. */
  maintenance?: { seconds?: number };
  /** Shared access only. Personal completion records stay in private profiles. */
  campaign?: CampaignAccess;
  invite: string;
  home?: Inspection;
  proposal?: Proposal;
  voice: string[];
}
export interface Admission {
  version: number;
  content: string;
  realm: Realm;
  choice?: RunChoice;
  visibility?: Visibility;
  room?: string;
  invite?: string;
}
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
export interface SocialPresence {
  online: string[];
  rooms: RoomInfo[];
}
export type VoiceSignal = {
  to: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};
export interface Receipt {
  key: string;
  result: string;
  gold: number;
  xp: number;
  count: number;
  essence: number;
  crystals: number;
  valor: number;
}
export const roomLimit = (mode: number) => (mode === 7 || mode === 4 ? 8 : 4);
export const startChoice = (): RunChoice => ({
  mode: 0,
  map: 0,
  difficulty: 0,
  modifiers: [],
  scaling: 'open',
});
