import { elevation, type Site } from './land';
import { landmarkSolids, hasBuildings } from './locations';
import { defenseBox } from '../props';
import type { Layout, Solid } from '../layout';
import { FieldGrid } from './grid';
import type { Holding, VisiblePart } from './estate';
import { absolute, footprint, supportSurface } from './placement';
import { castleRules, parts } from './rules';
import { bridgeBank, opening, raisedDeck } from './passages';

function passage(q: Solid, xAxis: boolean, width: number, closed: boolean) {
  const { pillar, span, lintel, depth } = opening(width, q.h);
  const gap = width / 2 - pillar / 2;
  const solid: Solid[] = [];
  for (const dir of [-1, 1])
    solid.push({
      ...q,
      kind: 'wall',
      x: q.x + (xAxis ? 0 : dir * gap),
      z: q.z + (xAxis ? dir * gap : 0),
      w: xAxis ? q.w : pillar,
      d: xAxis ? pillar : q.d,
    });
  if (closed) solid.push({ ...q, kind: 'wall', w: xAxis ? depth : span, d: xAxis ? span : depth, h: lintel });
  solid.push({ ...q, kind: 'roof', y: q.y + lintel, h: q.h - lintel });
  return solid;
}

/** Physical hulls match the dressed gateways, walk decks and the four signed ramp orientations. */
export function partSolids(
  core: Pick<Holding, 'x' | 'y' | 'z'>,
  item: Pick<VisiblePart, 'kind' | 'x' | 'y' | 'z' | 'yaw' | 'open' | 'unfinished' | 'hp'>,
): Solid[] {
  if (item.kind === 'defense' || item.hp <= 0) return [];
  const def = parts[item.kind];
  const q = footprint(core, item);
  const xAxis = Math.abs(Math.sin(item.yaw)) > 0.71;
  if (item.unfinished) return [{ ...q, timber: undefined, h: Math.min(q.h, 0.19) }];
  if (item.kind === 'watch' || item.kind === 'bastion') return [{ ...q, towerDeck: true }];
  if (item.kind === 'door') return item.open ? [] : [q];
  if (item.kind === 'drawbridge' && item.open) return [raisedDeck(q, item.yaw)];
  const gate = item.kind === 'gate' || item.kind === 'gatehouse';
  if (gate || ['arch', 'moon', 'corridor'].includes(item.kind))
    return passage(q, xAxis, def.w, gate && !item.open);
  if (item.kind === 'rug' || item.kind === 'yard' || item.kind === 'farm')
    return [{ ...q, h: Math.min(q.h, 0.12) }];
  return [supportSurface(q, item)];
}

interface Footprint {
  piece: VisiblePart;
  hulls: Solid[];
}
interface Parcel {
  geometry: number;
  core: Solid;
  objects: Map<number, Footprint>;
}
interface Area {
  key: string;
  parcels: Map<string, Parcel>;
  landmarks: Map<string, Solid[]>;
  grid: FieldGrid<Solid>;
}
const applied = new WeakMap<Layout, Area>();

