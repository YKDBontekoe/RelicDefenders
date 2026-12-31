import { observing, viewpoints } from './fieldSpectator';
import { wayfinding, dismissGuide } from './wayfinding';
import { scoutingReport } from './siegeChart';
import { resetPlan, scouting, reviewOrder, rankChoice, conditions } from './fieldActions';
import { construction, fieldPreview, resetField, sitePreview } from './frontier';
import { signal } from '@preact/signals';
import { weapons } from '../../../packages/content';
import { clamp } from '../../../packages/sim/move';
import { type Input, type Snapshot } from '../../../packages/sim/types';
import { graphics, localPlayer, mapView, page, pocket } from '../store';
import { settings, hudBounds } from '../settings';
import { touch } from './touchControls';
import { safeInsets, touchUI } from './touchViewport';
import { touchMapFrame } from './touch';
import { desktopMapFrame } from './labelSpace';
import { input, send } from '../net';
import { selectedLoot } from './lootMap';
import { CollectHold } from './collectHold';
import { advanceInputs, type MotionFrame } from './prediction';
import { aimAngles, lockable, selectTarget } from './targeting';
import { voiceFrame } from './voice';
import { soundInput } from './sound';
import { type Shot } from './trigger';
import { reticleShot } from './feedback';
import { approachFrame } from './visits';
import { resetDraft } from './dispatch';
import {
  building,
  selectTower,
  reason,
  coverage,
  decor,
  training,
  practicingUntil,
  locked,
  camera,
  cursor,
  holds,
  pressed,
  device,
  allow,
  active,
  aiming,
  release,
} from './inputState';
import { decorPoint, setBuild, placementPreview, preview } from './building';
import { gamepadFrame } from './gamepad';
import './pad.css';
let focusEnemy: number | undefined;
let localPulse: Shot | undefined;
let inputFraction = 0;
const collecting = new CollectHold();
export function resetRun() {
  resetField();
  dismissGuide();
  resetPlan();
  release();
  setBuild(false);
  decor.value = undefined;
  resetDraft();
  training.value = false;
  practicingUntil.value = -1;
  locked.value = undefined;
  camera.pitch = -0.12;
  camera.yaw = 0;
  inputFraction = 0;
  localPulse = undefined;
  cursor.x = innerWidth * 0.5;
  cursor.y = innerHeight * 0.5;
}
function weaponsFree() {
  return !building.peek() && !decor.peek() && !construction.peek() && !scouting.peek() && !reviewOrder.peek();
}
/** The buttons that act through the weapon in hand. Placement takes them over. */
function weaponButtons() {
  const shoot = weaponsFree();
  const technique = shoot && active('technique');
  return {
    fire: shoot && active('fire'),
    alt: shoot && active('alt'),
    reload: shoot && active('reload'),
    ...(technique && { technique }),
  };
}
function frameInput(live: boolean): Omit<Input, 'seq'> {
  const { yaw, pitch } = camera;
  if (!live || mapView.peek()) return { x: 0, z: 0, yaw, pitch };
  const weapon = weaponButtons();
  const attacking = weapon.fire || weapon.alt || weapon.technique || aiming();
  const aim = focusEnemy === undefined && attacking ? graphics.peek()?.fireAim() : undefined;
  const options = settings.peek();
  const frame: Omit<Input, 'seq'> = {
    yaw: aim?.yaw ?? yaw,
    pitch: clamp(aim?.pitch ?? pitch, -1.56, 1.56),
    x: clamp(+active('right') - +active('left') + device.xAxis + touch.stick.x, -1, 1),
    z: clamp(+active('forward') - +active('back') + device.zAxis + touch.stick.z, -1, 1),
    ...weapon,
    sprint: touch.stick.sprint || (options.toggleSprint ? device.sprintLatch : active('sprint')),
    aim: aiming(),
    slide: active('slide'),
    jump: active('jump'),
    dodge: active('dodge'),
    interact: !construction.peek() && active('use'),
  };
  if (frame.interact && pocket.peek()?.promptKind === 'loot') frame.pickupId = selectedLoot(pocket.peek());
  const move = pocket.peek()?.mobility.find((k) => active(k));
  if (move) frame.moveSkill = move;
  return frame;
}
function collectPile(live: boolean, dt: number) {
  const reach = pocket.peek();
  const pile = reach?.promptKind === 'loot' ? selectedLoot(reach) : undefined;
  if (collecting.step(live && holds.has('use'), !!pile, dt) && pile)
    send({ type: 'claim', id: pile, nearby: true });
}
/** The room ignores movement after a run and while a solo wave is held. Predicting it would drift. */
const standing = (s: Snapshot) => !!s.paused || s.phase === 'victory' || s.phase === 'defeat';
export function controlsFrame(s: Snapshot | undefined, dt: number): MotionFrame | undefined {
  focusEnemy = undefined;
  approachFrame(s, camera);
  gamepadFrame(dt);
  voiceFrame((holds.has('pushVoice') || touch.held('pushVoice')) && document.hasFocus());
  if (!s || standing(s)) {
    inputFraction = 0;
    return;
  }
  const live = allow(),
    p = localPlayer(s);
  if (!p || p.state === 'extracted' || !graphics.peek()) return;
  if (live) {
    if (s.frontier) fieldPreview(s, p);
    else preview(s, p);
    const h = p.deck[p.active],
      gun = weapons[h.weapons[h.weapon]];
    const sight = graphics.peek()!.lineOfSight;
    const target = locked.peek();
    if (p.state === 'alive' && !building.peek() && !mapView.peek() && !decor.peek() && !construction.peek()) {
      const enemy =
        target !== undefined
          ? s.enemies.find((e) => e.id === target && lockable(e, p, sight))
          : settings.peek().autoLock && gun.melee
            ? selectTarget(s.enemies, p, camera, sight, true)
            : undefined;
      if (!enemy) locked.value = undefined;
      else {
        focusEnemy = enemy.id;
        Object.assign(camera, aimAngles(p, enemy));
      }
    }
  }
  collectPile(live, dt);
  const due = advanceInputs(inputFraction, dt);
  inputFraction = due.fraction;
  for (let i = 0; i < due.count; i++) {
    const sent = input(frameInput(live));
    const event = sent && soundInput(s, p, sent);
    if (event?.kind === 'shot') {
      localPulse = event;
      reticleShot(event.weapon, event.alt, event.charge, event.interval);
      if (s.phase === 'fortress') practicingUntil.value = s.tick + 114;
    }
    pressed.clear();
    touch.advance();
  }
  // Sample the unsent part of this display frame without queuing a command
  // or consuming a key press. It drives both the avatar and its camera.
  return { fraction: inputFraction, input: frameInput(live), focusEnemy };
}
export const tacticalGap = signal(0);

