import {
  type Order,
  runeTypes,
  regions,
  slotNames,
  tiers,
  saleOffer,
  describeOrder,
  describeGoods,
  marketFee,
} from '../../../../packages/progression';
import { Suggested, PriceInfo } from '../economy/quote';
import { products } from './stock';
import {
  localArmors,
  numberInput,
  type Section,
  tradables,
  searchMatch,
  assetLabel,
  assetId,
  validGold,
  money,
  SearchBox,
  Empty,
  AssetIcon,
  AssetDetail,
  maxGold,
  gold,
} from './offers';
import { weapons } from '../../../../packages/content';
import { Tabs, Panel, Head, Button, CostLine } from '../common';
import { me, ask, interact, go, working } from '../../store';
import { useState } from 'preact/hooks';
import { loadoutWarning } from '../buildsCommon';
import { ChevronRight, Store } from 'lucide-preact';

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
                <option value={i} data-tint={t.color}>
                  {t.name}
                </option>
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
function usePublication(open: (s: Section) => void) {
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
  return {
    p,
    tab,
    setTab,
    filter,
    setFilter,
    select,
    quantity,
    setQuantity,
    price,
    setPrice,
    reserve,
    setReserve,
    hours,
    setHours,
    order,
    setOrder,
    goods,
    selected,
    current,
    bid,
    wanted,
    valid,
    publish,
  };
}
function ListingSource({
  tab,
  setTab,
  filter,
  setFilter,
  select,
  setQuantity,
  order,
  setOrder,
  goods,
  selected,
  wanted,
}: ReturnType<typeof usePublication>) {
  return (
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
  );
}
function ListingTerms({
  p,
  quantity,
  setQuantity,
  price,
  setPrice,
  reserve,
  setReserve,
  hours,
  setHours,
  order,
  selected,
  current,
  bid,
  wanted,
  valid,
  publish,
}: ReturnType<typeof usePublication>) {
  return (
    <Panel class="marketSide">
      <div class="scroll grow stack">
        {wanted ? (
          <>
            <h3>{describeOrder(order)}</h3>
            <p>Your full offer is reserved for up to seven days. Withdraw at any time before fulfillment.</p>
          </>
        ) : current ? (
          <>
            <AssetDetail asset={current} />
            {current.kind === 'gear' && (
              <>
                <Suggested item={current.gear} apply={setPrice} />
                <PriceInfo item={current.gear} />
              </>
            )}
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
  );
}
export function Publish({ open }: { open: (s: Section) => void }) {
  const model = usePublication(open);
  return (
    <>
      <ListingSource {...model} />
      <ListingTerms {...model} />
    </>
  );
}
