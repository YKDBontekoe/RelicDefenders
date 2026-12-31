import { facility } from './services';
import { onBridge } from '../../content/frontier/passages';
import type { Travel, Exploration } from './roads';
import { defenses } from '../../content';
import type { Castle, Estate, Component, Territory } from '../../content/frontier/estate';
import { cores, castleRules as rules, specification, type Design } from '../../content/frontier/rules';
import {
  BuildingSite,
  footprint,
  anchor,
  absolute,
  landProblem,
  metres,
  relocationProblem,
} from '../../content/frontier/placement';
import {
  hireCost,
  invested,
  nextTier,
  purchasePrice,
  repairPriority,
  repairQuote,
  salvage,
} from '../../content/frontier/economy';
import { requireRule } from '../../content/rule';
import type { EstateAccount } from '../../progression/types';
import type { HeroBuild, FrontierIntent, Player, FrontierSave } from '../types';
import { within } from '../arena';
import { freshLink, blueprintTool, weaponAt } from './armory';
import { accrue, project, siteFor, workUntil, plan } from './work';

type Claim = Extract<FrontierIntent, { type: 'claim' | 'relocate' }>;
type Order = Extract<FrontierIntent, { type: 'order' }>['pieces'][number];
/** All inputs except the parsed intent come from the locked profile and current live simulation. */
export interface BuildContext {
  seed: number;
  now: number;
  actor: Player;
  deck: HeroBuild[];
  save: FrontierSave;
  profile: EstateAccount;
  occupied: Territory[];
  identity: string;
}

function claim(ctx: BuildContext, action: Claim) {
  const {
    save: { estate: e, owner, battle },
    profile,
    actor,
    seed,
    now,
  } = ctx;
  const at = anchor(seed, action);
  requireRule(!battle, 'Finish your siege first.');
  requireRule(within(actor, at, rules.reach) && metres(actor, at) > 2.1, 'Place the core a few steps away.');
  const problem = landProblem(seed, at, ctx.occupied, owner);
  requireRule(!problem, problem);
  const c = e.castle;
  if (action.type === 'claim') {
    requireRule(!c, 'You already own a castle.');
    if (e.ruins)
      requireRule(metres(e.ruins, at) < 0.1, 'Reclaim your ruins or wait for the reservation to expire.');
    const { cost, hp } = cores[0];
    profile.spend(cost);
    const reclaiming = !!e.ruins;
    if (reclaiming) e.history.rebuilt += cost;
    e.castle = {
      ...at,
      id: ctx.identity,
      owner,
      level: 1,
      hp,
      maxHp: hp,
      cost,
      parts: [],
      jobs: [],
      lost: [],
      stock: {
        gold: 0,
        essence: 0,
        crystals: 0,
        materials: Array.from({ length: profile.regions }, () => 0),
      },
    };
    delete e.ruins;
    if (reclaiming)
      return e.beforeSiege?.pieces.length || e.auto?.pieces.length
        ? 'Core reclaimed. Preview your lost castle at the core.'
        : 'Core reclaimed. Use Build to add defenses.';
    return 'Castle founded. Use Build to place your first wall.';
  }
  requireRule(c, 'Establish a castle first.');
  requireRule(
    !e.relocated || now - e.relocated >= rules.moveCooldown,
    'The relocation cooldown is still active.',
  );
  requireRule(metres(c, at) > 1, 'That is already your territory.');
  const issue = relocationProblem(seed, c, at);
  requireRule(!issue, issue);
  profile.spend(Math.ceil(invested(c) * rules.relocation));
  for (const p of c.parts) accrue(seed, c, p, now);
  Object.assign(c, at);
  e.relocated = now;
  return 'Castle relocated. All structures and work orders moved together.';
}

function designFrom(order: Order): Design {
  const { kind, x, y, z, yaw, defense, variant } = order;
  return {
    kind,
    x,
    y,
    z,
    yaw,
    tier: 1,
    ...(defense ? { defense: freshLink(defense) } : {}),
    ...(variant != null ? { variant } : {}),
  };
}

function verify(ctx: BuildContext, piece: Design) {
  const spec = specification(piece);
  requireRule(spec.level <= ctx.save.estate.knowledge, 'Upgrade your core to learn this design.');
  if (spec.group === 'Prize')
    requireRule(ctx.save.estate.rewards.includes(piece.kind), 'Unlock this prize first.');
  if (piece.kind === 'trophy' && piece.display != null)
    requireRule(ctx.profile.trophy(piece.display), 'Defeat this boss to display its trophy.');
  const link = piece.defense;
  if (link) {
    const def = defenses[link.kind];
    requireRule(def && (def.surface === 'any' || def.surface === link.surface), 'Invalid mounting surface.');
  }
}

