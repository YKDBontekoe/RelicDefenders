import { occupy } from '../../content/frontier/solids';
import { hasBuildings } from '../../content/frontier/locations';
import { field, type Cell, type Site } from '../../content/frontier/land';
import { FieldGrid } from '../../content/frontier/grid';
import { castleRules, cores } from '../../content/frontier/rules';
import type { Component, Holding, VisiblePart, Project, Estate } from '../../content/frontier/estate';
import type { Arena } from '../arena';
import type { FrontierSave, Tower } from '../types';
import { workUntil } from './work';
import { weaponAt } from './armory';

function display(part: Component, job?: Project): VisiblePart {
  const { id, kind, x, y, z, yaw, tier, variant, unfinished, open, hp, maxHp, defense } = part;
  return {
    id,
    kind,
    x,
    y,
    z,
    yaw,
    tier,
    hp,
    maxHp,
    ...(part.display != null ? { display: part.display } : {}),
    ...(variant != null ? { variant } : {}),
    ...(unfinished ? { unfinished } : {}),
    ...(open ? { open } : {}),
    ...(defense ? { defenseKind: defense.kind, surface: defense.surface } : {}),
    ...(job?.worker ? { start: job.start, finish: job.finish, worker: job.worker } : {}),
  };
}

function health<T extends { id: number; hp: number }>(prior: T[], changes: ReadonlyMap<number, number>) {
  if (!changes.size) return prior;
  const next: T[] = [];
  for (const p of prior) {
    const value = changes.get(p.id);
    if (value !== 0) next.push(value == null ? p : { ...p, hp: value });
  }
  return next;
}

interface Tile {
  privateView?: Estate;
  claim: Holding;
  towers: Tower[];
}

/** One cached, detached public projection for every occupied area. Rebuilds happen at changes,
 * never per simulation tick or per spectator. Heroes and money stay behind the projection. */
export class Settlements {
  private due = new Map<string, number>();
  private stamps = new Map<string, number>();
  private tiles = new Map<string, Tile>();
  private area = new FieldGrid<Tile>(field.chunk * 3);
  private dirty = false;
  private towns = new Map<string, Site>();
  /** Stream a single copy of each public village even when several parties meet. */
  surroundings(arena: Arena, views: { sites: Site[] }[]) {
    const towns = new Map<string, Site>();
    for (const { sites } of views) for (const site of sites) if (hasBuildings(site)) towns.set(site.id, site);
    if (towns.size === this.towns.size && [...towns.keys()].every((id) => this.towns.has(id))) return;
    this.towns = towns;
    this.dirty = true;
    this.sync(arena);
  }
  private serial = 0;
  private next = 0;
  version = 0;

  touch(id: string) {
    this.stamps.set(id, ++this.serial);
    const tile = this.tiles.get(id);
    if (tile) delete tile.privateView;
  }
  /** Reuse unchanged paid designs, production and imprints across adjacent health updates. */
  privateState(owner: string, estate: Estate) {
    const tile = this.tiles.get(owner);
    if (!tile) return structuredClone(estate);
    return (tile.privateView ??= structuredClone(estate));
  }
  stamp(id: string) {
    return this.stamps.get(id);
  }
  remove(id: string) {
    this.due.delete(id);
    this.stamps.delete(id);
    if (this.tiles.delete(id)) this.dirty = true;
  }
  refresh(save: FrontierSave, seed: number, now: number) {
    const { estate, owner, name } = save;
    const due = workUntil(seed, estate, now);
    this.due.set(owner, Math.min(due, estate.ruins?.ruinsUntil ?? Infinity));
    this.stamps.set(owner, ++this.serial);
    this.version++;
    const c = estate.castle,
      at = c ?? estate.ruins;
    const old = this.tiles.get(owner);
    if (!at) {
      if (this.tiles.delete(owner)) this.dirty = true;
      return;
    }
    const jobs = new Map(c?.jobs.map((j) => [j.part, j]));
    const pieces = c?.parts.map((p) => display(p, jobs.get(p.id))) ?? [];
    const { id, x, y, z, level, ruinsUntil } = at;
    const claim: Holding = {
      id,
      owner,
      x,
      y,
      z,
      level,
      name,
      parts: pieces,
      geometry: this.version,
      hp: c?.hp ?? 0,
      maxHp: c?.maxHp ?? 0,
      ...(ruinsUntil ? { ruinsUntil } : {}),
    };
    const towers: Tower[] = [];
    const prior = new Map(old?.towers.map((t) => [t.component, t.id]));
    if (c)
      for (const p of c.parts)
        if (p.defense && !p.unfinished && p.hp > 0) {
          const t = weaponAt(c, p, prior.get(p.id) ?? --this.next).view;
          t.component = p.id;
          t.hero = '';
          t.spent = 0;
          towers.push(t);
        }
    this.tiles.set(owner, { claim, towers });
    this.dirty = true;
  }
  holding(owner: string) {
    return this.tiles.get(owner)?.claim;
  }
  /** Alter a detached display row only when its hit points change. Existing baselines stay immutable. */
  damage(save: FrontierSave, changes: ReadonlyMap<number, number>, removed: ReadonlySet<number>) {
    const c = save.estate.castle,
      tile = this.tiles.get(save.owner);
    if (!c || !tile) return;
    const claim = tile.claim;
    if (!changes.size && claim.hp === c.hp) return;
    const parts = health(claim.parts, changes);
    if (removed.size) {
      this.dirty = true;
      this.version++;
      tile.towers = tile.towers.filter((t) => !removed.has(t.component!));
    }
    tile.claim = { ...claim, hp: c.hp, parts, geometry: removed.size ? this.version : claim.geometry };
    const old = tile.privateView;
    if (old?.castle) {
      const prior = old.castle;
      const next = { ...prior, hp: c.hp, parts: health(prior.parts, changes) };
      if (removed.size) {
        next.lost = prior.lost.concat(structuredClone(c.lost.slice(prior.lost.length)));
        next.stock = structuredClone(c.stock);
      }
      tile.privateView = { ...old, castle: next };
    }
    this.stamps.set(save.owner, ++this.serial);
  }
  step(arena: Arena, saves: Map<string, FrontierSave>, now: number) {
    for (const [id, due] of this.due) {
      if (due > now) continue;
      const save = saves.get(id);
      if (save) this.refresh(save, arena.config.seed, now);
    }
    this.sync(arena);
  }
  sync(arena: Arena) {
    if (!this.dirty) return;
    this.dirty = false;
    const claims = [];
    this.area.clear();
    for (const tile of this.tiles.values()) {
      this.area.insert(tile, tile.claim);
      claims.push(tile.claim);
    }
    arena.physics.update(occupy(arena.scene, claims, [...this.towns.values()]));
  }
  nearby(p: Cell) {
    const claims: Holding[] = [],
      towers: Tower[] = [];
    const range = field.view + castleRules.reserve;
    for (const { claim: c, towers: rows } of this.area.nearby(p, range)) {
      const distance = Math.hypot(c.x - p.x, c.z - p.z);
      if (distance > range) continue;
      if (distance > field.view + cores[c.level - 1].radius) {
        claims.push({ ...c, parts: [], geometry: -c.geometry });
        continue;
      }
      claims.push(c);
      for (const row of rows) if (Math.hypot(row.x - p.x, row.z - p.z) < field.view) towers.push(row);
    }
    return { claims, towers };
  }
}
