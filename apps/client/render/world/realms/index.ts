import type { View } from '../../core/api';
import type { Stage, Mood, Environment } from '../../core/pipeline';
import type { Director } from '../../core/camera';
import {
  type V,
  ID,
  T,
  sin,
  cos,
  abs,
  atan2,
  PI,
  TAU,
  at,
  max,
  min,
  mix,
  lerp,
  sum,
  scale,
} from '../../core/sculpt';
import { neighbor, type RealmTarget, type RealmView } from '../../core/realms';
import { mote } from '../ambient';
import { mounted, type Realm } from './common';
import { kingdom } from './kingdom';
import { ember } from './ember';
import { north } from './north';
import { grove } from './grove';
import { voidRealm } from './void';
import { battle } from './battle';

const worlds: readonly Realm[] = [kingdom, ember, north, grove, voidRealm, battle];
export type Menu = Extract<View, { mode: 'title' | 'camp' }>;
const rest: RealmView = { index: 0, slide: 0, x: 0, y: 0, seed: 0 };

export function activeHero(view: Menu) {
  return view.mode === 'camp'
    ? (view.heroes[view.selected ?? 0] ?? view.heroes.find(Boolean) ?? undefined)
    : undefined;
}

function lighting(a: Mood, b: Mood, t: number): Mood {
  return {
    ambient: lerp(a.ambient, b.ambient, t),
    sun: lerp(a.sun, b.sun, t),
    key: lerp(a.key, b.key, t),
    fog: lerp(a.fog, b.fog, t),
    horizon: lerp(a.horizon, b.horizon, t),
    zenith: lerp(a.zenith, b.zenith, t),
    strength: mix(a.strength, b.strength, t),
    exposure: mix(a.exposure, b.exposure, t),
    density: mix(a.density, b.density, t),
    near: mix(a.near, b.near, t),
    stars: mix(a.stars, b.stars, t),
    clouds: mix(a.clouds, b.clouds, t),
    shafts: mix(a.shafts ?? 0, b.shafts ?? 0, t),
    moon: lerp(a.moon ?? [0, 0, 0], b.moon ?? [0, 0, 0], t),
  };
}

/** Compose in a panorama around the opening over the party. A viewport
 * change affects framing and picking together, including compact menus
 * where the game shares the screen with a keyboard or a bottom sheet. */
function framing(lens: Director, view: Menu, offset: number) {
  const { width: w, height: h, eye, right, up, forward, fov } = lens;
  const box = view.preview;
  const width = box?.width ?? w;
  const height = box?.height ?? h;
  // The full camp has separate control columns on both sides. Fit the
  // outer tower between them even on a narrow desktop window.
  const fit = max(1, min(height, width / (!box && view.mode === 'camp' ? 1.6 : 1.26)));
  const cx = box ? box.x + width / 2 : w * (view.mode === 'title' ? 0.637 : 0.5);
  const cy = (box?.y ?? 0) + height * (box ? 0.153 : view.mode === 'title' ? 0.157 : 0.213);
  const size = 2 * Math.tan(fov * 0.5);
  const depth = max(25, (15 * h) / (size * fit));
  const unit = (depth * size * fit) / (h * 15);
  const slide = offset * min(36, (15 * w) / fit);
  const { x, y } = view.realm ?? rest;
  const lateral = (depth * size * (cx - w * 0.5)) / h - unit * (slide * 0.56 + 0.236 * x);
  const vertical = (depth * size * (h * 0.5 - cy)) / h + unit * 0.104 * y;
  const anchor = sum(sum(eye, scale(forward, depth)), sum(scale(right, lateral), scale(up, vertical)));
  return T(...anchor, atan2(forward[0], forward[2]), 0, 0, unit);
}

function particles(stage: Stage, lens: Director, e: Environment, color: number, slide: number) {
  if (e.still) return;
  const t = e.time;
  const speed = sin(PI * slide);
  const count = e.low ? 17 : 62;
  for (let i = 0; i < count; i++) {
    const a = 2.41 * i + 0.36 * t;
    const age = (i * 0.7141 + t * (0.053 + 0.01 * (i % 4))) % 1;
    const p: V = [
      ((i * 5.7741) % 9) - 4.5 + 0.48 * sin(a) - slide * 6,
      age * 4.6 - 0.18,
      1.53 + 2.55 * cos(0.956 * i),
    ];
    const pulse = sin(PI * age) ** 2;
    mote(stage, p, 0.008 + 0.004 * cos(i * 72.49), color, pulse * (0.63 + 0.17 * sin(a * 3)), 1.6, 0.14 * i);
  }
  if (!slide) return;
  // Streams cross the seam at staggered depths as the weather changes.
  for (let i = 0; i < (e.low ? 10 : 43); i++) {
    const f = (i * 0.694) % 1;
    const x = (slide > 0 ? 1 : 0) - slide + 0.086 * sin(t * 3 + i * 8.331);
    const ray = lens.ray(x * lens.width, (f + 0.021 * sin(t + TAU * i * 0.3)) * lens.height).direction;
    const d = 3 + sin(i * 1.371);
    const p = sum(lens.eye, scale([ray.x, ray.y, ray.z], d));
    mote(stage, p, 0.008, color, abs(speed) * 0.84, 1 + 6 * abs(speed), 0, 1.48);
  }
}

function paint(
  stage: Stage,
  view: Menu,
  env: Environment,
  lens: Director,
  index: number,
  targets: RealmTarget[],
  entering = false,
) {
  const { slide, seed, reaction } = view.realm ?? rest;
  const scene = worlds[index];
  const offset = entering ? slide - Math.sign(slide) : slide;
  const root = framing(lens, view, offset);
  const half = slide ? (entering ? 'arriving' : 'departing') : undefined;
  const close = mounted(stage, T(-offset * 4.17, 0, 0), half);
  close.draw('realm/frame/' + index, scene.frame);
  const middle = mounted(stage, root, half);
  // Keep the slopes flanking the valley behind the party as the belfry
  // passes. A full lateral shift can sweep them across a short viewport.
  scene.draw({
    stage: middle,
    horizon: offset ? mounted(stage, framing(lens, view, offset * 0.24), half) : middle,
    lens,
    env,
    hero: activeHero(view),
    seed,
    reaction: entering ? undefined : reaction,
    low: env.low,
    still: !!env.still,
    time: env.time,
    target(p, radius) {
      if (slide) return;
      const q = lens.project(...at(root, p));
      if (!q.visible) return;
      const above = lens.project(...at(root, [p[0], p[1] + radius, p[2]]));
      targets.push({ x: q.x, y: q.y, radius: max(20, abs(q.y - above.y)) });
    },
  });
  // The passing motes already sit on camera rays near the wipe. Share its
  // mask without translating these world-space points a second time.
  particles(half ? mounted(stage, ID, half) : stage, lens, env, scene.dust, offset);
}

/** The two visible halves share the frame's sky, lighting, depth buffer
 * and mesh cache. No dormant realm owns a task, timer or GPU resource. */
export function backgrounds(stage: Stage, view: Menu, env: Environment, lens: Director) {
  const { index, slide } = view.realm ?? rest;
  const next = neighbor(index, slide);
  env.slide = slide;
  env.mood = slide ? lighting(worlds[index].mood, worlds[next].mood, abs(slide)) : worlds[index].mood;
  const targets: RealmTarget[] = [];
  paint(stage, view, env, lens, index, targets);
  if (slide) paint(stage, view, env, lens, next, targets, true);
  return targets;
}