function purchase(ctx: BuildContext, c: Castle, items: Design[], rebuild = false, limit?: number) {
  const {
    actor,
    profile,
    save: { estate: e },
  } = ctx;
  const site = new BuildingSite(ctx.seed, c, c.parts);
  const plan = rebuild ? site.rebuildOrder(items, actor) : undefined;
  if (plan) requireRule(!plan.issue, plan.issue);
  let sum = 0;
  const tools = new Map<string, ReturnType<typeof blueprintTool>>();
  for (const piece of plan?.pieces ?? items) {
    verify(ctx, piece);
    if (!rebuild) {
      const problem = site.problem(piece, actor);
      requireRule(!problem, problem);
      requireRule(within(actor, absolute(c, piece), rules.reach), 'Move closer to the construction site.');
      site.insert(piece);
    }
    const link = piece.defense;
    let source;
    if (link) {
      const key = link.hero + '/' + link.kind;
      source = tools.get(key) ?? blueprintTool(profile, link, ctx.deck);
      tools.set(key, source);
    }
    const cost = purchasePrice(piece, source?.price);
    sum += cost;
    requireRule(limit == null || sum <= limit, 'Rebuild price increased. Check the new quote.');
    requireRule(sum <= profile.gold, 'Not enough gold for the complete order.');
    const placed = siteFor(e, c, piece, cost, source?.imprint);
    if (link) placed.hp = placed.maxHp = weaponAt(c, placed, 0).view.maxHp;
    else
      for (let tier = 1; tier < placed.tier; tier++)
        placed.hp = placed.maxHp = Math.round(placed.maxHp * 1.25);
  }
  profile.spend(sum);
  if (rebuild) {
    e.history.rebuilt += sum;
    if (ctx.save.battle) ctx.save.battle.rebuilt += sum;
  }
  return 'Ordered ' + items.length + ' · ' + sum + ' gold';
}

function queue(ctx: BuildContext, c: Castle, action: Extract<FrontierIntent, { type: 'queue' }>) {
  const index = c.jobs.findIndex((j) => j.id === action.id);
  const job = c.jobs[index];
  requireRule(job && !job.worker, 'Only waiting orders can be changed.');
  const jobs = c.jobs;
  const first = jobs.findIndex((j) => !j.worker);
  jobs.splice(index, 1);
  if (action.move === 'cancel') {
    requireRule(!ctx.save.battle, 'Wait until after the siege to cancel an order.');
    if (job.task === 'build') {
      const item = c.parts.find((p) => p.id === job.part);
      requireRule(item && item.unfinished && item.hp === item.maxHp, 'Damaged sites cannot be refunded.');
      c.parts = c.parts.filter((p) => p.id !== job.part);
    }
    ctx.profile.credit({ gold: job.paid });
    return 'Order cancelled · ' + job.paid + ' gold returned';
  }
  const to =
    action.move === 'first'
      ? first
      : action.move === 'last'
        ? jobs.length
        : action.move === 'up'
          ? Math.max(first, index - 1)
          : Math.min(jobs.length, index + 1);
  jobs.splice(to, 0, job);
  return 'Builder queue updated.';
}

function improve(ctx: BuildContext, c: Castle, id: number, branch?: number) {
  const {
    profile,
    save: { estate: e },
  } = ctx;
  requireRule(!c.jobs.some((j) => j.part === id), 'Already under construction.');
  if (!id) {
    const next = cores[c.level];
    requireRule(next, 'The core is at its maximum level.');
    requireRule(within(c, ctx.actor, rules.service), 'Approach your core to upgrade it.');
    profile.spend(next.cost);
    project(e, c, 0, 'core', next.cost, next.seconds);
    return 'Core upgrade queued.';
  }
  const p = c.parts.find((q) => q.id === id);
  requireRule(p && p.tier < rules.levels, 'Select a structure below maximum tier.');
  if (p.defense && p.tier === 2) requireRule(branch != null && branch < 2, 'Choose a specialization.');
  if (p.defense && p.tier === 4) requireRule(branch != null, 'Choose an evolution.');
  const cost = nextTier(p);
  profile.spend(cost);
  project(e, c, p.id, 'upgrade', cost, specification(p).seconds).branch = branch;
  return 'Upgrade queued · ' + cost + ' gold';
}

