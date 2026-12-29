import { economy } from '../progression/economy';
import { registerActions } from '../progression/dispatch';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm';
import { marketFee } from '../progression/catalog';
import { requireRule } from '../progression/loot';
import {
  describeGoods,
  matchesOrder,
  release,
  reserve,
  saleOffer,
  validOrder,
  priceCategory,
  tradingUnlocked,
} from '../progression/trade';
import type {
  Gear,
  Listing,
  Person,
  Profile,
  Realm,
  Social,
  SocialAction,
  Trade,
} from '../progression/types';
import { socialOwner } from './validation';
import * as db from './schema';
import {
  activeSeason,
  enteredRealm,
  journal,
  openProfiles,
  person,
  scope,
  writeProfiles,
  type Tx,
} from './storage';

const between = (a: string, b: string) =>
  or(
    and(eq(db.relations.owner, a), eq(db.relations.target, b)),
    and(eq(db.relations.owner, b), eq(db.relations.target, a)),
  );
const addressed = (id: string) => or(eq(db.relations.owner, id), eq(db.relations.target, id));
/** Check for an account-wide block in either direction. A self lookup has no peer edge. */
export async function blocked(tx: Tx, id: string, target: string) {
  if (id === target) return false;
  const rows = await tx
    .select()
    .from(db.relations)
    .where(and(between(id, target), eq(db.relations.state, 'blocked')));
  return rows.length > 0;
}
/**
 * Build the requesting player’s contacts, messages and realm market view. Apply both directions of
 * blocking to peer data and return only anonymous prices in public sale history.
 */
export async function getSocial(tx: Tx, id: string, realm: Realm): Promise<Social> {
  const messages = await tx
    .select()
    .from(db.messages)
    .where(
      and(
        gte(db.messages.created, new Date(Date.now() - 30 * 86400000)),
        or(eq(db.messages.owner, id), eq(db.messages.target, id)),
      ),
    )
    .orderBy(desc(db.messages.created))
    .limit(100);
  const trades = await tx
    .select()
    .from(db.trades)
    .where(and(eq(db.trades.realm, realm), or(eq(db.trades.owner, id), eq(db.trades.target, id))));
  const listings = await tx
    .select({
      data: db.listings.data,
      owner: db.listings.owner,
      shop: sql<string>`${db.realms.state}->>'shop'`,
      name: db.players.name,
    })
    .from(db.listings)
    .innerJoin(db.players, eq(db.players.id, db.listings.owner))
    .innerJoin(db.realms, and(eq(db.realms.owner, db.listings.owner), eq(db.realms.realm, db.listings.realm)))
    .where(eq(db.listings.realm, realm))
    .orderBy(desc(db.listings.expires));
  // Idle polls run at READ COMMITTED without the market lock. Apply the
  // block list after reading all peer data, including concurrent listings.
  const links = await tx.select().from(db.relations).where(addressed(id));
  const omit = new Set(
    links.filter((e) => e.state === 'blocked').map((e) => (e.target === id ? e.owner : e.target)),
  );
  const ids = new Set<string>([id]);
  for (const row of [...messages, ...links]) {
    ids.add(row.owner);
    ids.add(row.target);
  }
  const players = await tx
    .select()
    .from(db.players)
    .where(inArray(db.players.id, [...ids]));
  const contacts = new Map(players.map((p) => [p.id, person(p)]));
  requireRule(contacts.has(id), 'Unknown player.');
  const party = (uid: string): Person => contacts.get(uid)!;
  const parties = (state: string, inbound = false) =>
    links
      .filter((l) => l.state === state && (inbound ? l.target : l.owner) === id)
      .map((l) => party(inbound ? l.owner : l.target));
  const season = realm === 'eternal' ? 'eternal' : await activeSeason(tx);
  const history = await tx
    .select({ name: db.transfers.name, price: db.transfers.price, created: db.transfers.created })
    .from(db.transfers)
    .where(
      and(eq(db.transfers.kind, 'market'), eq(db.transfers.realm, realm), eq(db.transfers.season, season)),
    )
    .orderBy(desc(db.transfers.created))
    .limit(100);
  return {
    hints: await priceHistory(tx, realm, season),
    friends: parties('accepted'),
    incoming: parties('requested', true),
    outgoing: parties('requested'),
    blocked: parties('blocked'),
    trades: trades.filter((t) => !omit.has(t.owner) && !omit.has(t.target)).map((t) => t.data),
    listings: listings
      .filter((l) => !omit.has(l.owner))
      .map((l) => ({ ...l.data, shop: l.shop, owner: { ...l.data.owner, name: l.name } })),
    history: history.map((row) => ({ name: row.name, price: row.price, time: row.created.getTime() })),
    messages: messages
      .reverse()
      .filter((m) => !omit.has(m.owner) && !omit.has(m.target))
      .map((m) => ({ from: party(m.owner), to: party(m.target), body: m.body, time: m.created.getTime() })),
  };
}

