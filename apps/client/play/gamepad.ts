import { construction } from './frontier';
import { reviewOrder, scouting, switchOption } from './fieldActions';
import { fieldShortcut } from './fieldPad';
import { recovering } from '../recovery';
import { clamp } from '../../../packages/sim/move';
import {
  busy,
  chatOpen,
  dialog,
  go,
  localPlayer,
  mapView,
  page,
  party,
  pocket,
  snap,
  status,
  wheelOpen,
} from '../store';
import { settings, padActive, placementButtons, listening, type Binding } from '../settings';
import { gateHeld, navigatePad, readPad, resetNavigation } from './pad';
import { pickerOpen } from './picker';
import { visit } from './visits';
import {
  building,
  upgradeId,
  draftOpen,
  drawing,
  decor,
  training,
  wheelChoice,
  cursor,
  holds,
  device,
  padHeld,
  reset,
  release,
  look,
  startStroke,
  extendStroke,
  finishStroke,
  clearStroke,
} from './inputState';
import { routeView } from './routeView';
import { opening, skipOpening } from './opening';
import { toggleMap, slot, rotate } from './building';
import { pickWheel, cancel, down, press } from './dispatch';
let padLayer = '';
function controllerLayer() {
  if (recovering.peek()) return 'modal';
  if (busy.peek() || status.peek()) return 'busy';
  if (listening.peek() != null) return 'listening';
  if (dialog.peek()) return 'modal';
  if (party.peek()?.proposal) return 'vote';
  if (page.peek() !== 'play') return page.peek();
  if (opening.peek()) return 'opening';
  if (visit.peek()) return 'visit';
  if (pocket.peek()?.talkingTo != null) return 'conversation';
  if (chatOpen.peek()) return 'chat';
  if (upgradeId.peek() != null) return 'upgrade';
  if (draftOpen.peek()) return 'draft';
  if (routeView.peek()) return 'route';
  if (wheelOpen.peek()) return 'wheel';
  if (training.peek()) return 'training';
  if (mapView.peek()) return snap.peek()?.frontier ? 'atlas' : 'map';
  return playLayer();
}
function playLayer() {
  const s = snap.peek();
  const p = localPlayer(s);
  if (p?.state === 'extracted') return 'extracted';
  if (building.peek() || decor.peek() || construction.peek()) return 'placement';
  // Gate held buttons at both ends of a break. A trigger held in combat
  // cannot arm the next wave or start firing when the break ends.
  const active = pocket.peek()?.frontier?.active;
  if (active && !reviewOrder.peek()) {
    const b = s?.frontier?.assaults.find((q) => q.id === active);
    if (b && !b.combat && b.owner === p?.id) return 'interval';
  }
  return 'play';
}
function enterLayer(fresh: boolean, layer: typeof padLayer) {
  if (fresh) release();
  else reset();
  resetNavigation();
  clearStroke();
  padLayer = layer;
}
export function gamepadFrame(dt: number) {
  const prior = padActive.peek();
  const pad = readPad();
  if (!pad) {
    if (prior) {
      reset();
      clearStroke();
    }
    return;
  }
  const layer = controllerLayer();
  const pauseShortcut = pad.held[8] && pad.held[9] && (pad.pressed.includes(8) || pad.pressed.includes(9));
  gateHeld(pad, pad.fresh || layer !== padLayer);
  if (pad.fresh || layer !== padLayer) enterLayer(pad.fresh, layer);
  if (layer === 'busy') return;
  const { pressed, released } = pad;
  for (const i of released) {
    const original = padHeld.get(i);
    if (original) holds.delete(original);
    padHeld.delete(i);
  }
  if (pauseShortcut && ['play', 'interval', 'wheel', 'map', 'placement'].includes(layer)) {
    wheelOpen.value = false;
    go('pause');
    return;
  }
  if (layer === 'opening') {
    if (pressed.length) skipOpening();
    return;
  }
  if (layer === 'listening' || layer === 'visit') {
    if (pressed.includes(1)) cancel();
    return;
  }

  if (pickerOpen()) return navigatePad(pad, cancel, dt);
  if (layer === 'wheel') return wheelFrame(pad);
  if (layer === 'map') return mapControls(pad, dt);
  if (layer !== 'play' && layer !== 'placement' && layer !== 'interval') {
    navigatePad(pad, cancel, dt);
    return;
  }
  playControls(pad, layer, dt);
}
type Pad = NonNullable<ReturnType<typeof readPad>>;
function wheelFrame({ axes, held, pressed }: Pad) {
  if (pressed.includes(1) || pressed.includes(9)) {
    cancel();
    return;
  }
  if (pressed.includes(3)) {
    wheelOpen.value = false;
    go('pause');
    return;
  }
  if (pressed.includes(8)) {
    pickWheel(2);
    return;
  }
  const x = Number(held[15]) - Number(held[14]) || axes[0] || axes[2];
  const y = Number(held[13]) - Number(held[12]) || axes[1] || axes[3];
  if (Math.hypot(x, y) > 0.45)
    wheelChoice.value = Math.round((Math.atan2(y, x) + Math.PI * 2.5) / (Math.PI / 4)) % 8;
  if (pressed.includes(4)) wheelChoice.value = (wheelChoice.peek() + 7) % 8;
  if (pressed.includes(5)) wheelChoice.value = (wheelChoice.peek() + 1) % 8;
  if (pressed.includes(0) || pressed.includes(7)) pickWheel(wheelChoice.peek());
}
function mapControls(pad: Pad, dt: number) {
  const { axes, held, pressed, released } = pad;
  if (pressed.includes(8)) {
    toggleMap();
    return;
  }
  if (pressed.includes(2)) {
    down('build');
    return;
  }
  if (pressed.includes(9)) {
    down('wheel');
    return;
  }
  const placeMode = building.peek() || !!decor.peek();
  cursor.x = clamp(cursor.x + axes[2] * dt * 0.95, 0, innerWidth);
  cursor.y = clamp(cursor.y + axes[3] * dt * 0.95, 0, innerHeight);
  if (pressed.includes(1)) {
    cancel();
    return;
  }
  if (building.peek() && !drawing.peek()) {
    const chosen = placementButtons.findIndex((i) => pressed.includes(i));
    if (chosen >= 0) slot(chosen);
    if (placementButtons.some((i) => held[i])) return;
  }
  if (pressed.includes(7)) {
    if (drawing.peek()) startStroke();
    else down('fire');
  }
  if (drawing.peek() && held[7]) extendStroke();
  if (released.includes(7)) finishStroke();
  if (placeMode && pressed.includes(6)) rotate(1);
  navigatePad(pad, cancel, dt, true);
}
function fieldControls(i: number, held: readonly boolean[], interval: boolean) {
  if (reviewOrder.peek() || scouting.peek()) {
    if (i === 1) {
      cancel();
      return true;
    }
    if (i === 0) {
      down('ready');
      return true;
    }
    if (i === 2) {
      down('target');
      return true;
    }
    if (i === 4 || i === 5) {
      down(i === 4 ? 'skill1' : 'skill2');
      return true;
    }
    return false;
  }
  const active = pocket.peek()?.frontier?.active;
  if (active && (i === 4 || i === 5) && localPlayer()?.state === 'dead') {
    down(i === 4 ? 'skill1' : 'skill2');
    return true;
  }
  const shortcut = fieldShortcut(i, held, interval, settings.peek().pad.indexOf('ready'));
  if (shortcut === 'modifier') return true;
  if (shortcut === 'advance') {
    down('rotate');
    return true;
  }
  return shortcut === 'next' && switchOption(1);
}
/** Nobody readies up in the middle of a fight, so the Ready button performs the mastery move there. */
function battleKey(key: Binding | undefined) {
  const s = snap.peek();
  if (
    s?.frontier &&
    (construction.peek() || scouting.peek() || reviewOrder.peek() || localPlayer(s)?.riding != null)
  )
    return key;
  const fighting = (s?.phase === 'combat' && !s.bossIntro) || s?.phase === 'fortress';
  const spare = key === 'ready' && !settings.peek().pad.includes('technique');
  return spare && fighting && !building.peek() && !decor.peek() ? 'technique' : key;
}
function playControls({ axes, pressed, held }: Pad, layer: string, dt: number) {
  const keys = settings.peek().pad;
  device.xAxis = axes[0];
  device.zAxis = -axes[1];
  if (axes[2] || axes[3]) look(axes[2] * dt * 0.0026, axes[3] * dt * 0.0026);
  for (const i of pressed) {
    if (layer !== 'placement' && snap.peek()?.frontier && fieldControls(i, held, layer === 'interval'))
      continue;
    if (layer === 'placement') {
      if (i === 1) {
        cancel();
        return;
      }
      if (i === 6) {
        rotate(1);
        continue;
      }
      if (i === 7) {
        down('fire');
        continue;
      }
      if (construction.peek()) {
        const key = (
          {
            0: 'ready',
            2: 'snap',
            3: 'three',
            4: 'skill1',
            5: 'skill2',
            12: 'two',
            13: 'one',
            14: 'reload',
            15: 'target',
          } as Record<number, import('../settings').Binding>
        )[i];
        if (key) {
          down(key);
          continue;
        }
      } else if (placementButtons.includes(i)) {
        slot(placementButtons.indexOf(i));
        continue;
      }
    }
    const key = battleKey(keys[i]);
    if (key) {
      padHeld.set(i, key);
      press(key);
      if (controllerLayer() !== layer) return;
    }
  }
}
