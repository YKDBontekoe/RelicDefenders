import { buffNames } from '../content/cues';
import { clearPrompt } from './cues';
import { memberTimers, tickMember } from './timers';
import { BoonId, boonRules } from '../content/boons';
import { ClassId, ModifierId } from '../content/ids';
import {
  abilities,
  classes,
  defenses,
  formOf,
  formStage,
  powers,
  MasteryRank,
  pets,
  twists,
  weapons,
} from '../content';
import { petReactions, powerReactions } from './reactions';
import {
  at,
  type Arena,
  type Member,
  type Structure,
  type Supporter,
  blankReport,
  defenseReport,
  earnings,
  movementStats,
  active,
  bonus,
  buildOf,
  combine,
  inPlay,
  alive,
  playerCount,
  close,
  refreshPrivate,
  still,
  rallyAt,
  hasBoon,
} from './arena';
import { dropLate } from './catchup';
import { bodyAt, clamp, HZ } from './move';
import type { Point } from '../content/layout';
import type { Hero, HeroBuild, Player, Stat } from './types';

/** Compute starting mana for this region, wave and build. Survival gets zero and training gets 9999. */
export function initialMana(a: Arena, build: HeroBuild) {
  if (a.training) return 9999;
  if (a.activity.rules.weaponsOnly) return 0;
  return Math.round(
    (390 + 28 * a.world.map + Math.min(a.world.wave - 1, 8) * 28) *
      (a.has(ModifierId.Drought) ? 0.7 : 1) *
      bonus(build.stats ?? {}, 'mana'),
  );
}
/** Boss powers arrive with the build. A tool can only carry one that works from its slot. */
function validPowers(h: HeroBuild) {
  const fits = (id: number | undefined, source: string) => id === undefined || powers[id]?.source === source;
  return (
    h.weapons.every((t) => fits(t.power, 'weapon')) &&
    h.defenses.every((t) => fits(t.power, 'defense')) &&
    (h.powers ?? []).every((id) => fits(id, 'worn'))
  );
}
/** An evolved companion must be grown and know its form. */
function validPet(pet: HeroBuild['pet']) {
  if (!pet) return true;
  if (!pets[pet.id]) return false;
  return pet.form === undefined || (pet.stage >= formStage && !!formOf(pet.id, pet.form));
}
function normalize(a: Arena, incoming: HeroBuild[]) {
  if (!incoming.length || incoming.length > 4) throw Error('Select between one and four heroes.');
  if (new Set(incoming.map((h) => h.id)).size !== incoming.length)
    throw Error('Each hero can occupy one deck slot.');
  const builds = structuredClone(incoming);
  for (const h of builds) {
    if (
      !classes[h.classId] ||
      !h.id ||
      !Number.isInteger(h.level) ||
      h.level < 1 ||
      h.level > 100 ||
      h.weapons.length !== 2 ||
      h.defenses.length !== 4 ||
      h.abilities.length !== 4 ||
      h.weapons.some((w) => !weapons[w.id]) ||
      h.defenses.some((t) => !defenses[t.id] || (t.twist && twists[t.twist.id]?.defense !== t.id)) ||
      h.abilities.some((t) => abilities[t.id]?.ultimate !== false) ||
      !validPet(h.pet) ||
      !validPowers(h) ||
      !abilities[h.ultimate.id]?.ultimate
    )
      throw Error('Invalid loadout.');
    // Mentors scale down. Synchronized parties also scale up under-level heroes.
    // Normalize percentages, never lose mechanics (pierce, homing, etc).
    let level = h.level;
    if (a.config.scaling === 'mentor') level = Math.min(level, a.syncLevel);
    if (a.config.scaling === 'sync') level = a.syncLevel;
    const scale = clamp((level + 20) / (h.level + 20), 0.22, 2);
    if (scale !== 1)
      for (const stats of [
        h.stats,
        ...[...h.weapons, ...h.defenses, ...h.abilities, h.ultimate].map((t) => t.stats),
      ]) {
        if (!stats) continue;
        for (const key of Object.keys(stats) as Stat[]) {
          if (
            [
              'multishot',
              'ricochet',
              'pierce',
              'homing',
              'split',
              'critBlast',
              'echoes',
              'chainOnCrit',
              'summonOnCrit',
            ].includes(key)
          )
            continue;
          stats[key] = Math.round(stats[key]! * scale * 100) / 100;
        }
      }
    applyGrowth(h, level);
  }
  return builds;
}
/** Add the same level and class bonuses for a saved castle builder and an active hero. */
export function applyGrowth(h: HeroBuild, level = h.level) {
  const growth = clamp(level - 1, 0, 99);
  h.stats = combine(
    h.stats,
    {
      health: growth * 0.7,
      damage: growth * 0.55,
      towerDamage: growth * 0.55,
      abilityDamage: growth * 0.6,
      towerHealth: growth * 0.4,
      petDamage: growth * 0.55,
    },
    h.classId === ClassId.Huntress
      ? { weakpoint: 20 }
      : h.classId === ClassId.Alchemist
        ? { splash: 15 }
        : {},
  );
}
function publicHero(h: HeroBuild): Hero {
  const maxHp = Math.round(classes[h.classId].hp * bonus(h.stats ?? {}, 'health'));
  const capacity = h.weapons.map((t) =>
    Math.round(weapons[t.id].ammo * bonus(combine(h.stats, t.stats), 'magazine')),
  );
  return {
    id: h.id,
    name: h.name,
    classId: h.classId,
    level: h.level,
    ...(h.prestige && { prestige: h.prestige }),
    appearance: h.appearance,
    weapons: h.weapons.map((w) => w.id),
    skins: h.weapons.map((w) => w.skin ?? 0),
    ...(h.weapons.some((w) => w.finish) && { finishes: h.weapons.map((w) => w.finish ?? 0) }),
    elements: h.weapons.map((w) => w.element ?? weapons[w.id].element),
    defenses: h.defenses.map((t) => t.id),
    abilities: h.abilities.map((t) => t.id),
    ultimate: h.ultimate.id,
    pet: h.pet?.id ?? -1,
    stage: h.pet?.stage ?? 0,
    rare: !!h.pet?.rare,
    accessory: h.pet?.accessory ?? 0,
    ...(h.pet?.form !== undefined && { form: h.pet.form }),
    hp: maxHp,
    maxHp,
    resource: 70,
    charge: 0,
    cooldowns: [0, 0, 0, 0, 0, 0],
    weapon: 0,
    ammo: [...capacity],
    capacity,
    reload: 0,
    fire: 0,
    draw: 0,
    block: false,
    ...(h.weapons.some((w) => w.technique) && {
      techniques: h.weapons.map((w) => w.technique ?? 0),
      rest: [0, 0],
    }),
  };
}
function synergies(deck: HeroBuild[]) {
  const ids = new Set(deck.map((h) => h.classId));
  const result: string[] = [];
  if (ids.has(ClassId.Arcanist) && ids.has(ClassId.Engineer))
    result.push('Arcanist + Engineer · Elemental defenses fire 15% faster');
  if (ids.has(ClassId.Reaper) && ids.has(ClassId.Engineer))
    result.push('Reaper + Engineer · Kills repair damaged defenses');
  if (ids.has(ClassId.Vanguard) && ids.has(ClassId.Huntress))
    result.push('Vanguard + Huntress · +8% maximum health');
  if (ids.has(ClassId.Alchemist) && ids.has(ClassId.Arcanist))
    result.push('Alchemist + Arcanist · +12% elemental power');
  if (ids.has(ClassId.Vanguard) && ids.has(ClassId.Huntress))
    for (const h of deck) h.stats = combine(h.stats, { health: 8 });
  if (ids.has(ClassId.Alchemist) && ids.has(ClassId.Arcanist))
    for (const h of deck) h.stats = combine(h.stats, { elemental: 12 });
  return result;
}
/** Offset the scene spawn in metres by zero-based seat index to separate arriving party members. */
export function spawnPlayer(a: Arena, index: number): Point {
  const offset = [0, -1.7, 1.7, -3.4, 3.4, -5.1, 5.1, 0];
  return {
    ...a.scene.spawn,
    x: a.scene.spawn.x + (offset[index] ?? 0),
    z: a.scene.spawn.z - (index === 7 ? 1.8 : 0),
  };
}
/**
 * Register a new seat with its own loot stream, private state and report. Throws on duplicate entry,
 * a full party, a finished mission or an invalid deck. Reuse an existing seat on reconnect.
 */