function cancelListing(p: Profile, listing: Listing) {
  if (listing.sale) release(p, saleOffer(listing.sale));
  else p.money.gold += listing.price;
}
async function removeTrade(tx: Tx, trade: Trade) {
  await tx.delete(db.trades).where(eq(db.trades.id, trade.id));
}
async function refundTrade(tx: Tx, realm: Realm, trade: Trade, now: number) {
  const people = await openProfiles(
    tx,
    trade.parties.map((p) => p.id),
    realm,
    now,
  );
  const changes = people.map((p, i) => {
    const before = structuredClone(p);
    release(p, trade.offers[i]);
    return { before, after: p };
  });
  await removeTrade(tx, trade);
  await writeProfiles(tx, changes, 'refund:' + trade.id, 'trade-refund', { trade: trade.id });
}
/**
 * Under the market lock, settle auctions and refund other escrow due by the supplied Unix time in
 * milliseconds. Use all only when closing every offer in a realm at rollover.
 */
export async function reclaimExpired(tx: Tx, realm: Realm, now: number, all = false) {
  const time = new Date(now);
  for (const l of await tx
    .select()
    .from(db.listings)
    .where(and(eq(db.listings.realm, realm), all ? undefined : lte(db.listings.expires, time)))) {
    const auction = l.data.auction;
    const [p, winner] = await openProfiles(
      tx,
      auction?.bidder ? [l.owner, auction.bidder.id] : [l.owner],
      realm,
      now,
    );
    const changes = [{ before: structuredClone(p), after: p }];
    const settle = auction?.bidder && l.data.sale && tradingUnlocked(p) && tradingUnlocked(winner);
    if (settle && auction && l.data.sale) {
      changes.push({ before: structuredClone(winner), after: winner });
      release(p, saleOffer(l.data.sale), winner);
      const fee = marketFee(p, auction.bid);
      p.money.gold += auction.bid - fee;
      await tx.insert(db.transfers).values({
        id: l.id,
        owner: p.id,
        target: winner.id,
        realm,
        season: p.season,
        kind: 'market',
        name: describeGoods(l.data.sale),
        price: auction.bid,
        fee,
        details: l.data,
      });
    } else {
      cancelListing(p, l.data);
      // A pre-upgrade bid from a locked player must remain refundable.
      if (auction?.bidder) {
        changes.push({ before: structuredClone(winner), after: winner });
        winner.money.gold += auction.bid;
      }
    }
    await tx.delete(db.listings).where(eq(db.listings.id, l.id));
    await writeProfiles(tx, changes, 'close:' + l.id, settle ? 'auction-complete' : 'listing-refund', {
      listing: l.id,
    });
  }
  for (const t of await tx
    .select()
    .from(db.trades)
    .where(and(eq(db.trades.realm, realm), all ? undefined : lte(db.trades.expires, time)))) {
    await refundTrade(tx, realm, t.data, now);
  }
}

type Requests = { [A in SocialAction as A['type']]: A };
interface Exchange {
  tx: Tx;
  id: string;
  realm: Realm;
  now: number;
  self: Profile;
  target?: string;
  other?: Profile;
  outbid?: Profile;
  trade?: Trade;
  listing?: Listing;
  links: (typeof db.relations.$inferSelect)[];
  peerWrite?: boolean;
}
type Handlers = {
  [K in keyof Requests]: (ctx: Exchange, a: Requests[K]) => Promise<void>;
};

