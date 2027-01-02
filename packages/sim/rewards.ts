import { BoonId, boonRules, EnemyId, MasteryRank, ModeId } from '../content';
import {
  balance,
  chestCounts,
  chestGrade,
  crownShards,
  economy,
  dropId,
  killChance,
  roundedDropCount,
  senseEffects,
  waveGold,
} from '../progression/economy';
export { crownShards };
import { clearPrompt } from './cues';
import { feedCores, rollCore, rollUnique, rollWaveCore, shatterCore, surviveWave, takeCore } from './cores';
import { assault, horde } from '../content/assault';
import { ModifierId } from '../content/ids';
import {
  at,
  defenseReport,
  type Arena,
  type Member,
  type EnemyState,
  type Attack,
  earnings,
  inPlay,
  buildOf,
  hasBoon,
  bonus,
  playerCount,
} from './arena';
import { groundAt, type Point } from '../content/layout';
import { clamp, direction, dist2, HZ, plus } from './move';
import type { Drop, Loot, Reward } from './types';

/**
 * Derive the samples for one recipient and event. Record the wave, region and eligible party at drop
 * time. Extra adds percentage points to the rarity bonus.
 */
export function rollLoot(
  a: Arena,
  m: Member,
  boss = -1,
  extra = 0,
  purpose = 'fixture',
  event?: number,
  index = 0,
  tags: Pick<Loot, 'source' | 'minimum' | 'grade'> & Partial<Pick<Loot, 'map'>> = {
    source: boss >= 0 ? 'boss' : 'enemy',
  },
): Loot {
  const serial = a.rewardId();
  const loot: Loot = {
    ...tags,
    id: dropId(a.config.runId, serial),
    seed: a.streams.equipment(purpose, m.view.id, event ?? serial, index),
    secondarySeed: a.streams.secondary(purpose, m.view.id, event ?? serial, index),
    map: tags.map ?? a.world.map,
    wave: a.world.wave,
    boss,
    bonus: a.rewardBonus + extra,
    party: [...a.members.values()].filter(inPlay).map((m) => m.view.id),
  };
  if (m.lootContext) loot.roll = m.lootContext(loot);
  return loot;
}

/** Choose one existing melee troop. The choice cannot change a queue, path, stat or combat draw. */
export function markCarrier(a: Arena) {
  const c = economy.carrier;
  const limit = a.world.waves || c.endlessWindow;
  const wave =
    c.firstWave + Math.floor((a.streams.carrier('wave', '', 0) / 2 ** 32) * (limit - c.firstWave + 1));
  if (a.world.wave !== wave || a.training) return;
  const candidates = a.queue.filter((e) => e.kind === EnemyId.Grunt && e.boss < 0);
  const event = candidates[Math.floor((a.streams.carrier('troop', '', wave) / 2 ** 32) * candidates.length)];
  if (event) event.carrier = true;
}

/** Check physical arrival even when the carrier is stunned, taunted or busy winding up. */
export function checkCarrier(a: Arena, e: EnemyState) {
  if (a.activity.rules.weaponsOnly) return;
  const core = a.world.objectives[a.scene.routes[e.view.lane]];
  if (core && dist2(e.view, core) <= economy.carrier.reach ** 2) {
    delete a.world.carrier;
    a.announce('The carrier reached the Heartstone. Treasure lost.');
  }
}

function waveBudget(a: Arena) {
  const { map, wave, waves } = a.world;
  return waveGold(a.mode, map, a.config.difficulty, wave, waves, a.rewardBonus);
}

function modifiers(m: Member) {
  const roll = m.lootContext?.();
  return senseEffects(roll?.sense, roll?.strength);
}