export function addPlayer(a: Arena, id: string, name: string, incoming: HeroBuild[]) {
  if (a.members.has(id) || a.departed.has(id)) throw Error('This player already entered the run.');
  if (!a.scene.land && a.members.size >= a.activity.max) throw Error('Party full.');
  if (a.world.phase === 'defeat' || a.world.phase === 'victory' || a.world.phase === 'postmatch')
    throw Error('Encounter already complete.');
  const deck = normalize(a, incoming);
  const bonuses = synergies(deck);
  const p: Player = {
    ...bodyAt(spawnPlayer(a, a.members.size)),
    id,
    name,
    connected: true,
    ack: 0,
    deck: deck.map(publicHero),
    active: 0,
    mana: initialMana(a, deck[0]),
    ready: false,
    swap: 0,
    state: 'alive',
    timer: 0,
    revive: 0,
    buffs: [],
    buffKinds: [],
  };
  const report = blankReport();
  const member: Member = {
    view: p,
    build: deck,
    queue: [],
    frame: still(p),
    lastInput: -9,
    owed: 0,
    seq: 0,
    requests: new Map(),
    earn: earnings(),
    struck: {},
    data: {
      secured: { xp: 0, gold: 0, essence: 0, crystals: 0, valor: 0, count: 0, lost: 0 },
      drops: [],
      risk: [],
      banked: [],
      protectedId: '',
      bonuses,
      prompt: '',
      report,
      stats: {},
      mobility: [],
      costs: [],
    },
    ...memberTimers(),
    invuln: a.inBattle ? 90 : 0,
    recovery: true,
    deaths: 0,
    combo: 0,
    comboEnd: 0,
    technique: { key: '', held: false, charge: 0 },
    slam: false,
    lastVisit: -99,
    summon: 0,
    lastPing: -99,
    secrets: new Set(),
    pendingCaches: 0,
    boonsOwed: 0,
    coreMisses: 0,
    sealing: 0,
    wireAt: 0,
    petReady: 0,
    petCasts: 0,
    charged: [0, 0, 0],
    budgetTick: -1,
    earned: false,
  };
  a.members.set(id, member);
  a.world.players.push(p);
  a.world.reports[id] = report;
  refreshPrivate(member);
  return member;
}
/**
 * Refresh training or post-match equipment, retaining the selected hero and weapon slot.
 * Keep combat and preparation builds frozen. Invalid builds throw before replacement.
 */
