import type { Party, RunChoice, Session, WeaponHits } from '../../packages/contracts';

type Fields = Record<string, unknown>;
const fields = (data: unknown): data is Fields =>
  typeof data === 'object' && data !== null && !Array.isArray(data);
const text = (value: unknown): value is string => typeof value === 'string' && value.length <= 512;
const names = (value: unknown) => Array.isArray(value) && value.length <= 8 && value.every(text);
const number = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const numbers = (value: unknown) => Array.isArray(value) && value.every(number);
const oneOf = (value: unknown, ...values: string[]) => text(value) && values.includes(value);

export function isWeaponHits(data: unknown): data is WeaponHits {
  return (
    fields(data) &&
    text(data.runId) &&
    number(data.map) &&
    number(data.tick) &&
    Array.isArray(data.hits) &&
    data.hits.length > 0 &&
    data.hits.length <= 32 &&
    data.hits.every(
      (f) =>
        fields(f) &&
        f.kind === 'spark' &&
        f.start === data.tick &&
        f.hostile === false &&
        text(f.owner) &&
        number(f.id) &&
        number(f.victim) &&
        number(f.impact) &&
        number(f.end) &&
        number(f.element) &&
        (f.crit == null || typeof f.crit === 'boolean') &&
        [f.x, f.y, f.z, f.radius, f.amount].every(Number.isFinite) &&
        Number(f.amount) > 0,
    )
  );
}

export function isSession(data: unknown): data is Session | null {
  if (data === null) return true;
  if (!fields(data) || !fields(data.user)) return false;
  const u = data.user;
  return (
    text(u.id) &&
    text(u.name) &&
    [u.username, u.displayUsername].every((v) => v == null || text(v)) &&
    [u.isAnonymous, u.twoFactorEnabled].every((v) => v === undefined || typeof v === 'boolean')
  );
}
export type ReleaseState = {
  openWorld?: boolean;
  providers: string[];
  username: boolean;
  passkey: boolean;
  ice: string;
  build?: string;
  protocol: number;
  content: string;
  maintenance?: 'open' | 'draining' | 'validating';
  healthy?: boolean;
};

export function isRelease(data: unknown): data is ReleaseState {
  return (
    fields(data) &&
    number(data.protocol) &&
    text(data.content) &&
    !!data.content &&
    names(data.providers) &&
    (data.openWorld === undefined || typeof data.openWorld === 'boolean') &&
    typeof data.username === 'boolean' &&
    typeof data.passkey === 'boolean' &&
    text(data.ice) &&
    (data.build === undefined || text(data.build)) &&
    (data.maintenance === undefined || oneOf(data.maintenance, 'open', 'draining', 'validating')) &&
    (data.healthy === undefined || typeof data.healthy === 'boolean')
  );
}
function choice(data: unknown): data is RunChoice {
  return (
    fields(data) &&
    number(data.mode) &&
    number(data.map) &&
    number(data.difficulty) &&
    numbers(data.modifiers) &&
    (data.scaling === undefined || oneOf(data.scaling, 'open', 'sync', 'mentor'))
  );
}
function validReservations(value: unknown, size: number) {
  if (value === undefined) return true;
  // At least the receiving player must have a live seat.
  if (!Array.isArray(value) || value.length > 8 || value.length >= size) return false;
  const seen = new Set<string>();
  for (const seat of value) {
    if (!fields(seat) || !text(seat.id) || !seat.id || seen.has(seat.id) || !number(seat.remainingMs))
      return false;
    seen.add(seat.id);
  }
  return true;
}

function partyDetails(data: Fields) {
  const { proposal, maintenance, campaign, home } = data;
  return (
    (proposal == null ||
      (fields(proposal) &&
        text(proposal.by) &&
        choice(proposal.choice) &&
        names(proposal.yes) &&
        number(proposal.expires))) &&
    (maintenance == null ||
      (fields(maintenance) && (maintenance.seconds === undefined || number(maintenance.seconds)))) &&
    (campaign == null || (fields(campaign) && numbers(campaign.available) && numbers(campaign.cleared))) &&
    (home == null ||
      (fields(home) &&
        text(home.name) &&
        text(home.id) &&
        fields(home.home) &&
        Array.isArray(home.home.decor) &&
        numbers(home.home.rooms) &&
        numbers(home.home.secrets) &&
        [home.deck, home.display, home.pets, home.gear].every(Array.isArray)))
  );
}
export function isParty(data: unknown): data is Party {
  if (!fields(data)) return false;
  return (
    text(data.id) &&
    text(data.host) &&
    (data.name === undefined || text(data.name)) &&
    (data.currentMap === undefined || number(data.currentMap)) &&
    (data.joinable === undefined || typeof data.joinable === 'boolean') &&
    text(data.leader) &&
    text(data.invite) &&
    number(data.size) &&
    number(data.limit) &&
    number(data.wave) &&
    names(data.voice) &&
    validReservations(data.reconnecting, data.size) &&
    oneOf(data.realm, 'eternal', 'seasonal') &&
    oneOf(data.visibility, 'public', 'private', 'friends') &&
    oneOf(data.phase, 'prep', 'combat', 'postmatch', 'victory', 'defeat', 'fortress') &&
    choice(data.choice) &&
    partyDetails(data)
  );
}
export function isChat(data: unknown): data is { id: string; name: string; text: string } {
  return fields(data) && text(data.id) && text(data.name) && text(data.text) && data.text.length <= 230;
}

/** Ignore malformed or cross-command responses instead of clearing a newer confirmation. */
export function isFrontierReceipt(
  value: unknown,
): value is import('../../packages/contracts').FrontierReceipt {
  return (
    fields(value) &&
    text(value.request) &&
    text(value.message) &&
    typeof value.ok === 'boolean' &&
    number(value.revision) &&
    (value.plot === undefined ||
      (fields(value.plot) && Number.isSafeInteger(value.plot.x) && Number.isSafeInteger(value.plot.z)))
  );
}
