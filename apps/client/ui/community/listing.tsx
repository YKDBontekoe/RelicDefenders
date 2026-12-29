import {
  type Listing,
  auctionMinimum,
  type Person,
  matchesOrder,
  marketFee,
  saleOffer,
  describeOrder,
} from '../../../../packages/progression';
import { me, working, ask, interact, inspect } from '../../store';
import { useState } from 'preact/hooks';
import {
  money,
  numberInput,
  validGold,
  listingName,
  tradables,
  assetId,
  assetLabel,
  timeLeft,
  agentName,
  AssetDetail,
  AssetIcon,
  gold,
} from './offers';
import { CostLine, Button, Head, IconButton, Rule } from '../common';
import { Gavel, Clock3, Store, Eye, X, ArrowLeftRight } from 'lucide-preact';
import { loadoutWarning } from '../buildsCommon';

function MarketBid({ listing }: { listing: Listing }) {
  const p = me(),
    a = listing.auction!;
  const minimum = auctionMinimum(a);
  const [amount, change] = useState(minimum);
  if (a.bidder?.id === p.id) return <b class="leaf">You hold the highest bid. {money(a.bid)} reserved.</b>;
  if (minimum >= listing.price) return <small>Only the buyout remains available.</small>;
  return (
    <div class="stack tight">
      {numberInput(amount, change, 'Your bid · ' + minimum + ' minimum', listing.price - 1, minimum)}
      {validGold(amount) && <CostLine cost={{ gold: amount }} />}
      <Button
        accent="teal"
        disabled={
          working.value ||
          !validGold(amount) ||
          amount < minimum ||
          amount >= listing.price ||
          amount > p.money.gold
        }
        onClick={() =>
          ask(
            'Bid ' + money(amount) + '?',
            'The market reserves your gold until a higher bid arrives or the auction ends. A winning bid buys ' +
              listingName(listing) +
              '.',
            'Place bid',
            () => {
              void interact({ type: 'bid', listing: listing.id, amount }, 'Bid placed');
            },
          )
        }
      >
        <Gavel />
        Place bid
      </Button>
    </div>
  );
}
function useListing(listing: Listing) {
  const p = me(),
    { sale, order, owner, auction, price } = listing,
    mine = owner.id === p.id;
  const [selected, select] = useState('');
  const options =
    order && !mine
      ? tradables(p).flatMap((asset) => {
          if (asset.kind === 'material') {
            const quantity = order.quantity ?? 1;
            if (asset.quantity < quantity) return [];
            asset = { ...asset, quantity };
          }
          return matchesOrder(asset, order) ? [asset] : [];
        })
      : [];
  const item = options.find((i) => assetId(i) === selected) ?? options[0];
  const fee = marketFee(p, price);
  const deposit = auction?.bidder?.id === p.id ? auction.bid : 0;
  const canPurchase = order ? !!item : p.money.gold + deposit >= price;
  const withdraw = () => {
    ask(
      'Withdraw listing?',
      (order ? money(price) : listingName(listing)) + ' will return to you.',
      'Withdraw',
      () => void interact({ type: 'withdraw', listing: listing.id }, 'Listing withdrawn'),
    );
  };
  const purchase = () => {
    const message = order
      ? 'Hand over ' + assetLabel(item) + ' for ' + money(price - fee) + ' after a ' + money(fee) + ' fee.'
      : 'Pay ' +
        money(price) +
        ' for ' +
        listingName(listing) +
        '.' +
        (deposit ? ' Your reserved bid counts toward the price.' : '');
    const warning = order && item.kind === 'gear' ? loadoutWarning(item.gear.id) : '';
    ask(
      order ? 'Fill this order?' : 'Buy this listing?',
      [message, warning].filter(Boolean).join('\n\n'),
      order ? 'Sell' : 'Buy',
      () => {
        void interact(
          { type: 'purchase', listing: listing.id, offer: order ? saleOffer(item) : undefined },
          order ? 'Order filled' : 'Purchase complete',
        );
      },
    );
  };
  return {
    p,
    sale,
    order,
    owner,
    auction,
    price,
    mine,
    select,
    options,
    item,
    fee,
    deposit,
    canPurchase,
    withdraw,
    purchase,
  };
}

function ListingActions({
  order,
  auction,
  mine,
  price,
  deposit,
  fee,
  withdraw,
  canPurchase,
  purchase,
}: ReturnType<typeof useListing>) {
  return (
    <>
      <hr />
      <div class="row between">
        <h3>{order ? 'Order value' : auction ? 'Buyout' : 'Price'}</h3>
        {(mine || order) && gold(price)}
      </div>
      {!mine && !order && <CostLine cost={{ gold: price }} reservedGold={deposit} />}
      {((mine && !order) || (!mine && order)) && (
        <small>
          Receive {money(price - fee)} after a {money(fee)} fee.
        </small>
      )}
      {mine ? (
        <Button disabled={working.value || !!auction?.bidder} onClick={withdraw}>
          <X />
          Withdraw listing
        </Button>
      ) : (
        <Button accent="gold" disabled={!canPurchase || working.value} onClick={purchase}>
          <ArrowLeftRight />
          {order ? 'Fill order' : !canPurchase ? 'Insufficient gold' : auction ? 'Buy now' : 'Purchase'}
        </Button>
      )}
    </>
  );
}

export function ListingDetails({ listing, browse }: { listing: Listing; browse: (owner: Person) => void }) {
  const model = useListing(listing);
  const { p, sale, order, owner, auction, mine, select, options, item } = model;
  return (
    <>
      <div class="scroll stack grow">
        <Head
          extra={
            <small>
              <Clock3 /> {timeLeft(listing.expires)}
            </small>
          }
        >
          {order ? 'Buy order' : auction ? 'Auction' : 'For sale'}
        </Head>
        <div class="row">
          <Button class="grow" onClick={() => browse(owner)}>
            <Store />
            <span class="truncate">{listing.shop || owner.name}</span>
          </Button>
          <IconButton title={'Inspect ' + owner.name} onClick={() => void inspect(owner.id)}>
            <Eye />
          </IconButton>
        </div>
        <small>{agentName(owner)}</small>
        <Rule />
        {sale && <AssetDetail asset={sale} />}
        {order && (
          <>
            <div class="row">
              <AssetIcon asset={order} />
              <h3>{describeOrder(order)}</h3>
            </div>
            {mine ? (
              <p>Your gold is reserved until a seller fulfills this order or you withdraw it.</p>
            ) : item ? (
              <>
                <label class="marketField">
                  Matching goods
                  <select value={assetId(item)} onChange={(e) => select(e.currentTarget.value)}>
                    {options.map((option) => (
                      <option value={assetId(option)}>{assetLabel(option)}</option>
                    ))}
                  </select>
                </label>
                <AssetDetail asset={item} />
              </>
            ) : (
              <p>
                No eligible goods in your inventory. Unequip and unlock a matching item, then remove its runes
                before selling.
              </p>
            )}
          </>
        )}
        {auction && (
          <>
            <div class="row between">
              <span>{auction.bid ? 'Current bid' : 'Opening bid'}</span>
              {gold(auction.bid || auction.reserve)}
            </div>
            {!mine && <MarketBid key={auction.bid} listing={listing} />}
            {mine && !!auction.bidder && (
              <small>
                When this auction closes you receive {money(auction.bid - marketFee(p, auction.bid))} at the
                current bid. This listing can no longer be withdrawn.
              </small>
            )}
          </>
        )}
      </div>
      <ListingActions {...model} />
    </>
  );
}
