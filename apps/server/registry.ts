import type { Client } from '@colyseus/core';
import type { Admission, Receipt, Visibility } from '../../packages/contracts';
import type { Profile, Realm } from '../../packages/progression';
import type { Config, PrivateState } from '../../packages/sim/types';
import type { FrontierHost } from './frontier';
import type { Siege } from './rooms';
import type { GameStore } from '../../packages/db';
import type { SettlementQueue } from './settlements';
import type { PlaytimeLog } from './playtime';

/** Live rooms keyed by server-issued room ID. Filter visibility for the viewer before listing them. */
export const rooms = new Map<string, Siege>();
/** Index each participating player to a single room, including seats held during reconnect grace. */
export const active = new Map<string, Siege>();

/** The matchmaker supplies these fields when the host creates a party. */
export type Host = { owner: string; realm: Realm; visibility: Visibility; config: Config; name?: string };
/** A reservation expires in wall-clock milliseconds. Verify both identities again on entry. */
export type Ticket = {
  playerId: string;
  authId: string;
  realm: Realm;
  expires: number;
  invite?: string;
  from?: Admission['from'];
};
/** A seat outlives its socket during reconnect grace. Its baseline and receipts belong to this player alone. */
export type Member = {
  profile: Profile;
  client?: Client;
  expires: number;
  blocked: string[];
  previous?: PrivateState;
  confirmed?: Pick<PrivateState, 'banked' | 'secured'>;
  dirty: boolean;
  receipts: Receipt[];
  pending: number;
  lastChat?: number;
  lastResync?: number;
  /** Wall-clock time of the last steering, aim, button or command from this seat. */
  stirred: number;
  look?: string;
};
/** Room dependencies are shared across matches and replaceable in deterministic tests. */
export type Service = {
  frontier?: FrontierHost;
  store: Pick<GameStore, 'profile' | 'social'>;
  settlements: Pick<SettlementQueue, 'submit' | 'wait' | 'blocked'>;
  authenticate: (headers: Headers) => Promise<{ authId: string; playerId: string } | undefined>;
  draining: () => boolean;
  writing?: () => boolean;
  playtime?: Pick<PlaytimeLog, 'add'>;
};
