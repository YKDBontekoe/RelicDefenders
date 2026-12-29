import { ServiceError } from './serviceError';
import { ModeId, RegionId } from '../../packages/content/ids';
import { isParty, isChat } from './validate';
import { countdown } from './maintenance';
import { CloseCode, ColyseusSDK, type Room, type SeatReservation } from '@colyseus/sdk';
import { decode } from '@msgpack/msgpack';
import { batch } from '@preact/signals';
import {
  protocol,
  type Admission,
  type Intent,
  type Receipt,
  type RunChoice,
} from '../../packages/contracts';
import { applyDelta, applyPrivateDelta, type PrivatePatch, type Patch } from '../../packages/contracts/patch';
import type { Snapshot, PrivateState, Input } from '../../packages/sim/types';
import {
  apply,
  connected,
  chatOpen,
  destination,
  fail,
  go,
  id,
  invitation,
  mapView,
  messages,
  notices,
  page,
  party,
  pingMs,
  pocket,
  previousRoom,
  privacy,
  profile,
  realm,
  receipts,
  refresh,
  request,
  run,
  snap,
  started,
  status,
  toast,
  wheelOpen,
} from './store';
import { predict, receive, resetPrediction } from './play/prediction';
import { setVoiceRoom, stopVoice, syncVoice } from './play/voice';

declare const __CONTENT__: string;
let room: Room | undefined,
  reconnecting = false,
  generation = 0;
