import type { Decoration } from '../../../packages/progression/types';
import { abs, atan2, clamp, cos, hypot, mix, PI, sin } from './sculpt';

export type Trade =
  | 'runner'
  | 'guard'
  | 'herbalist'
  | 'baker'
  | 'acolyte'
  | 'scholar'
  | 'player'
  | 'porter'
  | 'keeper'
  | 'pupil';
export type Stop = readonly [x: number, z: number, pause?: number, look?: number];
export interface Visitor {
  name: string;
  trade: Trade;
  coat: number;
  color: string;
  speed: number;
  offset: number;
  stops: Stop[];
  line: string;
}
export interface Passerby {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  distance: number;
  rest: number;
}
const east = PI / 2,
  west = -east,
  south = PI,
  north = 0;
function visitor(
  name: string,
  trade: Trade,
  coat: number,
  color: string,
  speed: number,
  offset: number,
  stops: Stop[],
  line: string,
): Visitor {
  return { name, trade, coat, color, speed, offset, stops, line };
}
// Coordinates follow the processional paths. The stair landings, practice
// targets, armory pedestals, and space in front of each vendor stay clear.
const patrol: Stop[] = [
  [-13.3, -13.7],
  [-13.3, 13.7],
  [13.3, 13.7],
  [13.3, -13.7],
];
export const visitors: Visitor[] = [
  visitor(
    'Nella',
    'player',
    2,
    '#be4f44',
    0,
    0,
    [[3.28, -3.18, 0, 2.77]],
    'Three suns! Now, watch the blue one.',
  ),
  visitor(
    'Tarro',
    'pupil',
    11,
    '#3f8794',
    0,
    0,
    [[4.42, -4.32, 0, -0.79]],
    'I almost caught one this morning.',
  ),
  visitor(
    'Mayra',
    'scholar',
    8,
    '#315080',
    0,
    0,
    [[-3.9, -3.21, 0, 2.59]],
    'The map says there’s a way onto the roof.',
  ),
  visitor(
    'Jory',
    'keeper',
    4,
    '#c2863a',
    0,
    0,
    [[-3.33, -4.51, 0, -0.36]],
    'Try the springs along the outer wall!',
  ),
  visitor(
    'Kel',
    'runner',
    5,
    '#dc6832',
    2.92,
    1.3,
    [
      [-5.7, -1.7],
      [0.8, -1.36],
      [5.3, -0.9],
      [13.96, 0.06],
      [20.54, 1.32, 4, east + 0.69],
      [14.5, 0.61],
      [0.75, 0.09],
      [-0.59, -12.1],
      [-12.68, -14.53],
      [-12.71, -19.58, 4.7, south + 0.7],
      [-13.89, -13.48],
      [-13.89, 0.11],
    ],
    'A dispatch from the west watch. Make way!',
  ),
  visitor(
    'Sevi',
    'herbalist',
    9,
    '#29825b',
    1.22,
    0.47,
    [
      [5.7, -1.42],
      [3.1, -2.16],
      [-1.3, -2.29],
      [-5.8, -0.38],
      [-14.3, -0.08],
      [-14.3, 11.86],
      [-20.5, 13.23, 7, west - 0.69],
      [-13.86, 12.46],
      [-0.36, 12.4],
      [14.19, 12.63],
      [20.53, 13.25, 8, east + 0.67],
      [14.4, 11.8],
      [14.3, 0.24],
    ],
    'Fresh rosemary! And a little moonleaf for the road.',
  ),
  visitor(
    'Otto',
    'baker',
    6,
    '#a04f38',
    1.41,
    1.14,
    [
      [-5.7, 2.6],
      [0, 2.9],
      [5.81, 1.87],
      [11.3, -0.05],
      [14.62, -0.46],
      [14.69, -13.1],
      [12.68, -19.6, 6, south + 0.13],
      [13.83, -12.61],
      [-13.7, -12.61],
      [-14.58, 0.3],
      [-8.17, 0.27],
    ],
    'Honey rolls, still warm. The watch ate half the batch!',
  ),
  visitor(
    'Ikori',
    'acolyte',
    3,
    '#7650b6',
    1.09,
    0.01,
    [
      [0.91, 2.89],
      [0.77, 12.58],
      [1.3, 19.65, 8, north - 0.84],
      [0.71, 12.69],
      [0.34, 6.53],
      [1.12, -6.8],
      [1.34, -19.57, 6, south + 0.75],
      [0.69, -12.59],
    ],
    'Can you hear it too? The stone sings when we gather.',
  ),
  visitor('Toma', 'guard', 0, '#1b5879', 1.52, 4.6, patrol, 'The north walk is clear.'),
  visitor('Rey', 'guard', 0, '#1b5879', 1.52, 3.55, patrol, 'Keep an eye on the upper gates.'),
  visitor('Dust', 'guard', 0, '#1b5879', 1.52, 37.74, patrol, 'The forge is keeping us busy tonight.'),
  visitor('Nico', 'guard', 0, '#1b5879', 1.52, 38.83, patrol, 'A quiet watch, so far.'),
  visitor(
    'Fenn',
    'porter',
    1,
    '#755134',
    1.02,
    2.6,
    [
      [-0.87, 9.92],
      [-0.73, 3.79],
      [-1.03, -12.9],
      [-1.28, -19.55, 6, south - 0.74],
      [-0.7, -12.57],
      [-0.76, 12.9],
      [-1.42, 19.57, 11, 0.65],
    ],
    'Three more crates for the smith.',
  ),
  visitor(
    'Nissa',
    'runner',
    7,
    '#965135',
    2.53,
    0.22,
    [
      [12.01, 0.32],
      [2.46, 0.16],
      [-0.24, 2.06],
      [-0.19, 12.56],
      [-11.68, 13.08],
      [-12.63, 19.65, 5.1, -0.74],
      [-13.1, 13.07],
      [13.1, 12.71],
      [13.2, 0.21],
      [20.41, -1.31, 6.4, east - 0.71],
    ],
    'The council needs these before nightfall.',
  ),
  visitor(
    'Iris',
    'scholar',
    2,
    '#884e74',
    1.25,
    0.4,
    [
      [-5.3, 4.72],
      [-1.01, 5.02, 4, 2.88],
      [-0.92, 13.1],
      [-13.94, 12.14],
      [-20.49, 10.64, 6, west + 0.72],
      [-14.64, 11.42],
      [-14.36, 0.52],
      [-5.78, 0.93],
    ],
    'There’s more to this place than the maps show.',
  ),
  visitor(
    'Len',
    'herbalist',
    5,
    '#789546',
    1.31,
    0.41,
    [
      [15.2, 12.2],
      [20.61, 10.74, 9, east - 0.73],
      [14.76, 11.7],
      [14.76, -0.96],
      [0.03, 0.95],
      [0.69, 12.6],
      [12.71, 13.74],
      [12.75, 19.53, 8, 0.65],
      [13.77, 12.71],
    ],
    'I bring the blossoms. Mira knows what they’re worth.',
  ),
  visitor(
    'Sorrel',
    'acolyte',
    10,
    '#255c66',
    1.09,
    2.1,
    [
      [6.6, 12.42],
      [0, 11.84],
      [-13.13, 11.68],
      [-15.3, 19.41, 9, 0.79],
      [-14.7, 12.18],
      [0, 13.48],
      [13.12, 12.75],
      [15.38, 19.5, 8, -0.69],
      [13.61, 12.3],
    ],
    'The lamps will hold until dawn.',
  ),
  visitor(
    'Perra',
    'baker',
    11,
    '#ba6358',
    1.22,
    0.8,
    [
      [-13.1, -7.2],
      [-13.25, -12.82],
      [-20.55, -13.31, 8, west + 0.66],
      [-13.46, -12.1],
      [-13.6, 1.57],
      [-20.58, 1.32, 10, west - 0.72],
      [-13.17, 1.451],
    ],
    'Those practice dummies never get a rest.',
  ),
  visitor(
    'Olin',
    'porter',
    6,
    '#47718d',
    1.16,
    0.21,
    [
      [11.2, -12.57],
      [0.49, -12.42],
      [-13.42, -12.61],
      [-15.31, -19.57, 7, south - 0.76],
      [-14.6, -12.08],
      [0, -11.86],
      [14.15, -11.97],
      [15.27, -19.6, 8, south + 0.76],
      [13.91, -12.99],
    ],
    'I’ve got it! Might need a wider door, though.',
  ),
  visitor(
    'Peony',
    'keeper',
    9,
    '#de8f3a',
    1.39,
    0.13,
    [
      [5.17, 4.62],
      [0.1, 5.94],
      [-6.05, 1.53],
      [-1.6, -5.7],
      [3.05, -5.48, 4.4, 0],
      [6.02, 0.6],
    ],
    'Easy there, little one! No more chasing the lights.',
  ),
];