function chassis(scene: Layout, c: Holding, p: VisiblePart): Solid[] {
  if (scene.land && (p.kind === 'bridge' || p.kind === 'drawbridge')) {
    const hulls = partSolids(c, p);
    const deck = hulls[0];
    const { seed } = scene.land;
    if (deck?.timber && Math.abs(deck.y - elevation(seed, deck.x, deck.z)) <= castleRules.floorTolerance) {
      const alongX = deck.w > deck.d;
      const edge = (dir: number) =>
        bridgeBank(
          seed,
          deck.x + (alongX ? (dir * deck.w) / 2 : 0),
          deck.y,
          deck.z + (alongX ? 0 : (dir * deck.d) / 2),
          alongX ? deck.d : deck.w,
          alongX,
        ) ?? 0;
      deck.banks = { axis: alongX ? 'x' : 'z', low: edge(-1), high: edge(1) };
    }
    return hulls;
  }
  if (p.defenseKind == null || p.unfinished || p.hp <= 0) return partSolids(c, p);
  return [
    {
      ...defenseBox(scene, {
        ...absolute(c, p),
        kind: p.defenseKind,
        surface: p.surface,
        yaw: p.yaw,
        tier: p.tier,
      }),
      chassis: true,
    },
  ];
}
function sameHull(a: VisiblePart, b: VisiblePart) {
  return (
    a === b ||
    (a.x === b.x &&
      a.z === b.z &&
      a.y === b.y &&
      a.yaw === b.yaw &&
      a.kind === b.kind &&
      a.tier === b.tier &&
      a.open === b.open &&
      a.unfinished === b.unfinished &&
      a.defenseKind === b.defenseKind &&
      a.surface === b.surface)
  );
}
function update(scene: Layout, c: Holding, parcels: Map<string, Parcel>, added: Solid[], removed: Solid[]) {
  let parcel = parcels.get(c.id);
  if (parcel?.geometry === c.geometry) return;
  if (!parcel) {
    const core: Solid = { kind: 'wall', x: c.x, y: c.y, z: c.z, w: 1.87, h: 2.77, d: 1.87 };
    added.push(core);
    parcel = { geometry: c.geometry, core, objects: new Map() };
    parcels.set(c.id, parcel);
  }
  parcel.geometry = c.geometry;
  const objects = parcel.objects;
  const kept = new Set<number>();
  for (const p of c.parts) {
    kept.add(p.id);
    const old = objects.get(p.id);
    if (old && sameHull(old.piece, p)) continue;
    if (old) removed.push(...old.hulls);
    const hulls = chassis(scene, c, p);
    objects.set(p.id, { piece: p, hulls });
    added.push(...hulls);
  }
  if (kept.size !== objects.size)
    for (const [id, entry] of objects)
      if (!kept.has(id)) {
        removed.push(...entry.hulls);
        objects.delete(id);
      }
}
/** Retain matching hulls across edits, including sparse damage deltas. Only touched bins and
 * Rapier colliders change when a wall breaks. A relocation retires the entire old footprint. */
export function occupy(scene: Layout, holdings: readonly Holding[], sites: readonly Site[] = []) {
  const town = sites.filter(hasBuildings);
  const key = holdings.map((c) => c.id + '/' + c.geometry).join(',') + '|' + town.map((q) => q.id).join('/');
  const cached = applied.get(scene);
  if (cached?.key === key) return;
  const area: Area = cached ?? {
    key,
    parcels: new Map(),
    landmarks: new Map(),
    grid: new FieldGrid<Solid>(5),
  };
  area.key = key;
  const { parcels, grid } = area;
  const added: Solid[] = [],
    removed: Solid[] = [];
  if (scene.land) {
    const keep = new Set(town.map((q) => q.id));
    for (const [id, hulls] of area.landmarks)
      if (!keep.has(id)) {
        area.landmarks.delete(id);
        removed.push(...hulls);
      }
    for (const site of town)
      if (!area.landmarks.has(site.id)) {
        const hulls = landmarkSolids(scene.land.seed, site);
        area.landmarks.set(site.id, hulls);
        added.push(...hulls);
      }
  }
  const claims = new Map(holdings.filter((c) => !c.ruinsUntil).map((c) => [c.id, c]));
  for (const [id, { core, objects }] of parcels) {
    const c = claims.get(id);
    if (c && core.x === c.x && core.y === c.y && core.z === c.z) continue;
    removed.push(core);
    for (const item of objects.values()) removed.push(...item.hulls);
    parcels.delete(id);
  }
  for (const c of claims.values()) update(scene, c, parcels, added, removed);
  for (const q of removed) grid.remove(q, q, q.w / 2, q.d / 2);
  for (const q of added) grid.insert(q, q, q.w / 2, q.d / 2);
  if (removed.length) {
    const obsolete = new Set(removed);
    scene.solids = scene.solids.filter((q) => !obsolete.has(q));
  }
  for (const q of added) scene.solids.push(q);
  scene.spatial = grid;
  if (!cached) applied.set(scene, area);
  if (added.length || removed.length) return { added, removed };
}
