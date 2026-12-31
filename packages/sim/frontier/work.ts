import { cores, specification, production, type Design } from '../../content/frontier/rules';
import { yieldInto } from '../../content/frontier/economy';
import type { Blueprint, Estate, Castle, Component, Project } from '../../content/frontier/estate';
import { refit } from './armory';

/** Plans contain no identity, payment, damage, timer, stat imprint or storage balance. */
export function design(p: Design): Design {
  const { kind, x, y, z, yaw, tier, defense, variant } = p;
  return {
    kind,
    x,
    y,
    z,
    yaw,
    tier,
    ...(defense ? { defense: { ...defense } } : {}),
    ...(variant !== undefined ? { variant } : {}),
    ...(p.display != null && (kind === 'rack' || kind === 'trophy') ? { display: p.display } : {}),
  };
}

/** Freeze the core requirements and independent layout so combat cannot mutate the owner's copy. */
export function plan(c: Castle, id: number, name: string): Blueprint {
  const { radius, height } = cores[c.level - 1];
  return { id, name, level: c.level, radius, height, pieces: c.parts.map(design) };
}

/** Bank elapsed fractional income before changing any of the factors in a worker's output. */
export function accrue(seed: number, c: Castle, p: Component, now: number) {
  if (!Object.hasOwn(production, p.kind) || p.unfinished) return;
  yieldInto(c.stock, seed, c, p, now);
  p.producedAt = now;
}

function finish(seed: number, e: Estate, c: Castle, job: Project, part: Component | undefined) {
  if (job.task === 'core') {
    const next = cores[c.level++];
    c.hp += next.hp - c.maxHp;
    c.maxHp = next.hp;
    c.cost += job.paid;
    delete c.discount;
    e.knowledge = Math.max(e.knowledge, c.level);
    return;
  }
  if (job.task === 'repair') {
    const target = job.part ? part : c;
    if (target && target.hp > 0) {
      const amount = job.restore ?? 0;
      target.hp = Math.min(target.maxHp, target.hp + amount);
      target.discount = Math.max(0, (target.discount ?? 0) - (job.restoreDiscount ?? amount));
    }
    return;
  }
  if (!part || part.hp <= 0) return;
  if (job.task === 'build') {
    delete part.unfinished;
    if (Object.hasOwn(production, part.kind)) part.producedAt = job.finish;
  } else {
    accrue(seed, c, part, job.finish);
    part.cost += job.paid;
    part.tier++;
    const missing = part.maxHp - part.hp;
    part.maxHp = part.defense ? refit(c, part, job.branch) : Math.round(part.maxHp * 1.25);
    part.hp = Math.max(1, part.maxHp - missing);
    delete part.discount;
  }
}

function start(job: Project, worker: number, when: number) {
  job.worker = worker;
  job.start = when;
  job.finish = when + job.seconds * 1000;
}

/** Resolve every elapsed handoff at its actual finish time. Idle workers begin newly submitted
 * work at now, never at the date of the previous visit. No per-second offline simulation. */
export function workUntil(seed: number, e: Estate, now: number) {
  const c = e.castle;
  if (e.ruins?.ruinsUntil && e.ruins.ruinsUntil <= now) delete e.ruins;
  if (!c || !c.jobs.length) return Infinity;
  const active = c.jobs.filter((j) => j.worker);
  const waiting = c.jobs.filter((j) => !j.worker);
  const busy = new Set(active.map((j) => j.worker));
  let cursor = 0;
  const parts = new Map(c.parts.map((p) => [p.id, p]));
  let changed = false;
  // A worker who was already occupied can finish multiple consecutive tasks during an absence.
  for (;;) {
    let i = -1;
    for (let j = 0; j < active.length; j++) {
      const current = active[j];
      if (
        current.finish <= now &&
        (i < 0 ||
          current.finish < active[i].finish ||
          (current.finish === active[i].finish && current.worker < active[i].worker))
      )
        i = j;
    }
    if (i < 0) break;
    const job = active[i];
    finish(seed, e, c, job, parts.get(job.part));
    if (job.task === 'upgrade' || job.task === 'core') changed = true;
    const next = waiting[cursor];
    if (next) {
      cursor++;
      start(next, job.worker, job.finish);
      active[i] = next;
    } else {
      active.splice(i, 1);
      busy.delete(job.worker);
    }
  }
  for (let worker = 1; worker <= e.builders && cursor < waiting.length; worker++) {
    if (busy.has(worker)) continue;
    const next = waiting[cursor++];
    start(next, worker, now);
    active.push(next);
  }
  c.jobs = [...active, ...waiting.slice(cursor)];
  // Leveling a bare reclaimed core to fit the saved plan must not erase it.
  if (changed && c.parts.length) e.auto = plan(c, 0, 'Current layout');
  return active.reduce((first, job) => Math.min(first, job.finish), Infinity);
}

/** Record a paid job. Assign workers once after the whole purchase has validated. */
export function project(
  e: Estate,
  c: Castle,
  part: number,
  task: Project['task'],
  paid: number,
  seconds: number,
) {
  const job: Project = { id: e.next++, part, task, paid, seconds, start: 0, finish: 0, worker: 0 };
  c.jobs.push(job);
  return job;
}

/** A paid structure has health immediately. Activation waits for the worker. */
export function siteFor(e: Estate, c: Castle, p: Design, paid: number, imprint?: Component['imprint']) {
  const spec = specification(p);
  const part: Component = {
    ...design(p),
    id: e.next++,
    hp: spec.hp,
    maxHp: spec.hp,
    cost: paid,
    unfinished: true,
    ...(imprint ? { imprint } : {}),
  };
  c.parts.push(part);
  project(e, c, part.id, 'build', paid, spec.seconds * p.tier);
  return part;
}