function approaches(frame: Snapshot) {
  if (!frame.frontier || construction.peek()) return;
  return scoutingReport(
    frame,
    pocket.peek()?.frontier,
    scouting.peek() ? { rank: rankChoice.peek(), risks: conditions.peek() } : undefined,
  );
}
function constructionView(frame: Snapshot) {
  if (!frame.frontier) return { building: building.peek(), ghost: placementPreview() };
  const preview = reviewOrder.peek()?.preview,
    site = preview ?? sitePreview.peek(),
    placing = !!construction.peek() || !!preview,
    info = pocket.peek()?.frontier;
  return {
    building: placing,
    site,
    caches: info?.caches,
    trail: wayfinding(frame.frontier, localPlayer(frame), info, placing || scouting.peek()),
    threat: approaches(frame),
    ghost: site?.ghost,
  };
}
export function consumeView(frame: Snapshot) {
  const actor = localPlayer(frame);
  const watching =
    actor?.state === 'dead' && frame.frontier
      ? observing(viewpoints(frame, actor, pocket.peek()?.frontier?.active))
      : undefined;
  const pose = watching ? camera : (actor ?? camera);
  const pulse = localPulse;
  localPulse = undefined;
  return {
    talkingTo: page.peek() === 'play' ? (pocket.peek()?.talkingTo ?? undefined) : undefined,
    watching,
    yaw: pose.yaw,
    pitch: pose.pitch,
    overhead: !frame.frontier && mapView.peek(),
    mapFrame: !mapView.peek()
      ? undefined
      : touchUI.peek()
        ? touchMapFrame(innerWidth, innerHeight, safeInsets, building.peek() || !!decor.peek())
        : desktopMapFrame(
            innerWidth,
            innerHeight,
            tacticalGap.peek(),
            settings.peek().hud,
            hudBounds.peek().y,
          ),
    ...constructionView(frame),
    selectedTower: selectTower.peek(),
    showCoverage: mapView.peek() && coverage.peek(),
    aiming: aiming(),
    focusEnemy,
    firing: !!pulse,
    fireSequence: pulse?.seq,
    fireAlt: pulse?.alt,
    fireCharge: pulse?.charge,
    fireInterval: pulse?.interval,
    decorPreview: decorPoint && { ...decorPoint, valid: !reason.peek() },
  };
}

export { heroKeys, castKeys, slotKeys } from './inputPriority';
export { setupControls } from './keyboard';
export {
  ready,
  cancel,
  openDraft,
  pickBoon,
  pickWheel,
  cast,
  facility,
  interactOnce,
  touchAction,
} from './dispatch';
export {
  choosingStop,
  openStops,
  openRoute,
  openRoadside,
  closeRoute,
  voteStop,
  trade,
  routePick,
} from './journey';
export { routeView } from './routeView';
export {
  setBuild,
  toggleMap,
  slot,
  operation,
  repairAll,
  repairQuote,
  placeDecoration,
  branch,
  placementPreview,
} from './building';
export {
  building,
  buildSlot,
  snapGrid,
  selectTower,
  moveTower,
  upgradeId,
  draftOpen,
  draftPick,
  reason,
  coverage,
  heatmap,
  drawing,
  decor,
  interactPrompt,
  training,
  practicingUntil,
  trainingStart,
  wheelChoice,
  locked,
  camera,
  cursor,
  stroke,
  aiming,
  choices,
  capture,
} from './inputState';
