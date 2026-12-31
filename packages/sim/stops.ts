import { maps } from '../content';
import { burdens, encounters, journeyRules, StopId, stops, WareId, type Outcome } from '../content/journey';
import { type Arena, type Member, combine, inPlay, refreshPrivate } from './arena';
import { drawBoon, eligibleBoons, grantBoon, oweBoon } from './boons';
import { reinforce } from './defenses';
import { currentStop, takeStop } from './route';
import type { Visit } from './types';

const { prices } = journeyRules;
const chance = (sample: number) => sample / 2 ** 32;

/** Move the party to its chosen stop and resolve everything that happens on arrival. */
export function settleStop(a: Arena) {
  const stop = takeStop(a);
  if (stop.kind === StopId.Shrine) {
    a.vigor += journeyRules.shrineHealth;
    a.setCores();
  }
  for (const m of a.members.values()) {
    if (!inPlay(m)) continue;
    if (stop.kind === StopId.Supplies) m.view.mana += journeyRules.supplies;
    if (stop.kind === StopId.Shrine) liftBurdens(a, m);
    visitStop(a, m.view.id);
  }
  a.announce(
    stop.map === undefined
      ? stops[stop.kind].name
      : (stop.risky ? 'Dangerous road to ' : 'Safe road to ') + maps[stop.map].name,
  );
}

/** Lay out this player's own goods or offers. Someone who joins at the stop is served as well. */
export function visitStop(a: Arena, id: string) {
  const m = a.members.get(id);
  const stop = currentStop(a);
  if (!m || !stop || a.world.phase !== 'prep') return;
  if (stop.kind === StopId.Merchant) m.data.stop = { wares: stock(a, m) };
  if (stop.kind === StopId.Encounter) m.data.stop = { encounter: encounterAt(a) };
}
function stock(a: Arena, m: Member): NonNullable<Visit['wares']> {
  const sealed = eligibleBoons(a, m)
    .map((boon) => ({ boon, key: a.streams.stop('ware', m.view.id, a.world.wave, boon) }))
    .sort((x, y) => x.key - y.key || x.boon - y.boon)
    .slice(0, 2)
    .map(({ boon }) => ({ ware: WareId.Boon, boon, price: prices.boon }));
  return [...sealed, { ware: WareId.Balm, price: prices.balm }, { ware: WareId.Storm, price: prices.storm }];
}
/** The whole party meets the same person. A run meets everyone once before anyone returns. */
function encounterAt(a: Arena) {
  const order = encounters
    .map((_, id) => ({ id, key: a.streams.stop('encounter', '', 0, id) }))
    .sort((x, y) => x.key - y.key || x.id - y.id);
  const { log, path, stops: chart } = a.world.journey!;
  const met = [...log.flatMap((act) => act.kinds), ...path.slice(0, -1).map((id) => chart[id].kind)];
  return order[met.filter((kind) => kind === StopId.Encounter).length % order.length].id;
}

/** Buy one of the goods or accept one of the offers. Return a rejection or null. */
export function deal(a: Arena, m: Member, choice: number): string | null {
  const visit = m.data.stop;
  if (visit?.wares) return buy(a, m, visit.wares[choice]);
  if (visit?.encounter !== undefined) return answer(a, m, visit, choice);
  return 'Nobody is waiting here.';
}
function pay(m: Member, price: number) {
  if (m.view.mana < price) return false;
  m.view.mana -= price;
  return true;
}
function buy(a: Arena, m: Member, item: NonNullable<Visit['wares']>[number] | undefined) {
  if (!item) return 'Vesper has nothing like that.';
  if (item.sold) return 'Already sold.';
  if (item.boon !== undefined && m.data.boons?.includes(item.boon)) return 'You already hold this boon.';
  if (item.ware === WareId.Balm && a.world.objectives.every((o) => o.hp >= o.maxHp))
    return 'Every Heartstone is at full health.';
  if (!pay(m, item.price)) return 'Not enough mana.';
  item.sold = true;
  if (item.boon !== undefined) grantBoon(a, m, item.boon);
  else if (item.ware === WareId.Balm)
    for (const o of a.world.objectives)
      o.hp = Math.min(o.maxHp, o.hp + Math.round(o.maxHp * journeyRules.balm));
  else chargeUltimates(m);
  return null;
}
function answer(a: Arena, m: Member, visit: Visit, choice: number) {
  const offer = encounters[visit.encounter!].offers[choice];
  if (!offer) return 'That was not on offer.';
  if (visit.taken !== undefined) return 'You have already answered.';
  if (offer.cost && !pay(m, offer.cost)) return 'Not enough mana.';
  visit.taken = choice;
  if (offer.chance === undefined) resolve(a, m, visit, offer.gain);
  else {
    visit.won = chance(a.streams.stop('wager', m.view.id, a.world.wave)) < offer.chance;
    resolve(a, m, visit, visit.won ? offer.gain : (offer.loss ?? {}));
  }
  return null;
}
function resolve(a: Arena, m: Member, visit: Visit, { mana = 0, ultimate, boon, burden }: Outcome) {
  m.view.mana += mana;
  if (ultimate) chargeUltimates(m);
  if (boon === 'choose' && !oweBoon(a, m)) m.view.mana += journeyRules.noBoonMana;
  if (boon === 'random') {
    const id = drawBoon(a, m);
    if (id === undefined) m.view.mana += journeyRules.noBoonMana;
    else {
      visit.boon = id;
      grantBoon(a, m, id);
    }
  }
  if (burden) visit.burden = addBurden(a, m);
}
function chargeUltimates(m: Member) {
  for (const hero of m.view.deck) hero.charge = 100;
}

/** Burdens and their removal move the same stats, so lifting one restores the build exactly. */
function weigh(a: Arena, m: Member, id: number, sign: 1 | -1) {
  const stats = Object.fromEntries(
    Object.entries(burdens[id].stats).map(([stat, value]) => [stat, sign * value]),
  );
  for (const hero of m.build) hero.stats = combine(hero.stats, stats);
  reinforce(a, m, stats);
}
function addBurden(a: Arena, m: Member) {
  const held = m.data.burdens ?? [];
  const free = Object.keys(burdens)
    .map(Number)
    .filter((id) => !held.includes(id));
  if (!free.length) return;
  const id = free[Math.floor(chance(a.streams.stop('burden', m.view.id, a.world.wave)) * free.length)];
  m.data.burdens = [...held, id];
  weigh(a, m, id, 1);
  refreshPrivate(m);
  return id;
}
function liftBurdens(a: Arena, m: Member) {
  for (const id of m.data.burdens ?? []) weigh(a, m, id, -1);
  delete m.data.burdens;
  refreshPrivate(m);
}
