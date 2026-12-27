import { weapons } from '../content';
import { canonicalSlots, regions, runeTypes, slotNames, tiers } from './catalog';
import { canTrade, findById, loose, receive, requireRule, socketOf } from './loot';
import type { Offer, Order, Profile, Tradable } from './types';

export function describeGoods(asset: Tradable): string {
  switch (asset.kind) {
    case 'gear':
      return tiers[asset.gear.tier].name + ' ' + asset.gear.name + ' · Lv ' + asset.gear.level;
    case 'rune':
      return runeTypes[asset.rune.kind].name + ' rune · Lv ' + asset.rune.level;
    case 'material':
      return regions[asset.material] + ' × ' + asset.quantity;
  }
}
export function describeOrder(order: Order): string {
  switch (order.kind) {
    case 'material':
      return regions[order.id] + ' × ' + (order.quantity ?? 1);
    case 'rune':
      return runeTypes[order.id].name + ' rune';
    case 'weapon':
      return tiers[order.tier ?? 0].name + '+ ' + weapons[order.id].name;
    case 'armor':
      return tiers[order.tier ?? 0].name + '+ ' + slotNames[order.id];
  }
}
export function validOrder(order: Order): boolean {
  switch (order.kind) {
    case 'weapon':
      return !!weapons[order.id] && !order.quantity;
    case 'armor':
      return canonicalSlots.includes(order.id) && order.id !== 0 && !order.quantity;
    case 'rune':
      return !!runeTypes[order.id] && !order.quantity && !order.tier;
    case 'material':
      return !!regions[order.id] && !order.tier;
  }
}
export function matchesOrder(asset: Tradable, order: Order): boolean {
  switch (order.kind) {
    case 'weapon':
      return asset.kind === 'gear' && asset.gear.weapon === order.id && asset.gear.tier >= (order.tier ?? 0);
    case 'armor':
      return asset.kind === 'gear' && asset.gear.slot === order.id && asset.gear.tier >= (order.tier ?? 0);
    case 'rune':
      return asset.kind === 'rune' && asset.rune.kind === order.id;
    case 'material':
      return (
        asset.kind === 'material' && asset.material === order.id && asset.quantity === (order.quantity ?? 1)
      );
  }
}
export function saleOffer(asset: Tradable): Offer {
  switch (asset.kind) {
    case 'gear':
      return { item: asset.gear.id };
    case 'rune':
      return { rune: asset.rune.id };
    case 'material':
      return { material: asset.material, quantity: asset.quantity };
  }
}
export function previewOffer(p: Profile, offer: Offer, recipient?: string): Tradable[] {
  const values: Tradable[] = [];
  requireRule(p.money.gold >= (offer.gold ?? 0), 'Insufficient gold.');
  if (offer.item) {
    const gear = findById(p.items, offer.item, 'equipment');
    loose(gear);
    requireRule(
      canTrade(gear, recipient),
      'Binding, socketed runes or a party restriction prevent this transfer.',
    );
    const publicGear = structuredClone(gear);
    publicGear.party = [];
    delete publicGear.sourceDrop;
    values.push({ kind: 'gear', gear: publicGear });
  }
  if (offer.rune) {
    const rune = findById(p.runes, offer.rune, 'rune');
    requireRule(
      !rune.escrow && !rune.favorite && !socketOf(p, rune.id),
      'Unlock, withdraw and unsocket the rune first.',
    );
    values.push({ kind: 'rune', rune: structuredClone(rune) });
  }
  if (offer.material !== undefined) {
    const quantity = offer.quantity ?? 1;
    requireRule(p.materials[offer.material] >= quantity, 'Insufficient materials.');
    values.push({ kind: 'material', material: offer.material, quantity });
  } else requireRule(!offer.quantity, 'Choose a material.');
  return values;
}
/** Reserve once. Gold and stackables leave spendable balances. Unique instances
 * remain owned, with escrow as their only possible location until settlement. */
export function reserve(p: Profile, offer: Offer, recipient?: string): Tradable[] {
  const preview = previewOffer(p, offer, recipient);
  if (offer.item) findById(p.items, offer.item, 'item').location = 'escrow';
  if (offer.rune) findById(p.runes, offer.rune, 'rune').escrow = true;
  if (offer.material !== undefined) p.materials[offer.material] -= offer.quantity ?? 1;
  p.money.gold -= offer.gold ?? 0;
  return preview;
}
export function release(p: Profile, offer: Offer, recipient?: Profile) {
  const target = recipient ?? p;
  if (offer.item) {
    const gear = findById(p.items, offer.item, 'item');
    requireRule(gear.location === 'escrow', 'Escrow unavailable.');
    if (recipient) {
      requireRule(canTrade(gear, recipient.id), 'Binding prevents this trade.');
      delete gear.sourceDrop;
      // An unrestricted sale may go to a stranger. Never reveal the original
      // mission roster to them, or make them eligible if they ascend the item.
      if (!gear.party.includes(recipient.id)) gear.party = [];
      for (const h of p.heroes) h.loadouts = h.loadouts.filter((l) => !l.gear.includes(gear.id));
    }
    p.items.splice(p.items.indexOf(gear), 1);
    receive(target, gear);
  }
  if (offer.rune) {
    const rune = findById(p.runes, offer.rune, 'rune');
    requireRule(rune.escrow, 'Escrow unavailable.');
    rune.escrow = false;
    p.runes.splice(p.runes.indexOf(rune), 1);
    target.runes.push(rune);
  }
  if (offer.material !== undefined) target.materials[offer.material] += offer.quantity ?? 1;
  target.money.gold += offer.gold ?? 0;
}
export function auctionMinimum(auction: { reserve: number; bid: number }): number {
  return Math.max(auction.reserve, auction.bid + 1);
}
