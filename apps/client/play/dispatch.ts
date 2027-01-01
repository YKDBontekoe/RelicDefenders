import { cancelSite, fieldKey } from './frontier';
import { FacilityId } from '../../../packages/content/facilities';
import { sealSound } from './sound';
import { indoorSiege, masterySteps, techniques } from '../../../packages/content';
import { type Player, type Snapshot } from '../../../packages/sim/types';
import {
  back,
  chatOpen,
  dialog,
  escapeToPlay,
  go,
  graphics,
  localPlayer,
  mapView,
  openCampaign,
  openMap,
  storageFilter,
  page,
  pocket,
  snap,
  toast,
  wheelOpen,
  type Screen,
  profile,
} from '../store';
import { settings, adjust, padActive, listening, type Binding } from '../settings';
import { touchAim } from './touchControls';
import { holdAction } from './touch';
import { send, openWorld } from '../net';
import { selectTarget } from './targeting';
import { dismiss, visit } from './visits';
import { greetPasserby } from './street';
import { castKeys, slotKeys, heroKeys, commandFor, cancelTarget } from './inputPriority';
import { ModeId } from '../../../packages/content/ids';
import {
  building,
  snapGrid,
  moveTower,
  upgradeId,
  draftOpen,
  draftPick,
  drawing,
  decor,
  interactPrompt,
  training,
  practicingUntil,
  wheelChoice,
  locked,
  camera,
  quick,
  holds,
  pressed,
  device,
  allow,
  release,
  pointAtCursor,
  clearStroke,
} from './inputState';
import { choosingStop, closeRoute, openRoute, routeKey } from './journey';
import { routeView } from './routeView';
import { cycleLoot } from './lootMap';
import { setBuild, toggleMap, slot, operation, place, rotate, branch } from './building';
export function pickWheel(i: number) {
  wheelOpen.value = false;
  if (snap.peek()?.frontier && i === 0) return down('target');
  if (snap.peek()?.phase === 'postmatch' && i === 1) return go('inventory');
  if (i === 3) {
    const p = localPlayer();
    if (p) send({ type: 'switch', slot: (p.active + 1) % p.deck.length });
  } else if (i === 7) go('settings');
  else down((['ready', 'build', 'map', 'hero1', 'ultimate', 'pet', 'party'] as Binding[])[i]);
}
// Readying up shows an open offer once per wave. "Decide later" lets the next press start the wave.
let deferred = '';
let routeDeferred = '';
const draftKey = (s: Snapshot) => s.config.runId + ':' + s.wave;
export function resetDraft() {
  draftOpen.value = false;
  deferred = '';
  closeRoute();
  routeDeferred = '';
}
export function openDraft() {
  if (snap.peek()?.phase !== 'prep' || !pocket.peek()?.boonOffer?.length) return;
  release();
  draftPick.value = undefined;
  sealSound('seal');
  draftOpen.value = true;
}
export function pickBoon(i: number) {
  const boon = pocket.peek()?.boonOffer?.[i];
  if (boon === undefined || draftPick.peek() !== undefined) return;
  send({ type: 'boon', boon });
  sealSound('reveal', 2);
  if (settings.peek().reducedMotion) draftOpen.value = false;
  else draftPick.value = boon;
}
export function ready() {
  const s = snap.peek(),
    p = localPlayer(s);
  if (s?.bossIntro) {
    send({ type: 'skip' });
    return;
  }
  if ((s?.phase !== 'prep' && s?.phase !== 'postmatch') || !p || p.state === 'extracted') return;
  if (s.phase === 'prep' && !p.ready && pocket.peek()?.boonOffer?.length && deferred !== draftKey(s)) {
    openDraft();
    return;
  }
  if (choosingStop(s) && !p.ready && s.journey!.votes[p.id] === undefined && routeDeferred !== draftKey(s)) {
    openRoute();
    return;
  }
  send({ type: 'ready', phase: s.phase, wave: s.wave, choice: !p.ready });
}
export function cast(n: number) {
  const s = snap.peek();
  if (s?.phase === 'postmatch') return;
  if ((s?.activity ?? s?.config.mode) === ModeId.Survival) {
    toast('Survival is weapons only.');
    return;
  }
  if (!building.peek() && !decor.peek()) send({ type: 'cast', slot: n });
}

