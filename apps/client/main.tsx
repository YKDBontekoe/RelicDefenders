import { startTelemetry } from './telemetry';
import './style.css';
import { updateMessage } from './maintenance';
import { render, type ComponentType } from 'preact';
import { Fortress } from './ui/fortress';
import { PartyScreen, Inspect } from './ui/party';
import { Codex, Challenges } from './ui/journal';
import { Rankings } from './ui/rankings';
import { Account } from './ui/account';
import { Settings, Help } from './ui/settings';
import { Login } from './ui/login';
import { Camp, CreateHero, Roster } from './ui/camp';
import { World } from './ui/world';
import { Results, History } from './ui/results';
import { Forge, Inventory, Pets, Runes, Skills } from './ui/builds';
import { Merchant } from './ui/merchant';
import { Market } from './ui/community';
import { Hud, Pause, Proposal } from './ui/hud';
import { Overlay } from './ui/common';
import { connected, gpu, liveFPS, page, party, pingMs, profile, snap, status, type Screen } from './store';
import { setBuild, setupControls, resetRun } from './play/controls';
import { corrections } from './play/prediction';
import { setupSoloPause } from './play/soloPause';
import { settings } from './settings';
import { setupAudio, caption } from './play/sound';
import { ScreenBoundary } from './recovery';
import { toast, go } from './store';
import { leave, onMissionChange } from './net';
import { stats, frame, preparing } from './frames';
import { boot, enter } from './boot';
import { pollSocial } from './polling';
import './ui/mobile-menus.css';
import './ui/touch.css';
const pages: Record<Exclude<Screen, 'login'>, ComponentType> = {
  fortress: Fortress,
  party: PartyScreen,
  inspect: Inspect,
  challenges: Challenges,
  rankings: Rankings,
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
  cursed: Merchant,
  history: History,
  results: Results,
};
function returnToCamp() {
  if (snap.peek() || connected.peek()) void leave();
  else go('camp', true);
}
function App() {
  const screen = page.value;
  return (
    <ScreenBoundary
      key={screen}
      inMatch={connected.value}
      onReturn={profile.value?.heroes.length ? returnToCamp : undefined}
    >
      <Screen />
    </ScreenBoundary>
  );
}
function Screen() {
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
      {(status.value || preparing.value) && (
        <div class="scrim busy">
          <h3>{status.value || 'Preparing the battlefield…'}</h3>
        </div>
      )}
      {settings.value.showStats && <Stats />}
      {(screen === 'play' || screen === 'results') && <ClosedCaptions />}
    </>
  );
}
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
    combat: r.combat,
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
function unexpectedError() {
  toast('A local error interrupted the last action. Try again.', true);
}
window.addEventListener('error', unexpectedError);
window.addEventListener('unhandledrejection', unexpectedError);
startTelemetry(() => settings.peek());
setupAudio();
setupControls();
setupSoloPause();
onMissionChange({ run: resetRun, wave: () => setBuild(false) });
render(<App />, document.getElementById('app')!);
void boot();
requestAnimationFrame(frame);
setInterval(() => void pollSocial(), 1800);