function repair(ctx: BuildContext, c: Castle, ids: number[] | 'affordable', limit?: number) {
  const {
    save: { battle, estate: e },
    profile,
  } = ctx;
  requireRule(!battle?.risks.includes('noRepairs'), 'Repairs are disabled for this siege.');
  const requested = ids === 'affordable' ? undefined : new Set(ids);
  const pending = new Set(c.jobs.map((j) => j.part));
  const targets: (Castle | Component)[] = [c, ...c.parts];
  targets.sort(repairPriority);
  let total = 0,
    count = 0;
  for (const p of targets) {
    const id = typeof p.id === 'number' ? p.id : 0;
    if (pending.has(id) || (requested && !requested.has(id)) || p.hp >= p.maxHp) continue;
    const { cost, missing, duration } = repairQuote(p);
    if (!requested && cost + total > profile.gold) continue;
    total += cost;
    count++;
    const order = project(e, c, id, 'repair', cost, duration);
    order.restore = missing;
    order.restoreDiscount = Math.min(missing, p.discount ?? 0);
    if (battle) delete battle.missing[id];
  }
  requireRule(!requested || count === requested.size, 'A selected structure changed.');
  requireRule(count > 0, 'No affordable repairs available.');
  requireRule(limit == null || total <= limit, 'Repair cost increased. Check the new quote.');
  profile.spend(total);
  e.history.repairs += total;
  if (battle) battle.repairs += total;
  return 'Repairing ' + count + ' · ' + total + ' gold';
}

function collect(ctx: BuildContext, c: Castle) {
  const { seed, now, profile } = ctx;
  requireRule(
    within(c, ctx.actor, rules.service) ||
      c.parts.some(
        (p) => !p.unfinished && p.kind === 'store' && within(ctx.actor, absolute(c, p), rules.service),
      ),
    'Collect at the core or a finished storehouse.',
  );
  for (const p of c.parts) accrue(seed, c, p, now);
  let collected = 0;
  for (const key of ['gold', 'essence', 'crystals'] as const) {
    const amount = Math.floor(c.stock[key]);
    c.stock[key] -= amount;
    profile.credit({ [key]: amount });
    collected += amount;
  }
  c.stock.materials.forEach((value, i) => {
    const amount = Math.floor(value);
    profile.credit({ region: i, quantity: amount });
    c.stock.materials[i] -= amount;
    collected += amount;
  });
  requireRule(collected, 'Production is still accumulating.');
  return 'Collected ' + collected + ' resources.';
}

function edit(
  ctx: BuildContext,
  c: Castle,
  action: Extract<FrontierIntent, { type: 'gate' | 'move' | 'demolish' | 'priority' }>,
) {
  const p = c.parts.find((p) => p.id === action.id);
  requireRule(p && !p.unfinished, 'Choose a completed component.');
  if (action.type === 'priority') {
    requireRule(p.defense, 'Choose a defense.');
    p.defense.priority = action.priority;
    return 'Defense targeting changed.';
  }
  if (action.type === 'gate') {
    requireRule(['gate', 'gatehouse', 'door', 'drawbridge'].includes(p.kind), 'Select a door or gate.');
    if (p.kind === 'drawbridge') {
      requireRule(
        !onBridge(footprint(c, p), p.yaw, ctx.actor),
        'Step off the drawbridge and clear its path.',
      );
      p.open = p.open ? undefined : true;
      return p.open ? 'Drawbridge raised.' : 'Drawbridge lowered.';
    }
    p.open = p.open ? undefined : true;
    return p.open ? 'Passage opened.' : 'Passage closed.';
  }
  requireRule(!ctx.save.battle, 'Dismantling and moving are unavailable during a siege.');
  requireRule(!c.jobs.some((j) => j.part === p.id), 'Finish work on this piece first.');
  const others = c.parts.filter((q) => q !== p);
  accrue(ctx.seed, c, p, ctx.now);
  if (action.type === 'demolish') {
    c.parts = others;
    const refund = salvage(p);
    ctx.profile.credit({ gold: refund });
    return 'Dismantled · ' + refund + ' gold returned';
  }
  const { x, y, z, yaw } = action;
  const to = { ...p, x, y, z, yaw };
  requireRule(within(ctx.actor, absolute(c, to), rules.reach), 'Move closer to the new site.');
  const problem = new BuildingSite(ctx.seed, c, others).problem(to, ctx.actor);
  requireRule(!problem, problem);
  Object.assign(p, { x, y, z, yaw });
  return 'Moved ' + specification(p).name + '.';
}

