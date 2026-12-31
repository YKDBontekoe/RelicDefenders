import { defenses } from '../../../packages/content';
import { type Point, type Solid } from '../../../packages/content/layout';
import type { Castle, Estate } from '../../../packages/content/frontier/estate';
import {
  castleRules,
  cores,
  specification,
  type Design,
  type DefenseLink,
} from '../../../packages/content/frontier/rules';
import {
  absolute,
  fineRotation,
  BuildingSite,
  anchor,
  footprint,
  metres,
  landProblem,
  relative,
  relocationProblem,
} from '../../../packages/content/frontier/placement';
import { terrainSeed, elevation } from '../../../packages/content/frontier/land';
import { formationSeed, scout } from '../../../packages/content/frontier/siege';
import { invested } from '../../../packages/content/frontier/economy';
import { buildPrice, defenseProfile } from '../../../packages/sim/build';
import { unlocked } from '../../../packages/progression/skills';
import { castleTool } from '../../../packages/progression/build';
import type { FrontierView, Player } from '../../../packages/sim/types';
import type { Profile } from '../../../packages/progression/types';
import type { Ghost, SitePreview } from '../render/core/api';

export const aligns = ['Grid', 'Free', 'Edge', 'Foundation'] as const;
type Alignment = (typeof aligns)[number];

/** Rotation snaps to an exact step, including when a player switches from Free to Grid. */
export function turnedHeading(edit: LayoutEdit, direction: number, yaw = edit.aim.yaw) {
  const kind = edit.selected?.kind;
  const fine = kind === 'defense' || (kind != null && edit.aim.align === 'Free' && fineRotation(kind));
  const step = Math.PI / (fine ? 12 : 2);
  const current = yaw / step;
  const next = direction > 0 ? Math.floor(current + 1e-6) + 1 : Math.ceil(current - 1e-6) - 1;
  return (next * step) % (Math.PI * 2);
}
export interface LayoutEdit {
  task: 'claim' | 'relocate' | 'order' | 'move';
  tool?: 'repair' | 'demolish';
  selected?: Design;
  moving?: number;
  aim: { yaw: number; height: number; align: Alignment; surface: boolean; manual?: true };
  line: boolean;
  chain?: Point;
  staged: Design[];
  unit: number;
  tower?: Pick<Ghost, 'range' | 'arc' | 'element'>;
}
export interface Projection extends SitePreview {
  selection?: NonNullable<SitePreview['selection']> & {
    id: number;
    name: string;
    hp?: number;
    maxHp?: number;
    duration: number;
  };
  issue: string;
  cost: number;
  ghost?: Ghost;
  flank?: boolean;
}

/** A historic plan may refer to a departed builder or a reset skill. */
export function canOrder(profile: Profile, piece: Design) {
  const link = piece.defense;
  return !link || profile.heroes.some((h) => h.id === link.hero && unlocked(h, 'defense', link.kind));
}