let pingTimer = 0;
type MissionEvents = { run: () => void; wave: () => void };
let events: MissionEvents | undefined;
export function onMissionChange(callbacks: MissionEvents) {
  events = callbacks;
}
function publish(s: Snapshot) {
  const prev = snap.peek();
  if (!prev || prev.config.runId !== s.config.runId) {
    resetPrediction();
    receipts.value = [];
    started.value = profile.peek();
    mapView.value = chatOpen.value = wheelOpen.value = false;
    status.value = '';
    go('play', true);
    events?.run();
  }
  if (prev && prev.wave !== s.wave) mapView.value = false;
  if (prev?.phase === 'prep' && s.phase === 'combat') {
    mapView.value = false;
    events?.wave();
  }
  receive(s);
  snap.value = s;
  if (s.phase === 'victory' || s.phase === 'defeat') {
    if (page.peek() !== 'results' && prev?.phase !== s.phase) {
      // A missed cast is irrelevant on the reward screen. Keep durable
      // feedback such as banked items and connection warnings visible.
      notices.value = notices.peek().filter((n) => !n.action);
      go('results', true);
    }
  }
}
async function connect(admission: Partial<Admission>, key: number) {
  const ticket = await request<SeatReservation>('admit', {
    ...admission,
    realm: realm.peek(),
    content: __CONTENT__,
    version: protocol,
  });
  const sdk = new ColyseusSDK(location.origin);
  const client = await sdk.consumeSeatReservation(ticket);
  if (key !== generation) {
    void client.leave();
    return;
  }
  room = client;
  client.reconnection.enabled = false;
  client.onError((_, reason) => toast(reason || 'Room connection interrupted.', true));
  client.onLeave((code) => {
    if (key !== generation || room !== client) return;
    room = undefined;
    connected.value = false;
    stopVoice();
    clearInterval(pingTimer);
    if (code === CloseCode.SERVER_SHUTDOWN && party.peek()?.maintenance) void leave();
    else void restore(client.roomId, key);
  });
  resetPrediction();
  client.onMessage('party', (data: unknown) => {
    if (!isParty(data)) return;
    if (room !== client || key !== generation) return;
    party.value = data;
    countdown(data.maintenance?.seconds);
    syncVoice(data.voice);
    if (!destination.peek() || page.peek() !== 'world') destination.value = data.choice;
  });
  client.onMessage('profile', apply);
  // Frames are ordered, but a client without a valid baseline must wait for a
  // keyframe. Never apply subsequent index patches against the wrong array.
  let publicGap = false,
    privateGap = false,
    lastRequest = -Infinity;
  function recover() {
    const now = performance.now();
    if (now - lastRequest < 300) return;
    lastRequest = now;
    client.send('resync');
  }
  function frame(kind: 's' | 'd' | 'p' | 'q', data: Uint8Array) {
    if (key !== generation || room !== client) return;
    if ((kind === 'd' && publicGap) || (kind === 'q' && privateGap)) {
      recover();
      return;
    }
    let decoded: Snapshot | PrivateState | undefined | null;
    try {
      const value = decode(data);
      if (kind === 'd') {
        const prev = snap.peek();
        decoded = prev && applyDelta(prev, value as Patch);
      } else if (kind === 'q') {
        const prev = pocket.peek();
        decoded = prev && applyPrivateDelta(prev, value as PrivatePatch);
      } else decoded = value as Snapshot | PrivateState;
    } catch {
      // A missing subtree or undecodable payload also invalidates the baseline.
      decoded = undefined;
    }
    const isPublic = kind === 's' || kind === 'd';
    if (isPublic) publicGap = !decoded;
    else privateGap = !decoded;
    if (!decoded) {
      recover();
      return;
    }
    if (isPublic) publish(decoded as Snapshot);
    else pocket.value = decoded as PrivateState;
  }
  for (const kind of ['s', 'd', 'p', 'q'] as const)
    client.onMessage(kind, (data: Uint8Array) => frame(kind, data));
  client.onMessage('receipt', (r: Receipt) => {
    if (!receipts.peek().some((entry) => entry.key === r.key)) receipts.value = [...receipts.peek(), r];
    if (r.result === 'checkpoint' || r.result === 'extract')
      toast('Rewards banked · ' + r.count + ' items · ' + r.gold + ' gold');
  });
  client.onMessage('reject', (msg: string) =>
    toast(msg, true, page.peek() === 'play' && snap.peek()?.phase === 'combat'),
  );
  client.onMessage('chat', (entry: unknown) => {
    if (isChat(entry)) messages.value = [...messages.peek().slice(-60), entry];
  });
  setVoiceRoom(client);
  clearInterval(pingTimer);
  pingTimer = window.setInterval(() => client.ping((ms) => (pingMs.value = Math.round(ms))), 2800);
  client.send('resync');
  connected.value = true;
  status.value = '';
  if (invitation().room) history.replaceState(null, '', '/');
}
async function restore(roomId: string, key: number) {
  if (reconnecting) return;
  reconnecting = true;
  status.value = 'Rejoining the party…';
  document.exitPointerLock?.();
  try {
    for (let i = 0; i < 24 && generation === key; i++) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(3000, 350 + i * 350)));
      if (generation !== key) return;
      try {
        await connect({ room: roomId }, key);
        toast('Party connection restored');
        return;
      } catch (e) {
        if (i > 2 && e instanceof ServiceError && e.admissionEnded) break;
      }
    }
    if (generation === key) {
      await leave();
      toast('Connection lost. Banked rewards stay in your vault.', true);
    }
  } finally {
    reconnecting = false;
  }
}
export async function join(roomId?: string, token?: string, choice = destination.peek()) {
  if (room) {
    if (roomId && roomId !== room.roomId) {
      toast('Leave this party before joining another.', true);
      return;
    }
    propose(choice);
    go(['victory', 'defeat'].includes(snap.peek()?.phase || '') ? 'results' : 'play', true);
    return;
  }
  const key = ++generation;
  await run('Opening the portal', async () => {
    try {
      await connect(roomId ? { room: roomId, invite: token } : { choice, visibility: privacy.peek() }, key);
    } catch (e) {
      void refresh().catch(fail);
      throw e;
    }
  });
}
export function headquarters() {
  const choice: RunChoice = {
    mode: ModeId.Headquarters,
    map: RegionId.Headquarters,
    difficulty: 0,
    modifiers: [],
    scaling: 'open',
  };
  return join(undefined, undefined, choice);
}
export function propose(choice: RunChoice) {
  const group = party.peek();
  if (group && group.leader !== profile.peek()?.id) {
    choice = { ...choice, scaling: group.choice.scaling ?? 'open' };
  }
  room?.send('propose', choice);
}
export function vote(v: boolean) {
  room?.send('vote', v);
}
export function chat(text: string) {
  if (text.trim()) room?.send('chat', text.trim());
}
export function send(cmd: Intent) {
  if (connected.peek()) room?.send('a', { ...cmd, requestId: id() });
}
export function input(cmd: Omit<Input, 'seq'>) {
  const s = snap.peek();
  if (!s || !connected.peek() || !room) return;
  const sent = predict(cmd, s);
  room.send('i', sent);
  return sent;
}
export async function leave() {
  generation++;
  const old = room;
  room = undefined;
  clearInterval(pingTimer);
  stopVoice();
  batch(() => {
    connected.value = false;
    party.value = undefined;
    snap.value = undefined;
    pocket.value = undefined;
    messages.value = [];
    status.value = '';
    previousRoom.value = undefined;
    mapView.value = chatOpen.value = wheelOpen.value = false;
    go('camp', true);
  });
  if (old) await old.leave().catch(fail);
  await refresh().catch(fail);
}
