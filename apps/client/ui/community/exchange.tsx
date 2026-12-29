import type { Listing } from '../../../../packages/progression';
import { me, act, updateSocial, fail, working, social } from '../../store';
import { useState } from 'preact/hooks';
import { Store, Plus, X, ShoppingBag } from 'lucide-preact';
import { Button, Panel, Head, Tabs, fmt } from '../common';
import {
  type Section,
  searchMatch,
  listingName,
  SearchBox,
  Empty,
  AssetIcon,
  timeLeft,
  gold,
} from './offers';
import type { Person } from '../../../../packages/progression';
import { ListingDetails } from './listing';

function ShopName() {
  const p = me();
  const [name, setName] = useState(p.shop);
  const rename = () =>
    void act({ type: 'shop', name: name.trim() }, 'Shop updated').then(
      (v) => v && updateSocial().catch(fail),
    );
  return (
    <form
      class="row"
      onSubmit={(e) => {
        e.preventDefault();
        rename();
      }}
    >
      <Store class="honey" />
      <input
        type="text"
        class="grow"
        aria-label="Personal shop name"
        placeholder={p.name + '’s shop'}
        value={name}
        onInput={(e) => setName(e.currentTarget.value)}
        maxLength={24}
      />
      <Button type="submit" disabled={working.value || p.shop === name.trim()}>
        Save name
      </Button>
    </form>
  );
}
function ListingCard({
  listing: l,
  selected,
  select,
}: {
  listing: Listing;
  selected: boolean;
  select: (id: string) => void;
}) {
  const p = me();
  return (
    <button
      type="button"
      class="marketCard"
      data-open-pane="2"
      aria-pressed={selected}
      onClick={() => select(l.id)}
    >
      <AssetIcon asset={l.sale ?? l.order!} />
      <div class="grow">
        <b>{listingName(l)}</b>
        <small>
          {l.shop || l.owner.name}
          {l.owner.id === p.id ? ' · Yours' : ''} · {timeLeft(l.expires)}
        </small>
      </div>
      <div class="marketTag">
        {gold(l.auction?.bid || l.auction?.reserve || l.price)}
        <small>
          {l.order ? 'Buy order' : l.auction ? (l.auction.bid ? 'Top bid' : 'Opening bid') : 'Fixed price'}
        </small>
        {!l.order && !l.auction && l.owner.id !== p.id && (
          <small class={l.price > p.money.gold ? 'warn' : 'leaf'}>
            {l.price > p.money.gold ? fmt(l.price - p.money.gold) + ' short' : '✓ Enough'}
          </small>
        )}
      </div>
    </button>
  );
}
export function Exchange({ mine, open }: { mine: boolean; open: (s: Section) => void }) {
  const p = me();
  const [tab, setTab] = useState(0),
    [query, filter] = useState(''),
    [id, select] = useState(''),
    [sort, changeSort] = useState(0);
  const [owner, browse] = useState<Person | null>(null);
  const all = social.value?.listings ?? [];
  const visible = all
    .filter((l) => {
      if (mine && l.owner.id !== p.id) return false;
      if (owner && l.owner.id !== owner.id) return false;
      if ((tab === 1 && !l.sale) || (tab === 2 && !l.auction) || (tab === 3 && !l.order)) return false;
      return searchMatch([listingName(l), l.shop, l.owner.name, l.owner.code].join(' '), query);
    })
    .sort((a, b) =>
      sort === 1 ? a.price - b.price : sort === 2 ? b.price - a.price : a.expires - b.expires,
    );
  const current = visible.find((v) => v.id === id) ?? visible[0];
  return (
    <>
      <Panel class="marketStock">
        <Head
          extra={
            <Button accent="teal" onClick={() => open('Publish')}>
              <Plus />
              New listing
            </Button>
          }
        >
          {mine ? 'My shop' : 'Player exchange'} · {visible.length}
        </Head>
        {mine && <ShopName />}
        <Tabs tabs={['All', 'For sale', 'Auctions', 'Buy orders']} value={tab} onChange={setTab} />
        <div class="row wrap">
          <SearchBox label="Search items, shops or players" value={query} change={filter} />
          <select
            aria-label="Sort listings"
            value={sort}
            onChange={(e) => changeSort(+e.currentTarget.value)}
          >
            <option value="0">Ending soon</option>
            <option value="1">Lowest price</option>
            <option value="2">Highest price</option>
          </select>
        </div>
        {owner && (
          <Button onClick={() => browse(null)}>
            {owner.name}’s listings
            <X />
          </Button>
        )}
        {!current ? (
          <Empty
            title={
              all.length ? 'No matching listings' : mine ? 'Your stall is open' : 'The exchange is quiet'
            }
          >
            <p>
              {mine
                ? 'Name your shop and publish your first item.'
                : 'List an item, open an auction or post a buy order.'}
            </p>
            <Button onClick={() => open('Publish')}>Create listing</Button>
          </Empty>
        ) : (
          <div class="scroll stack tight grow">
            {visible.map((l) => (
              <ListingCard key={l.id} listing={l} selected={l.id === current.id} select={select} />
            ))}
          </div>
        )}
        <small>
          Only listings in {p.realm === 'eternal' ? 'Eternal' : p.season} appear here. A completed sale
          transfers the goods immediately.
        </small>
      </Panel>
      <Panel class="marketSide">
        {current ? (
          <ListingDetails
            key={current.id}
            listing={current}
            browse={(o) => {
              browse(o);
              setTab(0);
              filter('');
            }}
          />
        ) : (
          <Empty title="Trade safely">
            <p>
              Gold, goods and bids are held until the listing closes. An outbid player gets their gold back
              automatically.
            </p>
            <Button onClick={() => open('Stock')}>
              <ShoppingBag />
              Visit the quartermaster
            </Button>
          </Empty>
        )}
      </Panel>
    </>
  );
}