// Resolve ownership and the complete lock set under the market lock. The
// acting player must be a party to the trade or own the stall to withdraw.
async function authorize(tx: Tx, id: string, realm: Realm, a: SocialAction, now: number) {
  const owner = socialOwner(a);
  const tradeRow =
    'trade' in a
      ? (
          await tx
            .select()
            .from(db.trades)
            .where(and(eq(db.trades.id, a.trade), eq(db.trades.realm, realm)))
        )[0]
      : undefined;
  const listing =
    'listing' in a
      ? (
          await tx
            .select()
            .from(db.listings)
            .where(and(eq(db.listings.id, a.listing), eq(db.listings.realm, realm)))
        )[0]
      : undefined;
  let target = 'player' in a ? a.player : undefined;
  if ('trade' in a) {
    requireRule(tradeRow && (tradeRow.owner === id || tradeRow.target === id), 'Trade unavailable.');
    requireRule(tradeRow.data.revision === a.revision, 'Offer changed. Review it again.');
    target = tradeRow.owner === id ? tradeRow.target : tradeRow.owner;
  }
  if ('listing' in a) {
    requireRule(listing, 'Listing already closed.');
    if (owner === 'seller') requireRule(listing.owner === id, 'Only the owner can withdraw.');
    else target = listing.owner;
  }
  if (owner === 'friendCode' && a.type === 'request') {
    const [row] = await tx.select({ id: db.players.id }).from(db.players).where(eq(db.players.code, a.code));
    requireRule(row, 'Friend code not found.');
    target = row.id;
  }
  requireRule(id !== target, 'Choose another player.');
  if (target && !['block', 'unblock', 'cancel'].includes(a.type))
    requireRule(!(await blocked(tx, id, target)), 'Player unavailable.');
  if (a.type === 'block') {
    const shared = await tx
      .select()
      .from(db.trades)
      .where(
        or(
          and(eq(db.trades.owner, id), eq(db.trades.target, a.player)),
          and(eq(db.trades.owner, a.player), eq(db.trades.target, id)),
        ),
      );
    for (const t of shared) await refundTrade(tx, t.realm as Realm, t.data, now);
  }
  // Friendship is account-wide. Never opt someone into a season by inviting them.
  if (owner === 'member' && a.type === 'trade') {
    const [active] = await tx
      .select({ owner: db.realms.owner })
      .from(db.realms)
      .where(and(scope(db.realms, a.player, realm), enteredRealm));
    requireRule(active, 'This player has not entered this realm.');
  }

  const changed = owner !== 'contact' && owner !== 'friendCode';
  return { changed, target, listing: listing?.data, trade: tradeRow?.data };
}
const community: Pick<Handlers, 'request' | 'accept' | 'remove' | 'block' | 'unblock' | 'message'> = {
  async request({ tx, id, target, links }) {
    requireRule(!links.length, 'Invitation or friendship already exists.');
    await limitInvites(tx, id);
    await relation(tx, id, target!, 'requested');
  },
  async accept({ tx, id, links }, a) {
    requireRule(
      links.some((l) => l.target === id && l.state === 'requested'),
      'No invitation to accept.',
    );
    await relation(tx, id, a.player, 'accepted');
    await relation(tx, a.player, id, 'accepted');
  },
  async remove({ tx, id }, a) {
    await tx.delete(db.relations).where(between(id, a.player));
  },
  async block({ tx, id }, a) {
    await tx
      .delete(db.relations)
      .where(
        and(
          between(id, a.player),
          or(eq(db.relations.state, 'accepted'), eq(db.relations.state, 'requested')),
        ),
      );
    await relation(tx, id, a.player, 'blocked');
  },
  async unblock({ tx, id }, a) {
    await tx
      .delete(db.relations)
      .where(
        and(eq(db.relations.owner, id), eq(db.relations.target, a.player), eq(db.relations.state, 'blocked')),
      );
  },
  async message({ tx, id, links, now }, a) {
    requireRule(
      links.some((l) => l.state === 'accepted'),
      'Only friends can exchange messages.',
    );
    await limitMessages(tx, id, now);
    await tx.insert(db.messages).values({ id: randomUUID(), owner: id, target: a.player, body: a.body });
  },
};

