import { EnemyId } from '../../content';
import { field, biomes, type Site } from '../../content/frontier/land';
import { FieldGrid } from '../../content/frontier/grid';
import { roadRules } from '../../content/frontier/roads';
import { cores } from '../../content/frontier/rules';
import { excursions as rules, patrol } from '../../content/frontier/encounters';
import type { Estate, Holding } from '../../content/frontier/estate';
import type { EstateAccount } from '../../progression/types';
import { requireRule } from '../../content/rule';
import { type Arena, type EnemyState, type Member, at, within, alive } from '../arena';
import { bodyAt, HZ } from '../move';
import { dropLate } from '../catchup';
import { revive } from '../party';
import { runEnemies } from '../ai';
import { recallPet, tickPets } from '../companions';
import { tickZones } from '../encounters';
import { spawn } from '../spawn';
import { Pursuit } from './pursuit';
import { stampVisit, reportDeed } from './errands';

interface Seat {
  member: Member;
  arena: Arena;
  combatUntil: number;
}
type Company = {
  place: Site;
  roster: Set<EnemyState>;
  helpers: Map<string, number>;
  cleared?: number;
  seen: number;
};
type Sighting = { sites: Site[]; castles: Holding[]; p: Member['view'] };
// The pickup can sit beside a landmark. Keep the patrol's reward from its original coordinates.
type Cache = { site: Site; prize: NonNullable<ReturnType<typeof patrol>>; until: number };

/** A hostile marker is only meaningful where its encounter is allowed to activate. */
export function protectedPlace(q: Site, castles: Holding[], sites: Site[]) {
  return (
    Math.hypot(q.x, q.z) < rules.crossroads + 17 ||
    Math.max(Math.abs(q.x), Math.abs(q.z)) > field.bounds - 45 ||
    castles.some((c) => within(c, q, cores[c.level - 1].radius + rules.fortMargin)) ||
    sites.some((t) => (t.kind === 'settlement' || t.kind === 'stone') && within(t, q, rules.sanctuary))
  );
}

/** The roaming arena has no castle structures or objectives. Its only damageable allies are live travelers.
 * Each company sleeps with its last visitor. Paid caches use a separate, durable per-player receipt. */
