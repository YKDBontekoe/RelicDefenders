import { WeaponId } from '../../../../packages/content/ids';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { Discharge } from '../defenses/discharge';
import type { Player } from '../../../../packages/sim/types';
import { weapons } from '../../../../packages/content';
import { halo, mote } from '../world/ambient';
import { elements, brass, cream, iron, muzzle as muzzleSocket, strikingPoint } from './weapons';
import {
  type V,
  type M,
  type Sculpt,
  T,
  Mat,
  O,
  PI,
  TAU,
  at,
  position,
  lerp,
  vector,
  max,
  cos,
  sin,
  sub,
  sum,
  scale,
  min,
  clamp,
  cross,
  dot,
  unit,
  hypot,
  segment,
  blend,
  sides,
} from '../core/sculpt';

export interface Anchor {
  palm?: V;
  cast?: number;
  petCast?: number;
  pet?: V;
  head: V;
  hand: V;
  muzzle: V;
  weaponPose: M;
  secondaryPose?: M;
  slam?: { tick: number; progress: number };
}
const white = 0xffffff;
export function shotTone(id: number, element: number) {
  return element
    ? (elements[element] ?? cream)
    : id === WeaponId.SniperRifle
      ? 0xb8ebff
      : id === WeaponId.Bow || id === WeaponId.Crossbow
        ? 0xffd791
        : id === WeaponId.Staff
          ? 0x83dcff
          : id === WeaponId.Wand
            ? 0xcb87ff
            : id === WeaponId.DualDaggers
              ? 0xe095ff
              : id === WeaponId.Scythe
                ? 0x82ffdc
                : id === WeaponId.Greatsword || id === WeaponId.SwordAndShield
                  ? 0xffda76
                  : 0xffae51;
}

function flare(s: Sculpt) {
  // Flaring jets around a narrow white core. The mesh rotates around the
  // actual muzzle axis. No billboard in front of the player's sightline.
  for (let i = 0; i < 7; i++) {
    const a = (TAU * i) / 7;
    const r = 0.464 + 0.388 * (i % 3);
    s.group(T(0, 0, 0, a), () => {
      s.tri([-0.235, 0.167, 0.021], [0.051, 0.541, r], [0.207, 0.16, 0.104], 0xffe491, Mat.Mark);
      s.tri([-0.101, 0.219, 0.087], [0.034, 0.415, r * 0.893], [0.111, 0.322, 0.194], white, Mat.Mark);
      s.tri([0.041, 0.048, 0.163], [0.095, 0.573, 0.328], [-0.168, 0.096, 0.292], 0xffddb5, Mat.Mark);
    });
  }
  s.lathe(
    O,
    [
      [0, 0.363],
      [0.162, 0.428],
      [0.501, 0.274],
      [1, 0.016],
    ],
    white,
    Mat.Mark,
    7,
  );
}
function glyph(s: Sculpt) {
  for (let j = 0; j < 6; j++) {
    const a = (j * PI) / 3;
    s.ring(O, 1, 0.038, white, Mat.Mark, 7, a + 0.053, a + 0.976);
    s.group(T(0, 0, 0, a), () => {
      s.quad([0, 0, 0.399], [-0.073, 0, 0.717], [0, 0, 1.122], [0.073, 0, 0.717], white, Mat.Mark);
      s.quad(
        [-0.107, 0, 0.672],
        [-0.107, 0, 0.749],
        [-0.386, 0, 0.663],
        [-0.202, 0, 0.72],
        0xffe7ac,
        Mat.Mark,
      );
    });
  }
  s.ring(O, 0.51, 0.042, white, Mat.Mark, 6);
}
export function haze(stage: Stage, lens: Director, p: V, r: number, c: number, opacity: number) {
  const x = scale(lens.right, r),
    y = scale(lens.up, r),
    n = lens.forward;
  stage.draw(
    'powder smoke',
    (s) => s.ring(O, 1, 1, white, Mat.Smoke, 12),
    [x[0], n[0], y[0], p[0], x[1], n[1], y[1], p[1], x[2], n[2], y[2], p[2]],
    c,
    opacity,
    'translucent',
  );
}
const trailSteps = 12;
function cut(s: Sculpt) {
  // The outside seam (v=0) rides the tip; the wash tapers towards the
  // hilt. Skin one strip instead of baking a new arc for every frame.
  s.patch(
    trailSteps,
    3,
    (u, v) => [0, v * v * (1 - u * u), 0],
    (u, v) => blend([0xfff9ec, 0xf0bb92, 0xac4c42, 0x321229][Math.round(v * 3)], 0x110614, u * u),
    Mat.Mark,
    false,
    (i) => i,
  );
  // A thin highlight on the same path remains legible when the player
  // sees the stroke edge-on from over the shoulder.
  s.patch(
    trailSteps,
    2,
    (u, v) => [(v - 0.5) * 0.044 * (1 - u * u), 0, 0],
    (u, v) => blend(v === 0.5 ? white : 0x47190e, 0x0b0211, u),
    Mat.Mark,
    false,
    (i) => i,
  );
}