export const angleTo = (from: number, to: number) => atan2(sin(to - from), cos(to - from));
function compile(person: Visitor) {
  const { stops, speed } = person;
  let duration = 0;
  const curve = stops.map(([x, z, wait = 0, look], i) => {
    const [nx, nz] = stops[(i + 1) % stops.length];
    const length = hypot(nx - x, nz - z);
    const time = speed ? length / speed : 0;
    const start = duration;
    duration += time + wait;
    return { x, z, nx, nz, wait, look, start, end: duration, length, time, yaw: atan2(nx - x, nz - z) };
  });
  return { curve, duration };
}
const schedules = visitors.map(compile);

function walk(id: number, time: number): Passerby {
  const { curve, duration } = schedules[id];
  const { speed, offset } = visitors[id];
  if (!duration)
    return { id, x: curve[0].x, z: curve[0].z, yaw: curve[0].look ?? 0, speed: 0, distance: 0, rest: 1 };
  const local = (((time + offset) % duration) + duration) % duration;
  const i = curve.findIndex((c) => local < c.end);
  const leg = curve[i],
    prior = curve[(i + curve.length - 1) % curve.length],
    next = curve[(i + 1) % curve.length];
  const t = local - leg.start - leg.wait,
    left = leg.time - t;
  const blend = (v: number) => {
    const a = clamp(v);
    return a * a * (3 - 2 * a);
  };
  const from = leg.look ?? prior.yaw;
  const to = next.look ?? next.yaw;
  const turn = 0.28;
  const start = leg.wait ? 0 : 0.5;
  const end = next.wait ? 0 : 0.5;
  let yaw = leg.yaw + angleTo(leg.yaw, from) * (1 - start) * (1 - blend(t / turn));
  yaw += angleTo(leg.yaw, to) * (1 - end) * (1 - blend(left / turn));
  if (t < 0) yaw = from;
  const v = clamp(t / leg.time);
  const rest =
    t < 0 ? 1 : Math.max(leg.wait ? 1 - blend(t / turn) : 0, next.wait ? 1 - blend(left / turn) : 0);
  return {
    id,
    x: mix(leg.x, leg.nx, v),
    z: mix(leg.z, leg.nz, v),
    yaw,
    speed: speed * (1 - rest),
    distance: speed * (local + Math.floor((time + offset) / duration) * duration),
    rest,
  };
}
// Cosmetic actors yield to players, furniture and one another. Keep the
// schedule independent of frame rate, even after a late network join.
export interface Encounter {
  run: string;
  id: number;
  start: number;
  until: number;
  delays: readonly number[];
}
export function traffic(
  time: number,
  decor: readonly Decoration[] = [],
  players: readonly { x: number; z: number }[] = [],
  encounter?: Encounter,
): Passerby[] {
  const list = visitors.map((_, i) => {
    if (!encounter || time === 0) return walk(i, time);
    const speaking = encounter.id === i && time < encounter.until;
    const body = walk(i, (speaking ? encounter.until : time) - (encounter.delays[i] ?? 0));
    if (speaking) {
      body.speed = 0;
      body.rest = 1;
    }
    return body;
  });
  // A pedestrian steps to one side of the projected crossing rather than
  // being ejected radially at closest approach. This keeps head-on walkers
  // moving in the same direction when the relative direction reverses.
  const track = list.map((p) => ({ x: p.x, z: p.z }));
  for (const a of list) {
    const start = track[a.id];
    const vx = a.speed * sin(a.yaw);
    const vz = a.speed * cos(a.yaw);
    function yieldTo(x: number, z: number, r: number, rx = vx, rz = vz) {
      const dx = start.x - x,
        dz = start.z - z;
      if (abs(dx) > 2.7 * r || abs(dz) > 2.7 * r) return;
      const speed = hypot(rx, rz);
      if (speed < 0.24) return;
      const along = abs(dx * rx + dz * rz) / speed;
      const across = (dx * rz - dz * rx) / speed;
      if (abs(across) >= r || along > 2.37 * r) return;
      const u = clamp(1.2 - along / (r * 1.95));
      const movement = ((a.x - start.x) * rz - (a.z - start.z) * rx) / speed;
      const sign = across < -0.003 ? -1 : 1;
      const d = sign * Math.max(0, (r - abs(across)) * u * u * (3 - 2 * u) - sign * movement);
      a.x += (d * rz) / speed;
      a.z -= (d * rx) / speed;
    }
    for (const obj of decor) if (obj.y < 1.6) yieldTo(obj.x, obj.z, 1.127);
    for (const p of players) yieldTo(p.x, p.z, 0.817);
    for (let i = 0; i < a.id; i++) {
      const b = list[i];
      yieldTo(track[i].x, track[i].z, 0.776, vx - b.speed * sin(b.yaw), vz - b.speed * cos(b.yaw));
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const a of list) {
      const shift = (x: number, z: number, radius: number, weight = 1) => {
        if (abs(x - a.x) > radius || abs(z - a.z) > radius) return;
        const dx = a.x - x,
          dz = a.z - z;
        const len = hypot(dx, dz);
        if (len >= radius) return;
        const d = (radius - len) * weight;
        a.x += len > 0.001 ? (dx * d) / len : d;
        a.z += len > 0.001 ? (dz * d) / len : 0;
      };
      for (const obj of decor) if (obj.y < 1.6) shift(obj.x, obj.z, 1.18, 0.8);
      for (const p of players) shift(p.x, p.z, 0.83, 0.56);
      for (let i = 0; i < a.id; i++) {
        const b = list[i];
        shift(b.x, b.z, 0.78, 0.82);
      }
    }
  }
  // Keep the outside foot on the planked cardinal crossings. Blend back
  // into free steering over the last metre of each bridge approach.
  for (const a of list) {
    const r = hypot(a.x, a.z);
    const k = clamp(1.75 - abs(r - 8.67) * 1.13);
    if (!k) continue;
    if (abs(a.x) < abs(a.z)) a.x = mix(a.x, clamp(a.x, -1.333, 1.333), k);
    else a.z = mix(a.z, clamp(a.z, -1.333, 1.333), k);
  }
  return list;
}
export function nearestVisitor(list: Passerby[], player: { x: number; z: number }, radius = 2.75) {
  let closest: Passerby | undefined;
  for (const p of list) {
    const d = hypot(p.x - player.x, p.z - player.z);
    if (d < radius) {
      closest = p;
      radius = d;
    }
  }
  return closest;
}