export function updateDeck(a: Arena, m: Member, incoming: HeroBuild[]) {
  if (!a.training && (a.world.phase !== 'postmatch' || !inPlay(m))) return;
  const previous = active(m);
  const deck = normalize(a, incoming);
  petReactions.recall(a, m);
  m.build = deck;
  m.data.bonuses = synergies(deck);
  m.view.deck = deck.map(publicHero);
  m.view.active = Math.max(
    0,
    deck.findIndex((h) => h.id === previous.id),
  );
  active(m).weapon = previous.weapon;
  refreshPrivate(m);
}
/**
 * Show the levels a committed reward gave to this deck. Combat stats stay as they were at the start
 * of the run, so a level never changes the balance of a battle in progress.
 */
export function raiseLevels(m: Member, saved: readonly { id: string; level: number }[], tick: number) {
  const gains = [];
  for (const hero of m.view.deck) {
    const from = hero.level,
      to = saved.find((h) => h.id === hero.id)?.level ?? from;
    if (to <= from) continue;
    hero.level = to;
    gains.push({ hero: hero.id, from, to });
  }
  if (gains.length) m.view.rise = { tick, gains };
}
/**
 * Update connection status and clear the input sequence, held frame, last shot and conversation.
 * Disconnecting also withdraws readiness. Preserve the member’s build and private loot.
 */
export function reconnect(m: Member, connected: boolean) {
  const p = m.view;
  p.connected = connected;
  p.ack = 0;
  p.held = 0;
  delete m.consumedAt;
  dropLate(m);
  delete p.lastShot;
  m.queue = [];
  m.frame = still(p);
  m.seq = 0;
  m.lastInput = -9;
  delete m.data.talkingTo;
  clearPrompt(m.data);
  if (!connected) p.ready = false;
}
/**
 * Select a living player’s deck slot and refresh private costs. Return a rejection or null.
 * Selecting the current slot leaves the combat swap timer unchanged.
 */
