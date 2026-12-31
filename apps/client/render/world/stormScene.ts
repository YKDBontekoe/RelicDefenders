import type { Director } from '../core/camera';
import type { Environment, Mood, Stage } from '../core/pipeline';
import { type M, Mat, type Sculpt, T, type V, clamp, mix, random, scale, sum } from '../core/sculpt';
import { type Fall, flashAt, forecast, type Forecast, lightning, type Strike } from './stormFront';
import type { AssaultView, Snapshot } from '../../../../packages/sim/types';

/** The weather as it looks now. The forecast is where it is heading. */
export interface Weather {
  fall: Fall;
  front: number;
  /** Rain on the ground. It dries much slower than it falls. */
  wet: number;
  /** Extra wind in the trees and the grass. */
  gust: number;
  strike?: Strike;
  /** Seconds since the strike. */
  age: number;
}

/** Lets a storm roll in and move on. */
export class StormFront {
  private place = '';
  private now?: Weather;
  update(s: Snapshot, dt: number, siege?: AssaultView): Weather {
    const goal: Forecast = forecast(s, siege?.risks);
    const place = s.config.runId + '/' + s.map;
    const rain = goal.fall === 'rain' ? goal.front : 0;
    const strike = lightning(s.config.seed, s.tick, goal);
    if (!this.now || this.place !== place) {
      this.place = place;
      this.now = { ...goal, wet: rain, gust: goal.front, age: Infinity };
    }
    const now = this.now;
    const ease = (from: number, to: number, seconds: number) => {
      const next = mix(from, to, 1 - Math.exp(-dt / seconds));
      return Math.abs(next - to) < 0.002 ? to : next;
    };
    now.front = ease(now.front, goal.front, 5);
    now.wet = ease(now.wet, rain, rain > now.wet ? 9 : 30);
    now.gust = now.front;
    // Only clear air takes on another region's weather, as when a siege ends.
    if (!now.front) now.fall = goal.fall;
    now.age = strike ? (strike.at === now.strike?.at ? now.age + dt : (s.tick - strike.at) / 30) : Infinity;
    now.strike = strike;
    return now;
  }
}

/** Light the clouds and the ground for a moment. Follows the Screen flash setting. */
export function flashLight(mood: Mood, { age }: Weather, strength: number): Mood {
  const flash = flashAt(age) * strength;
  if (flash < 0.01) return mood;
  const add = (c: V, k: number): V => sum(c, scale([0.62, 0.74, 1], k * flash));
  return {
    ...mood,
    ambient: add(mood.ambient, 0.3),
    horizon: add(mood.horizon, 0.4),
    zenith: add(mood.zenith, 0.32),
  };
}

const colors: Record<Fall, number> = {
  rain: 0x9ec9ec,
  snow: 0xdbedff,
  dust: 0xd9a679,
  ash: 0xff8a3c,
  stars: 0x9ce2ff,
  rift: 0xe47afc,
};
/** Metres a second, sideways and down. */
const speeds: Record<Fall, V> = {
  rain: [3.2, 15, 0.8],
  snow: [6.5, 2.4, 1.6],
  dust: [9, 0.5, 2],
  ash: [4.2, -1.1, 1.1],
  stars: [2.6, 3.4, 0.7],
  rift: [2.4, -2.1, 1.2],
};
const width = 3.6;
/** Sixteen drops or flakes in one instance. A storm needs fewer draws than single particles did. */
function shower(streaks: boolean) {
  return (s: Sculpt) => {
    const rand = random(streaks ? 83 : 47);
    for (let i = 0; i < 16; i++) {
      const p: V = [(rand() - 0.5) * width, (rand() - 0.5) * width, (rand() - 0.5) * width];
      if (streaks) {
        const length = 0.4 + rand() * 0.35;
        s.rod(p, sum(p, [-0.21 * length, length, -0.053 * length]), 0.009, 0xffffff, Mat.Mark, 0.004, 3);
      } else {
        const r = 0.016 + rand() * 0.016;
        s.crystal(p, r, r * 2.4, 0xffffff, Mat.Mark, 3);
      }
    }
  };
}
const drops = shower(true),
  flakes = shower(false);
const wrap = (a: number, b: number) => a - b * Math.floor(a / b);

/** Fill the air around the camera. */
export function showers(stage: Stage, lens: Director, e: Environment, weather: Weather) {
  // A stopped clock would hang the drops in the air.
  if (weather.front < 0.03 || e.still) return;
  const { fall, front } = weather;
  const rain = fall === 'rain';
  const count = Math.round((e.low ? 34 : 96) * front);
  const [vx, vy, vz] = speeds[fall];
  const [ex, ey, ez] = lens.eye;
  const [fx, fy, fz] = lens.forward;
  const reach = 13,
    span = reach * 2,
    high = 15;
  const t = e.time;
  for (let i = 0; i < count; i++) {
    const x = ex + wrap(i * 117.49 + vx * t - ex, span) - reach;
    const z = ez + wrap(i * 43.23 + vz * t - ez, span) - reach;
    const y = ey + wrap(i * 3.72 - vy * t - ey, high) - high * 0.45;
    const depth = (x - ex) * fx + (y - ey) * fy + (z - ez) * fz;
    // Whole showers fade out before a drop can cross the lens.
    if (depth < 2.2) continue;
    const alpha = clamp((depth - 2.2) * 0.35) * (rain ? 0.3 : 0.7);
    stage.draw(
      rain ? 'weather/rain' : 'weather/flakes',
      rain ? drops : flakes,
      T(x, y, z, rain ? 0 : i),
      colors[fall],
      alpha,
      'add',
      undefined,
      0,
    );
  }
}

function fork(s: Sculpt) {
  const rand = random(19);
  const branch = (from: V, steps: number, drop: number, spread: number, r: number) => {
    let p = from;
    for (let i = 0; i < steps; i++) {
      const next: V = [p[0] + (rand() - 0.5) * spread, p[1] - drop * (0.7 + rand() * 0.6), p[2]];
      s.rod(p, next, r, 0xffffff, Mat.Mark, r * 0.86, 4);
      if (steps > 6 && i > 1 && rand() > 0.55) branch(next, 3, drop * 0.6, spread * 1.5, r * 0.4);
      p = next;
      r *= 0.93;
    }
  };
  branch([0, 62, 0], 11, 5.8, 8, 0.3);
}
/** The bolt itself, far behind the battlefield. */
export function bolt(stage: Stage, lens: Director, { strike, age }: Weather, strength: number) {
  const light = flashAt(age) * strength;
  if (!strike || light < 0.05) return;
  const { bearing } = strike;
  const x = lens.eye[0] + Math.sin(bearing) * 105,
    z = lens.eye[2] + Math.cos(bearing) * 105;
  const flip = strike.at % 2 ? 1 : -1;
  const c = Math.cos(bearing) * flip,
    s = Math.sin(bearing) * flip;
  const world: M = [c, 0, s, x, 0, 1, 0, 0, -s, 0, c, z];
  stage.draw('weather/bolt', fork, world, 0xcfdcff, light, 'add', undefined, 0);
}
