import { ModeId } from '../../content/ids';
import { invested, prepaidRepairs, openDamage, siegeDiscount } from '../../content/frontier/economy';
import { castleRules } from '../../content/frontier/rules';
import { biomeAt, biomes, type Cell } from '../../content/frontier/land';
import type { Castle, SiegeRecord } from '../../content/frontier/estate';
import {
  formationSeed,
  riskProblem,
  scout,
  siegeMultiplier,
  siegeRules as rules,
  waveGold,
} from '../../content/frontier/siege';
import { requireRule } from '../../content/rule';
import { blankReport, close, earnings, type Member, type Arena } from '../arena';
import { memberTimers } from '../timers';
import { recallPet } from '../companions';
import { HZ } from '../move';
import { rollLoot, crownShards } from '../rewards';
import type {
  BattleSave,
  DefenderSave,
  FieldGrant,
  FrontierSave,
  FrontierIntent,
  Spoils,
  Reward,
  Report,
} from '../types';
import { plan } from './work';

/** Neither the wallet nor the inventory changes before the owner explicitly secures the haul. */
function emptySpoils(): Spoils {
  return { gold: 0, essence: 0, crystals: 0, shards: 0, valor: 0, xp: 0, loot: [], plans: [], waves: 0 };
}

function participant(m: Member, b: BattleSave, known: FrontierSave['estate']['rewards']): DefenderSave {
  const hero = structuredClone(m.view);
  delete hero.petPost;
  const original = hero.deck.map((h) => h.maxHp);
  if (b.risks.includes('fragile'))
    for (const h of hero.deck) {
      h.maxHp = Math.ceil(h.maxHp * rules.fragile);
      h.hp = Math.min(h.hp, h.maxHp);
    }
  const lives = b.risks.includes('lastStand') ? 1 : rules.lives;
  return {
    hero,
    build: structuredClone(m.build),
    original,
    lives,
    score: blankReport(),
    earn: earnings(),
    timers: memberTimers(),
    spoils: emptySpoils(),
    knownPlans: rules.prizes.filter((kind) => known.includes(kind)),
    joined: b.wave,
    active: 0,
    baseline: 0,
    involved: 0,
    eligible: false,
  };
}
function fullLoss(c: Castle) {
  const paid = prepaidRepairs(c);
  const missing: Record<number, number> = { 0: openDamage(c, paid.get(0)) };
  for (const p of c.parts) if (p.hp < p.maxHp) missing[p.id] = openDamage(p, paid.get(p.id));
  return missing;
}

/** Start the first wave only in response to a confirmed, fresh request beside the owner's core. */
export function beginSiege(
  save: FrontierSave,
  owner: Member,
  intent: Extract<FrontierIntent, { type: 'siege' }>,
  id: string,
  land: number,
  tick: number,
  now: number,
) {
  const e = save.estate,
    c = e.castle,
    p = owner.view;
  const { difficulty: rank, risks } = intent;
  requireRule(
    !save.battle && c && save.owner === p.id && c.owner === p.id,
    'Only the owner can start a siege.',
  );
  requireRule(
    p.connected && p.state === 'alive' && p.riding == null && close(p, c, castleRules.service),
    'Approach your core on foot.',
  );
  const issue = riskProblem(risks);
  requireRule(!issue, issue);
  requireRule(
    !risks.includes('noRepairs') || !c.jobs.some((j) => j.task === 'repair'),
    'Finish current repairs first.',
  );
  requireRule(
    !risks.includes('noBuilding') || !c.jobs.some((j) => j.task !== 'repair'),
    'Finish current construction first.',
  );
  e.beforeSiege = plan(c, 0, 'Before the siege');
  const seed = formationSeed(land, c, e.history.started++);
  const scouting = scout(seed, 1, rank, risks, 1);
  const b: BattleSave = {
    id,
    owner: save.owner,
    format: 1,
    started: now,
    startingInvestment: invested(c),
    seed,
    rank,
    risks: [...risks],
    tick,
    combat: true,
    wave: 1,
    count: scouting.count,
    spawned: 0,
    waveTicks: 0,
    scouting,
    draws: 0,
    ticks: 0,
    remaining: 0,
    grace: rules.grace * HZ,
    intro: 0,
    enemies: [],
    shells: [],
    defenders: [],
    defenses: [],
    zones: [],
    kills: 0,
    bosses: 0,
    repairs: 0,
    rebuilt: 0,
    deaths: {},
    missing: fullLoss(c),
  };
  b.defenders.push(participant(owner, b, e.rewards));
  save.battle = b;
  return 'Siege begun. Protect your core.';
}