function groundRewards(a: Arena, m: Member, e: EnemyState) {
  const { difficulty } = a.config;
  const { boss, elite, id } = e.view;
  const who = m.view.id;
  const result: Loot[] = [];
  if (boss >= 0) {
    const extra = (e.secret ? economy.boss.echo : 0) + (a.mode === ModeId.BossHunt ? economy.boss.hunt : 0);
    for (let copy = 0; copy < a.rewardCopies; copy++) {
      // Only the designated roll can advance pity. A signature is additional
      // to the three ordinary Rare+ rolls, never a replacement for one.
      const first = rollLoot(a, m, boss, extra, 'signature', e.serial, copy, { source: 'boss', minimum: 2 });
      result.push(first);
      for (let j = first.roll?.signature ? 0 : 1; j < economy.boss.count; j++)
        result.push(rollLoot(a, m, -1, extra, 'boss-' + copy, e.serial, j, { source: 'boss', minimum: 2 }));
    }
  } else if (
    a.streams.equipment('chance', who, e.serial) / 2 ** 32 <
    killChance(difficulty, elite, a.playersAtStart, e.credit)
  ) {
    for (let i = 0; i < a.rewardCopies; i++) result.push(rollLoot(a, m, -1, 0, 'enemy', e.serial, i));
  }
  if (a.world.carrier === id) {
    const count = roundedDropCount(
      economy.carrier.count * balance(difficulty).density * modifiers(m).carrier,
      a.streams.carrier('quantity', who, e.serial) / 2 ** 32,
    );
    for (let i = 0; i < count * a.rewardCopies; i++)
      result.push(rollLoot(a, m, -1, 0, 'carrier', e.serial, i, { source: 'carrier', minimum: 1 }));
  }
  if (!result.length) return;
  const point = landing(a, e.view);
  for (const [i, loot] of result.entries()) m.data.drops.push({ ...spread(a, point, i), loot });
}

function waveChest(a: Arena, m: Member) {
  const { wave, waves } = a.world;
  if (wave === waves) return;
  const survival = a.activity.rules.weaponsOnly;
  const grade = chestGrade(survival, m.deaths > 0, survival ? !!m.waveHurt : a.coreDamaged);
  const counts = chestCounts(a.config.difficulty, grade);
  for (const [minimum, n] of counts.entries()) {
    if (!n) continue;
    const count = roundedDropCount(n, a.streams.equipment('chest-count', m.view.id, wave, minimum) / 2 ** 32);
    for (let i = 0; i < count * a.rewardCopies; i++)
      m.data.risk.push(
        rollLoot(a, m, -1, economy.chest.waveBonus * wave, 'chest-' + minimum, wave, i, {
          source: 'wave',
          minimum,
          grade,
        }),
      );
  }
}

function bank(
  a: Arena,
  m: Member,
  result: Reward['result'],
  loot: Loot[],
  extra?: Partial<Pick<Reward, 'cores'>>,
) {
  // Pickup receipts avoid sharing pending earnings with the next checkpoint.
  const awards = result === 'pickup' ? earnings() : m.earn;
  if (result !== 'pickup') m.earn = earnings();
  if (a.training) awards.secrets = m.earn.secrets.splice(0);
  const key = result + '-' + a.rewardId();
  const { practice } = awards;
  for (const id of Object.keys(practice ?? {})) practice![Number(id)] = Math.round(practice![Number(id)]);
  for (const table of [awards.weapons, awards.defenses]) {
    for (const id of Object.keys(table)) table[Number(id)] = Math.max(1, Math.round(table[Number(id)]));
  }
  awards.gold = Math.round(awards.gold);
  awards.xp = Math.round(awards.xp);
  const secured = m.data.secured!;
  secured.count += loot.length;
  if (awards.shards) secured.shards = (secured.shards ?? 0) + awards.shards;
  for (const key of ['xp', 'gold', 'essence', 'crystals', 'valor'] as const) secured[key] += awards[key];
  const partySize = Math.max(a.playersAtStart, playerCount(a));
  a.rewards.push({
    key,
    playerId: m.view.id,
    config: { ...a.config },
    wave: a.world.wave,
    result,
    loot,
    ...(m.data.protectedId && loot.some((item) => item.id === m.data.protectedId)
      ? { protectedId: m.data.protectedId }
      : {}),
    ...awards,
    ...extra,
    heroes: m.build.map((h) => h.id),
    stats: structuredClone(m.data.report),
    seconds: Math.ceil(a.battleTime / HZ),
    partySize,
    ...(a.peakParty > partySize ? { peakParty: a.peakParty } : {}),
  });
  m.data.banked.push(...loot);
  // Older receipts are in durable inventory and no longer needed in room patches.
  if (m.data.banked.length > economy.storage.receipts)
    m.data.banked.splice(0, m.data.banked.length - economy.storage.receipts);
}
/**
 * Credit a cache once per seat and location. Training banks the discovery immediately. Combat holds
 * it for wave completion. Return false on a repeat visit.
 */
