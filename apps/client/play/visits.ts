import { signal } from '@preact/signals';
import { FacilityId, npcs } from '../../../packages/content';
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
  expires?: number;
  sent?: string;
}
export const visit = signal<Visit | undefined>(undefined);
export const directoryRoom = signal(0);
/** List the two Portal Chamber guides together without changing their service IDs. */
export const residentDirectory = npcs.flatMap((_, id) => {
  if (id === FacilityId.PortalChamber) return [id, FacilityId.Outskirts];
  return id === FacilityId.Outskirts ? [] : [id];
});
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
  const trip: Visit = { index };
  visit.value = trip;
  if (s) {
    escapeToPlay();
    startVisit(trip);
  } else
    void headquarters().then(() => {
      // The portal can still be opening when the player cancels or chooses another room.
      if (visit.peek() !== trip || trip.sent) return;
      if (!connected.peek()) visit.value = undefined;
      else startVisit(trip);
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

// Admission has its own lifecycle. Start the timeout only once the socket is ready
// or when a visit from an existing room is waiting for its connection to return.
function startVisit(trip: Visit) {
  const s = snap.peek();
  if (s?.phase === 'fortress' && connected.peek() && page.peek() === 'play') sendVisit(s, trip);
  else trip.expires = performance.now() + 9000;
}
function sendVisit(s: Snapshot, trip: Visit) {
  mapView.value = false;
  dismiss();
  send({ type: 'visit', facility: trip.index });
  trip.sent = s.config.runId;
  trip.expires = performance.now() + 9000;
}

export function approachFrame(s: Snapshot | undefined, camera: { yaw: number; pitch: number }) {
  const trip = visit.peek();
  if (!trip) return;
  const target = s && scene(s).visits[trip.index];
  const p = s && localPlayer(s);
  const arrived = !!(p && target && distance2(p, target) < 0.25 && pocket.peek()?.talkingTo == null);
  const ready = s && target && p && connected.peek() && page.peek() === 'play';
  if (
    (!arrived && trip.expires != null && performance.now() > trip.expires && (trip.sent || !ready)) ||
    (s && s.phase !== 'fortress') ||
    (trip.sent && trip.sent !== s?.config.runId)
  ) {
    visit.value = undefined;
    toast('Open the headquarters directory to choose a resident.');
    return;
  }
  if (!ready) return;
  camera.yaw = target.yaw;
  camera.pitch = -0.12;
  if (!trip.sent) sendVisit(s, trip);
  else if (arrived) visit.value = undefined;
}
