import { RoomId } from '../../../packages/progression/catalog';
import type { ComponentChildren } from 'preact';
import { loadoutWarning, useSource, visitSource } from './buildsCommon';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ArrowLeftRight,
  Ban,
  Check,
  ChevronRight,
  Clock3,
  Coins,
  Copy,
  Crown,
  Eye,
  Gavel,
  Gem,
  Hammer,
  Handshake,
  Link2,
  MessageCircle,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Store,
  Trash2,
  UserPlus,
  X,
} from 'lucide-preact';
import { elements, pets, weapons } from '../../../packages/content';
import {
  armorSkins,
  auctionMinimum,
  bagSpace,
  buyCost,
  canPay,
  canTrade,
  canonicalSlots,
  codex,
  describeGoods,
  describeOrder,
  formatCost,
  formatStats,
  marketFee,
  matchesOrder,
  regions,
  runeStats,
  runeTypes,
  saleOffer,
  slotNames,
  socketOf,
  tiers,
  type Listing,
  type Offer,
  type Order,
  type Person,
  type Profile,
  type Social,
  type Trade,
  type Tradable,
} from '../../../packages/progression';
import {
  act,
  ask,
  copy,
  fail,
  go,
  inspect,
  interact,
  inventoryItem,
  link,
  me,
  party,
  presence,
  realm,
  refresh,
  snap,
  social,
  toast,
  updateSocial,
  working,
} from '../store';
import {
  Art,
  Button,
  CostLine,
  GearDetails,
  Head,
  IconButton,
  ItemArt,
  Panel,
  Rule,
  Shell,
  Tabs,
  fmt,
} from './common';
import './community.css';
import { join as joinGame } from '../net';

const money = (value: number) => fmt(value) + ' Gold';
const gold = (value: number) => (
  <span class="marketPrice">
    <Coins />
    {fmt(value)}
  </span>
);
const timeLeft = (end: number) => {
  const minutes = Math.max(0, Math.ceil((end - Date.now()) / 60000));
  if (minutes >= 1440) return Math.floor(minutes / 1440) + 'd ' + Math.floor((minutes % 1440) / 60) + 'h';
  return minutes > 60 ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
};
const agentName = (p: Person) => p.name + ' · ' + p.code;
const onlineStatus = (id: string) => presence.value.online.includes(id);
const searchMatch = (name: string, filter: string) =>
  name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase());
const localArmors = canonicalSlots.filter((n) => n > 0);
const maxGold = 1000000000;
const validGold = (value: number) => Number.isInteger(value) && value >= 1 && value <= maxGold;
function numberInput(
  value: number,
  change: (v: number) => void,
  title: string,
  maximum = maxGold,
  minimum = 1,
) {
  return (
    <label class="marketField">
      <span>{title}</span>
      <input
        type="number"
        step={1}
        min={minimum}
        max={maximum}
        inputMode="numeric"
        placeholder={minimum + ''}
        value={value || ''}
        onInput={(e) => change(Number(e.currentTarget.value))}
      />
    </label>
  );
}
function SearchBox({ value, change, label }: { value: string; change: (v: string) => void; label: string }) {
  return (
    <label class="marketSearch">
      <Search />
      <input
        type="search"
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        value={value}
        onInput={(e) => change(e.currentTarget.value)}
      />
    </label>
  );
}
function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="marketEmpty">
      <Rule />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
function AssetIcon({ asset, size = 44 }: { asset: Tradable | Order; size?: number }) {
  if (asset.kind === 'gear') return <ItemArt gear={asset.gear} size={size} />;
  if (asset.kind === 'armor' || asset.kind === 'weapon')
    return (
      <ItemArt
        size={size}
        gear={{
          weapon: asset.kind === 'armor' ? -1 : asset.id,
          slot: asset.kind === 'armor' ? asset.id : 0,
          tier: asset.tier ?? 0,
        }}
      />
    );
  const glyph = asset.kind === 'rune' ? <Gem /> : <Hammer />;
  return (
    <span class={'marketGlyph ' + asset.kind} style={{ width: size + 'px', height: size + 'px' }}>
      {glyph}
    </span>
  );
}
function AssetDetail({ asset }: { asset: Tradable }) {
  if (asset.kind === 'gear') return <GearDetails g={asset.gear} />;
  if (asset.kind === 'material')
    return (
      <div class="stack">
        <div class="row">
          <AssetIcon asset={asset} />
          <h3>{describeGoods(asset)}</h3>
        </div>
        <p>Regional material for upgrades, ascension and masterwork.</p>
      </div>
    );
  const rune = asset.rune,
    kind = runeTypes[rune.kind];
  return (
    <div class="stack">
      <div class="row">
        <AssetIcon asset={asset} />
        <h3>{describeGoods(asset)}</h3>
      </div>
      <div class="aqua">{formatStats(runeStats(rune))}</div>
      {rune.spec >= 0 && <b>{kind.specs[rune.spec].name}</b>}
      <small>
        {rune.xp} XP ·{' '}
        {kind.element ? elements[kind.element].name + ' · Weapon or relic' : 'Fits any open socket'}
      </small>
    </div>
  );
}
function tradables(p: Profile, recipient?: string): Tradable[] {
  return [
    ...p.items
      .filter((g) => g.location !== 'equipped' && g.location !== 'escrow' && canTrade(g, recipient))
      .map((gear) => ({ kind: 'gear', gear }) as const),
    ...p.runes
      .filter((r) => !r.favorite && !r.escrow && !socketOf(p, r.id))
      .map((rune) => ({ kind: 'rune', rune }) as const),
    ...p.materials.flatMap((quantity, material) =>
      quantity ? [{ kind: 'material' as const, material, quantity }] : [],
    ),
  ];
}
function assetId(asset: Tradable) {
  return asset.kind === 'gear'
    ? asset.gear.id
    : asset.kind === 'rune'
      ? asset.rune.id
      : 'material-' + asset.material;
}
function assetLabel(asset: Tradable) {
  return (
    describeGoods(asset) +
    (asset.kind === 'gear'
      ? ' · ' + asset.gear.id.slice(-4)
      : asset.kind === 'rune'
        ? ' · ' + asset.rune.id.slice(-4)
        : '')
  );
}
const listingName = (l: Listing) => (l.sale ? describeGoods(l.sale) : describeOrder(l.order!));
const refreshMarket = () => Promise.all([updateSocial(), refresh()]).catch(fail);

