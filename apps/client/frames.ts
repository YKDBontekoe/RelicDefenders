import { telemetry } from './telemetry';
import { streetScene } from './play/street';
import { signal } from '@preact/signals';
import {
  displayBuild,
  fail,
  gpu,
  graphics,
  liveFPS,
  me,
  orbit,
  page,
  party,
  pocket,
  profile,
  snap,
  view,
} from './store';
import { camera, controlsFrame, consumeView } from './play/controls';
import { clearLabels, drawLabels, ratedDrops } from './play/labels';
import { aimLoot } from './play/lootAim';
import { renderState } from './play/prediction';
import { opening, openingFrame, sweepProgress } from './play/opening';
import { movementSounds } from './play/sound';
import { menuRealms } from './play/realms';
import { settings } from './settings';
import { type Renderer, type View } from './render/core/api';
import { previewBounds, setPins } from './ui/preview';
import { restore } from './graphics';
export const stats = signal<ReturnType<Renderer['stats']>>();
/** The next battlefield is still being built. */
export const preparing = signal(false);
let lastTime = 0,
  frames = 0,
  started = 0,
  failed = false;
// Preview settings against the active mission even when the previous menu was the world map.
function showMission(screen: typeof page.value) {
  return (
    screen === 'play' ||
    screen === 'pause' ||
    screen === 'settings' ||
    (screen === 'fortress' && !document.querySelector('.exhibitDecor')) ||
    (!view.peek() && screen !== 'results')
  );
}
function draw(dt: number, time: number) {
  const s = snap.peek(),
    r = graphics.peek(),
    screen = page.peek(),
    opt = settings.peek();
  const motion = controlsFrame(s, dt);
  if (!r || gpu.peek() === 'checking') {
    preparing.value = false;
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
    effectQuality: opt.effectQuality,
    friendlyEffects: opt.friendlyEffects / 100,
    particleDensity: opt.particleDensity / 100,
    cameraShake: opt.cameraShake / 100,
    screenFlash: opt.screenFlash / 100,
    bloom: opt.bloom / 100,
    steady: opt.steady,
  };
  if (!profile.peek() || screen === 'login') {
    preparing.value = false;
    clearLabels();
    return r.frame({ mode: 'title', realm: menuRealms.frame(time, opt.reducedMotion), ...opts });
  }
  if (s && showMission(screen)) {
    const info = party.peek()?.home;
    const frame = renderState(s, dt, camera.yaw, camera.pitch, motion, time);
    if (screen === 'play') movementSounds(frame, dt);
    const drops = ratedDrops(s);
    const missionView: View = {
      mode: 'mission',
      snapshot: frame,
      me: me().id,
      ...consumeView(frame),
      ...opts,
      scale: opt.scale,
      drops,
      coreDrop: pocket.peek()?.core?.at,
      home: info?.home,
      residents: info?.display.map(displayBuild),
      encounter: streetScene(s),
      pets: info?.pets,
      distance: opt.distance,
      fov: opt.fov,
      smoothing: opt.smoothing,
      shoulder: opt.shoulder,
      fixed: opt.fixed,
      arrival: sweepProgress(),
    };
    const submitted = r.frame(missionView);
    if (submitted && screen === 'play') aimLoot();
    // A skipped frame cannot release the arrival screen. Hold the controls
    // and labels until the first frame of this battlefield has been submitted.
    if (submitted || r.loading) preparing.value = r.loading;
    if (submitted) openingFrame(time);
    if (preparing.peek() || opening.peek()) clearLabels();
    else drawLabels(frame, drops);
    return submitted;
  } else {
    preparing.value = false;
    clearLabels();
    const v = view.peek();
    if (!v) return;
    return drawMenu(r, { ...v, ...opts }, screen, time);
  }
}
function drawMenu(r: Renderer, v: View, screen: typeof page.value, time: number) {
  const report = v.mode === 'world' && v.scout?.report;
  // On compact screens the party pane hides the field without unmounting it.
  if (report && !v.preview) return;
  const submitted = r.frame({
    ...v,
    ...(v.mode === 'camp' ? { realm: menuRealms.frame(time, !!v.reducedMotion) } : {}),
    yaw: (v.yaw || 0) + (report ? 0 : orbit.yaw),
    pitch: (v.pitch || 0) + (report ? 0 : orbit.pitch),
  });
  if (screen === 'world' || screen === 'camp') setPins(r, screen);
  else if (screen === 'results' && report) setPins(r, 'world', v.preview);
  return submitted;
}
export function frame(time: number) {
  requestAnimationFrame(frame);
  const dt = Math.max(0.1, Math.min(time - lastTime, 100));
  lastTime = time;
  if (document.hidden) return;
  try {
    if (draw(dt, time)) {
      frames++;
      telemetry.frame(time);
    }
    failed = false;
  } catch (e) {
    if (!failed) {
      telemetry.error('render', e);
      console.error(e);
      fail(e);
    }
    failed = true;
  }
  if (time - started >= 1000) {
    liveFPS.value = Math.round((frames * 1000) / (time - started));
    const sample = graphics.peek()?.stats();
    if (sample) telemetry.draws(sample.draws);
    if (settings.peek().showStats) stats.value = sample;
    started = time;
    frames = 0;
  }
}
