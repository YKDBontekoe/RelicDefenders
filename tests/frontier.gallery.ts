import { RegionId } from '../packages/content/ids';
import { BuildingSite } from '../packages/content/frontier/placement';
import { parts, type Design } from '../packages/content/frontier/rules';
import { plan, siteFor, workUntil } from '../packages/sim/frontier/work';
import { courtyard } from './frontier.courtyard';

/** Four real placements inside the keep, for staging an owner's earned trophy collection. */
export function galleryEstate(seed: number, owner: string, now: number, desk = false) {
  const e = courtyard(seed, owner, now);
  const c = e.castle!;
  const grid = new BuildingSite(seed, c, c.parts);
  if (desk) {
    const p: Design = { kind: 'cartography', x: 0, y: 0, z: 10, yaw: 0, tier: 1, variant: 1 };
    const issue = grid.problem(p);
    if (issue) throw Error('Desk · ' + issue);
    e.rewards.push('cartography');
    siteFor(e, c, p, parts.cartography.cost);
  }
  const awards = desk
    ? []
    : [RegionId.VerdantRuins, RegionId.EmberfallKeep, RegionId.FrostveilPass, RegionId.GalehookIsles];
  for (const [i, display] of awards.entries()) {
    const p: Design = {
      kind: 'trophy',
      display,
      x: -3.08 + 2.25 * i,
      y: 0,
      z: 10,
      yaw: Math.PI + ((i === 0 ? -1 : i === 3 ? 1 : 0) * Math.PI) / 12,
      tier: 1,
      variant: i,
    };
    const issue = grid.problem(p);
    if (issue) throw Error('Trophy ' + display + ' · ' + issue);
    grid.insert(p);
    siteFor(e, c, p, parts.trophy.cost);
  }
  workUntil(seed, e, now);
  workUntil(seed, e, now + 24000);
  e.auto = plan(c, 0, 'Current layout');
  e.position = { x: c.x - 0.83, z: c.z + 7.85 };
  return e;
}

/** A ceremonial entrance using the actual six unlocks, with both sides of the arch passable. */
export function victoryCourt(seed: number, owner: string, now: number) {
  const e = courtyard(seed, owner, now);
  const c = e.castle!;
  const gate = c.parts.find((q) => q.kind === 'gatehouse')!;
  gate.open = true;
  const grid = new BuildingSite(seed, c, c.parts);
  function add(
    kind: 'royal' | 'victory' | 'spire' | 'moon' | 'crown' | 'lion',
    x: number,
    z: number,
    y = 0,
    variant = 0,
  ) {
    const p: Design = { kind, x, y, z, yaw: Math.PI, tier: 1, variant };
    const issue = grid.problem(p);
    if (issue) throw Error(kind + ' · ' + issue);
    if (!e.rewards.includes(kind)) e.rewards.push(kind);
    grid.insert(p);
    siteFor(e, c, p, parts[kind].cost);
  }
  add('moon', 0, -20);
  add('lion', -3.23, -20.71);
  add('victory', 3.23, -20.71);
  for (const dir of [-1, 1]) {
    add('royal', 5.24 * dir, -19.93, 0, 2);
    add('spire', 6.98 * dir, -17.451);
    for (const x of [6, 10]) add('crown', dir * x, -15, 6.4);
  }
  workUntil(seed, e, now - 300000);
  workUntil(seed, e, now);
  if (c.jobs.length) throw Error('Award still under construction');
  e.auto = plan(c, 0, 'Current layout');
  e.position = { x: c.x, z: c.z - 28 };
  return e;
}
