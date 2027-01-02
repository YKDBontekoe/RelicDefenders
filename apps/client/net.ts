import { unpackPrivate, type PrivateFrame } from '../../packages/contracts/private';
import { telemetry } from './telemetry';
import { ServiceError } from './serviceError';
import { rememberRealm } from './preferences';
import { ModeId, RegionId } from '../../packages/content/ids';
import { isParty, isChat, isWeaponHits, isFrontierReceipt } from './validate';
import { countdown } from './maintenance';
import type { Room, SeatReservation } from '@colyseus/sdk';
import { retryable } from './retryable';
import { batch, signal } from '@preact/signals';
import {
  protocol,
  canTravel,
  switchedParty,
  type Admission,
  type Party,
  type PartySettings,
  type Intent,
  type Receipt,
  type RunChoice,
} from '../../packages/contracts';
import { applyDelta, applyPrivateDelta, type PrivatePatch, type Patch } from '../../packages/contracts/patch';
import { coreGrades, defenses, isUnique, twists } from '../../packages/content';
import { coreGains, coreVault, economy, type Profile } from '../../packages/progression';
import type { Snapshot, PrivateState, Input, FrontierIntent } from '../../packages/sim/types';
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
  partyName,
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
  finished,
  status,
  toast,
  wheelOpen,
} from './store';
import { predict, receive, resetPrediction } from './play/prediction';
import { hitFeedback, staleCast } from './play/feedback';
import { setVoiceRoom, stopVoice, syncVoice } from './play/voice';

declare const __CONTENT__: string;
export const loadTransport = retryable(() => import('./transport'));
type Decode = Awaited<ReturnType<typeof loadTransport>>['decode'];
let room: Room | undefined,
  switching: Room | undefined,
  reconnecting = false,
  generation = 0;