const closeLayer: Record<ReturnType<typeof cancelTarget>, () => void> = {
  navigation: back,
  chat: () => {
    chatOpen.value = false;
  },
  visit: () => {
    visit.value = undefined;
  },
  conversation: dismiss,
  branch: () => {
    upgradeId.value = undefined;
  },
  draft: () => {
    draftOpen.value = false;
    const s = snap.peek();
    if (s) deferred = draftKey(s);
  },
  route: () => {
    closeRoute();
    const s = snap.peek();
    if (s) routeDeferred = draftKey(s);
  },
  wheel: () => {
    wheelOpen.value = false;
  },
  training: () => {
    training.value = false;
  },
  move: () => {
    moveTower.value = undefined;
  },
  decor: () => {
    decor.value = undefined;
  },
  drawing: () => {
    drawing.value = false;
    clearStroke();
  },
  building: () => setBuild(false),
  map: toggleMap,
};
export function cancel() {
  if (snap.peek()?.frontier && allow() && cancelSite()) return;
  const target = cancelTarget({
    navigation: !!dialog.peek() || listening.peek() != null || page.peek() !== 'play',
    chat: chatOpen.peek(),
    visit: !!visit.peek(),
    conversation: pocket.peek()?.talkingTo != null,
    branch: upgradeId.peek() != null,
    draft: draftOpen.peek(),
    route: !!routeView.peek(),
    wheel: wheelOpen.peek(),
    training: training.peek(),
    move: moveTower.peek() !== undefined,
    decor: !!decor.peek(),
    drawing: drawing.peek(),
    building: building.peek(),
    map: mapView.peek(),
  });
  closeLayer[target]();
}
export function facility(n: number) {
  if (pocket.peek()?.talkingTo !== n) return;
  if (n === FacilityId.Outskirts) {
    openWorld();
    return;
  }
  if (n === FacilityId.TrainingGrounds || n === FacilityId.DefenseWorkshop) {
    dismiss();
    escapeToPlay();
    training.value = true;
    release();
    if (n === FacilityId.DefenseWorkshop) setBuild(true);
    return;
  }
  const route: Screen[] = [
    'party',
    'forge',
    'skills',
    'runes',
    'play',
    'pets',
    'challenges',
    'inventory',
    'world',
    'market',
    'inventory',
    'play',
    'cursed',
  ];
  if (n === FacilityId.Vault || n === FacilityId.Armory) storageFilter.value = n === FacilityId.Vault ? 3 : 2;
  if (route[n] === 'world') openCampaign();
  else if (route[n]) go(route[n]);
}
export function ping() {
  const hit = pointAtCursor();
  if (hit) send({ type: 'ping', x: hit.x, z: hit.z });
}
let lastW = 0;

