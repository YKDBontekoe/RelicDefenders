import { z } from 'zod';
import { RuleError } from '../../packages/progression/loot';

/** Only deliberate rule failures may expose their own text to a player. */
export function publicError(error: unknown) {
  if (error instanceof RuleError)
    return { status: error.statusCode, code: error.code, message: error.message };
  if (error instanceof z.ZodError)
    return { status: 400, code: 'INVALID', message: 'Invalid request. Check the selection and try again.' };
  if (error instanceof Error && 'statusCode' in error) {
    switch (error.statusCode) {
      case 429:
        return { status: 429, code: 'LIMIT', message: 'Too many requests. Try again shortly.' };
      case 413:
        return { status: 413, code: 'SIZE', message: 'Request too large.' };
      case 415:
        return { status: 415, code: 'MEDIA', message: 'Send JSON.' };
      case 400:
        return { status: 400, code: 'INVALID', message: 'Invalid request.' };
    }
  }
  return { status: 500, code: 'INTERNAL', message: 'The vault could not process that request. Try again.' };
}

/** Colyseus uses nine-character nanoids for the process, room and seat.
 * The room still authenticates the ticket and checks its expiry after the upgrade. */
export function roomEndpoint(url: URL, processId: string) {
  const match = /^\/([A-Za-z0-9_-]{9})\/[A-Za-z0-9_-]{9}$/.exec(url.pathname);
  if (!match || match[1] !== processId || processId === 'matchmake') return false;
  const sessions = url.searchParams.getAll('sessionId');
  return sessions.length === 1 && /^[A-Za-z0-9_-]{9}$/.test(sessions[0]);
}

/** Require exact origins for public writes and upgrades. A missing header is allowed on reads and in local tools. */
export function acceptsOrigin(
  value: string | null | undefined,
  canonical: string,
  production: boolean,
  port: number,
  required = true,
) {
  if (value == null) return !production || !required;
  return value === canonical || (!production && value === 'http://127.0.0.1:' + port);
}

// A burst accommodates queued inputs and simultaneous ICE negotiation with seven peers.
// The transport also enforces a combined 100 messages per second.
const budgets = {
  i: 90,
  frontier: 5,
  a: 30,
  resync: 5,
  propose: 8,
  privacy: 6,
  vote: 6,
  chat: 4,
  voice: 6,
  signal: 60,
};
type Channel = keyof typeof budgets;
/** Bound each channel per socket over one-second windows measured against monotonic time. */
export class MessageBudget {
  private readonly windows = new Map<Channel, { started: number; count: number }>();
  allow(channel: Channel, now = performance.now()) {
    const current = this.windows.get(channel);
    if (!current || now - current.started >= 1000) {
      this.windows.set(channel, { started: now, count: 1 });
      return true;
    }
    return ++current.count <= budgets[channel];
  }
}

/** Delay repeated attempts, including concurrent ones. Never deny a valid login. */
export class LoginDelay {
  private readonly attempts = new Map<string, { at: number; count: number }>();
  begin(name: string, now = Date.now()) {
    const key = name.toLowerCase();
    const previous = this.attempts.get(key);
    const count = previous && now - previous.at < 60_000 ? Math.min(5, previous.count + 1) : 1;
    this.attempts.delete(key);
    if (this.attempts.size >= 4096) this.attempts.delete(this.attempts.keys().next().value!);
    this.attempts.set(key, { count, at: now });
    return count === 1 ? 0 : 125 * 2 ** (count - 2);
  }
  success(name: string) {
    this.attempts.delete(name.toLowerCase());
  }
}

/** Keep the static Webfile in sync through the header parity test. */
export function pagePolicy(origin: string) {
  return (
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' " +
    origin.replace(/^http/, 'ws') +
    "; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'"
  );
}