/** New defenders share only the waves they help clear. The current spawn count stays locked. */
export function reinforce(
  save: FrontierSave,
  m: Member,
  run: string,
  known: FrontierSave['estate']['rewards'],
) {
  const b = save.battle,
    c = save.estate.castle,
    p = m.view;
  requireRule(b && c && b.id === run && c.hp > 0, 'This siege has ended.');
  requireRule(p.connected && p.state === 'alive' && p.riding == null, 'Approach on foot to join.');
  requireRule(b.defenders.length < rules.defenders, 'All defender positions are occupied.');
  requireRule(!b.defenders.some((d) => d.hero.id === p.id), 'You are already defending this castle.');
  b.defenders.push(participant(m, b, known));
  return 'Defending ' + save.name + '’s castle. Participate to earn a personal share.';
}

/** Lock the next formation once, both for early starts and the automatic transition. */
export function advance(b: BattleSave, wave: number) {
  requireRule(!b.combat && b.wave === wave, 'The preparation interval has ended.');
  const eligible = b.defenders.filter((d) => d.hero.connected && d.lives > 0);
  const count = 1 + eligible.filter((d) => d.hero.id !== b.owner).length;
  b.wave++;
  b.scouting = scout(b.seed, b.wave, b.rank, b.risks, count);
  b.count = b.scouting.count;
  b.combat = true;
  b.spawned = b.waveTicks = b.remaining = 0;
  b.grace = rules.grace * HZ;
  for (const d of b.defenders) {
    d.active = 0;
    d.baseline = contribution(d.score);
  }
  return 'Wave ' + b.wave + ' · Brace for impact.';
}

/** A visitor needs both real activity and contribution, including support and control. */
function contribution(r: Report) {
  return r.damage + r.control * 0.35 + r.support + r.revives * 120;
}
function qualified(b: BattleSave, d: DefenderSave) {
  return (
    d.hero.id === b.owner ||
    (d.active >= rules.personalActivity * HZ && contribution(d.score) - d.baseline >= rules.contribution)
  );
}
/** Only the defended core determines local loot. Combat uses the shared field's pressure. */
function castleRegion(seed: number, core: Cell) {
  return biomes[biomeAt(seed, core.x, core.z)].region;
}
function gear(a: Arena, b: BattleSave, d: DefenderSave, m: Member, share: number, multiplier: number) {
  const pool = d.spoils;
  const {
    wave,
    scouting: { boss, major },
  } = b;
  const expected =
    (rules.gearChance + Math.min(3, wave * rules.gearGrowth) + (boss >= 0 ? 1 : 0) + (major ? 1 : 0)) *
    share *
    Math.sqrt(multiplier);
  const count = Math.floor(expected + a.streams.equipment(b.id + '/quantity', d.hero.id, wave) / 2 ** 32);
  const bonus = Math.min(300, Math.round((multiplier - 1) * 32 + wave * 1.6));
  const map = castleRegion(a.config.seed, a.world.objectives[0]);
  for (let n = 0; n < count; n++) {
    const signature = n === 0 ? boss : -1;
    const item = rollLoot(a, m, signature, bonus, b.id + '/siege', wave, n, {
      map,
      source: signature >= 0 ? 'boss' : 'wave',
      minimum: major ? 3 : boss >= 0 ? 2 : wave >= 10 ? 1 : 0,
    });
    item.party = b.defenders.filter((q) => q.eligible).map((q) => q.hero.id);
    pool.loot.push(item);
    b.draws++;
  }
  const chance =
    (Math.min(0.35, rules.prizeChance + wave * rules.prizeGrowth) + (major ? 0.65 : boss >= 0 ? 0.18 : 0)) *
    share;
  if (a.streams.secondary(b.id + '/prize', d.hero.id, wave) / 2 ** 32 < chance) {
    const choices = rules.prizes.filter((q) => !d.knownPlans?.includes(q) && !pool.plans.includes(q));
    if (choices.length)
      pool.plans.push(choices[a.streams.secondary(b.id + '/design', d.hero.id, wave) % choices.length]);
    else pool.essence += Math.floor(rules.prizeEssence * share);
  }
}
function earned(a: Arena, b: BattleSave, d: DefenderSave) {
  const { wave, rank, risks } = b,
    owner = d.hero.id === b.owner;
  const share = owner ? 1 : rules.helperRate;
  const pool = d.spoils;
  const multiplier = siegeMultiplier(rank, risks);
  if (d.pendingCores?.length) (pool.cores ??= []).push(...d.pendingCores);
  pool.gold += Math.floor(waveGold(wave, multiplier) * share);
  pool.essence += Math.floor((2 + wave * 0.4) * multiplier * share);
  pool.xp += Math.floor((32 + wave * 6) * multiplier * share);
  pool.waves++;
  d.involved++;
  const boss = b.scouting.boss;
  if (boss >= 0) {
    pool.crystals += Math.floor((b.scouting.major ? 4 : 2) * share * multiplier);
    pool.valor += Math.floor((b.scouting.major ? 8 : 4) * share * multiplier);
    pool.shards += Math.floor(crownShards(rank) * share);
    d.earn.bosses.push(boss);
  }
  gear(a, b, d, a.members.get(d.hero.id)!, share, multiplier);
}