type Command = NonNullable<ReturnType<typeof commandFor>>;
const commands: Record<Command, (key: Binding, s: Snapshot) => void> = {
  use(_key, s) {
    const prompt = interactPrompt.peek();
    if (prompt?.promptKind === 'siege') openMap(0, indoorSiege);
    else if (!prompt) greetPasserby(s);
  },
  cycleLoot: () => {
    if (!building.peek() && !mapView.peek()) cycleLoot(pocket.peek());
  },
  quick: (key) => go(quick[key]),
  map: toggleMap,
  wheel() {
    release();
    wheelChoice.value = padActive.peek() ? 7 : 0;
    wheelOpen.value = true;
  },
  chat() {
    release();
    chatOpen.value = true;
  },
  build(_key, s) {
    if (mapView.peek() && s.phase === 'combat') toast('Build on site during a wave.');
    else setBuild(!building.peek());
  },
  ready,
  ping,
  cancel,
  place,
  shoulder: () => adjust({ shoulder: settings.peek().shoulder === 1 ? -1 : 1 }),
  aim() {
    if (settings.peek().toggleAim) device.aimLatch = !device.aimLatch;
  },
  sprint() {
    if (settings.peek().toggleSprint) device.sprintLatch = !device.sprintLatch;
  },
  lock(_key, s) {
    const p = localPlayer(s);
    if (p) locked.value = locked.peek() === undefined ? closestEnemy(s, p) : undefined;
  },
  forward() {
    const now = performance.now();
    if (now - lastW < 210) pressed.add('dodge');
    lastW = now;
  },
  hero: (key) => send({ type: 'switch', slot: heroKeys.indexOf(key) }),
  slot: (key) => slot(slotKeys.indexOf(key)),
  cast: (key) => cast(castKeys.indexOf(key)),
  snap() {
    snapGrid.value = !snapGrid.peek();
  },
  rotate: () => rotate(1),
  technique(_key, s) {
    const h = localPlayer(s)?.deck[localPlayer(s)!.active];
    if (!h || h.techniques?.[h.weapon]) return;
    // A refused press must not wait for the next frame, where another weapon may be in hand.
    pressed.delete('technique');
    const weapon = h.weapons[h.weapon];
    const ready = Math.floor(((profile.peek()?.practice?.[weapon] ?? 0) / masterySteps[0].practice) * 100);
    toast(`Clear waves with this weapon to learn ${techniques[weapon].name}. You are ${ready}% there.`);
  },
  operation,
};
export function down(key: Binding) {
  const s = snap.peek();
  if (!s || !allow()) return;
  if (s.frontier && fieldKey(key, s)) return;
  const b = building.peek(),
    map = mapView.peek();
  if (
    s.phase === 'fortress' &&
    !b &&
    !map &&
    !decor.peek() &&
    (castKeys.includes(key) ||
      slotKeys.includes(key) ||
      heroKeys.includes(key) ||
      ['fire', 'alt', 'technique', 'aim', 'reload'].includes(key))
  )
    practicingUntil.value = s.tick + 114;

  const command = commandFor(key, b, !!decor.peek(), map, s.phase === 'fortress');
  if (command) commands[command](key, s);
}
export function interactOnce() {
  if (!allow()) return;
  pressed.add('use');
  down('use');
}
export function touchAction(key: Binding) {
  if (!allow()) return;
  if (key === 'aim') {
    touchAim.value = !touchAim.peek();
    return;
  }
  const locking = key === 'lock' && locked.peek() === undefined;
  if (holdAction(key) && !building.peek() && !decor.peek() && !mapView.peek()) pressed.add(key);
  down(key);
  if (locking && locked.peek() === undefined) toast('No enemy in sight.');
}
export function press(k: Binding) {
  if (holds.has(k)) return;
  holds.add(k);
  pressed.add(k);
  down(k);
}
function closestEnemy(s: Snapshot, p: Player) {
  const renderer = graphics.peek();
  return renderer && selectTarget(s.enemies, p, camera, renderer.lineOfSight)?.id;
}
export function transitionMenu(key: Binding) {
  if (upgradeId.peek() != null) {
    if (slotKeys.includes(key)) branch(slotKeys.indexOf(key));
    return true;
  }
  if (draftOpen.peek()) {
    if (slotKeys.includes(key)) pickBoon(slotKeys.indexOf(key));
    return true;
  }
  if (routeView.peek()) {
    if (slotKeys.includes(key)) routeKey(slotKeys.indexOf(key));
    return true;
  }
  if (wheelOpen.peek()) {
    if (key === 'wheel') wheelOpen.value = false;
    else if (key === 'ready' || key === 'fire') pickWheel(wheelChoice.peek());
    return true;
  }
  return false;
}
