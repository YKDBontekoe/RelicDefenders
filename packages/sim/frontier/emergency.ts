import type { Castle } from '../../content/frontier/estate';
import { repairReach } from '../../content/frontier/services';
import { siegeRules } from '../../content/frontier/siege';
import { emergencyCost, emergencyWork, emergencyQuote, openDamage } from '../../content/frontier/economy';
import { requireRule } from '../../content/rule';
import type { EstateAccount } from '../../progression/types';
import { at, close, type Member } from '../arena';
import type { BattleSave, FrontierSave } from '../types';
import { HZ } from '../move';

function eligible(b: BattleSave, c: Castle, m: Member, id: number) {
  const p = m.view;
  if (
    !p.connected ||
    p.state !== 'alive' ||
    m.hit > 2 * HZ ||
    p.riding != null ||
    p.dodgeTicks ||
    p.slideTicks
  )
    return;
  if (!b.combat || p.id !== c.owner || b.risks.includes('noRepairs')) return;
  const target = id ? c.parts.find((q) => q.id === id) : c;
  if (!target || target.hp <= 0 || target.hp >= target.maxHp) return;
  if ('kind' in target && target.unfinished) return;
  if (!repairReach(c, p, 'kind' in target ? target : undefined)) return;
  return target;
}

/** Manual channel, interrupted by damage, movement, attacking or leaving. No advance purchase. */
export function channel(save: FrontierSave, m: Member, part: number | null, limit?: number) {
  const b = save.battle,
    c = save.estate.castle;
  requireRule(b && c && b.owner === m.view.id, 'Only the defending owner can repair.');
  if (part === null) {
    delete b.healing;
    return 'Repair stopped.';
  }
  const target = eligible(b, c, m, part);
  requireRule(target, 'Stand by a damaged structure and avoid incoming attacks.');
  requireRule(!b.healing, 'Stop your current repair first.');
  const quote = emergencyQuote(c, target);
  requireRule(quote.missing > 0, 'A builder is already repairing this damage.');
  requireRule(limit == null || quote.cost <= limit, 'Damage changed. Check the new repair price.');
  b.healing = { part, elapsed: 0, origin: at(m.view), work: emergencyWork(target, quote.missing) };
  return 'Emergency repair · Stand still and avoid damage.';
}

/** Count only uninterrupted simulation ticks. The host charges each elapsed instalment separately. */
export function maintenance(b: BattleSave, c: Castle, m: Member) {
  const q = b.healing;
  if (!q) return false;
  if (
    m.frame.fire ||
    m.frame.alt ||
    m.frame.technique ||
    !close(q.origin, m.view, 0.55) ||
    !eligible(b, c, m, q.part)
  ) {
    delete b.healing;
    return false;
  }
  q.elapsed++;
  return q.elapsed >= HZ * siegeRules.emergencyInterval;
}

/** Apply one instalment under the same lock as the structural health and wallet. */
export function restoreStep(save: FrontierSave, m: Member, profile: EstateAccount) {
  const b = save.battle,
    c = save.estate.castle;
  requireRule(
    b && c && profile.id === b.owner && b.healing && b.healing.elapsed >= HZ * siegeRules.emergencyInterval,
    'Repair interrupted.',
  );
  const target = eligible(b, c, m, b.healing.part);
  requireRule(target, 'Repair interrupted.');
  // Charge the increase in the cumulative quote. The final tick cannot round up a second
  // time or extend the order when the same wall takes another hit during the channel.
  const id = b.healing.part;
  const unpaid = openDamage(
    target,
    c.jobs.find((j) => j.part === id && j.task === 'repair'),
  );
  requireRule(unpaid > 0, 'A builder is already repairing this damage.');
  const order = (b.healing.work ??= emergencyWork(target, unpaid));
  const served = Math.floor((order.amount * order.done) / order.steps);
  const next = Math.floor((order.amount * (order.done + 1)) / order.steps);
  const hp = Math.min(unpaid, next - served);
  const cost = emergencyCost(order, served + hp) - emergencyCost(order, served);
  if (cost > 0) profile.spend(cost);
  order.done++;
  b.repairs += cost;
  save.estate.history.repairs += cost;
  target.hp += hp;
  if (b.missing[id]) {
    const restored = Math.min(hp, b.missing[id]);
    b.missing[id] -= restored;
    target.discount = Math.max(0, (target.discount ?? 0) - restored);
  }
  if (hp >= unpaid || order.done >= order.steps) delete b.healing;
  else b.healing.elapsed = 0;
  return hp;
}