export function foundSecret(a: Arena, m: Member, index: number) {
  const key = a.training ? index : a.world.map * 10 + index;
  if (m.secrets.has(key)) return false;
  m.secrets.add(key);
  if (a.training) {
    m.earn.secrets.push(index);
    bank(a, m, 'pickup', []);
  } else {
    m.pendingCaches++;
    if (!a.activity.rules.weaponsOnly) m.view.mana += 40;
    a.announce('A sealed cache answers. An echo stirs beyond the gate.');
  }
  return true;
}
/**
 * Collect a private drop within 3.5 metres. Bank safe pickups or hold risky ones for settlement.
 * Return null on success or a message if the drop is unavailable or too far away.
 */
export function claim(a: Arena, m: Member, id: string, nearby = false): string | null {
  const data = m.data;
  const drop = data.drops.find((d) => d.loot.id === id);
  if (!drop) return 'This drop is unavailable.';
  if (!reachableDrop(a, m, drop)) return 'Move closer with a clear path to collect the drop.';
  const picks = new Set([id]);
  const loot = [drop.loot];
  if (nearby) {
    // Use the last prompt as a ceiling. Never sweep up a fresh arrival or
    // grant anything the player has since moved away from or lost sight of.
    for (const key of data.pickupIds ?? []) {
      if (picks.size >= economy.storage.pickup) break;
      if (picks.has(key)) continue;
      const next = data.drops.find((d) => d.loot.id === key);
      if (next && reachableDrop(a, m, next)) {
        picks.add(key);
        loot.push(next.loot);
      }
    }
  }
  data.drops = data.drops.filter((d) => !picks.has(d.loot.id));
  if (data.pickupIds) {
    data.pickupIds = data.pickupIds.filter((key) => !picks.has(key));
    if (!data.pickupIds.length) clearPrompt(data);
  }
  if (a.risk && a.world.phase !== 'postmatch') data.risk.push(...loot);
  else bank(a, m, 'pickup', loot);
  return null;
}
/**
 * Move loss protection to one collected at-risk roll. Return a rejection without changing the
 * selection for a safe activity or unknown item, otherwise return null.
 */
export function protect(a: Arena, m: Member, id: string) {
  if (!a.risk) return 'This activity already secures your rewards.';
  if (!m.data.risk.some((l) => l.id === id)) return 'Collect that item before protecting it.';
  m.data.protectedId = id;
  return null;
}

/** A drop lands on the surface beneath its victim, including raised gates.
 * If an airborne enemy dies above water, drift to the nearest bank or deck. */
export function landing(a: Arena, where: Point) {
  const scene = a.scene,
    limit = scene.bounds - 0.5;
  const x = clamp(where.x, -limit, limit),
    z = clamp(where.z, -limit, limit);
  // A control can raise the entire bank through a previously dropped
  // item. Keep it on the new road while preserving any upper walkway it
  // was already sitting on. Never promote drops under a player skyway.
  const y = Math.max(a.nav.height(x, z), groundAt(scene, x, z, where.y + 0.25));
  return y <= 0.23 && a.nav.blocked(x, z) ? a.nav.nearest({ x, y, z }) : { x, y, z };
}

