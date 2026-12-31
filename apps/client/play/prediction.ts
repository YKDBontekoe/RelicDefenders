import { terrainSeed } from '../../../packages/content/frontier/land';
import { occupy } from '../../../packages/content/frontier/solids';
import { RegionId } from '../../../packages/content/ids';
import { liftHeight, liftStop, positionLifts } from '../../../packages/content/lifts';
import { layout, beneath, type Layout } from '../../../packages/content/layout';
import { move, clamp, distance2, dist2, HZ } from '../../../packages/sim/move';
import type { Snapshot, Player, Input, PrivateState } from '../../../packages/sim/types';
import { localPlayer, party, pocket, profile } from '../store';
import { RemoteClock } from './remoteClock';
import { aimAngles } from './targeting';

const clock = new RemoteClock();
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
  const seed = s.frontier ? terrainSeed(s.frontier.land) : s.config.seed;
  const key = [s.map, s.config.mode, seed, s.state].join(':');
  if (key !== cacheKey) {
    cacheKey = key;
    cache = layout(s.map, seed, s.state, s.config.mode);
  }
  if (s.frontier) occupy(cache, s.frontier.holdings, s.frontier.sites);
  if (s.map === RegionId.CrownOfChains) positionLifts(cache, s.liftStep ?? liftStop(s.state));
  return cache;
}
export function resetPrediction() {
  clock.reset();
  corrections.length = 0;
  samples = [];
  pending = [];
  seq = 0;
  predicted = undefined;
  errorX = errorZ = errorY = 0;
}
function integrate(p: Player, frame: Input, s: Snapshot, data?: PrivateState) {
  if (p.state === 'alive')
    move(p, frame, scene(s), data?.stats, data?.mobility, {
      world: s,
      decor: s.map === RegionId.Headquarters ? party.peek()?.home?.home.decor : undefined,
    });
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
function replay(me: Player, s: Snapshot) {
  // While input is late the room guesses ahead for everyone else. Replay from
  // the body it confirmed, because the real input will replace those guesses.
  const next = me.confirmed ? { ...me, flip: undefined, early: undefined, ...me.confirmed } : { ...me };
  for (const f of pending) integrate(next, f, s, pocket.peek());
  return next;
}
export function receive(s: Snapshot, t = performance.now()) {
  const last = samples.at(-1)?.s;
  if (last && (last.config.runId !== s.config.runId || last.map !== s.map || last.tick > s.tick)) {
    clock.reset();
    samples = [];
    pending = [];
    predicted = undefined;
    errorX = errorY = errorZ = 0;
  }
  if (last?.paused && !s.paused) {
    // The room's clock stood still. Older arrivals would make playback race ahead.
    clock.reset();
    samples = [];
  }
  const me = localPlayer(s);
  if (me) {
    seq = Math.max(seq, me.ack);
    pending = pending.filter((f) => f.seq > me.ack);
    const next = replay(me, s);
    if (predicted) {
      const x = predicted.x - next.x,
        y = predicted.y - next.y,
        z = predicted.z - next.z;
      corrections.push(Math.hypot(x, y, z));
      if (corrections.length > 600) corrections.shift();
      errorX += x;
      // A platform carries the player, so its vertical travel isn't a
      // prediction error. Interpolate the deck and passenger together.
      if (
        s.map === RegionId.CrownOfChains &&
        (last?.liftStep != null || s.liftStep != null) &&
        me.grounded &&
        scene(s).solids.some((q) => q.kind === 'lift' && beneath(q, me.x, me.z))
      )
        errorY = 0;
      else errorY += y;
      errorZ += z;
      if (Math.hypot(errorX, errorY, errorZ) > 1.75) errorX = errorY = errorZ = 0;
    }
    predicted = next;
  }
  if (last && samples.length && last.tick === s.tick) {
    samples[samples.length - 1].s = s;
    return;
  }
  samples.push({ time: t, s });
  if (samples.length > 9) samples.shift();
}
function interpolate<T extends { id: number | string; x: number; y: number; z: number; yaw?: number }>(
  old: T[],
  next: T[],
  f: number,
): T[] {
  if (old === next || !old.length) return next;
  // Patches retain row order until a unit leaves the field. Avoid allocating
  // three sets of key/value pairs per frame just to interpolate a moving pack.
  let lookup: Map<number | string, T> | undefined;
  return next.map((b, i) => {
    let a: T | undefined = old[i];
    if (a?.id !== b.id) {
      if (!lookup) {
        lookup = new Map();
        for (const row of old) lookup.set(row.id, row);
      }
      a = lookup.get(b.id);
    }
    if (!a || a === b || distance2(a, b) > 30) return b;
    const c = { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
    if (a.yaw !== b.yaw && a.yaw !== undefined && b.yaw !== undefined) {
      const diff = b.yaw - a.yaw;
      c.yaw = a.yaw + Math.atan2(Math.sin(diff), Math.cos(diff)) * f;
    }
    return c;
  });
}
/** Count new commands in simulation ticks. Cap the elapsed time, preserving
 * the fraction already shown at the end of the last display frame. */
export function advanceInputs(fraction: number, ms: number) {
  const elapsed = (Math.max(0, ms) * HZ) / 1000;
  if (elapsed >= 3) return { count: 3, fraction };
  const ticks = fraction + elapsed;
  const count = Math.floor(ticks);
  return { count, fraction: ticks - count };
}

export type MotionFrame = { fraction: number; input: Omit<Input, 'seq'>; focusEnemy?: number };

/** Advance a throwaway body through the same walls, ramps and floor checks as
 * the server. Only its position is sampled, never its cooldowns, edges or ack.
 * The next real tick consumes the input exactly once. */
function localPose(p: Player, s: Snapshot, step: MotionFrame | undefined, yaw: number, pitch: number) {
  const local = { ...p };
  if (step && step.fraction > 0 && p.state === 'alive') {
    integrate(local, { ...step.input, seq: seq + 1 }, s, pocket.peek());
    // A blink is instantaneous. Never sweep the view through its path.
    const f = dist2(p, local) > 1.75 ** 2 ? 0 : clamp(step.fraction, 0, 1);
    const x = p.x + (local.x - p.x) * f;
    const y = p.y + (local.y - p.y) * f;
    const z = p.z + (local.z - p.z) * f;
    return { ...p, x: x + errorX, y: y + errorY, z: z + errorZ, yaw, pitch };
  }
  local.x += errorX;
  local.y += errorY;
  local.z += errorZ;
  local.yaw = yaw;
  local.pitch = pitch;
  return local;
}
export function renderState(
  s: Snapshot,
  dt: number,
  yaw: number,
  pitch: number,
  step?: MotionFrame,
  now = performance.now(),
): Snapshot & { remoteTick?: number } {
  let next: Snapshot & { remoteTick?: number } = s;
  const t = clock.read(samples, now);
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1],
      b = samples[i];
    if (b.s.tick < t) continue;
    const f = clamp((t - a.s.tick) / Math.max(1, b.s.tick - a.s.tick), 0, 1);
    next = {
      ...s,
      remoteTick: t,
      enemies: interpolate(a.s.enemies, b.s.enemies, f),
      projectiles: interpolate(a.s.projectiles, b.s.projectiles, f),
      players: interpolate(a.s.players, b.s.players, f),
    };
    if (s.map === RegionId.CrownOfChains) {
      const start = a.s.liftStep ?? liftStop(a.s.state),
        end = b.s.liftStep ?? liftStop(b.s.state);
      next.liftStep = start + (end - start) * f;
    }
    break;
  }
  if (!predicted) return next;
  // Apply this frame's time to this frame's correction. Applying the decay
  // after sampling made a short frame inherit the entire previous hitch.
  const d = Math.exp(-dt * 0.022);
  errorX *= d;
  errorY *= d;
  errorZ *= d;
  const local = localPose(predicted, s, step, yaw, pitch);
  if (next.liftStep != null && local.grounded) {
    const cage = scene(s).solids.find((q) => q.kind === 'lift' && beneath(q, local.x, local.z));
    if (cage && Math.abs(predicted.y - cage.h) < 0.02) local.y = liftHeight(cage.x, next.liftStep);
  }
  if (step?.focusEnemy != null) {
    // Orbit around the *visible* target every frame while shots keep the
    // authoritative aim angles chosen by controlsFrame at the input tick.
    const foe = next.enemies.find((e) => e.id === step.focusEnemy && !e.hidden && e.hp > 0);
    if (foe) Object.assign(local, aimAngles(local, foe));
  }
  return {
    ...next,
    players: s.players.map((m) =>
      m.id === profile.peek()?.id ? local : (next.players.find((p) => p.id === m.id) ?? m),
    ),
  };
}