export function changeHero(a: Arena, m: Member, slot: number) {
  const p = m.view;
  if (!alive(m)) return 'Recover before switching heroes.';
  if (!p.deck[slot]) return 'That deck slot is empty.';
  if (slot === p.active) return null;
  if (a.inBattle && p.swap > 0) return 'Hero switch is recharging.';
  const hero = active(m);
  hero.block = false;
  hero.draw = 0;
  petReactions.recall(a, m);
  p.active = slot;
  delete p.traversal;
  p.swap = a.inBattle ? 30 * HZ : 0;
  m.combo = 0;
  m.comboEnd = 0;
  m.cadence = undefined;
  m.slam = false;
  refreshPrivate(m);
  a.fx('summon', p, 1.2, 18, { owner: p.id });
  return null;
}
/** Scale a gain by the active build’s resource modifier, then clamp the resulting pool to 0–100. */
export function grantResource(m: Member, value: number) {
  const h = active(m);
  h.resource = clamp(h.resource + value * bonus(buildOf(m).stats ?? {}, 'resource'), 0, 100);
}
/** Cap sustained ultimate generation separately by source in each second. */
export function charge(a: Arena, m: Member, source: number, value: number) {
  if (!inPlay(m)) return;
  const sec = Math.floor(a.tick / HZ);
  if (sec !== m.budgetTick) {
    m.charged = [0, 0, 0];
    m.budgetTick = sec;
  }
  const gain = Math.min(value, [5.8, 4, 4.5][source] - m.charged[source]);
  if (gain <= 0) return;
  m.charged[source] += gain;
  const h = active(m);
  const rate = bonus(combine(buildOf(m).stats, buildOf(m).ultimate.stats), 'ultimate');
  h.charge = Math.min(100, h.charge + gain * rate);
}
const healingRate = (a: Arena) => a.frontier?.healing ?? 1;
/** Restore the living target’s active hero. Return actual HP restored and credit only that amount. */
export function heal(a: Arena, source: Member, target: Member, power: number) {
  if (!alive(target) || power <= 0) return 0;
  const h = active(target);
  const amount = Math.max(0, Math.min(h.maxHp - h.hp, Math.ceil(power * healingRate(a))));
  if (!amount) return 0;
  h.hp += amount;
  source.data.report.support += amount;
  charge(a, source, 2, amount / 24);
  a.fx('heal', at(target.view, 1.6), 0.6, 15, { owner: source.view.id, amount });
  return amount;
}
/** Overlapping casts extend a buff. A shorter pulse cannot steal credit. */
export function empower(m: Member, source: Supporter, duration: number) {
  if (m.power >= duration) return;
  m.power = duration;
  m.powerFrom = source === m ? undefined : source;
}
/** Extend guard to the longer remaining duration in ticks. Self-protection awards no assist. */
export function fortify(m: Member, source: Supporter, duration: number) {
  if (m.guard >= duration) return;
  m.guard = duration;
  m.guardFrom = source === m ? undefined : source;
}
/**
 * Extend a member or tower speed boost in ticks. Preserve the original source on a tie and suppress
 * self-credit when the builder boosts their own tower.
 */
export function accelerate(target: Member | Structure, source: Supporter, duration: number) {
  if (target.boost >= duration) return;
  target.boost = duration;
  target.boostFrom = source === target || ('owner' in target && source === target.owner) ? undefined : source;
}
/** Compare the actual next shot to the previous unmodified ready time.
 * A missed shot, idle turret or interrupted reload contributes nothing. */
export function haste(a: Arena, target: Member | Structure, interval: number, actual: number) {
  const previous = target.cadence;
  target.cadence =
    target.boost && target.boostFrom && actual < interval
      ? { source: target.boostFrom, interval, ready: a.tick + interval }
      : undefined;
  if (previous && previous.ready > a.tick)
    return { source: previous.source, fraction: (previous.ready - a.tick) / previous.interval };
}
/**
 * Round the support contribution to whole points. Positive credit feeds the owner’s report and
 * Ultimate charge. Permanent defenses also earn proficiency and deployment credit.
 */