type Product = 'weapon' | 'armor' | 'egg' | 'cosmetic';
const shopTabs: Product[] = ['weapon', 'armor', 'egg', 'cosmetic'];
const shopLabels = ['Weapons', 'Armor & relics', 'Pet eggs', 'Valor styles'];
const products: Record<Product, number[]> = {
  weapon: weapons.map((_, i) => i),
  armor: localArmors,
  egg: pets.map((_, i) => i),
  cosmetic: [12, 13, 14],
};
function productName(kind: Product, n: number): string {
  return kind === 'weapon'
    ? weapons[n].name
    : kind === 'armor'
      ? slotNames[n]
      : kind === 'egg'
        ? pets[n].name
        : armorSkins[n];
}
function ProductArt({ kind, n, size }: { kind: Product; n: number; size: number }) {
  if (kind === 'egg') return <Art sheet="pets" n={n} size={size} />;
  if (kind === 'cosmetic')
    return (
      <span class={'marketGlyph cosmetic style' + n} style={{ width: size + 'px', height: size + 'px' }}>
        <Crown />
      </span>
    );
  return (
    <ItemArt
      size={size}
      gear={{ weapon: kind === 'weapon' ? n : -1, slot: kind === 'armor' ? n : 0, tier: 2 }}
    />
  );
}
function StockPrice({ kind, id }: { kind: Product; id: number }) {
  const p = me();
  const cost = buyCost(p, kind, id);
  const enough = canPay(p, cost);
  return (
    <strong class={enough ? 'leaf' : 'warn'}>
      {formatCost(cost)} · {enough ? 'Enough' : 'Not enough'}
    </strong>
  );
}
function Outfitter() {
  const p = me(),
    entry = useSource();
  const [tab, setTab] = useState(
      entry?.category === 'Armor'
        ? 1
        : entry?.category === 'Pets'
          ? 2
          : entry?.category === 'Cosmetics'
            ? 3
            : 0,
    ),
    [filter, setFilter] = useState(''),
    [choice, setChoice] = useState(entry?.kind ?? 0);
  const kind = shopTabs[tab];
  const ids = products[kind].filter((i) => searchMatch(productName(kind, i), filter));
  const n = ids.includes(choice) ? choice : ids[0];
  const owns = (id: number) => kind === 'cosmetic' && p.cosmetics.includes(id);
  const gear = kind === 'weapon' || kind === 'armor';
  const cost = n !== undefined ? buyCost(p, kind, n) : {};
  const level = Math.min(100, Math.max(1, ...p.heroes.map((h) => h.level)));
  const w = kind === 'weapon' ? weapons[n] : undefined;
  const pet = kind === 'egg' ? pets[n] : undefined;
  const buy = () => {
    const label = productName(kind, n);
    const details = gear
      ? 'One Rare item at level ' +
        level +
        ' with random rolls. ' +
        (bagSpace(p) < 1 ? 'Your bag is full, so it will go to overflow storage.' : 'It will go to your bag.')
      : pet
        ? 'One egg for the Pet Sanctuary.'
        : 'Unlock this appearance across realms.';
    ask('Buy ' + label + '?', details + '\n\nSpend ' + formatCost(cost) + '.', 'Purchase', () => {
      void act({ type: 'buy', kind, id: n }, label + ' purchased').then((next) => {
        if (gear && next) inventoryItem.value = next.items.at(-1)?.id ?? '';
      });
    });
  };
  return (
    <>
      <Panel class="marketStock">
        <Head extra={<small>{ids.length} available</small>}>Quartermaster</Head>
        <Tabs
          value={tab}
          tabs={shopLabels}
          onChange={(i) => {
            setTab(i);
            setFilter('');
            setChoice(products[shopTabs[i]][0]);
          }}
        />
        <SearchBox value={filter} change={setFilter} label="Search stock" />
        <div class="marketCards scroll grow">
          {ids.map((i) => (
            <button
              type="button"
              class="marketCard"
              data-open-pane="2"
              key={kind + i}
              aria-pressed={i === n}
              onClick={() => setChoice(i)}
            >
              <ProductArt kind={kind} n={i} size={56} />
              <div class="grow">
                <h3>{productName(kind, i)}</h3>
                <small>
                  {kind === 'egg'
                    ? pets[i].ability
                    : kind === 'cosmetic'
                      ? 'Account appearance'
                      : 'Rare · Lv. ' + level}
                </small>
                {owns(i) ? <strong class="leaf">Owned</strong> : <StockPrice kind={kind} id={i} />}
              </div>
              {owns(i) ? <Check class="leaf" /> : <ChevronRight />}
            </button>
          ))}
        </div>
        {!ids.length && (
          <Empty title="No stock matches your search">
            <Button onClick={() => setFilter('')}>Clear search</Button>
          </Empty>
        )}
      </Panel>
      <Panel class="marketSide">
        {n === undefined ? (
          <Empty title="Select an item" />
        ) : (
          <>
            <div class="scroll stack grow">
              <div class="marketPortrait">
                <ProductArt kind={kind} n={n} size={110} />
              </div>
              <div class="center">
                <h2>{productName(kind, n)}</h2>
                <p>{gear ? 'Rare · Lv. ' + level : pet ? 'Companion egg' : 'Armor appearance'}</p>
              </div>
              <Rule />
              {w && (
                <>
                  <Head
                    extra={
                      <span style={{ color: elements[w.element].color }}>{elements[w.element].name}</span>
                    }
                  >
                    {w.melee ? 'Melee' : 'Ranged'}
                  </Head>
                  <div class="marketFacts">
                    <p>Primary</p>
                    <b>{w.primary}</b>
                    <p>Alternate</p>
                    <b>{w.alternate}</b>
                    <p>Base hit</p>
                    <b>{w.damage}</b>
                    <p>Reach</p>
                    <b>{w.range} m</b>
                    {!!w.ammo && (
                      <>
                        <p>Magazine</p>
                        <b>{w.ammo}</b>
                      </>
                    )}
                  </div>
                </>
              )}
              {gear && (
                <>
                  <p>Rolls three affixes, a set and one open socket. Stats are revealed after purchase.</p>
                  <small>
                    Upgrade the {kind === 'weapon' ? 'Training Grounds' : 'Armory'} for a discount. Your price
                    includes all current savings.
                  </small>
                </>
              )}
              {pet && (
                <>
                  <Head extra={<b class="aqua">{pet.cooldown}s</b>}>{pet.ability}</Head>
                  <p>
                    Hatch at the Pet Sanctuary. Bring your companion on missions to unlock three growth stages
                    and branch skills.
                  </p>
                  <small>8% chance of rare coloring · {p.eggs[n]} unhatched</small>
                </>
              )}
              {kind === 'cosmetic' && (
                <p>
                  Unlock this look for every hero in both realms. Change armor styles in the roster. Valor
                  Tokens come from victories and challenges.
                </p>
              )}
            </div>
            {!owns(n) && <CostLine cost={cost} />}
            <Button accent="gold" disabled={working.value || owns(n) || !canPay(p, cost)} onClick={buy}>
              <ShoppingBag />
              {owns(n) ? 'Already owned' : canPay(p, cost) ? 'Purchase' : 'Insufficient funds'}
            </Button>
            <Button
              onClick={() =>
                pet
                  ? visitSource(
                      'pets',
                      codex.find((d) => d.category === 'Pets' && d.kind === n)!,
                    )
                  : go(gear ? 'inventory' : 'roster')
              }
            >
              {gear ? 'Open inventory' : pet ? 'Pet Sanctuary' : 'Open roster'}
              <ChevronRight />
            </Button>
          </>
        )}
      </Panel>
    </>
  );
}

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
function ListingDetails({ listing, browse }: { listing: Listing; browse: (owner: Person) => void }) {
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
type Section = 'Stock' | 'Exchange' | 'Publish' | 'Shop' | 'History';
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
function Exchange({ mine, open }: { mine: boolean; open: (s: Section) => void }) {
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
              <button
                type="button"
                key={l.id}
                class="marketCard"
                data-open-pane="2"
                aria-pressed={l.id === current.id}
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
                    {l.order
                      ? 'Buy order'
                      : l.auction
                        ? l.auction.bid
                          ? 'Top bid'
                          : 'Opening bid'
                        : 'Fixed price'}
                  </small>
                  {!l.order && !l.auction && l.owner.id !== p.id && (
                    <small class={l.price > p.money.gold ? 'warn' : 'leaf'}>
                      {l.price > p.money.gold ? fmt(l.price - p.money.gold) + ' short' : '✓ Enough'}
                    </small>
                  )}
                </div>
              </button>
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
const orderKinds: Order['kind'][] = ['weapon', 'armor', 'rune', 'material'];
function OrderForm({ order, setOrder }: { order: Order; setOrder: (o: Order) => void }) {
  const n = orderKinds.indexOf(order.kind);
  const ids =
    n === 0
      ? products.weapon
      : n === 1
        ? localArmors
        : n === 2
          ? runeTypes.map((_, i) => i)
          : regions.map((_, i) => i);
  const name = (i: number) => [weapons[i]?.name, slotNames[i], runeTypes[i]?.name, regions[i]][n];
  return (
    <div class="stack">
      <Tabs
        tabs={['Weapon', 'Armor & relics', 'Rune', 'Material']}
        value={n}
        onChange={(i) => setOrder({ kind: orderKinds[i], id: i === 1 ? 2 : 0 })}
      />
      <label class="marketField">
        Item
        <select value={order.id} onChange={(e) => setOrder({ ...order, id: +e.currentTarget.value })}>
          {ids.map((i) => (
            <option value={i}>{name(i)}</option>
          ))}
        </select>
      </label>
      {n <= 1 && (
        <>
          <label class="marketField">
            Minimum rarity
            <select
              value={order.tier ?? 0}
              onChange={(e) => setOrder({ ...order, tier: +e.currentTarget.value })}
            >
              {tiers.slice(0, 7).map((t, i) => (
                <option value={i}>{t.name}</option>
              ))}
            </select>
          </label>
          <p>Any level, affixes and set qualify. The seller chooses a matching unbound item.</p>
        </>
      )}
      {n === 2 && <p>Any level or specialization qualifies.</p>}
      {n === 3 &&
        numberInput(
          order.quantity ?? 1,
          (v) => setOrder({ ...order, quantity: v }),
          'Requested quantity',
          1_000_000,
        )}
    </div>
  );
}
function Publish({ open }: { open: (s: Section) => void }) {
  const p = me();
  const [tab, setTab] = useState(0),
    [filter, setFilter] = useState(''),
    [id, select] = useState(''),
    [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState(100),
    [reserve, setReserve] = useState(30),
    [hours, setHours] = useState(24);
  const [order, setOrder] = useState<Order>({ kind: 'weapon', id: 0 });
  const goods = tradables(p).filter((v) => searchMatch(assetLabel(v), filter));
  const selected = goods.find((g) => assetId(g) === id) ?? goods[0];
  const current = selected?.kind === 'material' ? { ...selected, quantity } : selected;
  const bid = tab === 1,
    wanted = tab === 2;
  const validQuantity =
    Number.isInteger(quantity) &&
    quantity >= 1 &&
    selected?.kind === 'material' &&
    quantity <= Math.min(selected.quantity, 1_000_000);
  const valid =
    validGold(price) &&
    (wanted
      ? p.money.gold >= price && validGold(order.quantity ?? 1) && (order.quantity ?? 1) <= 1_000_000
      : !!current &&
        (current.kind !== 'material' || validQuantity) &&
        (!bid || (validGold(reserve) && reserve < price)));
  const publish = () => {
    if (!valid) return;
    const action = wanted
      ? { type: 'order' as const, order, price }
      : {
          type: 'list' as const,
          offer: saleOffer(current),
          price,
          reserve: bid ? reserve : undefined,
          hours,
        };
    const details = wanted
      ? 'Reserve ' +
        money(price) +
        ' for ' +
        describeOrder(order) +
        ' until fulfilled or withdrawn. The order expires after seven days.'
      : 'List ' +
        describeGoods(current) +
        ' for ' +
        hours +
        ' hours. ' +
        (bid ? 'Bidding starts at ' + money(reserve) + '. A bid commits the sale. ' : '') +
        (bid ? 'Buyout' : 'Price') +
        ' ' +
        money(price) +
        ' · Receive ' +
        money(price - marketFee(p, price)) +
        ' at this price.';
    const warning = !wanted && current.kind === 'gear' ? loadoutWarning(current.gear.id) : '';
    ask(
      wanted ? 'Post buy order?' : 'Publish listing?',
      [details, warning].filter(Boolean).join('\n\n'),
      'Publish',
      () => {
        void interact(action, 'Listing published').then((r) => {
          if (r) open('Shop');
        });
      },
    );
  };
  return (
    <>
      <Panel class="marketStock">
        <Head>New listing</Head>
        <Tabs value={tab} onChange={setTab} tabs={['Fixed price', 'Timed auction', 'Buy order']} />
        {wanted ? (
          <div class="scroll grow stack">
            <OrderForm order={order} setOrder={setOrder} />
          </div>
        ) : (
          <>
            <SearchBox label="Search tradable goods" value={filter} change={setFilter} />
            <div class="scroll grow stack tight">
              {!goods.length && (
                <Empty title="No eligible goods">
                  <p>
                    Unequip and unlock gear, then remove its runes. Protected or party-only items cannot be
                    listed.
                  </p>
                  <Button onClick={() => go('inventory')}>Inventory</Button>
                </Empty>
              )}
              {goods.map((g) => (
                <button
                  type="button"
                  class="marketCard"
                  data-open-pane="2"
                  aria-pressed={assetId(selected) === assetId(g)}
                  onClick={() => {
                    select(assetId(g));
                    setQuantity(1);
                  }}
                  key={assetId(g)}
                >
                  <AssetIcon asset={g} />
                  <b class="grow">{assetLabel(g)}</b>
                  <ChevronRight />
                </button>
              ))}
            </div>
            <small>
              Only unlocked, unequipped goods can be listed. Bound and party-only items stay out of public
              sales.
            </small>
          </>
        )}
      </Panel>
      <Panel class="marketSide">
        <div class="scroll grow stack">
          {wanted ? (
            <>
              <h3>{describeOrder(order)}</h3>
              <p>
                Your full offer is reserved for up to seven days. Withdraw at any time before fulfillment.
              </p>
            </>
          ) : current ? (
            <>
              <AssetDetail asset={current} />
              {selected.kind === 'material' &&
                numberInput(
                  quantity,
                  setQuantity,
                  'Quantity · ' + selected.quantity + ' owned',
                  Math.min(selected.quantity, 1_000_000),
                )}
              <label class="marketField">
                Duration
                <select value={hours} onChange={(e) => setHours(+e.currentTarget.value)}>
                  {[1, 6, 12, 24, 48, 72, 168].map((h) => (
                    <option value={h}>{h < 24 ? h + ' hours' : h === 24 ? '1 day' : h / 24 + ' days'}</option>
                  ))}
                </select>
              </label>
              {bid && numberInput(reserve, setReserve, 'Opening bid', price - 1)}
            </>
          ) : (
            <p>Select something to list.</p>
          )}
          {numberInput(
            price,
            setPrice,
            wanted ? 'Total gold offered' : bid ? 'Buyout price' : 'Total sale price',
            wanted ? Math.min(maxGold, p.money.gold) : maxGold,
          )}
          {bid && (
            <small>
              Opening bid must be lower than the buyout. After the first bid, the auction cannot be withdrawn.
            </small>
          )}
          {wanted && validGold(price) && <CostLine cost={{ gold: price }} />}
          {!wanted && validGold(price) && (
            <>
              <div class="marketFacts">
                <p>Sale fee</p>
                {gold(marketFee(p, price))}
                <p>Net at full price</p>
                {gold(price - marketFee(p, price))}
              </div>
              {bid && validGold(reserve) && (
                <small>At the opening bid you receive {money(reserve - marketFee(p, reserve))}.</small>
              )}
            </>
          )}
        </div>
        <Button accent="gold" disabled={!valid || working.value} onClick={publish}>
          <Store />
          {wanted ? 'Post order' : 'Publish listing'}
        </Button>
      </Panel>
    </>
  );
}
function History() {
  const [term, filter] = useState('');
  const entries = (social.value?.history ?? []).filter((v) => searchMatch(v.name, term));
  const prices = entries.map((e) => e.price);
  const max = Math.max(1, ...prices);
  const avg = prices.length ? Math.round(prices.reduce((a, b) => a + b) / prices.length) : 0;
  return (
    <>
      <Panel class="marketStock">
        <Head extra={<small>{entries.length} sales</small>}>Recent sales</Head>
        <SearchBox label="Search sold goods" value={term} change={filter} />
        <div class="scroll grow stack tight">
          {entries.length ? (
            entries.map((e) => (
              <button type="button" class="marketCard" data-open-pane="2" onClick={() => filter(e.name)}>
                <div class="grow">
                  <b>{e.name}</b>
                  <small>{new Date(e.time).toLocaleString()}</small>
                </div>
                {gold(e.price)}
              </button>
            ))
          ) : (
            <Empty title="No sales yet">
              <p>Completed market sales will appear here.</p>
            </Empty>
          )}
        </div>
      </Panel>
      <Panel class="marketSide">
        <Head>Price history</Head>
        <p>Up to 100 recent sales for the current realm. Select a sale to narrow the results.</p>
        <div class="scroll grow stack">
          <div class="marketFacts">
            <p>High</p>
            {gold(prices.length ? max : 0)}
            <p>Average</p>
            {gold(avg)}
            <p>Low</p>
            {gold(prices.length ? Math.min(...prices) : 0)}
          </div>
          {!!entries.length && (
            <>
              <div class="marketBars">
                {[...entries].reverse().map((e) => (
                  <i
                    style={{ height: Math.max(1, (100 * e.price) / max) + '%' }}
                    title={e.name + ' · ' + money(e.price)}
                  />
                ))}
              </div>
              <div class="row between">
                <small>Oldest</small>
                <small>Latest</small>
              </div>
            </>
          )}
        </div>
        <Button onClick={() => filter('')}>Clear filter</Button>
      </Panel>
    </>
  );
}
const sections = [
  ['Stock', 'Quartermaster', ShoppingBag],
  ['Exchange', 'Player exchange', Gavel],
  ['Publish', 'New listing', Plus],
  ['Shop', 'My shop', Store],
  ['History', 'Price history', ReceiptText],
] as const;
export function Market() {
  const p = me(),
    [section, open] = useState<Section>('Stock');
  const fingerprint = (social.value?.listings ?? [])
    .filter((l) => l.owner.id === p.id || l.auction?.bidder?.id === p.id)
    .map((l) => l.id + '-' + l.auction?.bid)
    .join(';');
  useEffect(() => {
    void updateSocial().catch(fail);
  }, []);
  useEffect(() => {
    void refresh().catch(fail);
  }, [fingerprint]);
  return (
    <Shell
      title="Marketplace"
      panes={[
        'Stalls',
        section === 'History' ? 'Items' : section === 'Publish' ? 'Offer' : 'Stock',
        section === 'History' ? 'Prices' : 'Details',
      ]}
      initialPane={1}
      class="dark marketScreen"
      tools={
        <>
          <span class="kicker">{p.realm === 'eternal' ? 'Eternal' : p.season}</span>
          <IconButton title="Refresh listings" onClick={() => void refreshMarket()}>
            <RefreshCw />
          </IconButton>
        </>
      }
    >
      <div class="marketLayout">
        <Panel class="marketNav">
          <div class="marketBanner">
            <Art sheet="lands" n={2} />
            <Store />
          </div>
          <div class="scroll stack tight grow">
            {sections.map(([key, title, Icon]) => (
              <button
                type="button"
                aria-pressed={section === key}
                class="marketTab"
                data-open-pane="1"
                onClick={() => open(key)}
              >
                <Icon />
                <span>{title}</span>
              </button>
            ))}
          </div>
          <div class="marketFoot">
            <Rule />
            <small>Marketplace · Rank {p.home.rooms[RoomId.Marketplace]}</small>
            <b class="honey">{5 - p.home.rooms[RoomId.Marketplace]}% sale fee</b>
          </div>
        </Panel>
        {section === 'Stock' ? (
          <Outfitter />
        ) : section === 'Publish' ? (
          <Publish open={open} />
        ) : section === 'History' ? (
          <History />
        ) : (
          <Exchange key={section} mine={section === 'Shop'} open={open} />
        )}
      </div>
    </Shell>
  );
}

function PlayerLabel({ player, online = true }: { player: Person; online?: boolean }) {
  const here = onlineStatus(player.id);
  return (
    <div class="grow">
      <div class="row tight">
        <b class="truncate">{player.name}</b>
        {online && <small class={here ? 'leaf' : ''}>{here ? 'Online' : 'Offline'}</small>}
      </div>
      <small>{player.code}</small>
    </div>
  );
}
function FriendCode() {
  const p = me();
  const [editing, setEditing] = useState(false),
    [name, change] = useState(p.name);
  const save = () =>
    void act({ type: 'name', name: name.trim() }, 'Display name saved').then((v) => {
      if (v) setEditing(false);
    });
  if (editing)
    return (
      <form
        class="row"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          type="text"
          aria-label="Display name"
          class="grow"
          maxLength={24}
          required
          value={name}
          onInput={(e) => change(e.currentTarget.value)}
        />
        <Button type="submit" accent="teal" disabled={!name.trim() || working.value}>
          Save name
        </Button>
        <IconButton title="Cancel rename" onClick={() => setEditing(false)}>
          <X />
        </IconButton>
      </form>
    );
  return (
    <div class="row">
      <h3 class="truncate">{p.name}</h3>
      <IconButton title="Edit display name" onClick={() => setEditing(true)}>
        <Pencil />
      </IconButton>
      <div class="grow" />
      <Button onClick={() => void copy(p.code)} title="Copy friend code">
        <span class="muted">My code</span>
        <b class="honey">{p.code}</b>
        <Copy />
      </Button>
    </div>
  );
}
function AddFriend() {
  const [code, enter] = useState('');
  return (
    <form
      class="row"
      onSubmit={(e) => {
        e.preventDefault();
        void interact({ type: 'request', code }, 'Friend request sent').then((v) => {
          if (v) enter('');
        });
      }}
    >
      <input
        type="text"
        class="grow"
        maxLength={10}
        value={code}
        aria-label="Friend code"
        placeholder="Enter a friend code"
        autoComplete="off"
        onInput={(e) => enter(e.currentTarget.value.trim().toUpperCase())}
      />
      <Button accent="teal" type="submit" disabled={working.value || code.length !== 10}>
        <UserPlus />
        Add friend
      </Button>
    </form>
  );
}
function blockPlayer(player: Person) {
  ask(
    'Block ' + player.name + '?',
    'Remove your friendship, hide messages, close trades and prevent new invitations. Both sides recover any reserved goods.',
    'Block',
    () => void interact({ type: 'block', player: player.id }, 'Player blocked'),
  );
}
function InviteButton({ player }: { player: Person }) {
  if (
    !party.value ||
    party.value.size >= party.value.limit ||
    snap.value?.players.some((p) => p.id === player.id)
  )
    return null;
  return (
    <Button
      onClick={() => {
        const body = link();
        if (body) void interact({ type: 'message', player: player.id, body }, 'Invitation sent');
      }}
      disabled={working.value}
      title={'Send party invite to ' + player.name}
    >
      <Link2 />
      Invite
    </Button>
  );
}
function Requests({ data }: { data: Social }) {
  return (
    <div class="stack grow">
      <AddFriend />
      <div class="scroll grow stack">
        <Head>Received · {data.incoming.length}</Head>
        {data.incoming.map((p) => (
          <div class="friendLine row wrap">
            <PlayerLabel player={p} online={false} />
            <Button
              accent="teal"
              onClick={() => void interact({ type: 'accept', player: p.id }, p.name + ' added')}
            >
              <Check />
              Accept
            </Button>
            <Button onClick={() => void interact({ type: 'remove', player: p.id })}>Decline</Button>
            <IconButton title={'Block ' + p.name} onClick={() => blockPlayer(p)}>
              <Ban />
            </IconButton>
          </div>
        ))}
        {!data.incoming.length && <p>No pending requests.</p>}
        <Head>Sent · {data.outgoing.length}</Head>
        {data.outgoing.map((p) => (
          <div class="friendLine row">
            <PlayerLabel player={p} online={false} />
            <Button onClick={() => void interact({ type: 'remove', player: p.id })}>Cancel request</Button>
          </div>
        ))}
        {!data.outgoing.length && <p>Share your friend code or add someone by theirs.</p>}
      </div>
    </div>
  );
}
function parseInvite(body: string) {
  try {
    const url = new URL(body);
    const room = url.searchParams.get('party'),
      invite = url.searchParams.get('invite'),
      r = url.searchParams.get('realm');
    if (
      url.origin === location.origin &&
      url.pathname === '/' &&
      room &&
      invite &&
      /^[\w-]{1,80}$/.test(room) &&
      /^[\w-]{1,80}$/.test(invite) &&
      (r === 'eternal' || r === 'seasonal')
    )
      return { room, invite, realm: r };
  } catch {
    // Most messages are ordinary text and have no invitation to parse.
  }
  return null;
}
function MessageBody({ body, mine }: { body: string; mine: boolean }) {
  const params = parseInvite(body);
  if (!params) return <p>{body}</p>;
  const wrong = params.realm !== realm.value;
  const enter = async () => {
    if (!params || wrong || party.value) return;
    await joinGame(params.room, params.invite);
  };
  return (
    <div class="row wrap">
      <Link2 />
      <b>Party invitation</b>
      <small>{params.realm === 'eternal' ? 'Eternal' : 'Seasonal'}</small>
      {mine ? (
        <span class="leaf">Sent</span>
      ) : wrong ? (
        <small>Switch realms to join.</small>
      ) : party.value ? (
        <small>
          {party.value.id === params.room ? 'In this party' : 'Leave your current party to join.'}
        </small>
      ) : (
        <Button accent="teal" onClick={() => void enter()}>
          Join party
        </Button>
      )}
    </div>
  );
}
function Messages({
  data,
  selected,
  change,
}: {
  data: Social;
  selected: string;
  change: (id: string) => void;
}) {
  const p = me();
  const selectedFriend = data.friends.find((f) => f.id === selected) ?? data.friends[0];
  const [body, edit] = useState('');
  const thread = useRef<HTMLDivElement>(null);
  const entries = data.messages.filter(
    (e) => e.from.id === selectedFriend?.id || e.to.id === selectedFriend?.id,
  );
  const lastSentAt = entries.at(-1)?.time;
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [selectedFriend?.id, lastSentAt]);
  if (!selectedFriend)
    return (
      <Empty title="No conversations">
        <p>Add a friend to exchange messages and party invitations.</p>
      </Empty>
    );
  const send = () => {
    if (!body.trim()) return;
    void interact({ type: 'message', player: selectedFriend.id, body: body.trim() }).then((v) => {
      if (v) edit('');
    });
  };
  return (
    <div class="stack grow">
      <div class="row">
        <select
          aria-label="Conversation"
          class="grow"
          value={selectedFriend.id}
          onChange={(e) => {
            change(e.currentTarget.value);
            edit('');
          }}
        >
          {data.friends.map((f) => (
            <option value={f.id}>
              {onlineStatus(f.id) ? 'Online · ' : ''}
              {agentName(f)}
            </option>
          ))}
        </select>
        <InviteButton player={selectedFriend} />
        <IconButton title="Inspect friend" onClick={() => void inspect(selectedFriend.id)}>
          <Eye />
        </IconButton>
      </div>
      <div class="scroll grow directThread" ref={thread} role="log" aria-live="polite">
        {!entries.length && (
          <Empty title={'Message ' + selectedFriend.name}>
            <p>Only friends can exchange direct messages.</p>
          </Empty>
        )}
        {entries.map((e) => (
          <div class={'directLine ' + (e.from.id === p.id ? 'mine' : '')}>
            <small>
              {e.from.id === p.id ? 'You' : e.from.name} ·{' '}
              {new Date(e.time).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
            <MessageBody body={e.body} mine={e.from.id === p.id} />
          </div>
        ))}
      </div>
      <form
        class="row"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          type="text"
          maxLength={300}
          placeholder="Write a message"
          aria-label="Message"
          value={body}
          class="grow"
          autoComplete="off"
          onInput={(e) => edit(e.currentTarget.value)}
        />
        <Button accent="teal" type="submit" disabled={!body.trim() || working.value}>
          <Send />
          Send
        </Button>
      </form>
      <small>Recent direct messages are kept for 30 days.</small>
    </div>
  );
}
function tradePeer(t: Trade) {
  return t.parties[t.parties[0].id === me().id ? 1 : 0];
}
function describeSide(t: Trade, n: number) {
  return (
    [t.offers[n].gold ? money(t.offers[n].gold) : null, ...t.preview[n].map(describeGoods)]
      .filter(Boolean)
      .join(', ') || 'Nothing'
  );
}
function OfferSide({ trade, n }: { trade: Trade; n: number }) {
  const mine = trade.parties[n].id === me().id;
  const coins = trade.offers[n].gold ?? 0;
  return (
    <div class="offerSide stack tight">
      <div class="row between">
        <b>{mine ? 'You give' : 'You receive'}</b>
        <small class={trade.confirmed[n] ? 'leaf' : 'muted'}>
          {trade.confirmed[n] ? 'Confirmed' : 'Reviewing'}
        </small>
      </div>
      {gold(coins)}
      {trade.preview[n].map((asset) => (
        <details>
          <summary>{describeGoods(asset)}</summary>
          <AssetDetail asset={asset} />
        </details>
      ))}
      {!trade.preview[n].length && <small>No items</small>}
    </div>
  );
}
function OfferEditor({ trade, meIndex, close }: { trade: Trade; meIndex: number; close: () => void }) {
  const p = me(),
    other = tradePeer(trade),
    prior = trade.offers[meIndex];
  const [offer, edit] = useState<Offer>({ ...prior });
  const goods = [...tradables(p, other.id), ...trade.preview[meIndex].filter((v) => v.kind !== 'material')];
  const metals = p.materials.map((q, i) => q + (i === prior.material ? (prior.quantity ?? 1) : 0));
  const max = p.money.gold + (prior.gold ?? 0);
  const canSend =
    (offer.gold ?? 0) <= max &&
    Number.isInteger(offer.gold ?? 0) &&
    (offer.gold ?? 0) >= 0 &&
    (offer.material === undefined ||
      (validGold(offer.quantity ?? 1) && (offer.quantity ?? 1) <= metals[offer.material]));
  const applyOffer = () => {
    void interact({ type: 'offer', trade: trade.id, revision: trade.revision, offer }, 'Offer updated').then(
      (v) => {
        if (v) close();
      },
    );
  };
  return (
    <div class="stack tradeEdit">
      <h3>Offer to {other.name}</h3>
      <div class="grid">
        {(['gear', 'rune'] as const).map((kind) => {
          const field = kind === 'gear' ? 'item' : 'rune';
          return (
            <label class="marketField">
              {kind === 'gear' ? 'Equipment' : 'Rune'}
              <select
                value={offer[field] ?? ''}
                onChange={(e) => edit({ ...offer, [field]: e.currentTarget.value || undefined })}
              >
                <option value="">None</option>
                {goods
                  .filter((g) => g.kind === kind)
                  .map((asset) => (
                    <option value={assetId(asset)}>{assetLabel(asset)}</option>
                  ))}
              </select>
            </label>
          );
        })}
        <label class="marketField">
          Material
          <select
            value={offer.material ?? -1}
            onChange={(e) => {
              const index = +e.currentTarget.value;
              edit({
                ...offer,
                material: index < 0 ? undefined : index,
                quantity: index < 0 ? undefined : 1,
              });
            }}
          >
            <option value={-1}>None</option>
            {metals.map(
              (q, i) =>
                q > 0 && (
                  <option value={i}>
                    {regions[i]} · {q}
                  </option>
                ),
            )}
          </select>
        </label>
        {numberInput(
          offer.gold ?? 0,
          (n) => edit({ ...offer, gold: n }),
          'Gold · ' + fmt(max) + ' available',
          Math.min(max, maxGold),
          0,
        )}
        {offer.material !== undefined &&
          numberInput(
            offer.quantity ?? 1,
            (n) => edit({ ...offer, quantity: n }),
            'Quantity',
            metals[offer.material],
          )}
      </div>
      <small>
        Posting an offer reserves its contents and clears both confirmations. Unequip and unlock gear, then
        remove its runes. Eligible party items can be traded here.
      </small>
      <div class="row end">
        <Button onClick={close}>Back</Button>
        <Button accent="teal" disabled={!canSend || working.value} onClick={applyOffer}>
          Update offer
        </Button>
      </div>
    </div>
  );
}
function TradeDetails({ trade }: { trade: Trade }) {
  const n = trade.parties[0].id === me().id ? 0 : 1,
    peer = tradePeer(trade);
  const [editing, edit] = useState(false);
  const cancel = () => {
    ask(
      'Cancel trade?',
      'Your reserved goods and gold will be returned to you.',
      'Cancel trade',
      () => void interact({ type: 'cancel', trade: trade.id, revision: trade.revision }, 'Trade canceled'),
    );
  };
  const confirm = () => {
    const warning = loadoutWarning(trade.offers[n].item);
    ask(
      'Trade with ' + peer.name + '?',
      'You give ' +
        describeSide(trade, n) +
        '.\nYou receive ' +
        describeSide(trade, 1 - n) +
        '.\n\nThis transfer is final when both players confirm.' +
        (warning ? '\n\n' + warning : ''),
      'Confirm trade',
      () => {
        void interact({ type: 'confirm', trade: trade.id, revision: trade.revision }).then((v) => {
          if (v)
            toast(
              v.social.trades.some((t) => t.id === trade.id) ? 'Waiting for ' + peer.name : 'Trade complete',
            );
        });
      },
    );
  };
  const empty = !trade.preview.some((items) => items.length) && !trade.offers.some((o) => o.gold);
  return (
    <>
      <div class="row between">
        <small>
          Offer {trade.revision} · {timeLeft(trade.expires)} left
        </small>
        <Button accent="bare" onClick={() => void inspect(peer.id)}>
          <Eye />
          Inspect {peer.name}
        </Button>
      </div>
      {editing ? (
        <OfferEditor trade={trade} meIndex={n} close={() => edit(false)} />
      ) : (
        <>
          <div class="grid">
            <OfferSide trade={trade} n={n} />
            <OfferSide trade={trade} n={1 - n} />
          </div>
          <p>Both players must confirm the same offer. An edit clears both confirmations.</p>
          <div class="row wrap between">
            <Button accent="red" onClick={cancel}>
              Cancel trade
            </Button>
            <div class="row wrap">
              <Button onClick={() => edit(true)}>
                <Pencil />
                Edit offer
              </Button>
              <Button accent="gold" disabled={empty || working.value || trade.confirmed[n]} onClick={confirm}>
                <Check />
                {trade.confirmed[n] ? 'Confirmed' : 'Confirm'}
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
function Trades({
  data,
  selected,
  change,
  start,
}: {
  data: Social;
  selected: string;
  change: (id: string) => void;
  start: (id: string) => void;
}) {
  const pick = data.trades.find((t) => tradePeer(t).id === selected) ?? data.trades[0];
  const people = new Map<string, string>(data.friends.map((f) => [f.id, agentName(f)]));
  for (const p of snap.value?.players ?? [])
    if (p.id !== me().id && !people.has(p.id)) people.set(p.id, p.name + ' · Party');
  for (const f of data.trades) people.delete(tradePeer(f).id);
  const [candidate, choose] = useState('');
  const player = people.has(candidate) ? candidate : [...people.keys()][0];
  return (
    <div class="scroll stack grow">
      {people.size > 0 && (
        <div class="row">
          <select
            aria-label="New trade partner"
            class="grow"
            value={player}
            onChange={(e) => choose(e.currentTarget.value)}
          >
            {[...people].map(([id, name]) => (
              <option value={id}>{name}</option>
            ))}
          </select>
          <Button onClick={() => start(player)}>
            <Handshake />
            New trade
          </Button>
        </div>
      )}
      {!pick ? (
        <Empty title="No open trades">
          <p>Trade with a friend or a current party member. Invitations close after 15 minutes.</p>
        </Empty>
      ) : (
        <>
          <label class="marketField">
            Open trades
            <select value={tradePeer(pick).id} onChange={(e) => change(e.currentTarget.value)}>
              {data.trades.map((t) => (
                <option value={tradePeer(t).id}>
                  {agentName(tradePeer(t))} · {timeLeft(t.expires)}
                </option>
              ))}
            </select>
          </label>
          <TradeDetails trade={pick} key={pick.id} />
        </>
      )}
    </div>
  );
}
export function Friends() {
  const [tab, setTab] = useState(0),
    [selected, select] = useState('');
  const data = social.value;
  useEffect(() => {
    void updateSocial().catch(fail);
  }, []);
  if (!data)
    return (
      <div class="stack grow">
        <FriendCode />
        <p>Opening contacts…</p>
        <Button onClick={() => void updateSocial().catch(fail)}>Refresh</Button>
      </div>
    );
  const start = (id: string) => {
    const choose = () => {
      select(id);
      setTab(3);
    };
    if (data.trades.some((t) => tradePeer(t).id === id)) choose();
    else
      void interact({ type: 'trade', player: id }, 'Trade opened').then((r) => {
        if (r) choose();
      });
  };
  const mark = (n: number) => (n ? ' · ' + n : '');
  return (
    <div class="stack grow community">
      <FriendCode />
      <Tabs
        tabs={[
          'Friends' + mark(data.friends.length),
          'Requests' + mark(data.incoming.length),
          'Messages',
          'Trades' + mark(data.trades.length),
          'Blocked',
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 0 ? (
        <div class="stack grow">
          <AddFriend />
          <div class="scroll stack grow">
            {!data.friends.length && (
              <Empty title="Invite a friend">
                <p>
                  Share your code above. After they accept, you can chat, send party invitations and trade
                  together.
                </p>
              </Empty>
            )}
            {data.friends
              .slice()
              .sort((a, b) => Number(onlineStatus(b.id)) - Number(onlineStatus(a.id)))
              .map((player) => (
                <div class="friendLine stack tight" key={player.id}>
                  <div class="row">
                    <PlayerLabel player={player} />
                    <InviteButton player={player} />
                    <IconButton title={'Inspect ' + player.name} onClick={() => void inspect(player.id)}>
                      <Eye />
                    </IconButton>
                    <IconButton
                      title={'Remove ' + player.name}
                      onClick={() =>
                        ask(
                          'Remove ' + player.name + '?',
                          'You will need a new request to become friends again.',
                          'Remove',
                          () => void interact({ type: 'remove', player: player.id }),
                        )
                      }
                    >
                      <Trash2 />
                    </IconButton>
                    <IconButton title={'Block ' + player.name} onClick={() => blockPlayer(player)}>
                      <Ban />
                    </IconButton>
                  </div>
                  <div class="row">
                    <Button
                      class="grow"
                      onClick={() => {
                        select(player.id);
                        setTab(2);
                      }}
                    >
                      <MessageCircle />
                      Message
                    </Button>
                    <Button class="grow" onClick={() => start(player.id)}>
                      <ArrowLeftRight />
                      Trade
                    </Button>
                  </div>
                </div>
              ))}
          </div>
          {!!data.friends.length && !party.value && (
            <small>Open a party in a mission or at headquarters to send invitations.</small>
          )}
        </div>
      ) : tab === 1 ? (
        <Requests data={data} />
      ) : tab === 2 ? (
        <Messages data={data} selected={selected} change={select} />
      ) : tab === 3 ? (
        <Trades data={data} selected={selected} change={select} start={start} />
      ) : (
        <div class="scroll stack grow">
          {!data.blocked.length && <Empty title="No blocked players" />}
          {data.blocked.map((player) => (
            <div class="friendLine row">
              <PlayerLabel player={player} online={false} />
              <Button
                onClick={() => void interact({ type: 'unblock', player: player.id }, 'Player unblocked')}
              >
                Unblock
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