let pingTimer = 0;
let departure: Promise<void> | undefined;
type MissionEvents = { run: () => void; wave: () => void };
let events: MissionEvents | undefined;
/** Name every core a mission just sent home. */
function announceCores(prior: Profile, p: Profile) {
  for (const { twist, grade } of coreGains(prior, p))
    toast(
      (isUnique(twist) ? twists[twist].name + ' is yours · ' : coreGrades[grade - 1] + ' core saved · ') +
        defenses[twists[twist].defense].name +
        ' · Open it at the Defense Workshop',
    );
  // Broken cores are worth far less than this, so only a second copy of a named core can explain it.
  const echoes = Math.floor((coreVault(p).shards - coreVault(prior).shards) / economy.cores.echo);
  if (echoes > 0) toast('You already own this named core · ' + economy.cores.echo + ' core shards instead');
}
export function onMissionChange(callbacks: MissionEvents) {
  events = callbacks;
}
function notifyRoster(prev: Snapshot, s: Snapshot) {
  if (prev.players.length === s.players.length && prev.players.every((p, i) => p.id === s.players[i].id))
    return;
  for (const p of prev.players) if (!s.players.some((m) => p.id === m.id)) toast(p.name + ' left the party.');
  for (const p of s.players)
    if (!prev.players.some((m) => p.id === m.id)) toast(p.name + ' joined the party.');
}
function captureResults(s?: Snapshot, newReceipt = false) {
  if ((finished.peek() && !newReceipt) || (s?.phase !== 'victory' && s?.phase !== 'defeat')) return;
  const p = profile.peek();
  if (p?.records.some((r) => r.runId === s.config.runId)) finished.value = p;
}
function publish(s: Snapshot) {
  const prev = snap.peek();
  if (!prev || prev.config.runId !== s.config.runId) {
    resetPrediction();
    receipts.value = [];
    started.value = s.phase === 'prep' && s.wave === 1 ? profile.peek() : null;
    finished.value = null;
    mapView.value = chatOpen.value = wheelOpen.value = false;
    status.value = '';
    go('play', true, 'arrive');
    events?.run();
  } else if (!s.frontier) notifyRoster(prev, s);
  if (prev && prev.wave !== s.wave) mapView.value = false;
  const secured = s.phase === 'postmatch' && prev?.phase !== s.phase;
  if (secured) notices.value = notices.peek().filter((n) => !staleCast(s.phase, n.text));
  if (secured || (prev?.phase === 'prep' && s.phase === 'combat')) {
    mapView.value = false;
    wheelOpen.value = false;
    events?.wave();
  }
  receive(s);
  snap.value = s;
  if (s.phase === 'victory' || s.phase === 'defeat') {
    captureResults(s);
    if (page.peek() !== 'results' && prev?.phase !== s.phase) {
      // A missed cast is irrelevant on the reward screen. Keep durable
      // feedback such as banked items and connection warnings visible.
      notices.value = notices.peek().filter((n) => !n.action);
      go('results', true);
    }
  }
}
function receiveParty(data: Party) {
  const prior = party.peek();
  if (prior?.id !== data.id) {
    if (profile.peek()?.id !== data.leader) toast('You joined ' + data.host + '’s party.');
  } else {
    if (prior.leader !== data.leader)
      toast(
        data.leader === profile.peek()?.id
          ? 'You are now the party leader.'
          : data.host + ' now leads the party.',
      );
    if (prior.visibility !== data.visibility)
      toast(
        'Party privacy · ' +
          (data.visibility === 'friends'
            ? 'Friends only'
            : data.visibility === 'public'
              ? 'Public'
              : 'Private'),
      );
  }
  party.value = { ...data, receivedAt: performance.now() };
  countdown(data.maintenance?.seconds);
  syncVoice(data.voice);
  if ((!destination.peek() || page.peek() !== 'world') && data.choice.mode !== ModeId.Frontier)
    destination.value = data.choice;
}
function subscribeFrames(client: Room, current: () => boolean, decode: Decode) {
  // Frames are ordered, but a client without a valid baseline must wait for a
  // keyframe. Never apply subsequent index patches against the wrong array.
  let publicGap = false,
    privateGap = false,
    lastRequest = -Infinity;
  function recover() {
    const now = performance.now();
    if (now - lastRequest < 300) return;
    lastRequest = now;
    telemetry.event('sync_failure');
    client.send('resync');
  }
  function frame(kind: 's' | 'd' | 'p' | 'q', data: Uint8Array) {
    if (!current()) return;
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
      } else decoded = kind === 'p' ? unpackPrivate(value as PrivateFrame) : (value as Snapshot);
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
  client.onMessage('hits', (data: unknown) => {
    if (!current() || publicGap || !isWeaponHits(data)) return;
    const s = snap.peek(),
      owner = profile.peek()?.id;
    if (s && owner) hitFeedback.confirm(s, owner, data, performance.now());
  });
  for (const kind of ['s', 'd', 'p', 'q'] as const)
    client.onMessage(kind, (data: Uint8Array) => frame(kind, data));
}
async function connect(admission: Partial<Admission>, key: number) {
  // Load the client before asking for a seat, so a slow download cannot let the reservation expire.
  const { CloseCode, ColyseusSDK, decode } = await loadTransport();
  if (key !== generation) return;
  const ticket = await request<SeatReservation>('admit', {
    ...admission,
    realm: realm.peek(),
    content: __CONTENT__,
    version: protocol,
  });
  if (key !== generation) return;
  const sdk = new ColyseusSDK(location.origin);
  const client = await sdk.consumeSeatReservation(ticket);
  if (key !== generation) {
    void client.leave();
    return;
  }
  const previous = party.peek();
  if (admission.from || (previous && previous.id !== client.roomId)) {
    // Keep the original room running until the new server has accepted the seat.
    // Neither chat history nor replication baselines may cross party boundaries.
    batch(() => {
      snap.value = undefined;
      started.value = finished.value = null;
      pocket.value = undefined;
      party.value = undefined;
      messages.value = [];
      receipts.value = [];
      previousRoom.value = undefined;
      mapView.value = chatOpen.value = wheelOpen.value = false;
      go('play', true);
    });
  }
  room = client;
  if (!admission.room) partyName.value = '';
  pingMs.value = 0;
  const current = () => room === client && key === generation;
  client.reconnection.enabled = false;
  client.onError((_, reason) => {
    if (current()) toast(reason || 'Room connection interrupted.', true);
  });
  client.onLeave((code) => {
    if (key !== generation || room !== client) return;
    room = undefined;
    connected.value = false;
    stopVoice();
    clearInterval(pingTimer);
    if (switching === client || code === switchedParty) return;
    if (code === CloseCode.SERVER_SHUTDOWN && party.peek()?.maintenance) void leave();
    else {
      telemetry.event('interrupted');
      void restore(client.roomId, key);
    }
  });
  resetPrediction();
  fieldPending.value = undefined;
  client.onMessage('frontier', (data: unknown) => {
    const pending = fieldPending.peek();
    if (!current() || !pending || !isFrontierReceipt(data) || data.request !== pending.request) return;
    fieldPending.value = undefined;
    toast(data.message, !data.ok);
    if (data.ok) pending.success?.(data);
  });
  client.onMessage('party', (data: unknown) => {
    if (current() && isParty(data)) receiveParty(data);
  });
  client.onMessage('profile', (p) => {
    if (!current()) return;
    const prior = profile.peek();
    apply(p);
    if (prior && prior.id === p.id && prior.realm === p.realm) announceCores(prior, p);
    captureResults(snap.peek());
  });
  subscribeFrames(client, current, decode);
  client.onMessage('receipt', (r: Receipt) => {
    if (!current() || receipts.peek().some((entry) => entry.key === r.key)) return;
    receipts.value = [...receipts.peek(), r];
    // A held pickup can settle after results open. The server delivers its
    // updated profile immediately before the receipt, even on recovery.
    captureResults(snap.peek(), true);
    if (r.result === 'checkpoint' || r.result === 'extract')
      toast('Rewards banked · ' + r.count + ' items · ' + r.gold + ' gold');
  });
  client.onMessage('reject', (msg: string) => {
    const phase = snap.peek()?.phase;
    if (current() && !staleCast(phase, msg)) toast(msg, true, page.peek() === 'play' && phase === 'combat');
  });
  client.onMessage('chat', (entry: unknown) => {
    if (current() && isChat(entry)) messages.value = [...messages.peek().slice(-60), entry];
  });
  setVoiceRoom(client);
  clearInterval(pingTimer);
  pingTimer = window.setInterval(
    () =>
      client.ping((ms) => {
        if (!current()) return;
        telemetry.ping(ms);
        pingMs.value = Math.round(ms);
      }),
    2800,
  );
  client.send('resync');
  connected.value = true;
  status.value = '';
  if (invitation().room) {
    rememberRealm(realm.peek());
    history.replaceState(null, '', '/');
  }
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
        telemetry.event('retry');
        await connect({ room: roomId }, key);
        if (key !== generation || !room) return;
        telemetry.event('restored');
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
  if (room && (!roomId || roomId === room.roomId)) {
    if (!roomId) propose(choice);
    go(['victory', 'defeat'].includes(snap.peek()?.phase || '') ? 'results' : 'play', true);
    return;
  }
  if (reconnecting) return;
  await run('Opening the portal', async () => {
    // Camp is interactive before the old socket has acknowledged Leave.
    // Wait inside the busy guard so rapid clicks cannot reserve multiple seats.
    if (departure) await departure;
    // A reload can leave a disconnected seat reserved. Check it is still
    // current before opening Headquarters, even if camp has been idle.
    if (!roomId && !room && previousRoom.peek()) {
      await refresh();
      const saved = previousRoom.peek();
      if (saved) {
        if (choice.mode !== ModeId.Headquarters || saved.choice.mode !== ModeId.Headquarters)
          throw Error('Rejoin your party and leave it before starting a new one.');
        roomId = saved.id;
      }
    }
    const source = party.peek() ?? previousRoom.peek();
    const from =
      roomId && source && source.id !== roomId ? { room: source.id, seat: room?.sessionId } : undefined;
    if (from && source && !canTravel(snap.peek() ?? source))
      throw Error('Finish this encounter before switching parties.');
    const key = room ? generation : ++generation;
    switching = room;
    try {
      await connect(
        roomId
          ? { room: roomId, invite: token, from }
          : { choice, visibility: privacy.peek(), name: partyName.peek() },
        key,
      );
    } catch (e) {
      // The response can disappear between server commit and socket acceptance.
      // Re-admit the server's surviving reservation, never guess which side won.
      if (switching && !room && key === generation) {
        await refresh().catch(fail);
        const saved = previousRoom.peek();
        if (saved) void restore(saved.id, key);
        else await leave();
      } else if (!room) void refresh().catch(fail);
      throw e;
    } finally {
      switching = undefined;
    }
  });
}
type FrontierSuccess = (reply: import('../../packages/contracts').FrontierReceipt) => void;
export const fieldPending = signal<{ request: string; success?: FrontierSuccess } | undefined>(undefined);
export function frontier(action: FrontierIntent, success?: FrontierSuccess) {
  const view = pocket.peek()?.frontier;
  if (!view || !connected.peek() || !room) return toast('Reconnect to the Open World.', true);
  const prior = fieldPending.peek();
  if (prior) return toast('Saving your last order…');
  const request = id();
  fieldPending.value = { request, success };
  const revision =
    action.type === 'reinforce'
      ? snap.peek()?.frontier?.assaults.find((b) => b.id === action.siege)?.revision
      : view.estate.revision;
  room.send('frontier', { request, revision: revision ?? view.estate.revision, action });
  window.setTimeout(() => {
    if (fieldPending.peek()?.request !== request) return;
    fieldPending.value = undefined;
    room?.send('resync');
    toast('Checking your latest layout. Review the order before trying again.', true);
  }, 20000);
}
export function changeParty(update: PartySettings) {
  room?.send('privacy', update);
}
/** Only the guide’s conversation calls this party travel vote. */
export function openWorld() {
  propose({
    mode: ModeId.Frontier,
    map: RegionId.EmberfallKeep,
    difficulty: 0,
    modifiers: [],
    scaling: 'open',
  });
}
export function headquarters() {
  const choice: RunChoice = {
    mode: ModeId.Headquarters,
    map: RegionId.Headquarters,
    difficulty: 0,
    modifiers: [],
    scaling: party.peek()?.choice.scaling ?? 'open',
  };
  return join(undefined, undefined, choice);
}
export function propose(choice: RunChoice) {
  const group = party.peek();
  if (choice.mode !== ModeId.Frontier && group && group.leader !== profile.peek()?.id) {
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
export function leave() {
  return (departure ??= returnToCamp().finally(() => {
    departure = undefined;
  }));
}
async function returnToCamp() {
  generation++;
  const old = room;
  room = undefined;
  clearInterval(pingTimer);
  stopVoice();
  batch(() => {
    connected.value = false;
    party.value = undefined;
    snap.value = undefined;
    started.value = finished.value = null;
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