/** Lay several pieces out around one landing point so each can be aimed at. The first stays in the
 * middle. A piece that would hit a wall, a ledge or water stays there too, as do larger hauls after
 * every twelfth piece. Uses no random numbers, so seeded runs are unaffected. */
export function spread(a: Arena, center: Point, index: number): Point {
  const spot = index % 12;
  const origin = { x: center.x, y: center.y, z: center.z };
  if (!spot) return origin;
  const reach = 0.85 * Math.sqrt(spot),
    heading = spot * 2.4;
  const p = { ...origin };
  if (Math.abs(a.nav.height(center.x, center.z) - center.y) <= 0.3) a.nav.push(p, heading, reach);
  else {
    // Enemy paths do not cover upper decks and walkways. Look for the same deck underneath.
    p.x += reach * Math.sin(heading);
    p.z += reach * Math.cos(heading);
    p.y = groundAt(a.scene, p.x, p.z, center.y + 0.25);
  }
  const moved = dist2(p, origin);
  const level = Math.abs(p.y - origin.y) <= 0.5;
  return moved > (reach * 0.9) ** 2 && level && a.physics.clear(at(origin, 0.53), at(p, 0.53)) ? p : origin;
}

// A density such as 3× gives a third of a kill's credit. Floating-point
// drift near an integer must neither delay a mana point nor mint extra gold.
const creditTolerance = 1e-8;

function grantMana(m: Member, mana: number, credit: number) {
  // Carry fractional mana privately so larger parties still receive the same
  // construction budget without granting one whole mana for every extra kill.
  const value = Math.max(1, Math.round(mana * bonus(buildOf(m).stats ?? {}, 'mana')));
  const accrued = value * credit + (m.manaRemainder ?? 0);
  const whole = Math.floor(accrued + creditTolerance);
  m.view.mana += whole;
  m.manaRemainder = Math.max(0, accrued - whole);
}

/** Kills grant team XP once. Only the credited source earns proficiency. */
export function creditKill(a: Arena, e: EnemyState, attacker: Attack) {
  if (a.training) return;
  attacker.owner.data.report.kills++;
  if (attacker.tower) {
    attacker.tower.view.kills++;
    if (!attacker.tower.view.temporary) defenseReport(attacker.tower).kills++;
  }
  if (a.frontier) a.frontier.killed?.(e, attacker);
  else creditMissionKill(a, e, attacker);
}

// The shared field and its sieges settle their own private rewards.
function creditMissionKill(a: Arena, e: EnemyState, attacker: Attack) {
  const caster = attacker.owner;
  const foe = e.view;
  const boss = foe.boss >= 0;
  const coord = (n: number) => Math.min(15, Math.max(0, Math.floor((n / a.scene.bounds + 1) * 8)));
  a.world.heat[coord(foe.z) * 16 + coord(foe.x)]++;
  // Summoned enemies are valid kill/assist targets but cannot farm more drops.
  if (e.hunter) feedCores(a, e, attacker.tower);
  if (e.bonusSpawn) return;
  a.onKill?.(a.world.wave, foe.boss, foe.elite);
  const group = Math.pow(Math.max(1, a.playersAtStart), economy.kill.partyExponent);
  const killGold = boss ? 0 : (waveBudget(a).kill * e.credit) / group;
  const worth = boss ? 42 : foe.elite ? 5 : 1;
  // Preserve a modest co-op bonus while offsetting extra spawns in larger parties.
  const share = boss ? 1 : Math.pow(1 + assault.additionalSeat * (a.playersAtStart - 1), -0.72) * e.credit;
  const crowd = !boss && a.surge ? horde.xp : 1;
  const mana = ((boss ? 40 : foe.elite ? 11 : 4) / group) * (a.has(ModifierId.Drought) ? 0.7 : 1);
  if (!a.activity.rules.weaponsOnly) a.fx('mana', at(foe, 0.7), 0.4, 11, { to: at(caster.view, 0.9) });
  for (const m of a.members.values()) {
    if (!inPlay(m)) continue;
    if (!a.activity.rules.weaponsOnly) {
      grantMana(m, mana, e.credit);
    }
    m.earn.xp += worth * share * crowd * (1 + Math.min(3, a.config.difficulty * 0.22));
    m.earn.gold += killGold * modifiers(m).gold;
    m.earned = true;
    if (boss) {
      m.earn.bosses.push(foe.boss);
      if (!e.secret) m.foughtBoss = true;
      const b = economy.boss;
      m.earn.crystals += a.config.difficulty >= b.crystalFrom ? b.hardCrystals : b.crystals;
      m.earn.essence += b.essence;
    } else {
      m.earn.kills[foe.kind] = (m.earn.kills[foe.kind] ?? 0) + 1;
      if (a.streams.secondary('essence', m.view.id, e.serial) / 2 ** 32 < economy.kill.essence * e.credit)
        m.earn.essence++;
    }
    groundRewards(a, m, e);
    rollCore(a, m, e, () => landing(a, foe));
    const unique = rollUnique(a, m, e);
    if (unique) bank(a, m, 'pickup', [], { cores: [unique] });
  }
  gatherMomentum(attacker, boss, foe.elite);
  feedCores(a, e, attacker.tower);
  if (a.world.carrier === foe.id) delete a.world.carrier;
}

