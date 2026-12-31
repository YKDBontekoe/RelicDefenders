import { castleRules } from '../content/frontier/rules';
import { elevation } from '../content/frontier/land';
import type { Body, Input, Mobility, Snapshot, Stats } from './types';
import type { Decoration } from '../progression/types';
import { box, decorBoxes, defenseBox, mapProps } from '../content/props';
import {
  waterAt,
  beneath,
  floorAt,
  bodyContact,
  type Layout,
  type Point,
  type Solid,
} from '../content/layout';

/** Fixed simulation steps per second, shared by authoritative movement and client prediction. */
export const HZ = 30;
/** Limit a numeric value to inclusive bounds. Callers must supply ordered limits and a valid number. */
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** Squared horizontal separation in square metres. Ignores height, including on stacked walkways. */
export const distance2 = (a: Pick<Point, 'x' | 'z'>, b: Pick<Point, 'x' | 'z'>) =>
  (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
/** Squared three-dimensional separation in square metres. Compare against a squared range. */
export const dist2 = (a: Point, b: Point) => distance2(a, b) + (a.y - b.y) ** 2;
/** Unit look vector from yaw and pitch in radians. Zero faces positive Z and positive pitch looks up. */
export function direction(yaw: number, pitch = 0) {
  return { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
}
/** Return p translated by v times s. With a unit direction, s is the travel distance in metres. */
export function plus(p: Point, v: Point, s = 1): Point {
  return { x: p.x + v.x * s, y: p.y + v.y * s, z: p.z + v.z * s };
}
/** Create a grounded, stationary body at a valid spawn in metres with fresh input and dodge state. */
export function bodyAt(p: Point): Body {
  return {
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: 0,
    pitch: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    jumps: 0,
    dodges: 2,
    dodgeTicks: 0,
    slideTicks: 0,
    skillTicks: 0,
    recharge: 0,
    held: 0,
  };
}
/** Copy only the movement state of a body, detached from the player it came from. */
export function bodyOf(b: Body): Body {
  const { x, y, z, yaw, pitch, vx, vy, vz, grounded, jumps } = b;
  const { dodges, dodgeTicks, slideTicks, skillTicks, recharge, held, flip, early } = b;
  return {
    ...{ x, y, z, yaw, pitch, vx, vy, vz, grounded, jumps },
    ...{ dodges, dodgeTicks, slideTicks, skillTicks, recharge, held },
    ...(b.riding != null ? { riding: b.riding } : {}),
    ...(flip ? { flip: { ...flip } } : {}),
    ...(early ? { early: { ...early } } : {}),
  };
}
const radius = 0.41;
const height = 1.77;

/**
 * Handling, tuned by feel. Speeds are metres per second. The remaining values are fractions applied
 * each tick, except for the slide turn in radians and the early press window in ticks.
 */
export const handling = {
  /** Steering towards the stick, up to normal speed. */
  ground: 0.68,
  air: 0.27,
  /** Slowing down with the stick released. Aiming keeps the firm ground response. */
  coastGround: 0.45,
  coastAir: 0.1,
  /** Extra speed kept after a dodge, slide or air dash. It never exceeds the slide speed. */
  carryGround: 0.8,
  carryAir: 0.95,
  slideSpeed: 14,
  slideKeep: 0.965,
  slideTurn: 0.07,
  slideTicks: 17,
  /** A slide trades height for speed. It gains downhill up to a limit, loses speed uphill. */
  slopePull: 24,
  slopeFast: 16.5,
  slopeSlow: 9,
  /** Ticks a slide lasts beyond the end of a descent, while the stick is held. */
  slopeTicks: 7,
  /** Gravity in metres per second squared. A quicker fall keeps the jump height but lands with weight. */
  rise: 24,
  fall: 30,
  /** How long a jump, dodge or slide pressed too soon waits for its chance. */
  early: 5,
};

interface MovementObjects {
  world: Pick<Snapshot, 'towers' | 'objectives' | 'enemies'> & Partial<Pick<Snapshot, 'tick'>>;
  decor?: readonly Decoration[];
}

/** Gather nearby boxes once for the whole sweep. Keep them out of the
 * terrain used for enemy routes, firing rays and construction anchors. */
function movementSolids(scene: Layout, b: Body, travel: number, objects?: MovementObjects) {
  let solids = scene.spatial?.unique(b, travel + radius) ?? scene.solids;
  const add = (s: Solid) => {
    if (!beneath(s, b.x, b.z, travel + radius)) return;
    if (solids === scene.solids) solids = solids.slice();
    solids.push(s);
  };
  for (const prop of mapProps(scene)) add(prop);
  if (objects?.decor) for (const prop of decorBoxes(objects.decor)) add(prop);
  const world = objects?.world;
  // Two metres covers the widest upgraded chassis and the offset of a
  // wall mount. Only nearby defenses need to resolve their ramp footing.
  const reach2 = (travel + radius + 2) ** 2;
  // Survival has no Heartstones. Training targets can be reset or destroyed.
  for (const p of scene.land ? [] : (world?.objectives ?? scene.objectives))
    if (distance2(p, b) <= reach2) add(box(p, 1.87, 2.77));
  if (world) {
    if (scene.targets.length)
      for (const e of world.enemies)
        if (e.hp > 0 && !e.flying && distance2(e, b) <= reach2) add(box(e, 0.83, 1.8));
    if (!scene.land)
      for (const t of world.towers) if (t.hp > 0 && distance2(t, b) <= reach2) add(defenseBox(scene, t));
  }
  return solids;
}

/** A step can support the outer rim of the body, but where a flat
 * landing meets a grade the feet follow the actual plane at body centre.
 * Accept a join only if both solids share the edge at the same height. */
function acrossSeam(b: Body, scene: Layout, next: Solid) {
  if (!next.approach || beneath(next, b.x, b.z)) return false;
  const x = clamp(b.x, next.x - next.w / 2, next.x + next.w / 2);
  const z = clamp(b.z, next.z - next.d / 2, next.z + next.d / 2);
  const y = floorAt(next, x, z);
  for (const here of scene.solids) {
    if (!here.approach || (here.kind !== 'ramp' && next.kind !== 'ramp')) continue;
    if (beneath(here, b.x, b.z) && beneath(here, x, z) && Math.abs(y - floorAt(here, x, z)) < 0.001)
      return true;
  }
  return false;
}
/** A short bank can drop below the deck base. Account only for that measured
 * drop while stepping across the end, never the long side of a span. */
function canStep(b: Body, s: Solid, top: number) {
  // Two stacked oak floors are exactly one step. Match beneath() at metre-scale joins.
  const limit = b.y + 0.48 + 1e-7;
  if (top <= limit) return true;
  const bank = s.banks;
  if (!bank) return false;
  const alongX = bank.axis === 'x';
  const offset = b[bank.axis] - s[bank.axis];
  if (Math.abs(offset) < (alongX ? s.w : s.d) / 2 - radius) return false;
  if (alongX ? Math.abs(b.z - s.z) > s.d / 2 : Math.abs(b.x - s.x) > s.w / 2) return false;
  return top <= limit + (offset < 0 ? bank.low : bank.high);
}
/** Resolve each horizontal axis separately so that glancing at a wall slides along it. */
function translate(
  b: Body,
  scene: Layout,
  solids: Solid[],
  axis: 'x' | 'z',
  amount: number,
  standing: number,
  mantle: boolean,
) {
  const start = b[axis],
    max = scene.bounds - radius;
  b[axis] = clamp(start + amount, -max, max);
  // Like the outside of the frame, a missing part of the floor has a
  // hard edge at every elevation, including while gliding or dashing.
  for (const q of scene.cutouts) {
    if (!beneath(q, b.x, b.z, radius)) continue;
    const edge = (axis === 'x' ? q.w : q.d) * 0.5 + radius;
    const delta = start - q[axis];
    b[axis] = Math.abs(delta) >= edge ? q[axis] + Math.sign(delta) * (edge + 0.0001) : start;
  }
  for (const s of solids) {
    if (!bodyContact(s, b.x, b.z, radius) || s.y >= b.y + standing) continue;
    const top = floorAt(s, b.x, b.z);
    if (b.y + 0.01 >= top || (b.grounded && canStep(b, s, top))) continue;
    if (b.grounded && top - b.y < 1 && acrossSeam(b, scene, s)) continue;
    const rise = top - b.y;
    if (mantle && rise <= 1.05 && b.vy > -5.6 && b.y + standing > s.y + 1) {
      b.y = top;
      b.vy = 0;
      b.grounded = true;
      b.jumps = 0;
      // The press that caught the ledge must not also hop off it.
      delete b.early;
      continue;
    }
    if (s.kind === 'ramp' && rise < 0.6 && b.grounded) continue;
    if (s.kind === 'ramp' || (s.crest && b.y + 0.01 >= s.y + s.h - s.crest.rise)) {
      // Face direction is independent of the footprint centre. Once the
      // body is above a slope, reject any advance through its uphill face.
      const prior = floorAt(s, axis === 'x' ? start : b.x, axis === 'z' ? start : b.z);
      if (top > prior) {
        b[axis] = start;
        continue;
      }
      if (s.crest || top < prior) continue;
    }
    // A lift or newly raised barrier can overlap a hero. Only push to the *nearest* side.
    const delta = start - s[axis];
    const edge = (axis === 'x' ? s.w : s.d) / 2 + radius;
    if (Math.abs(delta) < edge - 0.001) {
      if (Math.abs(b[axis] - s[axis]) < Math.abs(delta)) b[axis] = start;
    } else b[axis] = s[axis] + Math.sign(delta) * (edge + 0.0001);
  }
}
/**
 * Sweep the body in place by dx and dz metres, resolving X then Z in short steps. Return the nearby
 * solids for vertical resolution. The sweep itself advances no simulation clock.
 */
export function slideBody(
  b: Body,
  scene: Layout,
  dx: number,
  dz: number,
  mantle = false,
  objects?: MovementObjects,
) {
  const travel = Math.hypot(dx, dz);
  const solids = movementSolids(scene, b, travel, objects);
  const steps = Math.max(1, Math.ceil(travel / 0.36));
  for (let i = 0; i < steps; i++) {
    translate(b, scene, solids, 'x', dx / steps, b.slideTicks ? 0.94 : height, mantle);
    translate(b, scene, solids, 'z', dz / steps, b.slideTicks ? 0.94 : height, mantle);
    // A single cast can cover an entire flight of stairs. Re-anchor
    // feet on each short step, without advancing gravity or firing pads.
    if (steps > 1 && b.grounded && b.vy <= 0) vertical(b, scene, solids, true);
    // Keep feet clear of stewards without blocking camera rays or conversation.
    if (b.y < height)
      for (const npc of scene.npcs) {
        const d2 = distance2(b, npc);
        if (d2 >= 0.9 * 0.9) continue;
        const d = Math.sqrt(d2);
        b.x = npc.x + 0.9 * (d ? (b.x - npc.x) / d : Math.sin(npc.yaw));
        b.z = npc.z + 0.9 * (d ? (b.z - npc.z) / d : Math.cos(npc.yaw));
      }
  }
  return solids;
}
function vertical(b: Body, scene: Layout, solids: Solid[], sweep = false) {
  const prev = b.y;
  let next = sweep ? prev : prev + b.vy / HZ;
  let floor = scene.land ? elevation(scene.land.seed, b.x, b.z) : 0;
  for (const s of solids) {
    if (!bodyContact(s, b.x, b.z, radius - 0.001)) continue;
    const top = floorAt(s, b.x, b.z);
    if (top > floor && acrossSeam(b, scene, s)) continue;
    if (top <= prev + 0.025 || (b.grounded && (s.kind === 'ramp' ? top <= prev + 0.6 : canStep(b, s, top))))
      floor = Math.max(floor, top);
    else if (b.vy > 0 && prev + height <= s.y + 0.001 && next + height > s.y) {
      next = s.y - height;
      b.vy = 0;
    }
  }
  if (next <= floor + 0.01 || (b.grounded && b.vy <= 0 && prev - floor < 0.55)) {
    b.y = floor;
    b.vy = 0;
    b.grounded = true;
    b.jumps = 0;
    if (b.flip) delete b.flip;
    if (sweep) return;
    for (const pad of scene.pads)
      if (distance2(pad, b) < 1.12 * 1.12 && Math.abs(b.y - pad.y) < 0.2) {
        b.vy = 19.5;
        b.grounded = false;
        b.jumps = 1;
      }
  } else {
    b.y = next;
    b.grounded = false;
  }
}

function takeOff(b: Body, frame: Input, stats: Stats, objects?: MovementObjects) {
  b.vy = 10.4 * Math.sqrt(clamp(1 + (stats.jump || 0) / 100, 0.45, 2));
  b.grounded = false;
  b.jumps++;
  b.slideTicks = 0;
  if (b.jumps === 2) {
    // Axes are already relative to the facing direction. Keep this choice
    // through steering and replay, using forward for stationary takeoff.
    const { x, z, seq } = frame;
    const direction = Math.abs(x) > Math.abs(z) ? (x > 0 ? 'right' : 'left') : z < 0 ? 'backward' : 'forward';
    b.flip = { seq, direction, tick: objects?.world.tick ?? seq };
  }
}

/** Button transitions must survive coalescing both in the room and during local replay. */
export function heldButtons(frame: Input, active: Mobility | undefined) {
  return (
    +!!frame.jump |
    (+!!frame.dodge << 1) |
    (+!!frame.slide << 2) |
    (+!!active << 3) |
    (+!!frame.interact << 4) |
    (+!!frame.alt << 5) |
    (+!!frame.fire << 6) |
    (+!!frame.technique << 7)
  );
}

/** Remember the latest jump, dodge or slide that arrived a moment too soon. */
function rememberPress(b: Body, pressed: number) {
  const press = pressed & 7;
  if (press) b.early = { press, ticks: handling.early };
  else if (b.early && --b.early.ticks <= 0) delete b.early;
  return b.early?.press ?? 0;
}

/** Turn a slide towards the stick without changing its speed. */
function steerSlide(b: Body, dx: number, dz: number) {
  b.vx *= handling.slideKeep;
  b.vz *= handling.slideKeep;
  if (!dx && !dz) return;
  const gap = Math.atan2(dx * b.vz - dz * b.vx, dx * b.vx + dz * b.vz);
  const turn = clamp(gap, -handling.slideTurn, handling.slideTurn);
  const { vx, vz } = b;
  b.vx = vx * Math.cos(turn) + vz * Math.sin(turn);
  b.vz = vz * Math.cos(turn) - vx * Math.sin(turn);
}

/** Trade height for speed on a slope. Ledges and curbs are too abrupt to count. */
function slopeSlide(b: Body, x: number, y: number, z: number, held: boolean) {
  const pace = Math.hypot(b.vx, b.vz);
  const run = Math.hypot(b.x - x, b.z - z);
  const drop = y - b.y;
  if (pace < 0.01 || run < 0.05 || Math.abs(drop) < run * 0.06 || Math.abs(drop) > run * 0.9) return;
  // Downhill, give back what the slide just lost to friction.
  const start = drop > 0 ? pace / handling.slideKeep : pace;
  const goal = Math.sqrt(Math.max(0, start * start + 2 * handling.slopePull * drop));
  // The limits only stop further change. Neither may shove a slide faster or slower by itself.
  const next =
    drop > 0
      ? Math.max(pace, Math.min(goal, handling.slopeFast))
      : Math.min(pace, Math.max(goal, handling.slopeSlow));
  b.vx *= next / pace;
  b.vz *= next / pace;
  if (drop > 0 && held) b.slideTicks = Math.max(b.slideTicks, handling.slopeTicks);
}

/** Steer on foot or in the air. Speed above the normal pace fades instead of vanishing. */
function steer(b: Body, dx: number, dz: number, speed: number, aim: boolean) {
  const moving = dx !== 0 || dz !== 0;
  const firm = aim && b.grounded;
  let response = b.grounded ? handling.ground : handling.air;
  if (!moving && !firm) response = b.grounded ? handling.coastGround : handling.coastAir;
  if (moving && !firm) {
    // Count only speed along the stick, so a reversal never feels slippery.
    const along = Math.min(b.vx * dx + b.vz * dz, handling.slideSpeed);
    const keep = b.grounded ? handling.carryGround : handling.carryAir;
    if (along > speed) speed += (along - speed) * keep;
  }
  b.vx += (dx * speed - b.vx) * response;
  b.vz += (dz * speed - b.vz) * response;
}

/** Apply one tick of gravity. */
function weigh(vy: number) {
  return Math.max(-36, vy - (vy > 0 ? handling.rise : handling.fall) / HZ);
}

/** Carry the body through the scene for one tick and settle it on the floor. */
function advance(b: Body, frame: Input, scene: Layout, objects?: MovementObjects) {
  const { x, y, z, grounded } = b;
  const solids = slideBody(b, scene, b.vx / HZ, b.vz / HZ, !!frame.jump, objects);
  vertical(b, scene, solids);
  if (b.slideTicks && grounded && b.grounded) slopeSlide(b, x, y, z, frame.x !== 0 || frame.z !== 0);
}

function recoverMovement(b: Body, stats: Stats) {
  if (b.dodgeTicks > 0) b.dodgeTicks--;
  if (b.slideTicks > 0) b.slideTicks--;
  if (b.skillTicks > 0) b.skillTicks--;
  if (b.dodges < 2 && --b.recharge <= 0) {
    b.dodges++;
    b.recharge = b.dodges === 2 ? 0 : Math.ceil(82 / clamp(1 + (stats.dodge || 0) / 100, 0.45, 3));
  }
}
/**
 * Shared fixed step, exactly 1/30 second. World time stamps visual events only.
 * The server computes identical motion and checks weapons against the Rapier proxies.
 */
export function move(
  b: Body,
  frame: Input,
  scene: Layout,
  stats: Stats = {},
  mobility: Mobility[] = [],
  objects?: MovementObjects,
) {
  b.yaw = frame.yaw;
  b.pitch = frame.pitch;
  const forward = direction(b.yaw);
  const scale = 1 / Math.max(1, Math.hypot(frame.x, frame.z));
  const dx = (forward.z * frame.x + forward.x * frame.z) * scale;
  const dz = (forward.z * frame.z - forward.x * frame.x) * scale;
  const mounted = scene.land != null && b.riding != null;
  const active =
    !mounted && frame.moveSkill && mobility.includes(frame.moveSkill) ? frame.moveSkill : undefined;
  const held = heldButtons(frame, active);
  const pressed = held & ~b.held;
  b.held = held;
  recoverMovement(b, stats);
  const wanted = rememberPress(b, pressed) & (mounted ? 1 : 7);
  if (wanted & 1 && (b.grounded || (!mounted && b.jumps < 2))) {
    takeOff(b, frame, stats, objects);
    delete b.early;
  }
  const wading = b.grounded && b.y < 0.23 && waterAt(scene, b.x, b.z);
  const speed =
    (mounted ? castleRules.mountSpeed : 1) *
    (wading ? 0.62 : 1) *
    (frame.sprint ? 9.8 : frame.aim ? 4.6 : 6.7) *
    clamp(1 + (stats.move || 0) / 100, 0.2, 2.4);
  if (wanted & 2 && b.dodges > 0 && b.dodgeTicks === 0) {
    delete b.early;
    b.dodges--;
    if (!b.recharge) b.recharge = Math.ceil(82 / clamp(1 + (stats.dodge || 0) / 100, 0.45, 3));
    b.dodgeTicks = 8;
    b.slideTicks = 0;
    b.vx = (dx || dz ? dx : forward.x) * 18.5;
    b.vz = (dx || dz ? dz : forward.z) * 18.5;
    if (!b.grounded) b.vy = Math.max(0, b.vy);
  } else if (wanted & 4 && b.grounded && !b.dodgeTicks && !b.slideTicks) {
    delete b.early;
    b.slideTicks = handling.slideTicks;
    // A hero already faster than a slide must not brake to start one.
    const pace = Math.max(handling.slideSpeed, speed);
    b.vx = (dx || dz ? dx : forward.x) * pace;
    b.vz = (dx || dz ? dz : forward.z) * pace;
  }
  if (!b.dodgeTicks && b.slideTicks) steerSlide(b, dx, dz);
  else if (!b.dodgeTicks) steer(b, dx, dz, speed, !!frame.aim);

  // Expose the result of the existing sweep without adding another raycast.
  let used: Mobility | { skill: 'grapple'; anchor: Point } | undefined;
  if (pressed & 8 && b.skillTicks === 0) {
    if (active === 'airDash' && !b.grounded) {
      b.vx = forward.x * 24;
      b.vz = forward.z * 24;
      b.vy = Math.max(1, b.vy);
      b.dodgeTicks = 9;
      b.skillTicks = 46;
      used = active;
    }
    if (active === 'grapple') {
      // Hook an elevated lip along the view ray; a miss spends no cooldown.
      const aim = direction(b.yaw, Math.max(0.15, b.pitch));
      for (let d = 1; d <= 23; d += 0.3) {
        const p = plus(b, aim, d);
        const surface = scene.solids.find(
          (s) => bodyContact(s, p.x, p.z, 0.12) && p.y + 1.35 >= s.y && p.y + 1.35 < floorAt(s, p.x, p.z) + 1,
        );
        if (!surface) continue;
        const rise = floorAt(surface, p.x, p.z) - b.y;
        b.vx = forward.x * 23;
        b.vz = forward.z * 23;
        b.vy = clamp(12 + rise * 0.85, 10, 20);
        b.dodgeTicks = Math.ceil((d / 23) * HZ) + 2;
        b.skillTicks = 90;
        used = { skill: active, anchor: { x: p.x, y: floorAt(surface, p.x, p.z), z: p.z } };
        b.grounded = false;
        break;
      }
    }
    if (active === 'teleport') {
      slideBody(b, scene, forward.x * 9, forward.z * 9, false, objects);
      b.skillTicks = 100;
      used = active;
    }
    if (active === 'slam' && !b.grounded) {
      b.vy = -28;
      b.skillTicks = 52;
      used = active;
    }
  }
  b.vy = weigh(b.vy);
  if (active === 'glide' && !b.grounded) {
    b.vy = Math.max(-1.9, b.vy);
    used = active;
  }
  if (
    active === 'wallRun' &&
    !b.grounded &&
    scene.solids.some(
      (s) => bodyContact(s, b.x, b.z, 0.65) && s.y < b.y + height && floorAt(s, b.x, b.z) > b.y,
    )
  ) {
    used = active;
    b.vy = Math.max(-0.1, b.vy);
    b.vx = dx * speed * 1.45;
    b.vz = dz * speed * 1.45;
  }
  advance(b, frame, scene, objects);
  return used;
}