export function assist(a: Arena, source: Supporter, value: number) {
  const amount = Math.round(value);
  if (amount <= 0) return;
  const m = 'owner' in source ? source.owner : source;
  m.data.report.support += amount;
  if ('owner' in source && !source.view.temporary) {
    const id = source.view.kind;
    m.earn.defenses[id] = (m.earn.defenses[id] ?? 0) + amount / 20;
    const row = defenseReport(source);
    row.assists = (row.assists ?? 0) + amount;
  }
  charge(a, m, 2, amount / 48);
}
/** Repair a surviving structure. Return HP actually restored, or zero for a broken or full tower. */
export function mend(a: Arena, source: Member, t: Structure, power: number) {
  const v = t.view;
  if (v.hp <= 0 || (a.frontier && (!a.frontier.repair || source !== t.owner))) return 0;
  const amount = Math.max(0, Math.min(v.maxHp - v.hp, Math.ceil(power)));
  if (!amount) return 0;
  v.hp += amount;
  source.data.report.repairs += amount;
  charge(a, source, 2, amount / 60);
  a.fx('heal', at(v, 1), 0.7, 15, { owner: source.view.id, amount });
  return amount;
}
/** Credit healing and repairs to the defense's report and proficiency. */
export function creditService(structure: Structure, healing: number, repairs: number) {
  if (healing + repairs <= 0) return;
  const row = defenseReport(structure);
  row.healing += healing;
  row.repairs += repairs;
  const xp = structure.owner.earn.defenses;
  const { kind } = structure.view;
  xp[kind] = (xp[kind] ?? 0) + (healing + repairs) / 20;
}

/**
 * Restore an unextracted player at 55 percent or full HP and grant 75 invulnerable ticks. Credit a
 * teammate only when reviving a downed or dead player.
 */
export function revive(a: Arena, m: Member, source?: Member, full = false) {
  const v = m.view;
  if (!inPlay(m)) return;
  if (source && m !== source && v.state !== 'alive') {
    source.data.report.revives++;
    source.data.report.support += 100;
    charge(a, source, 2, 5);
  }
  v.state = 'alive';
  v.revive = 0;
  v.timer = 0;
  const h = active(m);
  h.hp = full ? h.maxHp : Math.ceil(0.55 * h.maxHp);
  m.invuln = 75;
  a.fx('revive', v, 2, 24, { owner: m.view.id });
}
/**
 * Resolve incoming damage against the active hero, using the origin for directional blocking. Ignore
 * training and invulnerable targets. At zero HP start the 20-second rescue window.
 */
export function hurt(a: Arena, m: Member, damage: number, origin: Point) {
  const p = m.view;
  if (!alive(m) || m.invuln > 0 || p.dodgeTicks > 0 || a.training || !a.inBattle) return;
  const h = active(m);
  const stats = buildOf(m).stats ?? {};
  if (m.guard > 0) damage *= 0.4;
  if (h.block && (origin.x - p.x) * Math.sin(p.yaw) + (origin.z - p.z) * Math.cos(p.yaw) > 0) {
    const perfect = h.draw <= 10;
    powerReactions.block(a, m, perfect);
    damage *= perfect ? 0 : 0.18;
  }
  if (h.classId === ClassId.Vanguard) {
    grantResource(m, damage * 0.3);
    if (h.hp <= h.maxHp * 0.3) damage *= 0.6;
  }
  damage *= 1 - clamp((stats.armor ?? 0) / 100, -1, 0.78);
  if (m.guard > 0 && m.guardFrom)
    assist(a, m.guardFrom, Math.min(h.hp, damage / 0.4) - Math.min(h.hp, damage));
  const rally = rallyAt(a, p, 0.15);
  if (rally) {
    const reduced = damage * (1 - rally.bonus);
    assist(a, rally.standard, Math.min(h.hp, damage) - Math.min(h.hp, reduced));
    damage = reduced;
  }
  damage = Math.round(damage);
  if (!damage || petReactions.guard(a, m, damage)) return;
  a.frontier?.engaged?.(m);
  m.waveHurt = true;
  h.hp = Math.max(0, h.hp - damage);
  m.hit = 90;
  a.fx('spark', at(p, 1.1), 0.54, 10, { hostile: true, owner: p.id, amount: damage });
  if (h.hp > 0) {
    petReactions.hurt(a, m, origin);
    powerReactions.hurt(a, m);
  } else fall(a, m);
}
function fall(a: Arena, m: Member) {
  const p = m.view;
  const h = active(m);
  if (hasBoon(m, BoonId.SecondWind) && !m.risen) {
    m.risen = true;
    revive(a, m);
    fortify(m, m, boonRules.wind * HZ);
    empower(m, m, boonRules.wind * HZ);
    return;
  }
  if (petReactions.fall(a, m)) return;
  p.state = 'down';
  p.timer = 20 * HZ;
  p.revive = 0;
  h.block = false;
  h.draw = 0;
  p.dodgeTicks = 0;
  p.slideTicks = 0;
  delete p.early;
  m.data.report.deaths++;
  m.deaths++;
  if (a.frontier?.fallen) a.frontier.fallen(m);
  else a.announce(p.name + ' is down. Hold interact nearby to revive.');
}
/**
 * Advance rescue and respawn timers one tick. Nearby help must continue for four seconds. A negative
 * death timer disables timed respawn for the rest of the wave.
 */
