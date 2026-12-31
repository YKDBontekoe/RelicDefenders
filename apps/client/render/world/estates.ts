import { keepsakePose, keepsakeGlow } from './keepsakeMotion';
import { type Design, parts, cores, castleRules } from '../../../../packages/content/frontier/rules';
import { type VisiblePart } from '../../../../packages/content/frontier/estate';
import { absolute } from '../../../../packages/content/frontier/placement';
import { terrainSeed, elevation, field } from '../../../../packages/content/frontier/land';
import type { Point } from '../../../../packages/content/layout';
import type { FrontierView } from '../../../../packages/sim/types';
import type { SitePreview } from '../core/api';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import { T, type V, type M, type Sculpt, TAU, sin, cos, point, at, clamp, tint } from '../core/sculpt';
import { placementMarks, stagedDefense } from './castleGuides';
import { bossTrophy } from './decorations';
import { fracture } from './castleDamage';
import { band, halo, fire, line } from './ambient';
import { weaponModel } from '../actors/weapons';
import { watch } from './watch';
import { bridgePose, tacklePose, windlass } from './castleBridge';
import { approach } from './castleLanding';
import { hingeOpening, gatePose } from './castleHinges';
import type { CastleSections, RenderPart } from './castleSections';
import { pedestal } from './shrines';
import { castleRuins } from './castleRuins';
import { masonry, liveries, type Module } from './castleWalls';
import { furnishings } from './castleRooms';
import { rackPose } from './castleRack';
import { builderAt, scaffold } from './castleSites';

type Appearance = Pick<Design, 'kind' | 'variant' | 'tier'> & { open?: true };
const cyan = 0x65ffe3,
  gold = 0xffd171,
  red = 0xff5746;

function form(
  s: Sculpt,
  k: Module,
  variant: number,
  level: number,
  open: boolean,
  broken: boolean,
  covered: boolean,
) {
  const def = parts[k];
  const dye = liveries[variant];
  if (def.group === 'Structure' || def.group === 'Fortification' || k === 'moon' || k === 'crown')
    masonry(s, k, dye, level, open, broken, covered);
  else furnishings(s, k, dye, open);
}
function display(
  stage: Stage,
  p: Appearance,
  root: M,
  detail: number,
  alpha = 1,
  color = 0xffffff,
  broken = false,
  motion?: M[],
  lift?: number,
  covered = false,
) {
  const k = p.kind;
  if (k === 'defense') return;
  const variant = (p.variant ?? 0) % liveries.length;
  const open = k !== 'drawbridge' && k !== 'gatehouse' && !!p.open;
  const pose = k === 'drawbridge' ? bridgePose(root, lift ?? Number(!!p.open)) : root;
  if (k === 'drawbridge')
    stage.draw(
      'castle/windlass',
      windlass,
      root,
      color,
      alpha,
      alpha < 1 ? 'translucent' : 'opaque',
      tacklePose(root, pose),
      detail,
    );
  const tier = p.tier > 2 ? 3 : 1;
  stage.draw(
    'castle/' +
      k +
      '/' +
      variant +
      '/' +
      Number(open) +
      '/' +
      tier +
      '/' +
      Number(broken) +
      (covered ? '/stack' : ''),
    (s) => form(s, k, variant, tier, open, broken, covered),
    pose,
    color,
    alpha,
    alpha < 1 ? 'translucent' : 'opaque',
    k === 'gatehouse' ? gatePose(root, lift ?? Number(!!p.open)) : motion,
    detail,
  );
}
function visible(lens: Director, pos: V, r: number, range: number) {
  const x = pos[0] - lens.eye[0],
    y = pos[1] - lens.eye[1],
    z = pos[2] - lens.eye[2];
  const f = lens.forward;
  const depth = x * f[0] + y * f[1] + z * f[2];
  if (depth < -r || depth > range + r) return false;
  const half = (depth + r) * Math.tan(lens.fov * 0.5);
  return (
    Math.abs(x * lens.right[0] + z * lens.right[2]) < (half * lens.width) / lens.height + r &&
    Math.abs(x * lens.up[0] + y * lens.up[1] + z * lens.up[2]) < half + r
  );
}
function animatedPrize(p: VisiblePart, root: M, e: Environment, visible: boolean) {
  return visible && !e.still && p.kind !== 'defense' ? keepsakePose(p.kind, root, e.time) : undefined;
}
function component(
  stage: Stage,
  lens: Director,
  e: Environment,
  entry: RenderPart,
  now: number,
  seed: number,
) {
  const { item: p, center, size } = entry;
  if (!visible(lens, center, size, field.view)) return;
  const distance = Math.hypot(center[0] - lens.eye[0], center[2] - lens.eye[2]);
  if (distance > field.view) return;
  const def = p.kind === 'defense' ? { w: 2.1, d: 2.1, h: 2.1 } : parts[p.kind];
  const { w, d, h } = def;
  const low = distance > (e.low ? 19 : 42);
  const health = clamp(p.hp / p.maxHp);
  const progress = p.finish && p.start ? clamp((now - p.start) / (p.finish - p.start)) : 0;
  const guarded =
    p.kind !== 'rug' && distance < 7 && lens.obscuresHero(center, Math.min(2.2, Math.max(w, d) * 0.45));
  const alpha = p.unfinished ? 0.12 + 0.64 * progress : guarded ? 0.27 : 1;
  const { root } = entry;
  const lift = entry.hinge ? hingeOpening(entry.hinge, e.time, e.still) : undefined;
  const motion = animatedPrize(p, root, e, !low && alpha === 1);
  display(
    stage,
    p,
    root,
    low ? 0 : 1,
    alpha,
    tint(0xffffff, 0.56 + 0.44 * health),
    health <= 0.25,
    motion,
    lift,
    entry.covered,
  );
  if (p.kind === 'trophy' && p.display != null && !p.unfinished && !guarded && distance < 42) {
    bossTrophy(stage, lens, e, p.display, at(root, [0, 0.634, 0]), p.yaw, 1.38);
  }
  if (p.unfinished || p.worker) constructionSite(stage, lens, e, entry, now, distance, low, def);
  if (!low && !p.unfinished) {
    if (p.kind === 'drawbridge') approach(stage, root, seed);
    dress(stage, lens, e, p, lift ? bridgePose(root, lift) : root, health, w, h, d);
  }
}

