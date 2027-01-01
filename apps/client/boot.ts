import { watchRelease } from './maintenance';
import { batch } from '@preact/signals';
import {
  destination,
  editId,
  go,
  gpu,
  gpuMessage,
  graphics,
  invitation,
  invite,
  realm,
  refresh,
  release,
  selected,
  updateSession,
  user,
} from './store';
import { join, loadTransport } from './net';
import { loadScreens } from './deferred';
import { protocol, startChoice } from '../../packages/contracts';
import { preload, surface } from './graphics';
import { pollSocial } from './polling';
import { preferredRealm } from './preferences';
import { ServiceError } from './serviceError';
declare const __CONTENT__: string;
async function check() {
  if (!isSecureContext)
    throw Error('Use an HTTPS address or localhost to play. WebGPU requires a secure connection.');
  if (!navigator.gpu)
    throw Error(
      'Open this game in a WebGPU browser with hardware acceleration enabled. Check your browser and graphics updates.',
    );
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter)
    throw Error(
      'No WebGPU adapter is available. Enable hardware acceleration, update your graphics drivers and restart your browser.',
    );
  const test = await adapter.requestDevice();
  test.destroy();
}
const prefetchSession = () =>
  updateSession().then(
    () => true,
    () => false,
  );
export async function boot() {
  // Creating a test device takes a while, and neither the renderer download nor
  // the sign-in lookup depends on it. Overlap them, then use the results in order.
  const early = isSecureContext && navigator.gpu ? prefetchSession() : undefined;
  if (early) preload();
  try {
    await check();
  } catch (e) {
    gpuMessage.value = String(e instanceof Error ? e.message : e);
    gpu.value = 'unsupported';
    return;
  }
  try {
    const service = await watchRelease();
    // The server refuses accounts while it validates an update. Ask again once
    // the release says it is ready.
    if (!(await early)) await updateSession();
    if (service.content !== __CONTENT__ || service.protocol !== protocol)
      throw Error('A different game version is running. Refresh after the server finishes updating.');
    // Reuse the verified session, including a returning guest. An invitation
    // still needs an explicit choice in camp before we request a seat.
    if (user.peek()) await openRealm();
    else await surface();
    batch(() => {
      release.value = service;
      gpu.value = 'ready';
    });
    // Warm any remaining downloads. The next action retries a failed request.
    void Promise.allSettled([loadScreens(), loadTransport()]);
  } catch (e) {
    gpuMessage.value = e instanceof Error ? e.message : 'Could not connect to the game server.';
  }
}
async function openRealm() {
  const r = invite().get('realm') ?? preferredRealm();
  realm.value = r === 'seasonal' ? 'seasonal' : 'eternal';
  const [p] = await Promise.all([
    refresh().catch((error: unknown) => {
      // The session can expire between the early lookup and opening the save.
      if (!(error instanceof ServiceError && error.code === 'SIGN_IN')) throw error;
      user.value = undefined;
      return null;
    }),
    graphics.peek() ? Promise.resolve() : surface(),
    loadScreens(),
  ]);
  if (!p) return;
  batch(() => {
    selected.value = p.deck[0] ?? '';
    editId.value = '';
    destination.value = startChoice();
    go(p.heroes.length ? 'camp' : 'create', true);
  });
  void pollSocial();
  return p;
}
export async function enter() {
  const player = await updateSession();
  if (!player) throw Error('Sign in before starting your adventure.');
  const p = await openRealm();
  const { room, invite: token } = invitation();
  if (room && p?.heroes.length) setTimeout(() => void join(room, token), 1);
}