/** Resolve every catalog price using the same actual hero and tool as the purchase. */
export function towerQuote(profile: Profile, link: DefenseLink) {
  const { source, tool } = castleTool(profile, link.hero, link.kind);
  const towerRange = (source.stats?.towerRange ?? 0) + (tool.stats?.towerRange ?? 0);
  const homing = (source.stats?.homing ?? 0) + (tool.stats?.homing ?? 0);
  const discount = (source.stats?.towerCost ?? 0) + (tool.stats?.towerCost ?? 0);
  return {
    unit: Math.ceil(buildPrice(tool.id, discount) * castleRules.defenseRate),
    tower: defenseProfile(tool.id, { towerRange, homing }, tool.element, tool.twist),
  };
}
export function editLayout(
  task: LayoutEdit['task'],
  profile: Profile,
  selected?: Design,
  moving?: number,
): LayoutEdit {
  const price = !moving && selected?.defense ? towerQuote(profile, selected.defense) : undefined;
  const unit = moving ? 0 : (price?.unit ?? (selected ? specification(selected).cost : 0));
  return {
    task,
    selected,
    moving,
    aim: { yaw: selected?.yaw ?? 0, height: 0, align: 'Grid', surface: true },
    line: false,
    staged: [],
    unit,
    tower: price?.tower,
  };
}
/** The unobtrusive founding prompt appears only when the initial placement would be legal. */
export function claimNearby(world: FrontierView, e: Estate, p: Player) {
  const look = { x: p.x + 6 * Math.sin(p.yaw), z: p.z + 6 * Math.cos(p.yaw), y: p.y };
  return projectedSite(world, e, p, { task: 'claim' }, look).valid;
}
function projectedSite(
  world: FrontierView,
  e: Estate,
  p: Player,
  edit: Pick<LayoutEdit, 'task'>,
  look: Point,
): Projection {
  const seed = terrainSeed(world.land);
  const core = e.ruins && metres(e.ruins, p) < castleRules.reach ? anchor(seed, e.ruins) : anchor(seed, look);
  const move = edit.task === 'relocate' && e.castle;
  const cost = move ? Math.ceil(invested(move) * castleRules.relocation) : cores[0].cost;
  const level = move ? move.level : 1;
  const issue =
    landProblem(seed, core, world.holdings, p.id) ||
    (metres(p, core) <= 2.1 ? 'Place the core a few steps away.' : '') ||
    (metres(p, core) > castleRules.reach ? 'Too far away.' : '') ||
    (e.ruins && metres(core, e.ruins) > 0.1 ? 'Return to your ruins to reclaim this territory.' : '') ||
    (move ? relocationProblem(seed, move, core) : '');
  return { issue, cost, core, level, staged: move ? move.parts : [], valid: !issue };
}

interface ProjectionCache {
  parts: Castle['parts'];
  staged: Design[];
  moving?: number;
  site: BuildingSite;
}
let cache: ProjectionCache | undefined;
export function clearSite() {
  cache = undefined;
}
function index(seed: number, c: Castle, edit: LayoutEdit) {
  if (cache && cache.parts === c.parts && cache.staged === edit.staged && cache.moving === edit.moving)
    return cache.site;
  const site = new BuildingSite(
    seed,
    c,
    c.parts.filter((q) => q.id !== edit.moving),
  );
  for (const item of edit.staged) site.insert(item);
  cache = { parts: c.parts, staged: edit.staged, moving: edit.moving, site };
  return site;
}

/** Select the closest face. The snap translates the entire footprint, including rotated walls. */
function snapBeside(q: Solid, near: Solid[], wall: boolean) {
  let best = wall ? 4 : 2.6,
    x = q.x,
    z = q.z,
    y = q.y;
  for (const other of near) {
    const dx = q.x - other.x,
      dz = q.z - other.z;
    for (const across of [true, false]) {
      const aimX = across ? other.x + ((dx < 0 ? -1 : 1) * (q.w + other.w)) / 2 : other.x;
      const aimZ = across ? other.z : other.z + ((dz < 0 ? -1 : 1) * (q.d + other.d)) / 2;
      const gap = Math.hypot(q.x - aimX, q.z - aimZ);
      if (gap >= best) continue;
      x = aimX;
      z = aimZ;
      y = other.y + other.h / 2;
      best = gap;
    }
  }
  return { x, z, y };
}
/** Choose the surface at the hero's storey. A wall beginning below eye level can
 * still be targeted from the ground, while a room overhead stays a ceiling. */
function snapHeight(q: Solid, near: Solid[], level: number, terrain: number, ceiling: boolean) {
  let deck = terrain,
    underside = Infinity;
  for (const other of near) {
    if (Math.abs(other.x - q.x) > other.w / 2 + 0.001 || Math.abs(other.z - q.z) > other.d / 2 + 0.001)
      continue;
    if (other.y < level + 1.87) deck = Math.max(deck, other.y + other.h);
    if (other.y >= Math.max(level, terrain) + q.h - 0.02) underside = Math.min(underside, other.y);
  }
  return ceiling && Number.isFinite(underside) ? underside : deck;
}
function masonry(kind: Design['kind']) {
  if (kind === 'watch' || kind === 'bastion') return 'tower';
  if (kind === 'wall' || kind === 'reinforced' || kind === 'half') return 'wall';
}
/** Only the ends of a wall meet tower faces. Keep the chosen storey and rotation,
 * and leave the ordinary grid point alone when a joint is obstructed. */