async function closeTrade(ctx: Exchange, complete: boolean) {
  const { tx, id, realm, self } = ctx;
  const trade = ctx.trade!,
    other = ctx.other!;
  const me = trade.parties[0].id === id ? 0 : 1,
    them = me === 0 ? 1 : 0;
  ctx.peerWrite = true;

  release(self, trade.offers[me], complete ? other : undefined);
  release(other, trade.offers[them], complete ? self : undefined);
  await removeTrade(tx, trade);
  if (complete)
    await tx.insert(db.transfers).values({
      id: trade.id,
      owner: id,
      target: other.id,
      realm,
      season: self.season,
      kind: 'direct',
      name: 'Direct trade',
      price: (trade.offers[me].gold ?? 0) + (trade.offers[them].gold ?? 0),
      fee: 0,
      details: trade,
    });
}
async function saveTrade(tx: Tx, trade: Trade) {
  await tx.update(db.trades).set({ data: trade }).where(eq(db.trades.id, trade.id));
}

const direct: Pick<Handlers, 'trade' | 'offer' | 'confirm' | 'cancel'> = {
  async trade({ tx, id, realm, self, target, other, now }, a) {
    const current = await tx
      .select()
      .from(db.trades)
      .where(and(eq(db.trades.realm, realm), or(eq(db.trades.owner, id), eq(db.trades.target, id))));
    requireRule(current.length < 8, 'Close an existing trade first.');
    requireRule(!current.some((t) => t.target === target || t.owner === target), 'A trade is already open.');
    const peerTrades = await tx
      .select({ id: db.trades.id })
      .from(db.trades)
      .where(
        and(eq(db.trades.realm, realm), or(eq(db.trades.owner, a.player), eq(db.trades.target, a.player))),
      );
    requireRule(peerTrades.length < 8, 'This player has too many open trades.');
    const data: Trade = {
      id: randomUUID(),
      revision: 0,
      parties: [person(self), person(other!)],
      offers: [{}, {}],
      preview: [[], []],
      confirmed: [false, false],
      expires: now + 15 * 60_000,
    };
    await tx
      .insert(db.trades)
      .values({ id: data.id, realm, owner: id, target: a.player, data, expires: new Date(data.expires) });
  },
  async offer({ tx, id, self, other, trade }, a) {
    requireRule(trade && other, 'Trade unavailable.');
    const me = trade.parties[0].id === id ? 0 : 1;

    release(self, trade.offers[me]);
    trade.preview[me] = reserve(self, a.offer, other.id);
    trade.offers[me] = a.offer;
    trade.revision++;
    trade.confirmed = [false, false];

    await saveTrade(tx, trade);
  },
  async confirm(ctx) {
    const { tx, trade, id } = ctx;
    requireRule(trade, 'Trade unavailable.');
    const me = trade.parties[0].id === id ? 0 : 1;

    requireRule(
      trade.offers.some((o, i) => o.gold || trade.preview[i].length),
      'At least one party must offer something.',
    );
    trade.confirmed[me] = true;

    if (trade.confirmed.every(Boolean)) await closeTrade(ctx, true);
    else await saveTrade(tx, trade);
  },
  async cancel(ctx) {
    await closeTrade(ctx, false);
  },
};

