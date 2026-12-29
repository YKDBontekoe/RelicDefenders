import './style.css';
import { updateMessage, watchRelease, type ReleaseState } from './maintenance';
import { streetScene } from './play/street';
import { render, type ComponentType } from 'preact';
import { batch, signal } from '@preact/signals';
import { Fortress } from './ui/fortress';
import { PartyScreen, Inspect } from './ui/party';
import { Codex, Challenges } from './ui/journal';
import { Account } from './ui/account';
import { Settings, Help } from './ui/settings';
import { Login } from './ui/login';
import { Camp, CreateHero, Roster, editId } from './ui/camp';
import { World } from './ui/world';
import { Results, History } from './ui/results';
import { Forge, Inventory, Pets, Runes, Skills } from './ui/builds';
import { Market } from './ui/community';
import { Hud, Pause, Proposal } from './ui/hud';
import { Overlay } from './ui/common';
import {
  canvas,
  connected,
  destination,
  fail,
  go,
  gpu,
  gpuMessage,
  graphics,
  invitation,
  invite,
  liveFPS,
  me,
  orbit,
  page,
  party,
  pingMs,
  profile,
  realm,
  refresh,
  release,
  selected,
  snap,
  social,
  status,
  toast,
  updateSession,
  updateSocial,
  view,
  working,
  type Screen,
} from './store';
import { join } from './net';
import { camera, setBuild, controlsFrame, consumeView, setupControls } from './play/controls';
import { clearLabels, drawLabels, ratedDrops } from './play/labels';
import { corrections, renderState } from './play/prediction';
import { adjust, settings } from './settings';
import { setupAudio, caption } from './play/sound';
import type { DisplayHero, Renderer, View } from './render/api';
import type { HeroBuild } from '../../packages/sim/types';
import { protocol, startChoice } from '../../packages/contracts';
import { previewBounds } from './ui/preview';
import './ui/mobile-menus.css';
import './ui/touch.css';
declare const __CONTENT__: string;