/** End a wave at the closing kill. Hold all rolls privately through the ninety-second decision. */
export function cleared(a: Arena, b: BattleSave) {
  b.combat = false;
  b.remaining = rules.interval * HZ;
  delete b.healing;
  delete b.lightning;
  for (const d of b.defenders) d.eligible = qualified(b, d);
  for (const d of b.defenders) {
    if (d.eligible) earned(a, b, d);
    delete d.pendingCores;
    recallPet(a, a.members.get(d.hero.id)!);
    if (b.wave % rules.restoreEvery === 0 && d.lives < rules.lives) {
      d.lives++;
      if (d.hero.state === 'dead' && d.hero.timer < 0) d.hero.timer = 1;
    }
  }
  a.world.phase = 'prep';
  a.clearShots();
  a.zones.length = 0;
  a.world.effects = a.world.effects.filter((f) => !f.hostile);
  a.world.bossIntro = 0;
}

function grant(seed: number, c: Castle, b: BattleSave, d: DefenderSave): FieldGrant {
  const { gold, xp, crystals, essence, shards, valor, loot, plans } = d.spoils;
  const map = castleRegion(seed, c);
  const config = { mode: ModeId.Frontier, map, seed: b.seed, runId: b.id, difficulty: b.rank, modifiers: [] };
  const reward: Reward = {
    ...d.earn,
    key: 'castle',
    result: 'checkpoint',
    gold,
    xp,
    crystals,
    essence,
    shards,
    valor,
    loot,
    ...(d.spoils.cores?.length && { cores: d.spoils.cores }),
    playerId: d.hero.id,
    config,
    wave: b.wave,
    stats: d.score,
    heroes: d.build.map((h) => h.id),
    seconds: Math.ceil(b.ticks / HZ),
    partySize: b.defenders.length,
  };
  return { reward, plans };
}
function history(save: FrontierSave, b: BattleSave, lost: boolean, now: number) {
  const h = save.estate.history;
  const c = save.estate.castle!;
  const wave = b.wave - Number(b.combat),
    gold = lost ? 0 : b.defenders[0].spoils.gold;
  const multiplier = siegeMultiplier(b.rank, b.risks);
  const teammates = b.defenders.filter((d) => d.hero.id !== b.owner).map((d) => d.hero.name);
  const record: SiegeRecord = {
    id: b.id,
    date: Math.floor(now),
    wave,
    rank: b.rank,
    risks: b.risks,
    multiplier,
    gold,
    lost,
    defeated: b.kills,
    bosses: b.bosses,
    repairs: b.repairs,
    rebuilt: b.rebuilt,
    destroyed: Object.values(b.deaths).reduce((a, n) => a + n, 0) + (lost ? c.parts.length : 0),
    destroyedValue: (b.destroyedValue ?? 0) + (lost ? invested(c) : 0),
    teammates,
  };
  h.earnings += gold;
  h.best = Math.max(h.best, wave);
  h.secured += Number(!lost);
  h.defeats += Number(lost);
  h.kills += b.kills;
  h.bosses += b.bosses;
  h.multiplier = Math.max(h.multiplier, multiplier);
  h.profit = Math.max(h.profit, gold - b.repairs - b.rebuilt);
  h.records = [record, ...h.records].slice(0, castleRules.history);
  return record;
}

/** Resolve a detached checkpoint. A committed loss has no inventory grants and reserves only ruins. */
export function finishSiege(seed: number, save: FrontierSave, now: number, lost: boolean) {
  const e = save.estate,
    b = save.battle,
    c = e.castle;
  requireRule(b && c && (lost ? c.hp <= 0 : !b.combat && c.hp > 0), 'Wait for a completed wave to cash out.');
  const grants: FieldGrant[] = [];
  const record = history(save, b, lost, now);
  // The actual pre-siege snapshot may be empty when an owner retries with
  // just the reclaimed core. Their last build still lives in the auto slot.
  const bareRetry = !e.beforeSiege?.pieces.length && !c.parts.length && !!e.auto?.pieces.length;
  if (lost) {
    const { x, y, z, owner, id } = c;
    e.ruins = { x, y, z, owner, id, level: 1, ruinsUntil: Math.ceil(now) + castleRules.ruinsLifetime };
    if (!bareRetry) e.auto = e.beforeSiege;
    delete e.castle;
  } else {
    const paid = prepaidRepairs(c);
    for (const p of [c, ...c.parts]) {
      const id = typeof p.id === 'number' ? p.id : 0;
      p.discount = siegeDiscount(p, b.missing[id] ?? 0, paid.get(id));
    }
    for (const d of b.defenders) if (d.spoils.waves) grants.push(grant(seed, c, b, d));
    e.rewards = [...new Set([...e.rewards, ...b.defenders[0].spoils.plans])];
    if (!bareRetry) e.auto = plan(c, 0, 'Current layout');
  }
  delete save.battle;
  return { save, record, grants };
}