function joinMasonry(
  site: BuildingSite,
  item: Design,
  near: readonly (Solid & { module: Design['kind'] })[],
  player: Player,
) {
  const shape = masonry(item.kind);
  if (!shape) return item;
  const q = footprint(site.core, item);
  let best = 1.15;
  let result = item;
  for (const other of near) {
    if (masonry(other.module) !== (shape === 'tower' ? 'wall' : 'tower')) continue;
    if (Math.min(q.y + q.h, other.y + other.h) - Math.max(q.y, other.y) < 0.1) continue;
    const wall = shape === 'wall' ? q : other;
    const across = wall.w > wall.d;
    const x = other.x + (across ? (Math.sign(q.x - other.x) * (q.w + other.w)) / 2 : 0);
    const z = other.z + (across ? 0 : (Math.sign(q.z - other.z) * (q.d + other.d)) / 2);
    const gap = Math.hypot(x - q.x, z - q.z);
    if (gap > best || metres(player, { x, z }) > castleRules.reach) continue;
    const joint = { ...item, x: x - site.core.x, z: z - site.core.z };
    if (site.problem(joint, player)) continue;
    best = gap;
    result = joint;
  }
  return result;
}
function align(site: BuildingSite, edit: LayoutEdit, look: Point, player?: Player): Design {
  const { core, seed } = site;
  const { align: mode, yaw, height, surface } = edit.aim;
  const candidate = relative(core, look);
  const continuous = mode === 'Grid' && edit.chain && masonry(edit.selected!.kind);
  const step = mode === 'Free' || continuous ? 0.02 : 0.5;
  const item: Design = {
    ...edit.selected!,
    yaw,
    x: Math.round(candidate.x / step) * step,
    z: Math.round(candidate.z / step) * step,
  };
  const q = footprint(core, item),
    mount = item.defense?.surface ?? 'ground';
  const near = Array.from(site.grid.unique(q, Math.max(q.w, q.d) + 6));
  if (mode === 'Edge' || mount === 'wall') Object.assign(q, snapBeside(q, near, mount === 'wall'));
  if (mode === 'Foundation' && mount !== 'wall') {
    let nearest = 4;
    for (const other of near) {
      const distance = metres(look, other);
      if (distance >= nearest || other.w < 1.6 || other.d < 1.6) continue;
      nearest = distance;
      q.x = other.x;
      q.z = other.z;
    }
  }
  let base = mount === 'wall' ? q.y : elevation(seed, q.x, q.z);
  if (surface && mount !== 'wall') base = snapHeight(q, near, look.y, base, mount === 'ceiling');
  const placed = { ...item, x: q.x - core.x, y: base + height - core.y, z: q.z - core.z };
  return mode === 'Grid' && !continuous && player ? joinMasonry(site, placed, near, player) : placed;
}

function towerPreview(edit: LayoutEdit, c: Castle, item: Design, valid: boolean): Ghost | undefined {
  const link = item.defense;
  if (!link) return;
  return {
    ...absolute(c, item),
    yaw: item.yaw,
    kind: link.kind,
    surface: link.surface,
    valid,
    range: defenses[link.kind].range,
    ...edit.tower,
    tier: item.tier,
    branch: link.branch,
    evolution: link.evolution,
  };
}
/** Face the closest approach to each side. A perpendicular pair splits the tie clockwise.
 * Aim partway down the lane so enemies closing on the core stay inside the firing arc. */
