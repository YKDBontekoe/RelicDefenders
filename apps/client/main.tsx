import { startTelemetry } from './telemetry';
import './styles';
import { updateMessage } from './maintenance';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Login } from './ui/login';
import { Crest, Overlay } from './ui/common';
import { connected, gpu, gpuMessage, liveFPS, page, party, pingMs, profile, snap, status } from './store';
import { setBuild, setupControls, resetRun } from './play/controls';
import { corrections } from './play/prediction';
import { setupSoloPause } from './play/soloPause';
import { settings } from './settings';
import { setupAudio, caption } from './play/sound';
import { setupPicker } from './play/picker';
import { setupTips } from './play/tips';
import { setupRumble } from './play/rumble';
import { setupHerald } from './play/herald';
import { setupLevelUps } from './play/levelUps';
import { opening, setupOpening } from './play/opening';
import { setupSignatures } from './play/signatures';
import { ScreenBoundary } from './recovery';
import { toast, go } from './store';
import { setupTransitions } from './transitions';
import { leave, onMissionChange } from './net';
import { stats, frame, preparing } from './frames';
import { boot, enter } from './boot';
import { loadScreens, screens } from './deferred';
import { pollSocial } from './polling';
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
  const menus = screens.value;
  const Component = screen === 'login' ? null : (menus?.pages[screen] ?? LoadingScreen);
  if (gpu.value === 'lost') return <Login enter={enter} />;
  return (
    <>
      {gpu.value === 'checking' && !gpuMessage.value ? (
        <div class="scrim busy" role="status">
          <Crest />
          <h3>Loading…</h3>
        </div>
      ) : Component ? (
        <Component />
      ) : (
        <Login enter={enter} />
      )}
      {menus && party.value?.proposal && <menus.Proposal />}
      <Overlay />
      {updateMessage.value && (
        <div class="maintenance" role="status">
          {updateMessage.value}
        </div>
      )}
      {(status.value || (preparing.value && !opening.value)) && (
        <div class="scrim busy">
          <h3>{status.value || 'Preparing the battlefield…'}</h3>
        </div>
      )}
      {settings.value.showStats && <Stats />}
      {(screen === 'play' || screen === 'results') && <ClosedCaptions />}
    </>
  );
}
/** Shown when a player leaves the title before the menus arrive. The screen boundary offers a retry. */
function LoadingScreen() {
  const [error, setError] = useState<Error>();
  useEffect(() => {
    loadScreens().catch(setError);
  }, []);
  if (error) throw error;
  return (
    <div class="scrim busy" role="status">
      <h3>Loading…</h3>
    </div>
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
setupRumble();
setupHerald();
setupLevelUps();
setupOpening();
setupSignatures();
setupControls();
setupPicker();
setupTips();
setupTransitions();
setupSoloPause();
onMissionChange({
  run: () => {
    resetRun();
    // The first HUD snapshot can arrive while the last camp frame is still on the GPU.
    preparing.value = true;
  },
  wave: () => setBuild(false),
});
render(<App />, document.getElementById('app')!);
void boot();
requestAnimationFrame(frame);
setInterval(() => void pollSocial(), 1800);
