import { BuildingSite, anchor, landProblem } from '../packages/content/frontier/placement';
import { cores, specification, type Design, type parts } from '../packages/content/frontier/rules';
import { emptyEstate, type Castle } from '../packages/content/frontier/estate';
import { plan, siteFor, workUntil } from '../packages/sim/frontier/work';
import { maps } from '../packages/content';

/** A furnished level-three gatehouse after a full day away. Every placement is checked by
 * the ordinary quote code and the worker queue runs at real production rates. Test data only. */
export function courtyard(seed: number, owner: string, now: number, bridge?: 'raised' | 'lowered') {
  const e = emptyEstate(),
    core = anchor(seed, { x: 0, z: 5 });
  const issue = landProblem(seed, core, []);
  if (issue) throw Error(issue);
  const hp = cores[2].hp;
  e.knowledge = 3;
  const c: Castle = (e.castle = {
    ...core,
    id: crypto.randomUUID(),
    owner,
    level: 3,
    hp,
    maxHp: hp,
    cost: cores.slice(0, 3).reduce((sum, q) => sum + q.cost, 0),
    jobs: [],
    parts: [],
    lost: [],
    stock: { gold: 0, essence: 0, crystals: 0, materials: maps.map(() => 0) },
  });
  const grid = new BuildingSite(seed, c);
  function add(kind: keyof typeof parts, x: number, z: number, y = 0, yaw = Math.PI, variant = 0) {
    const design: Design = { kind, x, y, z, yaw, variant, tier: 1 };
    const issue = grid.problem(design);
    if (issue) throw Error(kind + ' ' + x + ',' + z + ' · ' + issue);
    grid.insert(design);
    siteFor(e, c, design, specification(design).cost);
  }
  add('gatehouse', 0, -15);
  if (bridge) {
    add('drawbridge', 0, -21, 0, Math.PI);
    c.parts[0].open = true;
    if (bridge === 'raised') c.parts[1].open = true;
  }
  // A 6 m bastion and a 4 m watchtower leave 24 m of clear flank.
  // Fill the 26 m rear span with a central pair of stacked half walls.
  add('half', 0, 14);
  add('half', 0, 14, 1.6);
  for (const dir of [-1, 1]) {
    for (const x of [6, 10]) {
      add('reinforced', dir * x, -15);
      add('wall', dir * x, -15, 3.2);
    }
    add('bastion', dir * 15, -15);
    add('watch', dir * 15, 14);
    add('banner', dir * 15, -15, 9.6);
    add('banner', dir * 15, 14, 6.4);
    add('light', dir * (bridge ? 2.65 : 1.35), -18);
    add('light', dir * 2.7, -12);
    add('light', dir * 2.7, -5);
    for (const z of [-10, -6, -2, 2, 6, 10]) add('wall', dir * 15, z, 0, (dir * Math.PI) / 2);
    for (const x of [3, 7, 11]) add('wall', dir * x, 14);
  }
  add('rack', 0, -3.8);
  add('yard', -9, -6);
  add('market', 6, -8);
  add('forge', 6, -3);
  add('store', 9, 4);
  add('farm', -8, 6);
  add('lumber', -9, 24);
  add('mine', 9, 24);
  add('table', 2, 5);
  add('chair', 2, 6.5);
  add('chest', -1, 5);
  add('trophy', 4.5, 5);
  add('rug', 0, 8);
  for (const x of [-4, 0, 4]) add('window', x, 11);
  const before = now - 25 * 3600000;
  workUntil(seed, e, before);
  workUntil(seed, e, now);
  if (c.jobs.length) throw Error('Unfinished courtyard');
  e.auto = plan(c, 0, 'Current layout');
  e.position = { x: 0, z: -22 };
  return e;
}