interface EdgeSample {
  tip: V;
  grip: V;
  age: number;
}
export class BladeTrails {
  main: EdgeSample[] = [];
  second: EdgeSample[] = [];
}
/** Cubic interpolation with tangents measured in seconds. Pass through
 * the sampled edge positions even at uneven display rates. */
function edgeAt(samples: EdgeSample[], j: number, f: number) {
  const b = samples[j];
  if (!j || f === 1) return b.tip;
  const a = samples[j - 1],
    before = samples[j - 2] ?? a,
    after = samples[j + 1] ?? b;
  const h = (b.age - a.age) * f * (1 - f);
  const start = scale(sub(b.tip, before.tip), (h * (1 - f)) / (b.age - before.age));
  const end = scale(sub(after.tip, a.tip), (h * f) / (after.age - a.age));
  return sum(lerp(a.tip, b.tip, f * f * (3 - 2 * f)), sub(start, end));
}
function blade(
  stage: Stage,
  lens: Director,
  samples: EdgeSample[],
  pose: M,
  release: Discharge,
  tone: number,
  e: Environment,
  local: boolean,
) {
  const id = release.weapon,
    k = release.progress;
  const tip = at(pose, strikingPoint(id));
  const opacity = clamp(k * 8 + 0.18) * clamp((0.66 - k) * 4.7) * (local ? 0.84 : 0.49);
  if (opacity < 0.003 || dot(sub(tip, lens.eye), lens.forward) < 0.594) return;
  if (e.still) {
    samples.length = 0;
    halo(stage, lens, tip, 0.198, tone, opacity * 0.7);
    return;
  }
  // Start with a glint on the blade. Only the cutting stroke leaves a
  // wake. Never draw across a new action, teleport or missing frames.
  const age = release.age;
  const last = samples.at(-1);
  if (
    last &&
    (release.fresh ||
      k < 0.146 ||
      age <= last.age ||
      age - last.age > 0.079 ||
      hypot(...sub(tip, last.tip)) > 1.94)
  )
    samples.length = 0;
  const span = id === WeaponId.DualDaggers ? 0.056 : id === WeaponId.SwordAndShield ? 0.087 : 0.108;
  while (samples.length >= 20 || (samples.length > 1 && samples[1].age < age - span)) samples.shift();
  const grip = position(pose);
  samples.push({ tip, grip, age });
  const window = min(span, age - samples[0].age);
  const glint = vector(pose, [0.031, 0, 0]);
  const joints: M[] = [];
  let j = samples.length - 1;
  for (let i = 0; i <= trailSteps; i++) {
    const u = i / trailSteps;
    const t = age - u * window;
    while (j > 0 && samples[j - 1].age >= t) j--;
    const b = samples[j],
      a = samples[max(0, j - 1)];
    const f = a === b ? 0 : clamp((t - a.age) / (b.age - a.age));
    const point = sum(edgeAt(samples, j, f), scale(glint, u * (1 - window / span)));
    const inner = scale(sub(lerp(a.grip, b.grip, f), point), id === WeaponId.DualDaggers ? 0.32 : 0.234);
    const motion = j ? sub(b.tip, a.tip) : glint;
    // From directly behind the hero a long cut can project to a line.
    // Widen just its glint as the wash turns edge-on to the viewer.
    const across = unit(cross(lens.forward, motion));
    const rim = scale(across, 1 + clamp(1 - Math.abs(dot(across, inner)) / 0.112));
    joints.push([
      rim[0],
      inner[0],
      0,
      point[0],
      rim[1],
      inner[1],
      0,
      point[1],
      rim[2],
      inner[2],
      0,
      point[2],
    ]);
  }
  stage.draw('tempered edge', cut, pose, tone, opacity, 'add', joints);
  if (!e.low && local) {
    halo(stage, lens, tip, 0.213, tone, opacity * 0.89);
    stage.light(tip, tone, 1.09, opacity * 0.95);
  }
}

