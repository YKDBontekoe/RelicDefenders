import { signal } from '@preact/signals';
import { npcs } from '../../../packages/content';
import type { Snapshot } from '../../../packages/sim/types';
import { distance2 } from '../../../packages/sim/move';
import {
  connected,
  escapeToPlay,
  go,
  localPlayer,
  mapView,
  page,
  pocket,
  previousRoom,
  snap,
  toast,
} from '../store';
import { headquarters, send } from '../net';
import { scene } from './prediction';

// A shortcut brings the player to the person. The actual service only becomes
// available once the server has acknowledged a nearby conversation.
interface Visit {
  index: number;
  expires: number;
  sent?: string;
}
export const visit = signal<Visit | undefined>(undefined);
export const directoryRoom = signal(0);
export function openDirectory(index = 0) {
  directoryRoom.value = index;
  go('fortress');
}
export function approachResident(index: number) {
  const s = snap.peek();
  if (!npcs[index] || visit.peek()) return;
  if (s && s.phase !== 'fortress') {
    toast('Visit ' + npcs[index].name + ' in headquarters after this mission.');
    return;
  }
  if (!s && previousRoom.peek()) {
    toast('Rejoin your existing party first.');
    return;
  }
  visit.value = { index, expires: performance.now() + 9000 };
  if (s) escapeToPlay();
  else
    void headquarters().then(() => {
      if (!connected.peek()) visit.value = undefined;
    });
}
export function visitService(screen: 'forge' | 'market') {
  const n = screen === 'forge' ? 1 : 9;
  if (pocket.peek()?.talkingTo === n) {
    go(screen);
    return;
  }
  approachResident(n);
}
export function dismiss() {
  if (pocket.peek()?.talkingTo != null) send({ type: 'dismiss' });
}

export function approachFrame(s: Snapshot | undefined, camera: { yaw: number; pitch: number }) {
  const trip = visit.peek();
  if (!trip) return;
  if (
    performance.now() > trip.expires ||
    (s && s.phase !== 'fortress') ||
    (trip.sent && trip.sent !== s?.config.runId)
  ) {
    visit.value = undefined;
    toast('Open the headquarters directory to choose a resident.');
    return;
  }
  if (!s || !connected.peek() || page.peek() !== 'play') return;
  const target = scene(s).visits[trip.index],
    p = localPlayer(s);
  if (!target || !p) return;
  if (!trip.sent) {
    mapView.value = false;
    dismiss();
    send({ type: 'visit', facility: trip.index });
    trip.sent = s.config.runId;
    camera.yaw = target.yaw;
    camera.pitch = -0.12;
  } else if (distance2(p, target) < 0.25 && pocket.peek()?.talkingTo == null) {
    camera.yaw = target.yaw;
    camera.pitch = -0.12;
    visit.value = undefined;
  }
}
