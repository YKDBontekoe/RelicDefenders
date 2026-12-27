import { layout, type Layout } from '../../../packages/content/layout';
import { move, clamp, distance2 } from '../../../packages/sim/move';
import type { Snapshot, Player, Input, PrivateState } from '../../../packages/sim/types';
import { localPlayer, pocket, profile } from '../store';

let pending: Input[] = [];
let samples: { time: number; s: Snapshot }[] = [];
let predicted: Player | undefined;
let errorX = 0,
  errorZ = 0,
  errorY = 0;
let seq = 0;
let cache: Layout,
  cacheKey = '';
export const corrections: number[] = [];
export function scene(s: Snapshot) {
  const key = s.map + ':' + s.config.seed + ':' + s.state;
  if (key !== cacheKey) {
    cacheKey = key;
    cache = layout(s.map, s.config.seed, s.state);
  }
  return cache;
}
export function resetPrediction() {
  samples = [];
  pending = [];
  seq = 0;
  predicted = undefined;
  errorX = errorZ = errorY = 0;
}
function integrate(p: Player, frame: Input, s: Snapshot, data?: PrivateState) {
  if (p.state === 'alive') move(p, frame, scene(s), data?.stats, data?.mobility);
}
export function predict(frame: Omit<Input, 'seq'>, s: Snapshot): Input {
  const next = { ...frame, seq: ++seq };
  if (predicted) {
    integrate(predicted, next, s, pocket.peek());
    pending.push(next);
    if (pending.length > 45) pending.shift();
  }
  return next;
}
export function receive(s: Snapshot) {
  const t = performance.now(),
    last = samples.at(-1)?.s;
  if (last && (last.config.runId !== s.config.runId || last.map !== s.map || last.tick > s.tick)) {
    samples = [];
    pending = [];
    predicted = undefined;
    errorX = errorY = errorZ = 0;
  }
  const me = localPlayer(s);
  if (me) {
    seq = Math.max(seq, me.ack);
    pending = pending.filter((f) => f.seq > me.ack);
    const next = { ...me };
    for (const f of pending) integrate(next, f, s, pocket.peek());
    if (predicted) {
      const x = predicted.x - next.x,
        y = predicted.y - next.y,
        z = predicted.z - next.z;
      corrections.push(Math.hypot(x, y, z));
      if (corrections.length > 600) corrections.shift();
      errorX += x;
      errorY += y;
      errorZ += z;
      if (Math.hypot(errorX, errorY, errorZ) > 1.75) errorX = errorY = errorZ = 0;
    }
    predicted = next;
  }
  samples.push({ time: t, s });
  if (samples.length > 9) samples.shift();
}
function interpolate<T extends { id: number | string; x: number; y: number; z: number; yaw?: number }>(
  old: T[],
  next: T[],
  f: number,
): T[] {
  const lookup = new Map(old.map((e) => [e.id, e]));
  return next.map((b) => {
    const a = lookup.get(b.id);
    if (!a || distance2(a, b) > 30) return b;
    const c = { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
    if (a.yaw !== undefined && b.yaw !== undefined) {
      const diff = b.yaw - a.yaw;
      c.yaw = a.yaw + Math.atan2(Math.sin(diff), Math.cos(diff)) * f;
    }
    return c;
  });
}
export function renderState(s: Snapshot, dt: number, yaw: number, pitch: number): Snapshot {
  let next = s;
  const t = performance.now() - 133;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1],
      b = samples[i];
    if (b.time < t) continue;
    const f = clamp((t - a.time) / Math.max(1, b.time - a.time), 0, 1);
    next = {
      ...s,
      enemies: interpolate(a.s.enemies, b.s.enemies, f),
      projectiles: interpolate(a.s.projectiles, b.s.projectiles, f),
      players: interpolate(a.s.players, b.s.players, f),
    };
    break;
  }
  if (!predicted) return next;
  const d = Math.exp(-dt * 0.022);
  const x = predicted.x + errorX,
    y = predicted.y + errorY,
    z = predicted.z + errorZ;
  errorX *= d;
  errorY *= d;
  errorZ *= d;
  const local = { ...predicted, x, y, z, yaw, pitch };
  return {
    ...next,
    players: s.players.map((m) =>
      m.id === profile.peek()?.id ? local : (next.players.find((p) => p.id === m.id) ?? m),
    ),
  };
}
