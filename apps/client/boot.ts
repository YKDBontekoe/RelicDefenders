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
} from './store';
import { join, loadTransport } from './net';
import { loadScreens } from './deferred';
import { protocol, startChoice } from '../../packages/contracts';
import { preload, surface } from './graphics';
import { pollSocial } from './polling';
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
const signedIn = () =>
  updateSession().then(
    () => true,
    () => false,
  );
export async function boot() {
  // Creating a test device takes a while, and neither the renderer download nor
  // the sign-in lookup depends on it. Overlap them, then use the results in order.
  const early = isSecureContext && navigator.gpu ? signedIn() : undefined;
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
    await surface();
    release.value = service;
    gpu.value = 'ready';
    // The title is usable now. Fetch the rest while the player reads it. A failure here
    // is retried by whichever action needs the code.
    void Promise.allSettled([loadScreens(), loadTransport()]);
  } catch (e) {
    gpuMessage.value = e instanceof Error ? e.message : 'Could not connect to the game server.';
  }
}
export async function enter() {
  const player = await updateSession();
  if (!player) throw Error('Sign in before starting your adventure.');
  const r = invite().get('realm') ?? localStorage.getItem('rd.realm');
  realm.value = r === 'seasonal' ? 'seasonal' : 'eternal';
  const [p] = await Promise.all([refresh(), graphics.peek() ? Promise.resolve() : surface(), loadScreens()]);
  batch(() => {
    selected.value = p.deck[0] ?? '';
    editId.value = '';
    destination.value = startChoice();
    go(p.heroes.length ? 'camp' : 'create', true);
  });
  void pollSocial();
  const { room, invite: token } = invitation();
  if (room && p.heroes.length) setTimeout(() => void join(room, token), 1);
}