interface Shell {
  origin: V;
  velocity: V;
  age: number;
  floor: number;
  spin: number;
  shot: boolean;
}
function caseModel(s: Sculpt) {
  s.cylinder(O, 0.013, 0.062, brass, Mat.Brass, 7);
  s.cylinder([0, -0.027, 0], 0.015, 0.011, cream, Mat.Brass, 7);
  s.cylinder([0, 0.032, 0], 0.009, 0.002, iron, Mat.Metal, 7);
}
export class Ejections {
  private shells: Shell[] = [];
  add(anchor: Anchor, release: Discharge, p: Player, yaw: number) {
    const shot = release.weapon === WeaponId.Shotgun;
    const speed = 1.89 + 0.341 * sin(release.number * 2.612);
    const origin = at(anchor.weaponPose, [0.099, 0.146, 0.094]);
    const velocity: V = [
      speed * cos(yaw) - 0.614 * sin(yaw) + p.vx * 0.57,
      1.635 + 0.471 * cos(release.number * 1.86),
      -speed * sin(yaw) - 0.614 * cos(yaw) + p.vz * 0.57,
    ];
    if (this.shells.length >= 14) this.shells.shift();
    this.shells.push({ origin, velocity, age: 0, floor: p.y + 0.048, spin: yaw + release.number, shot });
  }
  draw(stage: Stage, lens: Director, e: Environment, minimal: boolean) {
    if (minimal || e.still) {
      this.shells.length = 0;
      return;
    }
    let count = 0;
    for (const shell of this.shells) {
      const t = (shell.age += e.dt);
      if (t >= 0.92) continue;
      this.shells[count++] = shell;
      const p = sum(shell.origin, scale(shell.velocity, t));
      p[1] -= 5.63 * t * t;
      if (p[1] < shell.floor) {
        const velocity = shell.velocity[1];
        const speed = Math.sqrt(velocity * velocity + 22.52 * Math.max(0, shell.origin[1] - shell.floor));
        const elapsed = t - (velocity + speed) / 11.26;
        p[1] = shell.floor + Math.max(0, elapsed * (speed * 0.278 - 5.63 * elapsed));
      }
      if (dot(sub(p, lens.eye), lens.forward) < 0.871) continue;
      const size = clamp((0.92 - t) * 8.43) * (shell.shot ? 1.572 : 1.183);
      stage.draw(
        'spent brass',
        caseModel,
        T(...p, t * 7.84, shell.spin + t * 23.4, t * 12.56, size),
        shell.shot ? 0xff7169 : 0xffffff,
      );
    }
    this.shells.length = count;
  }
}

function meleeCue(
  stage: Stage,
  lens: Director,
  trails: BladeTrails,
  anchor: Anchor,
  release: Discharge,
  tone: number,
  e: Environment,
  local: boolean,
) {
  const id = release.weapon;
  if (!release.progress || release.blocking) {
    trails.main.length = trails.second.length = 0;
    return;
  }
  const both = release.alt || release.combo === 3;
  if (id !== WeaponId.DualDaggers || both || release.combo !== 2)
    blade(stage, lens, trails.main, anchor.weaponPose, release, tone, e, local);
  if (id === WeaponId.DualDaggers && anchor.secondaryPose && (both || release.combo === 2))
    blade(stage, lens, trails.second, anchor.secondaryPose, release, tone, e, local);
}
function flashSeconds(id: number, magic: boolean, archery: boolean, thick: boolean) {
  return magic
    ? 0.212
    : archery
      ? 0.137
      : thick
        ? 0.104
        : id === WeaponId.SniperRifle
          ? 0.091
          : id === WeaponId.Minigun
            ? 0.049
            : 0.078;
}
/** Weapon cues originate at the skinned socket. The remote replay and local
 * preview follow the same release timing, independent of pellet count. */