/** Smooth steering through tight turns independently of gait. A crossing
 * can change which side is clear in one frame, but an actor cannot move
 * across an entire lane in that frame. Reset after a clock discontinuity. */
export class CrowdMotion {
  private previous: Passerby[] = [];
  private last = -1;
  update(time: number, desired: Passerby[]) {
    const dt = time - this.last;
    if (dt >= 0 && dt <= 0.199 && this.previous.length === desired.length) {
      for (const a of desired) {
        const prior = this.previous[a.id];
        const speed = visitors[a.id].speed;
        for (let i = 0; i < a.id; i++) {
          const b = desired[i];
          const sx = prior.x - b.x,
            sz = prior.z - b.z;
          const gap = hypot(sx, sz);
          if (gap > 0.81 || gap < 0.001) continue;
          // At a turn, keep the current passing side until both shoulders clear.
          const inward = ((a.x - prior.x) * sx + (a.z - prior.z) * sz) / gap;
          const push = Math.max(0, 0.642 - gap - inward);
          if (!push) continue;
          a.x += (sx * push) / gap;
          a.z += (sz * push) / gap;
          const det = (a.x - prior.x) * sz - (a.z - prior.z) * sx;
          const advance = (det < 0 ? -1 : 1) * dt * Math.min(speed, 1.8);
          a.x += (sz * advance) / gap;
          a.z -= (sx * advance) / gap;
        }
        const dx = a.x - prior.x,
          dz = a.z - prior.z;
        const length = hypot(dx, dz);
        const factor = length > 1e-6 ? Math.min(1, ((1.48 + speed) * dt) / length) : 1;
        a.x = prior.x + dx * factor;
        a.z = prior.z + dz * factor;
        a.yaw = prior.yaw + clamp(angleTo(prior.yaw, a.yaw), -7.4 * dt, 7.4 * dt);
      }
    }
    this.last = time;
    this.previous = desired;
    return desired;
  }
}