function constructionSite(
  stage: Stage,
  lens: Director,
  e: Environment,
  { item: p, root }: RenderPart,
  now: number,
  distance: number,
  low: boolean,
  { w, h, d }: { w: number; h: number; d: number },
) {
  stage.draw(
    'site/' + p.kind,
    (s) => scaffold(s, w, Math.max(1.25, h + 0.2), d),
    root,
    0xffffff,
    1,
    'opaque',
    undefined,
    low ? 0 : 1,
  );
  if (distance < 39) builderAt(stage, lens, e, root, d, p, now);
}
function dress(
  stage: Stage,
  lens: Director,
  e: Environment,
  p: VisiblePart,
  root: M,
  health: number,
  w: number,
  h: number,
  d: number,
) {
  if (p.kind !== 'defense') keepsakeGlow(stage, lens, e, p.kind, root);
  if (p.kind === 'rack' && p.display != null) {
    const weapon = p.display;
    stage.draw('castle/weapon/' + weapon, (s) => weaponModel(s, weapon), rackPose(root, weapon));
  }
  fracture(stage, lens, e, root, p.yaw, health, w, h, d, p.id);
  if (p.kind === 'moth') {
    const glow = at(root, [0, 1.788, 0]);
    stage.light(glow, 0x68f9ef, 5.3, 1.41);
    halo(stage, lens, glow, 1.08, 0x91efff, 0.49);
  }
  if (p.kind === 'forge' || p.kind === 'light' || p.kind === 'phoenix') {
    const atLight = at(
      root,
      p.kind === 'forge' ? [0.63, 1.447, 0] : p.kind === 'phoenix' ? [0, 1.581, 0.094] : [0, h * 0.91, 0],
    );
    if (p.kind === 'light') {
      stage.light(atLight, 0xffcf82, 4.2, 1.33);
      halo(stage, lens, atLight, 0.6, 0xffc674);
    } else
      fire(stage, lens, atLight, e.still ? 0 : e.time + p.id, p.kind === 'phoenix' ? 0.998 : 0.52, e.low);
  }
}
function ring(stage: Stage, seed: number, at: Point, r: number, c: number) {
  const n = r > 70 ? 84 : 48;
  const sample = (a: number): V => {
    const x = at.x + r * sin(a),
      z = at.z + r * cos(a);
    return [x, elevation(seed, x, z) + 0.146, z];
  };
  let last = sample(0);
  for (let i = 1; i <= n; i++) {
    const next = sample((TAU * i) / n);
    line(stage, last, next, r > 70 ? 0.134 : 0.078, c, 0.89);
    if (i % 4 === 0) line(stage, next, [next[0], next[1] + 1.28, next[2]], 0.069, c, 0.51);
    last = next;
  }
}
function outline(stage: Stage, selection: NonNullable<SitePreview['selection']>, valid: boolean) {
  const { tool, box } = selection;
  if (!box) return;
  const color = valid ? (tool === 'repair' ? cyan : red) : 0xbdb7a1;
  const corners = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
  const corner = (i: number, rise: number): V => [
    box.x + corners[i % 4][0] * (box.w * 0.5 + 0.068),
    box.y + rise,
    box.z + corners[i % 4][1] * (box.d * 0.5 + 0.068),
  ];
  const bottom = Math.min(0.058, box.h),
    top = box.h + 0.068;
  for (let i = 0; i < 4; i++) {
    for (const h of [bottom, top]) line(stage, corner(i, h), corner(i + 1, h), 0.024, color, 0.736);
    line(stage, corner(i, bottom), corner(i, top), 0.026, color, 0.927);
  }
}
function layout(stage: Stage, lens: Director, e: Environment, world: FrontierView, q: SitePreview) {
  if (q.selection) return outline(stage, q.selection, q.valid);
  const root = point(q.core),
    color = q.valid ? cyan : red,
    seed = terrainSeed(world.land);
  const radius = cores[q.level - 1].radius;
  ring(stage, seed, q.core, radius, color);
  if (!q.item && !q.rebuilding) {
    ring(stage, seed, q.core, castleRules.reserve, gold);
    for (const claim of world.holdings)
      if (Math.hypot(claim.x - q.core.x, claim.z - q.core.z) > 0.5)
        ring(stage, seed, claim, castleRules.reserve, red);
    stage.draw('heartstone plinth', pedestal, T(...root), color, 0.71, 'translucent');
    stage.draw(
      'site/relic',
      (s) => s.crystal([0, 1.72, 0], 0.756, 2.171, 0xffffff),
      T(...root),
      color,
      0.61,
      'translucent',
    );
    band(stage, [root[0], root[1] + 0.066, root[2]], castleRules.coreClearance, color, 0.75, true, true);
    halo(stage, lens, [root[0], root[1] + 1.76, root[2]], 3.2, color, 0.21);
    stage.field?.(root, radius, 0, TAU, color, 0.079);
  }
  for (const p of q.staged) {
    const location = point(absolute(q.core, p));
    if (!visible(lens, location, 7, field.view)) continue;
    if (p.kind === 'defense') stagedDefense(stage, lens, e, q.core, p, q.valid || q.item ? gold : red);
    else display(stage, p, T(...location, p.yaw), 0, 0.43, q.rebuilding && !q.valid ? red : gold);
  }
  const p = q.item;
  if (!p) return;
  const pos = point(absolute(q.core, p));
  const transform = T(...pos, p.yaw);
  display(stage, p, transform, 1, 0.48, color);
  placementMarks(stage, q.core, p, color);
}
/** Only loaded public pieces are submitted. Every shared model is keyed by its visible variant. */
export function estates(
  stage: Stage,
  lens: Director,
  e: Environment,
  world: FrontierView,
  batches: CastleSections,
  site?: SitePreview,
  threat?: { owner: string; bearings: number[] },
) {
  const seed = terrainSeed(world.land);
  batches.retain(world.holdings);
  for (const claim of world.holdings) {
    if (claim.ruinsUntil) {
      const reclaiming = site && !site.item && Math.hypot(site.core.x - claim.x, site.core.z - claim.z) < 0.1;
      if (!reclaiming) stage.draw('castle/ruin', castleRuins, T(...point(claim)));
      continue;
    }
    watch(stage, lens, e, claim, seed, threat?.owner === claim.owner ? threat.bearings : undefined);
    for (const section of batches.sections(claim, e.time)) {
      if (!visible(lens, section.center, 25, field.view)) continue;
      for (const p of section.items.values()) component(stage, lens, e, p, world.now, seed);
    }
  }
  if (site) layout(stage, lens, e, world, site);
}
