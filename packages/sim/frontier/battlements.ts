import { siegeRules, siegeBearing, compass } from '../../content/frontier/siege';
import { specification } from '../../content/frontier/rules';
import { occupy } from '../../content/frontier/solids';
import { type Point } from '../../content/layout';
import type { Castle, Component } from '../../content/frontier/estate';
import { type Arena, type Structure, at } from '../arena';
import type { FrontierSave, BattleSave } from '../types';
import { accrue, design } from './work';
import { attach } from './armory';
import { Breach, impactPoint } from './breach';
import type { Settlements } from './settlements';

function damagePoint(
  test: (q: Point, padding: number) => boolean,
  hull: Point & { w: number; h: number; d: number },
) {
  const height = Math.min(1.2, hull.h / 2);
  const r = Math.min(1.5, Math.max(hull.w, hull.d) * 0.46);
  if (test(at(hull, height), r)) return true;
  if (hull.h > 2.45 && test(at(hull, hull.h - height), r)) return true;
  if (Math.max(hull.w, hull.d) > 2)
    for (const dir of [-1, 1]) {
      const x = hull.x + (hull.w > hull.d ? dir * hull.w * 0.36 : 0);
      const z = hull.z + (hull.w > hull.d ? 0 : dir * hull.d * 0.36);
      if (test({ x, y: hull.y + height, z }, r)) return true;
    }
  return false;
}
function damageMessage(part: Component, damage: string) {
  const name = specification(part).name + ' ' + damage;
  return Math.hypot(part.x, part.z) < 1 ? name : name + ' · ' + compass[siegeBearing(part.x, part.z)];
}
function destroyed(a: Arena, b: BattleSave, c: Castle, part: Component, now: number) {
  const where = { x: c.x + part.x, y: c.y + part.y, z: c.z + part.z };
  const { group } = specification(part);
  const timber =
    group === 'Interior' ||
    group === 'Production' ||
    ['rack', 'market', 'gate', 'door', 'drawbridge', 'bridge', 'floor', 'barricade', 'balcony'].includes(
      part.kind,
    );
  const rubble = part.kind === 'defense' || part.kind === 'forge' ? 'metal' : timber ? 'timber' : 'stone';
  const text = damageMessage(part, 'destroyed');
  if (
    ['gatehouse', 'gate', 'wall', 'drawbridge'].includes(part.kind) &&
    (!a.world.notice || a.world.noticeBoss === undefined)
  )
    a.announce(text, 84);
  a.fx('explosion', at(where, 1), 2.6, 22, {
    hostile: true,
    element: 0,
    rubble,
    text,
    owner: b.owner,
  });
  a.fx('spark', where, 1.8, 16, { hostile: true, element: 1 });
  if (part.kind !== 'defense') {
    // Save only the yield through the destruction time, then retire the source.
    part.hp = 1;
    accrue(a.config.seed, c, part, now);
    part.hp = 0;
  }
  c.lost.push(design(part));
  b.deaths[part.kind] = (b.deaths[part.kind] ?? 0) + 1;
  b.destroyedValue = (b.destroyedValue ?? 0) + part.cost;
}

/** Bind the original combat chassis to persistent components. Destroyed parts alone leave the
 * collision index. No supporting wall can erase a balcony or its independently paid weapons. */
