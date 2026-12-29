import { ServiceError } from './serviceError';
import { isSession } from './validate';
import { batch } from '@preact/signals';
import { type RoomInfo, type SocialPresence } from '../../packages/contracts';
import {
  type Action,
  type Profile,
  type SocialAction,
  type Social,
  type Inspection,
} from '../../packages/progression';
import {
  user,
  profile,
  realm,
  social,
  presence,
  inspected,
  previousRoom,
  busy,
  working,
  id,
  toast,
  fail,
} from './state';
import { go } from './navigation';
export async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    '/api/' + path,
    body === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ServiceError(data);
  return data as T;
}
export async function run<T>(label: string, fn: () => Promise<T>) {
  if (busy.peek()) return;
  try {
    busy.value = label;
    return await fn();
  } catch (e) {
    fail(e);
  } finally {
    busy.value = '';
  }
}
export function apply(p: Profile) {
  const prior = profile.peek();
  if (
    p.realm === realm.peek() &&
    (!prior || prior.id !== p.id || prior.realm !== p.realm || prior.revision <= p.revision)
  )
    profile.value = p;
}
// A lost response can follow a committed transaction. Reuse its idempotency key and realm.
async function submit<T>(path: 'act' | 'social', action: Action | SocialAction) {
  const args = { action, realm: realm.peek(), request: id() };
  try {
    return await request<T>(path, args);
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    return request<T>(path, args);
  }
}
export async function act(action: Action, msg?: string): Promise<Profile | undefined> {
  if (working.peek()) return;
  working.value = true;
  try {
    const p = await submit<Profile>('act', action);
    apply(p);
    if (msg) toast(msg);
    return p;
  } catch (e) {
    fail(e);
  } finally {
    working.value = false;
  }
}
export async function interact(action: SocialAction, msg?: string) {
  if (working.peek()) return;
  working.value = true;
  try {
    const r = await submit<{ social: Social; profile: Profile }>('social', action);
    batch(() => {
      social.value = r.social;
      apply(r.profile);
    });
    if (msg) toast(msg);
    return r;
  } catch (e) {
    fail(e);
  } finally {
    working.value = false;
  }
}
export async function inspect(player: string) {
  await run('Opening armory', async () => {
    inspected.value = await request<Inspection>('inspect', { realm: realm.peek(), player });
    go('inspect');
  });
}
export async function refresh() {
  const r = realm.peek();
  const { profile: p, active } = await request<{ profile: Profile; active?: RoomInfo }>('session', {
    realm: r,
  });
  if (realm.peek() === r) {
    apply(p);
    previousRoom.value = active?.realm === r ? active : undefined;
  }
  return p;
}
export async function updateSocial() {
  const viewer = profile.peek(),
    r = realm.peek(),
    before = social.peek();
  if (!viewer || viewer.realm !== r) return;
  const {
    social: s,
    profile: newer,
    ...present
  } = await request<SocialPresence & { social: Social; profile?: Profile }>('status', {
    realm: r,
    revision: viewer.revision,
  });
  if (profile.peek()?.realm !== r || profile.peek()?.id !== viewer.id || realm.peek() !== r) return;
  if (newer?.id === viewer.id) apply(newer);
  // A newer local action already supplied its own social snapshot.
  if (before !== social.peek()) return;
  const last = s.messages.at(-1);
  if (before && last && before.messages.at(-1)?.time !== last.time && last.from.id !== viewer.id)
    toast('Message from ' + last.from.name);
  batch(() => {
    social.value = s;
    presence.value = present;
  });
}
export async function updateSession() {
  const result = await request<unknown>('auth/get-session');
  if (!isSession(result)) throw Error('Invalid account response.');
  user.value = result?.user;
  return result?.user;
}