async function stall({ tx, id, realm, self, now }: Exchange, price: number) {
  const mine = await tx
    .select({ id: db.listings.id })
    .from(db.listings)
    .where(scope(db.listings, id, realm));
  requireRule(mine.length < 30, 'Your market stalls are full.');
  const data: Listing = {
    id: randomUUID(),
    owner: person(self),
    price,
    shop: self.shop,
    expires: now + 7 * 86400000,
  };

  return data;
}
async function publish({ tx, id, realm }: Exchange, data: Listing) {
  await tx
    .insert(db.listings)
    .values({ id: data.id, owner: id, realm, data, expires: new Date(data.expires) });
}
const marketplace: Pick<Handlers, 'list' | 'order' | 'bid' | 'purchase' | 'withdraw'> = {
  async list(ctx, a) {
    const { self, now } = ctx;
    const data = await stall(ctx, a.price);

    const preview = reserve(self, a.offer);
    requireRule(preview.length === 1 && !a.offer.gold, 'List one item, rune or material stack.');
    data.sale = preview[0];
    if (a.reserve !== undefined) {
      requireRule(a.reserve < a.price, 'The opening bid must be below the buyout.');
      data.auction = { reserve: a.reserve, bid: 0 };
    }
    data.expires = now + (a.hours ?? 168) * 3600000;

    await publish(ctx, data);
  },
  async order(ctx, a) {
    const { self } = ctx;
    const data = await stall(ctx, a.price);

    requireRule(validOrder(a.order), 'Invalid order.');
    requireRule(self.money.gold >= a.price, 'Insufficient gold.');
    self.money.gold -= a.price;
    data.order = a.order;

    await publish(ctx, data);
  },
  async bid({ tx, id, self, outbid, listing }, a) {
    const data = listing!;
    const auction = data.auction;
    requireRule(auction && data.sale, 'This listing is not accepting bids.');
    requireRule(
      a.amount >= auction.reserve && a.amount > auction.bid && a.amount < data.price,
      'Choose a higher bid below the buyout.',
    );
    requireRule(auction.bidder?.id !== id, 'You already lead this auction.');
    requireRule(self.money.gold >= a.amount, 'Insufficient gold.');
    if (outbid) outbid.money.gold += auction.bid;
    self.money.gold -= a.amount;
    auction.bid = a.amount;
    auction.bidder = person(self);
    await tx.update(db.listings).set({ data }).where(eq(db.listings.id, data.id));
  },
  async purchase(ctx, a) {
    const { tx, self, outbid, listing, realm } = ctx;
    const other = ctx.other!;
    const data = listing!;
    if (data.auction?.bidder) (outbid ?? self).money.gold += data.auction.bid;
    const seller = data.sale ? other : self,
      buyer = data.sale ? self : other;
    let goods = data.sale;
    if (goods) {
      requireRule(buyer.money.gold >= data.price, 'Insufficient gold.');
      buyer.money.gold -= data.price;
      release(seller, saleOffer(goods), buyer);
    } else {
      requireRule(a.offer && data.order && !a.offer.gold, 'Choose matching goods to fill this order.');
      const preview = reserve(seller, a.offer);
      requireRule(
        preview.length === 1 && matchesOrder(preview[0], data.order),
        'That offer does not match the order.',
      );
      goods = preview[0];
      release(seller, a.offer, buyer);
    }
    const fee = marketFee(seller, data.price);
    seller.money.gold += data.price - fee;
    await tx.delete(db.listings).where(eq(db.listings.id, data.id));
    await tx.insert(db.transfers).values({
      id: data.id,
      owner: seller.id,
      target: buyer.id,
      realm,
      season: self.season,
      kind: 'market',
      name: describeGoods(goods),
      price: data.price,
      fee,
      details: { ...data, sale: goods },
    });
    ctx.peerWrite = true;
  },
  async withdraw({ tx, self, listing }, a) {
    requireRule(!listing!.auction?.bidder, 'Auctions with bids must run to completion.');
    cancelListing(self, listing!);
    await tx.delete(db.listings).where(eq(db.listings.id, a.listing));
  },
};

const handlers: Handlers = { ...community, ...direct, ...marketplace };
const actionHandler = registerActions(handlers);
/**
 * Apply one validated social operation under the season and market locks. The caller checks the
 * receipt first. Stale offers, unauthorized actions and invalid balances abort the transaction.
 */