function plans(
  e: Estate,
  action: Extract<FrontierIntent, { type: 'renamePlan' | 'deletePlan' | 'savePlan' }>,
) {
  if (action.type === 'savePlan') {
    requireRule(e.castle && e.castle.parts.length, 'Build something before saving a design.');
    requireRule(e.plans.length < rules.plans, 'Remove a design to make room.');
    e.plans.push(plan(e.castle, e.next++, action.name));
    return 'Blueprint saved.';
  }
  const current = e.plans.find((p) => p.id === action.id);
  requireRule(current, 'Select a saved blueprint.');
  if (action.type === 'deletePlan') {
    e.plans = e.plans.filter((p) => p !== current);
    return 'Blueprint removed.';
  }
  current.name = action.name;
  return 'Blueprint renamed.';
}

type ConstructionIntent = Exclude<
  FrontierIntent,
  | Travel
  | Exploration
  | {
      type:
        | 'circuit'
        | 'finishCircuit'
        | 'survey'
        | 'plunder'
        | 'siege'
        | 'reinforce'
        | 'advance'
        | 'secure'
        | 'emergency';
    }
>;
function orders(ctx: BuildContext, c: Castle, a: Exclude<ConstructionIntent, Claim>) {
  const { estate: e, battle } = ctx.save;
  switch (a.type) {
    case 'hire': {
      ctx.profile.spend(hireCost(e.builders));
      e.builders++;
      return 'Builder hired.';
    }
    case 'savePlan':
    case 'deletePlan':
    case 'renamePlan':
      return plans(e, a);
    case 'collect':
      return collect(ctx, c);
    case 'facility':
      return facility(ctx, c, a);
    case 'gate':
    case 'move':
    case 'priority':
    case 'demolish':
      return edit(ctx, c, a);
    case 'repair':
      return repair(ctx, c, a.ids, a.limit);
    case 'queue':
      return queue(ctx, c, a);
    case 'upgrade':
      return improve(ctx, c, a.id, a.branch);
    case 'replace': {
      const [piece] = c.lost.splice(a.index, 1);
      requireRule(piece, 'Select a destroyed structure.');
      return purchase(ctx, c, [piece], true);
    }
    case 'rebuild': {
      const source =
        a.id === 'preSiege' ? e.beforeSiege : a.id === 0 ? e.auto : e.plans.find((p) => p.id === a.id);
      requireRule(
        !battle && source?.pieces.length && !c.parts.length,
        'Rebuild on an empty castle outside a siege.',
      );
      requireRule(c.level >= source.level, 'Upgrade your core to fit this design.');
      return purchase(ctx, c, source.pieces, true, a.limit);
    }
    case 'order':
      return purchase(ctx, c, a.pieces.map(designFrom));
  }
}

/** Apply to a detached estate and transaction-local profile. The caller publishes only committed copies. */
export function construct(ctx: BuildContext, action: ConstructionIntent) {
  const { save, profile, actor } = ctx;
  const { estate: e, battle } = save;
  requireRule(
    actor.id === save.owner && profile.id === save.owner && profile.realm === 'eternal',
    'Only the castle owner can do that.',
  );
  requireRule(
    actor.state === 'alive' && actor.connected && actor.riding == null,
    'Stand here on foot to manage your castle.',
  );
  workUntil(ctx.seed, e, ctx.now);
  if (action.type === 'claim' || action.type === 'relocate') return claim(ctx, action);
  if (action.type === 'deletePlan' || action.type === 'renamePlan') return plans(e, action);
  const c = e.castle;
  requireRule(
    c && c.owner === actor.id && metres(c, actor) <= cores[c.level - 1].radius,
    'Stand inside your own territory.',
  );
  requireRule(
    !battle?.combat || action.type === 'gate' || action.type === 'priority',
    'Wait for the preparation interval.',
  );
  if (battle?.risks.includes('noBuilding'))
    requireRule(
      !['order', 'replace', 'upgrade', 'rebuild'].includes(action.type),
      'New construction is disabled.',
    );
  const message = orders(ctx, c, action);
  workUntil(ctx.seed, e, ctx.now);
  if (
    action.type === 'demolish' ||
    (c.parts.length && ['order', 'queue', 'move', 'priority', 'replace', 'rebuild'].includes(action.type)) ||
    (action.type === 'facility' && ['display', 'trophy'].includes(action.service.type))
  )
    e.auto = plan(c, 0, 'Current layout');
  return message;
}
