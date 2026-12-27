import { signal } from '@preact/signals';
import type { Room } from '@colyseus/sdk';
import { localPlayer, party, profile, release, snap, toast, fail } from '../store';
import { settings } from '../settings';
import { distance2, clamp } from '../../../packages/sim/move';

type Peer = {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  analyser?: AnalyserNode;
  stream?: MediaStream;
  waiting: RTCIceCandidateInit[];
};
const peers = new Map<string, Peer>();
let local: MediaStream | undefined;
let ctx: AudioContext | undefined, mic: AnalyserNode | undefined;
let channel: Room | undefined;
export const voiceActive = signal(false);
export const speaking = signal<string[]>([]);
function listen(stream: MediaStream) {
  ctx ??= new AudioContext();
  const meter = ctx.createAnalyser();
  meter.fftSize = 256;
  ctx.createMediaStreamSource(stream).connect(meter);
  return meter;
}
function connect(id: string) {
  if (!local || !channel) return;
  const existing = peers.get(id);
  if (existing) return existing;
  const room = channel,
    ice = release.peek()?.ice;
  const pc = new RTCPeerConnection({ iceServers: ice ? [{ urls: ice }] : [] });
  const audio = new Audio();
  const p: Peer = { pc, audio, waiting: [] };
  peers.set(id, p);
  for (const track of local.getAudioTracks()) pc.addTrack(track, local);
  pc.onicecandidate = ({ candidate }) => {
    if (candidate) room.send('signal', { to: id, candidate: candidate.toJSON() });
  };
  pc.ontrack = ({ streams: [s] }) => {
    audio.srcObject = s;
    p.stream = s;
    p.analyser = listen(s);
    audio.play().catch(() => toast('Click to enable voice audio.'));
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') toast('Voice connection unavailable for a party member.', true);
  };
  return p;
}
export function setVoiceRoom(room: Room) {
  stopVoice();
  channel = room;
  room.onMessage('signal', (message) => void receiveVoice(room, message).catch(fail));
}
interface VoiceSignal {
  from: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
async function receiveVoice(room: Room, { from, description, candidate }: VoiceSignal) {
  if (channel !== room) return;
  if (!party.peek()?.voice.includes(from)) return;
  const peer = connect(from);
  if (!peer) return;
  const { pc, waiting } = peer;
  if (description) {
    await pc.setRemoteDescription(description);
    for (const entry of waiting.splice(0)) await pc.addIceCandidate(entry);
    if (description.type === 'offer') {
      await pc.setLocalDescription(await pc.createAnswer());
      room.send('signal', { to: from, description: pc.localDescription?.toJSON() });
    }
  } else if (candidate) {
    if (pc.remoteDescription) await pc.addIceCandidate(candidate);
    else waiting.push(candidate);
  }
}
export function syncVoice(users: string[]) {
  for (const [id, p] of peers)
    if (!users.includes(id)) {
      p.pc.close();
      p.audio.srcObject = null;
      peers.delete(id);
    }
  if (!local) return;
  for (const id of users) {
    if (id <= profile.peek()!.id || peers.has(id)) continue;
    const p = connect(id);
    if (!p) continue;
    void p.pc
      .createOffer()
      .then((o) => p.pc.setLocalDescription(o))
      .then(() => channel?.send('signal', { to: id, description: p.pc.localDescription?.toJSON() }))
      .catch(fail);
  }
}
export async function toggleVoice() {
  if (voiceActive.peek()) {
    channel?.send('voice', false);
    stopVoice();
    return;
  }
  const c = channel;
  if (!c) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: false,
    });
    if (c !== channel || !snap.peek()) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    local = stream;
    stream.getAudioTracks()[0].enabled = !settings.peek().push;
    mic = listen(stream);
    voiceActive.value = true;
    c.send('voice', true);
  } catch {
    toast('Allow microphone access to use party voice.', true);
  }
}
export function stopVoice() {
  local?.getTracks().forEach((t) => t.stop());
  local = undefined;
  voiceActive.value = false;
  mic = undefined;
  syncVoice([]);
  speaking.value = [];
  void ctx?.close();
  ctx = undefined;
}
let last = 0;
const bins = new Uint8Array(128);
function loud(a?: AnalyserNode) {
  if (!a) return false;
  a.getByteFrequencyData(bins);
  return bins.some((v) => v > 100);
}
export function voiceFrame(holding: boolean) {
  if (!local) return;
  const o = settings.peek();
  local.getAudioTracks()[0].enabled = !o.push || holding;
  if (performance.now() - last < 130) return;
  last = performance.now();
  const s = snap.peek(),
    me = localPlayer(s);
  if (!s || !me) return;
  const who = loud(mic) ? [me.id] : [];
  for (const [id, p] of peers) {
    const player = s.players.find((q) => q.id === id);
    const near = player ? clamp((36 - Math.sqrt(distance2(me, player))) / 24, 0, 1) : 0;
    p.audio.volume = o.mute ? 0 : o.master * o.voice * 0.0001 * near;
    if (loud(p.analyser) && near > 0) who.push(id);
  }
  if (who.join() !== speaking.peek().join()) speaking.value = who;
}