export async function exchange<K extends keyof Requests>(
  tx: Tx,
  id: string,
  realm: Realm,
  operation: string,
  a: Requests[K] & { type: K },
  now: number,
) {
  const handle = actionHandler(a.type);
  const { target, changed, listing, trade } = await authorize(tx, id, realm, a, now);
  const owners = target && changed ? [id, target] : [id];
  const bidder = listing?.auction?.bidder;
  if (bidder && bidder.id !== id) owners.push(bidder.id);
  const [self, other, outbid] = await openProfiles(tx, owners, realm, now);
  if (['trade', 'offer', 'confirm', 'list', 'order', 'bid', 'purchase'].includes(a.type)) {
    requireRule(tradingUnlocked(self), 'Win one Campaign mission to trade or use the player market.');
    if (other)
      requireRule(tradingUnlocked(other), 'Both players must win a Campaign mission before trading.');
  }
  const ownBefore = structuredClone(self);
  const peerBefore = other && structuredClone(other);
  const outbidBefore = outbid && structuredClone(outbid);
  const links = target ? await tx.select().from(db.relations).where(between(id, target)) : [];

  const ctx: Exchange = { tx, id, realm, now, self, other, outbid, target, links, trade, listing };
  await handle(ctx, a);
  if (changed) {
    const changes = [{ before: ownBefore, after: self }];
    if (ctx.peerWrite) changes.push({ before: peerBefore, after: other });
    if (outbid) changes.push({ before: outbidBefore, after: outbid });
    await writeProfiles(tx, changes, operation, a.type, { target });
  } else await journal(tx, self, operation, a.type, { target });
}
async function limitInvites(tx: Tx, id: string) {
  requireRule(
    !(
      await tx
        .select({ owner: db.relations.owner })
        .from(db.relations)
        .where(and(eq(db.relations.owner, id), eq(db.relations.state, 'requested')))
        .offset(49)
        .limit(1)
    ).length,
    'Cancel a pending invitation before sending another.',
  );
}
async function limitMessages(tx: Tx, id: string, now: number) {
  requireRule(
    !(
      await tx
        .select({ id: db.messages.id })
        .from(db.messages)
        .where(and(eq(db.messages.owner, id), gte(db.messages.created, new Date(now - 60_000))))
        .offset(29)
        .limit(1)
    ).length,
    'Too many messages. Try again in a minute.',
  );
}
async function relation(tx: Tx, owner: string, target: string, state: string) {
  await tx
    .insert(db.relations)
    .values({ owner, target, state })
    .onConflictDoUpdate({ target: [db.relations.owner, db.relations.target], set: { state } });
}

/** Reduce newest-first comparable sales before exposing history. Reverse trades
 * between the same two accounts cannot add an independent price observation. */
export function medians(
  rows: {
    owner: string;
    target: string;
    price: number;
    gear: Pick<Gear, 'level' | 'slot' | 'weapon' | 'tier'>;
  }[],
) {
  const groups = new Map<string, Map<string, number>>();
  for (const { owner, target, price, gear } of rows) {
    if (owner === target || !gear || price <= 0) continue;
    const key = priceCategory(gear),
      pair = [owner, target].sort().join('/');
    const values = groups.get(key) ?? new Map<string, number>();
    if (!values.has(pair)) values.set(pair, price);
    groups.set(key, values);
  }
  return [...groups].flatMap(([category, values]) => {
    const pairs = values.size;
    if (pairs < economy.price.marketPairs) return [];
    const sorted = [...values.values()].sort((a, b) => a - b);
    const median = (sorted[Math.floor((pairs - 1) / 2)] + sorted[Math.floor(pairs / 2)]) / 2;
    return [{ category, median, pairs }];
  });
}
async function priceHistory(tx: Tx, realm: Realm, season: string) {
  const t = db.transfers;
  const gear = sql`${t.details}->'sale'->'gear'`;
  const rows = await tx
    .select({
      owner: t.owner,
      target: t.target,
      price: t.price,
      gear: sql<Pick<Gear, 'level' | 'slot' | 'weapon' | 'tier'>>`jsonb_build_object(
      'level',${gear}->'level','slot',${gear}->'slot','weapon',${gear}->'weapon','tier',${gear}->'tier')`,
    })
    .from(t)
    .where(
      and(
        eq(t.kind, 'market'),
        eq(t.realm, realm),
        eq(t.season, season),
        gte(t.created, new Date(Date.now() - economy.price.marketDays * economy.mira.day)),
        sql`${gear} IS NOT NULL`,
      ),
    )
    .orderBy(desc(t.created), desc(t.id))
    .limit(economy.price.history);
  return medians(rows);
}