export class Wilderness {
  private paths = new Pursuit();
  private guards = new Map<string, Company>();
  private homes = new WeakMap<EnemyState, Company>();
  private prizes = new Map<string, Cache[]>();
  private grid = new FieldGrid<EnemyState>(12);
  constructor(
    private a: Arena,
    private travelers: Map<string, Seat>,
  ) {
    a.frontier = {
      candidates: (origin, radius) => this.grid.nearby(origin, radius),
      allies: () => [],
      canPursue: (enemy, hero) => this.canPursue(enemy, hero),
      target: (enemy, hero) => this.target(enemy, hero),
      engaged: (member, enemy) => this.engaged(member, enemy),
      fallen: (member) => {
        recallPet(a, member);
        member.view.state = 'dead';
        member.view.timer = rules.respawn * HZ;
      },
      killed: (enemy) => this.killed(enemy),
    };
  }
  private canPursue(e: EnemyState, m: Member) {
    const group = this.homes.get(e),
      v = m.view;
    const near = e.hunting || e.view.boss >= 0 ? rules.leash : rules.aggro;
    return (
      !!group &&
      within(v, group.place, rules.leash) &&
      within(e.view, v, near) &&
      Math.hypot(v.x, v.z) > rules.crossroads
    );
  }
  private target(enemy: EnemyState, m?: Member) {
    const a = this.a,
      v = enemy.view;
    const group = this.homes.get(enemy);
    if (!group) return;
    const lure = enemy.taunt > 0 ? enemy.lure?.view : undefined;
    // A companion double can draw a guard, but cannot pull it out of its camp or into town.
    const drawn =
      lure &&
      ('hp' in lure
        ? lure.hp > 0
        : lure.state === 'alive' && lure.connected && a.members.get(lure.id)?.view === lure) &&
      within(lure, v, 12) &&
      within(lure, group.place, rules.leash) &&
      Math.hypot(lure.x, lure.z) > rules.crossroads;
    const p = drawn ? lure : m?.view;
    enemy.hunting = !!p;
    if (p) {
      if (within(p, v, enemy.reach + 0.45) && a.physics.clear(at(v, 0.68), at(p, 0.77)))
        return { at: p, attack: p.id };
      return { at: this.paths.next(a, enemy, p) };
    }
    const q = group.place;
    const width = q.kind === 'boss' ? 3 : q.kind === 'fort' ? 9 : 13;
    const theta = enemy.serial * 2.39996 + a.tick / (HZ * (width * 0.69));
    const x = q.x + width * Math.sin(theta),
      z = q.z + width * Math.cos(theta);
    return { at: this.paths.next(a, enemy, { x, y: a.nav.height(x, z), z }) };
  }
  private engaged(m: Member, enemy?: EnemyState) {
    const a = this.a,
      p = m.view,
      seat = this.travelers.get(p.id);
    if (!seat || seat.arena !== a || seat.member !== m || enemy?.view.kind === EnemyId.TrainingDummy) return;
    seat.combatUntil = a.tick + rules.peace * HZ;
    if (p.riding != null) {
      delete p.riding;
      dropLate(m);
    }
    if (!enemy) return;
    const group = this.homes.get(enemy);
    if (group) {
      group.helpers.set(p.id, a.tick);
      enemy.hunting = true;
    }
  }
  private killed(enemy: EnemyState) {
    const group = this.homes.get(enemy);
    if (!group || !group.roster.delete(enemy) || group.roster.size) return;
    const a = this.a,
      q = group.place;
    group.cleared = a.tick;
    const prize = patrol(a.config.seed, q)!;
    for (const [id, tick] of group.helpers) {
      const m = a.members.get(id);
      if (!m?.view.connected || tick < a.tick - HZ * 45 || !within(m.view, q, 58)) continue;
      const list = this.prizes.get(id) ?? [];
      const site = { ...q, name: prize.name };
      if (q.signal === 'distress') site.x += 3.8;
      if (q.kind === 'hollow' || q.kind === 'ruins') site.z -= 3.8;
      site.y = a.nav.height(site.x, site.z);
      const cache = { site, prize, until: a.tick + HZ * rules.cache };
      this.prizes.set(id, [cache, ...list.filter((r) => r.site.id !== q.id)].slice(0, 12));
    }
    group.helpers.clear();
    a.fx('spark', q, 3, 36, { element: 3 });
  }
  private deploy(group: Company) {
    const a = this.a,
      q = group.place;
    const force = patrol(a.config.seed, q)!;
    for (const [i, kind] of force.pack.entries()) {
      const direction = (2 * Math.PI * i) / force.pack.length;
      const at = { x: q.x + 3.75 * Math.sin(direction), z: q.z + 3.75 * Math.cos(direction), y: q.y };
      const e = spawn(a, kind, 0, force.boss, !!force.elite && i === 0, a.nav.nearest(at));
      group.roster.add(e);
      this.homes.set(e, group);
    }
    // An ambient guardian does not take control of every spectator's camera or stop distant fights.
    a.world.bossIntro = 0;
    group.cleared = undefined;
  }
  private activate({ sites, castles, p }: Sighting) {
    const a = this.a;
    for (const q of sites) {
      let g = this.guards.get(q.id);
      if (
        !within(p, q, g ? rules.sleep : rules.wake) ||
        !patrol(a.config.seed, q) ||
        protectedPlace(q, castles, sites)
      )
        continue;
      if (!g) {
        g = { place: q, roster: new Set(), helpers: new Map(), seen: a.tick };
        this.guards.set(q.id, g);
        this.deploy(g);
      } else if (g.cleared != null && a.tick - g.cleared >= rules.reset * HZ && !within(p, q, 21))
        this.deploy(g);
      g.seen = a.tick;
    }
  }
  /** Travelers can see a quiet battlefield. Only the contributor's private state includes spoils. */
  publicSite(site: Site): Site {
    if (this.guards.get(site.id)?.cleared == null) return site;
    if (site.signal) return { ...site, signal: 'rescued', name: 'Rescued caravan' };
    // A shrine or hidden cache still has its original interaction after the patrol falls.
    return site.kind === 'ruins' || site.kind === 'hollow' ? site : { ...site, cleared: true };
  }
  awake(site: string) {
    return this.guards.has(site);
  }
  refresh(places: Iterable<Sighting>) {
    const a = this.a;
    for (const place of places) this.activate(place);
    for (const [id, g] of this.guards) {
      if (g.seen !== a.tick) {
        // An empty roster still holds the reset time. Briefly leaving a district cannot
        // respawn a group on top of its unclaimed cargo.
        const quiet = g.place.signal ? roadRules.stopSeconds : rules.reset;
        if (g.cleared != null && a.tick - g.cleared < quiet * HZ) continue;
        for (const e of g.roster) e.view.hp = 0;
        this.guards.delete(id);
      } else for (const [hero, tick] of g.helpers) if (tick < a.tick - 45 * HZ) g.helpers.delete(hero);
    }
    for (const [id, list] of this.prizes) {
      const live = list.filter((q) => q.until > a.tick);
      if (!live.length || !this.travelers.has(id)) this.prizes.delete(id);
      else if (live.length < list.length) this.prizes.set(id, live);
    }
  }
  private adopt(e: EnemyState) {
    for (const g of this.guards.values())
      if (g.cleared == null && within(g.place, e.view, 45)) {
        g.roster.add(e);
        this.homes.set(e, g);
        return;
      }
    e.view.hp = 0;
  }
  step() {
    const a = this.a;
    tickZones(a);
    this.grid.clear();
    for (const e of a.foes) {
      if (e.view.hp <= 0) continue;
      if (e.view.kind !== EnemyId.TrainingDummy && !this.homes.has(e)) this.adopt(e);
      this.grid.insert(e, e.view);
    }
    tickPets(a);
    runEnemies(a);
    for (const m of a.members.values()) {
      if (!m.view.connected || m.view.state !== 'dead' || --m.view.timer > 0) continue;
      const point = { ...field.spawn, y: a.nav.height(field.spawn.x, field.spawn.z) };
      Object.assign(m.view, bodyAt(a.nav.nearest(point)));
      dropLate(m);
      revive(a, m, undefined, true);
    }
  }
  private available(id: string, e: Estate, now: number) {
    return this.prizes
      .get(id)
      ?.filter((r) => r.until > this.a.tick && !(e.searched['hunt/' + r.site.id] > now));
  }
  rewards(id: string, e: Estate, now: number) {
    return this.available(id, e, now)?.map((r) => r.site);
  }
  claim(m: Member, e: Estate, p: EstateAccount, id: string, now: number) {
    const cache = this.available(p.id, e, now)?.find((r) => r.site.id === id);
    requireRule(
      cache && alive(m) && m.view.riding == null && within(m.view, cache.site, roadRules.reach),
      'Approach your own reward on foot.',
    );
    stampVisit(e, 'hunt/' + id, now);
    const { prize, site: q } = cache;
    p.credit({
      gold: prize.gold,
      essence: prize.essence,
      crystals: prize.crystals,
      region: biomes[q.biome].region,
      quantity: prize.materials,
    });
    return (
      prize.name +
      ' · +' +
      prize.gold +
      ' gold · +' +
      prize.materials +
      ' material' +
      (prize.essence ? ' · +' + prize.essence + ' Essence' : '') +
      (prize.crystals ? ' · +' + prize.crystals + ' Rift Crystals' : '') +
      reportDeed(this.a.config.seed, e, q, 'hunt')
    );
  }
}
