import { requiredStation } from '../../packages/db/validation';
import { FacilityId } from '../../packages/content';
import type { Realm } from '../../packages/progression';
import { RuleError } from '../../packages/progression/loot';
import { active } from './registry';

/** Movement and conversation are authoritative simulation state. A menu
 * URL or a client-supplied NPC number cannot authorize a transaction. */
export function requireStation(
  player: string,
  realm: Realm,
  route: 'act' | 'social',
  action: { type: string; op?: unknown },
) {
  validateStation(active.get(player)?.talkingTo(player, realm), route, action);
}
/** Reject remote smith and merchant operations unless the simulation confirms the required conversation. Salvage remains portable. */
export function validateStation(
  station: number | undefined,
  route: 'act' | 'social',
  action: { type: string; op?: unknown },
) {
  const required = requiredStation(route, action);
  if (!required) return;
  if (required === 'cursed') {
    if (station !== FacilityId.CursedMerchant)
      throw new RuleError('Speak to the Cursed Merchant inside the castle first.');
    return;
  }
  if (required === 'workshop') {
    if (station !== FacilityId.DefenseWorkshop)
      throw new RuleError('Speak to the engineer in the Defense Workshop first.');
    return;
  }
  const smith = required === 'smith';
  if (station !== (smith ? FacilityId.Blacksmith : FacilityId.Marketplace))
    throw new RuleError(
      smith
        ? 'Speak to the blacksmith at headquarters first.'
        : 'Speak to the merchant in the marketplace first.',
    );
}