/** A kill with a trained weapon brings its own move back sooner. */
function gatherMomentum({ owner, source, weapon, tower }: Attack, boss: boolean, elite: boolean) {
  if (source !== 'weapon' || tower) return;
  for (const h of owner.view.deck)
    for (const [slot, id] of h.weapons.entries())
      if (id === weapon && (h.techniques?.[slot] ?? 0) >= MasteryRank.Momentum)
        h.rest![slot] = Math.max(0, h.rest![slot] - (boss || elite ? 3 : 0.5) * HZ);
}
/**
 * Credit a cleared wave to the weapons that fought in it. A full mission is worth about 100 whatever
 * the hero's damage, and a little more on harder ranks. Weapons that did under a fifth of a fair share
 * of the damage earn less, so a bystander learns nothing. Call once before the wave is closed.
 */
export function practiceWeapons(a: Arena) {
  const fair = a.waveDamage / Math.max(1, playerCount(a));
  const worth = (100 / clamp(a.world.waves, 5, 15)) * (1 + Math.min(10, a.config.difficulty) / 10);
  for (const m of a.members.values()) {
    const total = Object.values(m.struck).reduce((sum, n) => sum + n, 0);
    const effort = Math.min(1, total / (0.2 * fair || 1));
    if (total && inPlay(m)) {
      const practice = (m.earn.practice ??= {});
      for (const [id, n] of Object.entries(m.struck))
        practice[Number(id)] = (practice[Number(id)] ?? 0) + (worth * effort * n) / total;
    }
    m.struck = {};
  }
  a.waveDamage = 0;
}

/** Use the same body-to-item trace for the private prompt and both collection paths. */
export function reachableDrop(a: Arena, m: Member, drop: Drop) {
  return dist2(m.view, drop) <= 3.5 ** 2 && a.physics.clear(at(m.view, 1.3), at(drop, 0.53));
}
/**
 * Bank only collected equipment and wave earnings. Risky runs checkpoint after each fifth wave.
 * The final wave leaves its earnings for the victory grant.
 */
