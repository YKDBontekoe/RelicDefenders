import { modes } from '../content';
import { clearPrompt } from './cues';
import { assault } from '../content/assault';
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
  bonus,
  playerCount,
} from './arena';
import { groundAt, type Point } from '../content/layout';
import { clamp, dist2, HZ } from './move';
import type { Drop, Loot, Reward } from './types';

function rollId(a: Arena, n: number) {
  // Rotate a unique run UUID suffix. A deterministic fixture can replay the
  // same run with no access to wall-clock time or a platform UUID generator.
  const text = a.config.runId.replaceAll('-', '');
  if (!/^[a-f0-9]{32}$/i.test(text)) return a.config.runId + '-' + n.toString(36);
  const suffix = ((parseInt(text.slice(24), 16) + n) >>> 0).toString(16).padStart(8, '0');
  return a.config.runId.slice(0, -8) + suffix;
}
/**
 * Consume one draw from this seat’s loot stream. Record the wave, region and eligible party at drop
 * time. Extra adds percentage points to the rarity bonus.
 */
export function rollLoot(a: Arena, m: Member, boss = -1, extra = 0): Loot {
  const serial = a.uid();
  return {
    id: rollId(a, serial),
    seed: Math.floor(m.lootRandom() * 0x100000000),
    map: a.world.map,
    wave: a.world.wave,
    boss,
    bonus: a.rewardBonus + extra,
    party: [...a.members.values()].filter(inPlay).map((m) => m.view.id),
  };
}
function bank(a: Arena, m: Member, result: Reward['result'], loot: Loot[]) {
  // Pickup receipts avoid sharing pending earnings with the next checkpoint.
  const awards = result === 'pickup' ? earnings() : m.earn;
  if (result !== 'pickup') m.earn = earnings();
  if (a.training) awards.secrets = m.earn.secrets.splice(0);
  const key = result + '-' + a.uid();
  for (const table of [awards.weapons, awards.defenses]) {
    for (const id of Object.keys(table)) table[Number(id)] = Math.max(1, Math.round(table[Number(id)]));
  }
  awards.gold = Math.round(awards.gold);
  awards.xp = Math.round(awards.xp);
  const secured = m.data.secured!;
  secured.count += loot.length;
  for (const key of ['xp', 'gold', 'essence', 'crystals', 'valor'] as const) secured[key] += awards[key];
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
    heroes: m.build.map((h) => h.id),
    stats: structuredClone(m.data.report),
    seconds: Math.ceil(a.battleTime / HZ),
    partySize: Math.max(a.playersAtStart, playerCount(a)),
  });
  m.data.banked.push(...loot);
  // Older receipts are in durable inventory and no longer needed in room patches.
  if (m.data.banked.length > 96) m.data.banked.splice(0, m.data.banked.length - 96);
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
export function claim(a: Arena, m: Member, id: string): string | null {
  const i = m.data.drops.findIndex((d) => d.loot.id === id);
  if (i < 0) return 'This drop is unavailable.';
  const drop = m.data.drops[i];
  if (!reachableDrop(a, m, drop)) return 'Move closer with a clear path to collect the drop.';
  m.data.drops.splice(i, 1);
  if (m.data.pickupIds) {
    m.data.pickupIds = m.data.pickupIds.filter((key) => key !== id);
    if (!m.data.pickupIds.length) clearPrompt(m.data);
  }
  if (a.risk && a.world.phase !== 'postmatch') m.data.risk.push(drop.loot);
  else bank(a, m, 'pickup', [drop.loot]);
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
  const caster = attacker.owner;
  caster.data.report.kills++;
  if (attacker.tower) {
    attacker.tower.view.kills++;
    if (!attacker.tower.view.temporary) defenseReport(attacker.tower).kills++;
  }
  const foe = e.view;
  const boss = foe.boss >= 0;
  const coord = (n: number) => Math.min(15, Math.max(0, Math.floor((n / a.scene.bounds + 1) * 8)));
  a.world.heat[coord(foe.z) * 16 + coord(foe.x)]++;
  // Summoned enemies are valid kill/assist targets but cannot farm more drops.
  if (e.bonusSpawn) return;
  const group = Math.pow(Math.max(1, a.playersAtStart), 0.43);
  const worth = boss ? 42 : foe.elite ? 5 : 1;
  // Preserve a modest co-op bonus while offsetting extra spawns in larger parties.
  const share = boss ? 1 : Math.pow(1 + assault.additionalSeat * (a.playersAtStart - 1), -0.72) * e.credit;
  const mana = ((boss ? 40 : foe.elite ? 11 : 4) / group) * (a.has(ModifierId.Drought) ? 0.7 : 1);
  if (!a.activity.rules.weaponsOnly) a.fx('mana', at(foe, 0.7), 0.4, 11, { to: at(caster.view, 0.9) });
  for (const m of a.members.values()) {
    if (!inPlay(m)) continue;
    if (!a.activity.rules.weaponsOnly) {
      grantMana(m, mana, e.credit);
    }
    m.earn.xp += worth * share * (1 + Math.min(3, a.config.difficulty * 0.22));
    m.earn.gold += worth * share;
    m.earned = true;
    if (boss) {
      m.earn.bosses.push(foe.boss);
      m.earn.crystals += a.config.difficulty >= 2 ? 2 : 1;
      m.earn.essence += 10;
    } else {
      m.earn.kills[foe.kind] = (m.earn.kills[foe.kind] ?? 0) + 1;
      if (m.lootRandom() < assault.essenceChance * e.credit) m.earn.essence++;
    }
    if (
      boss ||
      m.lootRandom() < (foe.elite ? assault.eliteEquipmentChance : assault.equipmentChance) * e.credit
    ) {
      const loot = rollLoot(a, m, foe.boss, (e.secret ? 50 : 0) + a.activity.rules.bossLoot);
      if (m.lootContext) loot.roll = m.lootContext(loot);
      m.data.drops.push({ ...landing(a, foe), loot });
    }
  }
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
  if (!a.activity.rules.weaponsOnly)
    m.view.mana += Math.round((a.has(ModifierId.Drought) ? 56 : 80) * bonus(buildOf(m).stats ?? {}, 'mana'));
  m.earn.xp += 16;
  m.earn.gold += 12;
  m.earn.essence += 3;
  // Only defeating the echo and completing its wave opens a sealed cache.
  for (let n = 0; n < m.pendingCaches; n++) {
    m.earn.secrets.push(a.world.map);
    m.earn.essence += 12;
    m.data.risk.push(rollLoot(a, m, -1, 35));
  }
  m.pendingCaches = 0;
  if (a.risk && a.world.wave % a.activity.rules.checkpointEvery !== 0) return;
  if (a.world.wave !== a.world.waves) settle(a, m, 'checkpoint');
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
  if (result === 'leave' && !m.earned && m.data.drops.length + m.data.risk.length === 0) return;
  const total = m.data.risk.length + m.data.drops.length;
  // Empty ground stays empty on defeat or extraction. Victory keeps the room
  // open so players can still choose equipment after the settlement commits.
  if (!success || result === 'extract') {
    m.data.drops.length = 0;
    clearPrompt(m.data);
  }
  const loot = m.data.risk.splice(0).filter((l) => !loss || m.data.protectedId === l.id);
  if (loss) {
    m.earn = earnings();
    m.data.secured!.lost += total - loot.length;
  }
  if (result === 'victory') {
    m.earn.gold += 65;
    m.earn.xp += 90;
    m.earn.essence += 15;
    m.earn.valor += modes[a.config.mode].rules.valor;
    loot.push(rollLoot(a, m, -1, 30));
  }
  const gold = m.earn.gold * (1 + (a.rewardBonus + Math.min(90, a.config.difficulty * 10)) / 100);
  m.earn.gold = Math.max(0, Math.ceil(gold - creditTolerance));
  if (a.config.scaling === 'mentor' && m.build.some((h) => h.level > a.syncLevel) && success) m.earn.valor++;
  bank(a, m, result, loot);
  m.data.protectedId = '';
}