function flankHeading(world: FrontierView, e: Estate, c: Castle, item: Design, edit: LayoutEdit) {
  const link = item.defense;
  if (!link || defenses[link.kind].arc === 360 || edit.aim.manual || edit.line) return item.yaw;
  const next = world.assaults.find((q) => q.owner === c.owner)?.scouting;
  const report = next ?? scout(formationSeed(world.land.seed, c, e.history.started), 1, 0, [], 1);
  const reach = edit.tower?.range ?? defenses[link.kind].range;
  const aim = Math.max(Math.hypot(item.x, item.z) + 1, Math.min(9, reach * 0.7));
  let best = -Infinity,
    heading = item.yaw;
  for (const bearing of report.bearings) {
    const angle = (bearing * Math.PI) / 4;
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    const along = item.x * dx + item.z * dz;
    const cross = item.x * dz - item.z * dx;
    // At a tie, the two opposite flanks still face opposite lanes.
    const score = along + cross * 0.0001;
    if (score <= best) continue;
    best = score;
    heading = Math.atan2(dx * aim - item.x, dz * aim - item.z);
  }
  const step = Math.PI / 12;
  return Math.round(heading / step) * step;
}

function flankPoint(c: Castle, site: BuildingSite, edit: LayoutEdit, yaw: number) {
  const sign = edit.staged.length % 2 === 0 ? -1 : 1;
  const at = (d: number) => ({ x: c.x + Math.cos(yaw) * d, z: c.z - Math.sin(yaw) * d, y: c.y });
  // A clear patch a little farther out is better than stacking another gun on the
  // first one. Reserve the opposite side until this side is exhausted.
  for (const side of [sign, -sign]) {
    for (let r = 4.5; r < 11; r += 2) {
      const point = at(r * side);
      const item = align(site, edit, point);
      const q = absolute(c, item);
      if (q.y - edit.aim.height > elevation(site.seed, q.x, q.z) + 0.01) continue;
      if (!site.problem(item)) return point;
    }
  }
  return at(4.5 * sign);
}
export function projection(
  world: FrontierView,
  e: Estate,
  p: Player,
  edit: LayoutEdit,
  camera: { pitch: number; yaw: number },
  wallet: number,
): Projection {
  const land = edit.task === 'claim' || edit.task === 'relocate';
  const reach = Math.min(
    13.45,
    Math.max(3, (land || edit.selected?.defense ? 6 : 11) + (camera.pitch + 0.12) * 8),
  );
  const look = { x: p.x + reach * Math.sin(camera.yaw), y: p.y, z: p.z + reach * Math.cos(camera.yaw) };
  if (land || !e.castle) {
    const output = projectedSite(world, e, p, edit, look);
    if (wallet < output.cost) {
      output.issue = 'Not enough gold.';
      output.valid = false;
    }
    return output;
  }
  const c = e.castle;
  const site = index(terrainSeed(world.land), c, edit);
  // Aiming a ground tower into the protected core frames a pair of flanking positions.
  const flank =
    !edit.moving &&
    edit.selected?.defense?.surface === 'ground' &&
    edit.aim.align === 'Grid' &&
    metres(look, c) < 1.9;
  const point = flank ? flankPoint(c, site, edit, camera.yaw) : (edit.chain ?? look);
  const item = align(site, edit, point, p);
  if (flank) item.yaw = flankHeading(world, e, c, item, edit);
  const cost = (edit.staged.length + 1) * edit.unit;
  const issue =
    metres(p, c) > cores[c.level - 1].radius
      ? 'Return to your territory.'
      : metres(absolute(c, item), p) > castleRules.reach
        ? 'Move closer to this position.'
        : site.problem(item, p) || (cost > wallet ? 'Not enough gold.' : '');
  return {
    core: { x: c.x, y: c.y, z: c.z },
    level: c.level,
    valid: !issue,
    item,
    issue,
    cost,
    flank,
    staged: edit.staged,
    ghost: towerPreview(edit, c, item, !issue),
  };
}