export class Battlements {
  private geometry = 0;
  private components = new Map<number, Component>();
  private towers = new Map<number, Structure>();
  private changes = new Map<number, number>();
  private touched = new Set<number>();
  private reported = new Set<number>();
  private shell?: Breach;
  get breach() {
    return this.shell!;
  }
  get castle() {
    return this.save.estate.castle!;
  }
  get battle() {
    return this.save.battle!;
  }
  constructor(
    readonly a: Arena,
    private readonly towns: Settlements,
    private save: FrontierSave,
  ) {
    this.install(save, true);
  }
  install(save: FrontierSave, recovering = false) {
    this.save = save;
    const c = this.castle,
      b = this.battle,
      a = this.a;
    const tile = this.towns.holding(save.owner)!;
    if (this.geometry === tile.geometry) return;
    this.geometry = tile.geometry;
    a.scene.objectives = [at(c)];
    a.scene.routes = [0];
    a.world.objectives = [{ ...at(c), hp: c.hp, maxHp: c.maxHp, hit: 0 }];
    this.components = new Map(c.parts.map((p) => [p.id, p]));
    const previous = this.towers;
    const old = new Map(b.defenses.map((t) => [t.part, t]));
    this.towers = new Map();
    const owner = a.members.get(save.owner)!;
    const temporary = a.structures.filter((t) => t.view.temporary);
    a.clearTowers();
    for (const p of c.parts)
      if (p.defense && !p.unfinished && p.hp > 0) {
        const existing = previous.get(p.id);
        const saved = old.get(p.id);
        const t =
          existing && existing.view.tier === p.tier
            ? existing
            : attach(c, p, owner, recovering && saved ? saved.view.id : a.uid(), a.tick + (p.id % 4));
        if (!existing && saved && recovering) {
          const { damage, kills, disabled, aim, activated } = saved.view;
          Object.assign(t.view, { damage, kills, disabled, aim, activated });
          t.due = saved.due;
          t.boost = saved.boost ?? 0;
          t.tally = saved.tally;
          t.spunAt = saved.spunAt;
          t.sparkAt = saved.sparkAt;
          t.stoodWave = saved.stoodWave;
          t.focus = saved.focus;
          if (saved.soaked) {
            const pulses = new Map(saved.soaked);
            t.soaked = new WeakMap();
            for (const e of a.foes) {
              const count = pulses.get(e.serial);
              if (count) t.soaked.set(e, count);
            }
          }
        }
        t.view.component = p.id;
        t.view.hp = p.hp;
        t.view.priority = p.defense.priority;
        this.towers.set(p.id, t);
        if (!existing && !saved) a.addTower(t);
        else a.restoreTower(t);
      }
    for (const t of temporary) a.restoreTower(t);
    a.physics.update(occupy(a.scene, [tile]));
    if (this.shell) this.shell.rebuild(c);
    else this.shell = new Breach(a, c);
  }
  injury(test: (q: Point, padding: number) => boolean, amount: number, origin?: Point, radius?: number) {
    const c = this.castle,
      a = this.a;
    const factor = this.battle.risks.includes('specialists') ? siegeRules.structures : 1;
    if (c.hp > 0 && test(c, 1.25)) {
      const loss = Math.ceil(amount * 0.72 * factor);
      c.hp = Math.max(0, c.hp - loss);
      a.world.objectives[0].hp = c.hp;
      a.world.objectives[0].hit = 13;
      a.fx('spark', at(c, 1.8), 1.2, 15, { hostile: true, amount: loss });
    }
    this.touched.clear();
    const sphere = origin != null && radius != null;
    const targets = sphere ? this.breach.sites.nearby(origin, radius) : this.breach.surfaces;
    for (const q of targets) {
      const p = q.part;
      if (!p.hp || this.touched.has(p.id) || this.towers.has(p.id)) continue;
      if (sphere ? !test(impactPoint(q, origin), 0) : !damagePoint(test, q)) continue;
      this.touched.add(p.id);
      p.hp = Math.max(0, p.hp - Math.ceil(amount * factor));
      this.changes.set(p.id, p.hp);
    }
  }
  commit(now: number) {
    const c = this.castle;
    for (const [id, t] of this.towers) {
      const p = this.components.get(id)!;
      if (p.hp === t.view.hp) continue;
      p.hp = t.view.hp;
      this.changes.set(id, p.hp);
    }
    const removed = new Set<number>();
    for (const [id, hp] of this.changes) {
      const part = this.components.get(id)!;
      if (hp <= 0) {
        destroyed(this.a, this.battle, c, part, now);
        removed.add(id);
      } else if (hp < part.maxHp * siegeRules.warning && !this.reported.has(id)) {
        this.a.announce(damageMessage(part, 'near collapse'), 100);
        this.reported.add(id);
      }
    }
    if (removed.size) c.parts = c.parts.filter((p) => !removed.has(p.id));
    if (removed.size && c.jobs.some((j) => removed.has(j.part))) {
      for (const j of c.jobs)
        if (removed.has(j.part) && j.task === 'upgrade')
          this.battle.destroyedValue = (this.battle.destroyedValue ?? 0) + j.paid;
      c.jobs = c.jobs.filter((j) => !removed.has(j.part));
      this.towns.refresh(this.save, this.a.config.seed, now);
      this.install(this.save);
    } else {
      this.towns.damage(this.save, this.changes, removed);
      if (removed.size) {
        const tile = this.towns.holding(this.save.owner)!;
        this.geometry = tile.geometry;
        this.a.physics.update(occupy(this.a.scene, [tile]));
        this.breach.remove(removed, this.towers);
        for (const id of removed) {
          this.components.delete(id);
          this.towers.delete(id);
          this.reported.delete(id);
        }
      }
    }
    this.changes.clear();
  }
}