const pages: Record<Exclude<Screen, 'login'>, ComponentType> = {
  fortress: Fortress,
  party: PartyScreen,
  inspect: Inspect,
  challenges: Challenges,
  codex: Codex,
  settings: Settings,
  help: Help,
  account: Account,
  create: CreateHero,
  camp: Camp,
  roster: Roster,
  world: World,
  play: Hud,
  pause: Pause,
  inventory: Inventory,
  forge: Forge,
  pets: Pets,
  runes: Runes,
  skills: Skills,
  market: Market,
  history: History,
  results: Results,
};
function App() {
  const screen = page.value;
  const Component = screen !== 'login' ? pages[screen] : null;
  if (gpu.value === 'lost') return <Login enter={enter} />;
  return (
    <>
      {Component ? <Component /> : <Login enter={enter} />}
      {party.value?.proposal && <Proposal />}
      <Overlay />
      {updateMessage.value && (
        <div class="maintenance" role="status">
          {updateMessage.value}
        </div>
      )}
      {status.value && (
        <div class="scrim busy">
          <h3>{status.value}</h3>
        </div>
      )}
      {settings.value.showStats && <Stats />}
      {(screen === 'play' || screen === 'results') && <ClosedCaptions />}
    </>
  );
}
const stats = signal<ReturnType<Renderer['stats']>>();
function ClosedCaptions() {
  return settings.value.captions && caption.value ? (
    <div class="closedCaptions" role="status">
      {caption.value}
    </div>
  ) : null;
}
function Stats() {
  const r = stats.value,
    s = snap.peek(),
    id = profile.peek()?.id;
  const local = s?.players.find((p) => p.id === id),
    h = local?.deck[local.active];
  // Public workload counters are sampled by the optional diagnostics overlay.
  // Peeking avoids subscribing the overlay to every network patch.
  const sample = r && {
    draws: r.draws,
    gpuMs: r.gpuMs,
    samples: r.samples,
    mipLevels: r.mipLevels,
    width: r.width,
    height: r.height,
    scale: settings.peek().scale,
    phase: s?.phase ?? page.peek(),
    tick: s?.tick ?? 0,
    players: s?.players.filter((p) => p.connected).length ?? 0,
    towers: s?.towers.length ?? 0,
    enemies: s?.enemies.length ?? 0,
    projectiles: s?.projectiles.length ?? 0,
    damage: id ? (s?.reports[id]?.damage ?? 0) : 0,
    towerDamage: s?.towers.reduce((n, t) => n + t.damage, 0) ?? 0,
    ammo: h ? h.ammo[h.weapon] : 0,
    ping: connected.peek() ? pingMs.peek() : 0,
    correctionPeak: s && s.tick >= 2 ? Math.max(0, ...corrections.slice(-Math.min(15, s.tick >> 1))) : 0,
  };
  const summary = r
    ? r.width +
      '×' +
      r.height +
      ' · ' +
      r.draws +
      ' draws' +
      (r.gpuMs > 0 ? ' · ' + r.gpuMs.toFixed(1) + ' ms GPU' : '')
    : '';
  return (
    <div id="metrics" data-sample={sample && JSON.stringify(sample)} class="glass">
      {liveFPS.value} fps · {summary}
      {connected.value ? ' · ' + pingMs.value + ' ms' : ''}
    </div>
  );
}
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
async function boot() {
  try {
    await check();
  } catch (e) {
    gpuMessage.value = String(e instanceof Error ? e.message : e);
    gpu.value = 'unsupported';
    return;
  }
  try {
    const service = await watchRelease<NonNullable<typeof release.value> & ReleaseState>();
    await updateSession();
    if (service.content !== __CONTENT__ || service.protocol !== protocol)
      throw Error('A different game version is running. Refresh after the server finishes updating.');
    await surface();
    release.value = service;
    gpu.value = 'ready';
  } catch (e) {
    gpuMessage.value = e instanceof Error ? e.message : 'Could not connect to the game server.';
  }
}
let restoring = false;
async function surface() {
  const { createRenderer } = await import('./render/index');
  const useMsaa = settings.peek().multisample;
  const lost = (reason: string) => void restore(reason);
  try {
    graphics.value = await createRenderer(canvas, lost, useMsaa);
  } catch (error) {
    if (!useMsaa) throw error;
    // Keep the game playable on WebGPU adapters with a small memory budget.
    graphics.value = await createRenderer(canvas, lost, false);
    adjust({ multisample: false });
    toast('4× anti-aliasing unavailable on this device');
  }
}
async function restore(reason: string, changingSamples = false) {
  if (restoring) return;
  restoring = true;
  document.exitPointerLock?.();
  status.value = changingSamples ? 'Applying anti-aliasing…' : 'Restoring WebGPU…';
  try {
    const prior = graphics.peek();
    graphics.value = undefined;
    prior?.dispose();
    await surface();
    if (!changingSamples) toast('Graphics restored');
  } catch (e) {
    console.error(reason, e);
    gpuMessage.value =
      'Your graphics device stopped responding. Reload the game to restore the connection and return to your party.';
    gpu.value = 'lost';
  } finally {
    status.value = '';
    restoring = false;
  }
}
async function enter() {
  const player = await updateSession();
  if (!player) throw Error('Sign in before starting your adventure.');
  const r = invite().get('realm') ?? localStorage.getItem('rd.realm');
  realm.value = r === 'seasonal' ? 'seasonal' : 'eternal';
  const [p] = await Promise.all([refresh(), graphics.peek() ? Promise.resolve() : surface()]);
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
let lastTime = 0,
  frames = 0,
  started = 0,
  failed = false;
function resident(h: HeroBuild): DisplayHero {
  const w = h.weapons[0];
  return {
    classId: h.classId,
    appearance: h.appearance,
    weapon: w?.id,
    element: w?.element,
    skin: w?.skin,
    pet: h.pet
      ? { kind: h.pet.id, stage: h.pet.stage, rare: h.pet.rare, accessory: h.pet.accessory }
      : undefined,
  };
}
function setPins(r: Renderer, type: 'world' | 'camp') {
  const points = type === 'world' ? r.worldPins() : r.campPins();
  const pins = document.querySelectorAll<HTMLElement>('[data-pin="' + type + '"]');
  pins.forEach((pin, i) => {
    const p = points[i];
    if (!p?.visible) {
      pin.style.visibility = 'hidden';
      return;
    }
    pin.style.visibility = 'visible';
    pin.style.left = Math.round(p.x) + 'px';
    pin.style.top = Math.round(p.y) + 'px';
  });
}
function draw(dt: number, time: number) {
  const s = snap.peek(),
    r = graphics.peek(),
    screen = page.peek(),
    opt = settings.peek();
  const motion = controlsFrame(s, dt);
  if (!r) {
    clearLabels();
    return;
  }
  if (opt.multisample !== r.multisample) {
    clearLabels();
    void restore('Changing sample count', true);
    return;
  }
  const opts = {
    preview: previewBounds.peek(),
    scale: !opt.lowEffects && opt.scale === 1 ? undefined : opt.scale,
    reducedMotion: opt.reducedMotion,
    lowEffects: opt.lowEffects,
    steady: opt.steady,
  };
  if (!profile.peek() || screen === 'login') {
    clearLabels();
    return r.frame({ mode: 'title', ...opts });
  }
  const mission =
    s &&
    (screen === 'play' ||
      screen === 'pause' ||
      (screen === 'fortress' && !document.querySelector('.exhibitDecor')) ||
      (!view.peek() && screen !== 'results'));
  if (s && mission) {
    const info = party.peek()?.home;
    const frame = renderState(s, dt, camera.yaw, camera.pitch, motion, time);
    const drops = ratedDrops(s);
    const missionView: View = {
      mode: 'mission',
      snapshot: frame,
      me: me().id,
      ...consumeView(frame),
      ...opts,
      scale: opt.scale,
      drops,
      home: info?.home,
      residents: info?.display.map(resident),
      encounter: streetScene(s),
      pets: info?.pets,
      distance: opt.distance,
      fov: opt.fov,
      smoothing: opt.smoothing,
      shoulder: opt.shoulder,
      fixed: opt.fixed,
    };
    const submitted = r.frame(missionView);
    drawLabels(frame, drops);
    return submitted;
  } else {
    clearLabels();
    const v = view.peek();
    if (!v) return;
    const submitted = r.frame({
      ...v,
      ...opts,
      yaw: (v.yaw || 0) + orbit.yaw,
      pitch: (v.pitch || 0) + orbit.pitch,
    });
    if (screen === 'world' || screen === 'camp') setPins(r, screen);
    return submitted;
  }
}
function frame(time: number) {
  requestAnimationFrame(frame);
  const dt = Math.max(0.1, Math.min(time - lastTime, 100));
  lastTime = time;
  if (document.hidden) return;
  try {
    if (draw(dt, time)) frames++;
    failed = false;
  } catch (e) {
    if (!failed) {
      console.error(e);
      fail(e);
    }
    failed = true;
  }
  if (time - started >= 1000) {
    liveFPS.value = Math.round((frames * 1000) / (time - started));
    if (settings.peek().showStats) stats.value = graphics.peek()?.stats();
    started = time;
    frames = 0;
  }
}
let socialAt = 0,
  polling = false;
async function pollSocial() {
  if (!profile.peek() || polling || working.peek() || document.hidden) return;
  const now = performance.now();
  if (now - socialAt < (['party', 'market'].includes(page.peek()) ? 3200 : 12000) && social.peek()) return;
  socialAt = now;
  polling = true;
  try {
    await updateSocial();
  } catch (e) {
    if (!social.peek()) fail(e);
  } finally {
    polling = false;
  }
}
setupAudio();
setupControls();
window.addEventListener('rd-wave', () => setBuild(false));
render(<App />, document.getElementById('app')!);
void boot();
requestAnimationFrame(frame);
setInterval(() => void pollSocial(), 1800);
