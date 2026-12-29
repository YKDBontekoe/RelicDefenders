import { telemetry } from './telemetry';
import { streetScene } from './play/street';
import { signal } from '@preact/signals';
import { fail, graphics, liveFPS, me, orbit, page, party, profile, snap, view } from './store';
import { camera, controlsFrame, consumeView } from './play/controls';
import { clearLabels, drawLabels, ratedDrops } from './play/labels';
import { renderState } from './play/prediction';
import { menuRealms } from './play/realms';
import { settings } from './settings';
import { type DisplayHero, type Renderer, type View } from './render/core/api';
import { type HeroBuild } from '../../packages/sim/types';
import { previewBounds } from './ui/preview';
import { restore } from './graphics';
export const stats = signal<ReturnType<Renderer['stats']>>();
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
    return r.frame({ mode: 'title', realm: menuRealms.frame(time, opt.reducedMotion), ...opts });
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
      ...(v.mode === 'camp' ? { realm: menuRealms.frame(time, opt.reducedMotion) } : {}),
      yaw: (v.yaw || 0) + orbit.yaw,
      pitch: (v.pitch || 0) + orbit.pitch,
    });
    if (screen === 'world' || screen === 'camp') setPins(r, screen);
    return submitted;
  }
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
    if (settings.peek().showStats) stats.value = graphics.peek()?.stats();
    started = time;
    frames = 0;
  }
}