export function closeWave(a: Arena, m: Member) {
  if (hasBoon(m, BoonId.CompoundInterest))
    m.view.mana += Math.min(boonRules.interestCap, Math.floor(m.view.mana * boonRules.interest));
  if (!a.activity.rules.weaponsOnly)
    m.view.mana += Math.round((a.has(ModifierId.Drought) ? 56 : 80) * bonus(buildOf(m).stats ?? {}, 'mana'));
  m.earn.xp += 16;
  m.earn.gold += waveBudget(a).clear * modifiers(m).gold;
  m.earn.essence += economy.rewards.waveEssence;
  const shards = m.foughtBoss ? crownShards(a.config.difficulty) : 0;
  if (shards) m.earn.shards = (m.earn.shards ?? 0) + shards;
  waveChest(a, m);
  surviveWave(a, m);
  rollWaveCore(a, m, landing(a, plus(m.view, direction(m.view.yaw), 2.6)));
  // Only defeating the echo and completing its wave opens a sealed cache.
  for (let n = 0; n < m.pendingCaches; n++) {
    m.earn.secrets.push(a.world.map);
    m.earn.essence += economy.rewards.secretEssence;
    for (let i = 0; i < a.rewardCopies; i++)
      m.data.risk.push(
        rollLoot(a, m, -1, economy.chest.cacheBonus, 'cache-' + n, a.world.wave, i, { source: 'cache' }),
      );
  }
  m.pendingCaches = 0;
  if (a.risk && a.world.wave % a.activity.rules.checkpointEvery !== 0) return;
  if (a.world.wave !== a.world.waves) settle(a, m, 'checkpoint');
}
/** Keep the core as it is. The choice is open between waves and banks at once, even in a risky run. */
export function sealCore(a: Arena, m: Member): string | null {
  if (a.world.phase !== 'prep') return 'Seal a core between waves.';
  if (!m.core || m.core.at) return 'You have no core to seal.';
  const core = takeCore(m)!;
  a.fx('shield', at(m.view, 1), 1.2, 24, { owner: m.view.id });
  bank(a, m, 'pickup', [], { cores: [core] });
  return null;
}
/** A core comes home with its owner. A lost battle breaks it, and so does walking out of one. */
function settleCore(a: Arena, m: Member, result: 'checkpoint' | 'extract' | 'victory' | 'defeat' | 'leave') {
  if (!m.core || result === 'checkpoint') return;
  if (result === 'defeat' || (result === 'leave' && a.inBattle)) shatterCore(m);
  else (m.earn.cores ??= []).push(takeCore(m)!);
}
/**
 * Apply loss or success rules once to this seat’s outstanding earnings and enqueue a grant. A risky
 * loss preserves only the protected roll. Database staging and credit happen later.
 */
export function settle(
  a: Arena,
  m: Member,
  result: 'checkpoint' | 'extract' | 'victory' | 'defeat' | 'leave',
) {
  if (a.training || !inPlay(m)) return;
  const success = result === 'victory' || result === 'extract' || result === 'checkpoint';
  const loss = a.risk && !success;
  if (result === 'leave' && !m.earned && !m.core && m.data.drops.length + m.data.risk.length === 0) return;
  const total = m.data.risk.length + m.data.drops.length;
  // Empty ground stays empty on defeat or extraction. Victory keeps the room
  // open so players can still choose equipment after the settlement commits.
  if (!success || result === 'extract') {
    m.data.drops.length = 0;
    clearPrompt(m.data);
  }
  const loot = m.data.risk.splice(0).filter((l) => !loss || m.data.protectedId === l.id);
  settleCore(a, m, result);
  if (loss) {
    const { shattered } = m.earn;
    m.earn = { ...earnings(), ...(shattered && { shattered }) };
    m.data.secured!.lost += total - loot.length;
  }
  if (result === 'victory') {
    m.earn.xp += 90;
    m.earn.essence += economy.rewards.victoryEssence;
    m.earn.valor +=
      a.config.mode === ModeId.DailyChallenge ? economy.rewards.dailyValor : economy.rewards.valor;
    for (let i = 0; i < a.rewardCopies * economy.chest.victory; i++)
      loot.push(
        rollLoot(a, m, -1, economy.chest.victoryBonus, 'victory', a.world.wave, i, {
          source: 'victory',
          minimum: 1,
        }),
      );
  }
  if (a.config.scaling === 'mentor' && m.build.some((h) => h.level > a.syncLevel) && success)
    m.earn.valor += economy.mission.mentorValor;
  bank(a, m, result, loot);
  m.data.protectedId = '';
}