export function processRecovery(a: Arena, m: Member) {
  const p = m.view;
  if (p.state === 'down') {
    p.timer--;
    const helper = [...a.members.values()].find(
      (c) => c !== m && alive(c) && c.view.connected && c.frame.interact && close(c.view, p, 3),
    );
    if (helper) {
      if (++p.revive >= 4 * HZ) revive(a, m, helper);
    } else p.revive = 0;
    if (p.timer <= 16 * HZ && m.recovery && playerCount(a) === 1 && !a.has(ModifierId.Hardcore)) {
      m.recovery = false;
      revive(a, m);
    }
    if (p.timer <= 0 && p.state === 'down') {
      p.state = 'dead';
      p.timer =
        a.has(ModifierId.Hardcore) || a.activity.rules.weaponsOnly
          ? -1
          : (15 + 5 * Math.max(0, m.deaths - 1)) * HZ;
    }
  } else if (p.state === 'dead' && p.timer > 0 && --p.timer === 0) {
    Object.assign(p, bodyAt(a.scene.spawn));
    revive(a, m, undefined, true);
  }
}
/**
 * Prepare the deck for the next wave. Refill HP and magazines, clear temporary buffs and restore
 * solo recovery. Preserve accumulated Ultimate charge and ability cooldowns.
 */
export function resetHeroes(a: Arena, m: Member) {
  petReactions.recall(a, m);
  m.petReady = 0;
  if (!alive(m)) revive(a, m, undefined, true);
  for (const h of m.view.deck) {
    h.hp = h.maxHp;
    h.ammo = [...h.capacity];
    h.reload = 0;
    h.fire = 0;
    h.draw = 0;
    h.block = false;
    h.resource = Math.max(h.resource, 70);
  }
  m.view.swap = 0;
  m.recovery = true;
  m.deaths = 0;
  m.waveHurt = false;
  m.risen = false;
  m.foughtBoss = false;
  m.slow = 0;
  m.guard = m.boost = m.power = m.ward = 0;
  m.guardFrom = m.boostFrom = m.powerFrom = m.cadence = undefined;
  m.hit = 0;
}
/**
 * Advance status, reload and cooldown timers once per step for this seat. Regenerate resources and
 * eligible heroes’ HP on whole-second boundaries, including reserve deck slots.
 */
export function clockMember(a: Arena, m: Member) {
  const p = m.view;
  tickMember(m, a.tick);
  m.data.stats = movementStats(m);
  const buffs: Player['buffKinds'] = [];
  if (m.invuln > 0) buffs.push('protected');
  if (m.slow > 0) buffs.push('chilled');
  if (m.boost > 0) buffs.push('overclock');
  if (m.guard > 0) buffs.push('fortified');
  if (m.ward > 0) buffs.push('absorb');
  if (m.power > 0) buffs.push('inspire');
  p.buffKinds = buffs;
  p.buffs = buffs.map((kind) => buffNames[kind]);
  for (const [i, h] of p.deck.entries()) {
    if (h.fire > 0) h.fire--;
    if (h.reload > 0 && --h.reload === 0) h.ammo[h.weapon] = h.capacity[h.weapon];
    for (let n = 0; n < h.cooldowns.length; n++) if (h.cooldowns[n] > 0) h.cooldowns[n]--;
    if (h.rest)
      h.rest = h.rest.map((n, slot) => {
        const holstered = i !== p.active || slot !== h.weapon;
        return Math.max(0, n - (holstered && h.techniques![slot] >= MasteryRank.Holster ? 2 : 1));
      });
    if (a.tick % HZ !== 0) continue;
    const stats = m.build[i].stats ?? {};
    const regen =
      (h.classId === ClassId.Arcanist ? 7 : h.classId === ClassId.Reaper ? 1 : 3) * bonus(stats, 'resource');
    h.resource = Math.min(100, h.resource + regen);
    if (i === p.active && !alive(m)) continue;
    const recovery = i !== p.active ? 2 : a.inBattle ? (m.hit ? 0 : 1) : 8;
    h.hp = Math.min(
      h.maxHp,
      h.hp +
        Math.max(0, Math.round(((recovery + (stats.regen ?? 0) * 0.16) * h.maxHp * healingRate(a)) / 100)),
    );
    if (a.training) {
      h.charge = 100;
      h.resource = 100;
    }
  }
}