export function weaponCue(
  stage: Stage,
  lens: Director,
  p: Player,
  anchor: Anchor,
  yaw: number,
  pitch: number,
  release: Discharge,
  e: Environment,
  local: boolean,
  shells: Ejections,
  trails: BladeTrails,
) {
  const h = p.deck[p.active],
    id = release.weapon,
    age = release.age;
  const magic = id === WeaponId.Staff || id === WeaponId.Wand,
    archery = id === WeaponId.Bow || id === WeaponId.Crossbow,
    charge = h?.draw && !h.block && age > 0.104 ? clamp(h.draw / (id === WeaponId.Bow ? 23 : 15)) : 0;
  if (!h || id < 0 || (age > 0.651 && !charge)) return;
  const tone = shotTone(id, h.elements[h.weapon]);
  if (weapons[id]?.melee) return meleeCue(stage, lens, trails, anchor, release, tone, e, local);
  const muzzle = anchor.muzzle;
  const depth = dot(sub(muzzle, lens.eye), lens.forward);
  if (depth < 0.37 || (!local && depth > 28)) return;
  const strength = clamp((depth - 0.37) * 0.807) * (local ? 1 : 0.614) * (e.still ? 0.49 : 1);
  const radius = min(1, depth * Math.tan(lens.fov / 2) * 0.795);
  const dir: V = [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)];
  const thick = id === WeaponId.Shotgun || id === WeaponId.RocketLauncher || id === WeaponId.GrenadeLauncher;
  const span = flashSeconds(id, magic, archery, thick);
  const k = clamp(age / span);
  const alpha = (1 - k) * strength;
  if (charge) {
    halo(stage, lens, muzzle, (0.096 + charge * 0.186) * radius, tone, charge * strength * 0.611);
    if (!e.low && !e.still) {
      for (let j = 0; j < 4; j++) {
        const angle = (j * PI) / 2 + e.time * 4;
        const r = (0.136 - charge * 0.081) * radius;
        const offset = sum(scale(lens.right, r * cos(angle)), scale(lens.up, r * sin(angle)));
        mote(stage, sum(muzzle, offset), 0.012, tone, strength * charge, 1.54);
      }
    }
  }
  if (release.fresh && local && !e.low && !e.still && id <= WeaponId.Minigun)
    shells.add(anchor, release, p, yaw);
  if (!e.low && !e.still && !archery && !magic && age > 0.035 && age < 0.238) {
    const front = sum(muzzle, scale(dir, 0.173 + age * 1.298));
    front[1] += age * 0.879;
    haze(stage, lens, front, (0.094 + age * 0.939) * radius, 0xb7afae, 0.327 * strength * (1 - age / 0.238));
  }
  if (alpha < 0.012) return;
  const front = sum(muzzle, scale(dir, radius * (0.156 + 0.187 * k)));
  if (magic) {
    const r = radius * (id === WeaponId.Staff ? 0.266 : 0.177);
    const axis = unit(dir);
    stage.draw(
      'cast glyph',
      glyph,
      segment(front, sum(front, scale(axis, r)), r * (0.682 + k * 0.693)),
      tone,
      alpha * 0.837,
      'add',
    );
    if (!e.low && !e.still) {
      for (let j = 0; j < 5; j++) {
        const a = (TAU * j) / 5 + k * 1.752;
        const pos = sum(front, sum(scale(lens.right, r * cos(a)), scale(lens.up, r * sin(a))));
        mote(stage, pos, r * 0.109, tone, alpha, 1.776, a, 0.48);
      }
    }
    halo(stage, lens, muzzle, 0.467 * radius, tone, alpha * 0.639);
  } else if (archery) {
    const q = sum(muzzle, scale(dir, 0.686 * k));
    const r = radius * (0.049 + k * 0.212);
    stage.draw(
      'string release',
      (s) => s.ring(O, 1, 0.087, white, Mat.Mark, 18),
      segment(q, sum(q, dir), r),
      tone,
      alpha * 0.512,
      'add',
    );
    halo(stage, lens, muzzle, 0.161 * radius, tone, alpha * 0.461);
  } else {
    const size =
      radius *
      (id === WeaponId.Shotgun
        ? 1.024
        : id === WeaponId.SniperRifle
          ? 1.29
          : id === WeaponId.Minigun
            ? 0.678
            : thick
              ? 1.499
              : 0.907);
    const length = (id === WeaponId.SniperRifle ? 0.611 : thick ? 0.422 : 0.399) * (1 - k * 0.515) * size;
    const width = (thick ? 0.208 : 0.178) * (1 - 0.21 * k) * size;
    for (const side of id === WeaponId.Shotgun ? sides : [0]) {
      const root = side ? at(anchor.weaponPose, muzzleSocket(id, side)) : muzzle;
      stage.draw(
        'muzzle crown',
        flare,
        segment(root, sum(root, scale(dir, length)), width),
        blend(tone, 0xffebae, 0.392),
        alpha * (side ? 0.61 : 0.925),
        'add',
      );
    }
    halo(stage, lens, front, (thick ? 0.541 : 0.434) * size, tone, 0.667 * alpha);
    halo(stage, lens, muzzle, 0.138 * size, blend(tone, 0xfff3cf, 0.751), alpha);
  }
  if (local && !e.still && !e.low)
    stage.light(front, tone, magic ? 1.197 : 1.626, alpha * (thick ? 2.103 : 1.492));
}
