import { useState } from 'preact/hooks';
import { Pin, RefreshCw, ShoppingBag, ArrowRightLeft, ChevronRight } from 'lucide-preact';
import { maps, weapons } from '../../../../packages/content';
import {
  type Gear,
  type Cost,
  tiers,
  slotNames,
  SlotId,
  regions,
  economy,
  canonicalSlots,
  merchantLevel,
  canPay,
  appraise,
  stallPrice,
  formatCost,
  rollQuality,
  saleBlock,
  offerPrice,
  bagSpace,
} from '../../../../packages/progression';
import { me, act, ask, working, inventoryItem } from '../../store';
import { ClearOut } from '../economy/clear';
import { Goal, PriceInfo } from '../economy/quote';
import { Button, CostLine, GearDetails, Panel, Head, ItemArt, Art, fmt } from '../common';
import { numberInput, gold, Empty } from './offers';

const today = () => Math.floor(Date.now() / economy.mira.day);
function quote(g: Gear) {
  return stallPrice(me(), appraise(g), g.weapon >= 0);
}
function Purchase({ item, price }: { item: Gear; price: Cost }) {
  const p = me();
  const buy = () => {
    const where = bagSpace(p) > 0 ? 'your bag' : 'overflow';
    ask(
      'Buy ' + item.name + '?',
      'Spend ' + formatCost(price) + '. This exact item will go to ' + where + '.',
      'Purchase',
      () => {
        void act({ type: 'purchase', item: item.id, revision: p.revision }, item.name + ' purchased').then(
          (next) => {
            if (next) inventoryItem.value = item.id;
          },
        );
      },
    );
  };
  return (
    <Button accent="gold" disabled={working.value || !canPay(p, price)} onClick={buy}>
      <ShoppingBag />
      Buy for {formatCost(price)}
    </Button>
  );
}
function CurrentOffer({ item, display = false }: { item?: Gear; display?: boolean }) {
  const p = me();
  if (!item)
    return (
      <Panel class="marketSide">
        <Empty title={display ? 'Choose an item for your case' : 'No items on display'} />
      </Panel>
    );
  const price = display ? p.display!.price : { gold: quote(item) };
  return (
    <Panel class="marketSide itemInspector">
      <div class="scroll stack grow" key={item.id}>
        {display && <Goal />}
        <GearDetails g={item} />
        <small>
          Forge material · {regions[item.region]} · {maps[item.region].name}
        </small>
        <PriceInfo item={item} price={price.gold} />
        {!display && <CostLine cost={price} />}
      </div>
      {display && (
        <Button
          aria-pressed={p.display!.pinned}
          disabled={working.value}
          onClick={() => void act({ type: 'pin', item: item.id, pinned: !p.display!.pinned })}
        >
          <Pin />
          {p.display!.pinned ? 'Unpin from results' : 'Pin to results'}
        </Button>
      )}
      <Purchase item={item} price={price} />
    </Panel>
  );
}
export function Personal() {
  const p = me();
  const stock = p.mira?.stock ?? [];
  const [id, choose] = useState('');
  const item = stock.find((g) => g.id === id) ?? stock[0];
  const used = p.mira?.refreshed === today();
  const refresh = () => {
    const request = () => void act({ type: 'restock', revision: p.revision }, 'Mira’s stock updated');
    if (!p.mira) request();
    else
      ask(
        'Replace your stock?',
        'Today’s free refresh will replace all remaining offers. Your display case stays as it is.',
        'Refresh',
        request,
      );
  };
  return (
    <>
      <Panel class="marketStock">
        <Head extra={<small>{stock.length} available</small>}>Mira’s stock</Head>
        <p>Choose an item to see every stat. Your stock refreshes after each victory.</p>
        <div class="marketCards scroll grow">
          {stock.map((g) => (
            <button
              type="button"
              class="marketCard"
              key={g.id}
              data-open-pane="2"
              aria-pressed={item === g}
              onClick={() => choose(g.id)}
            >
              <ItemArt gear={g} size={54} />
              <div class="grow">
                <h3 style={{ color: tiers[g.tier].color }}>{g.name}</h3>
                <small>
                  {tiers[g.tier].name} · Lv. {g.level} · {rollQuality(g)}% roll
                </small>
                {gold(quote(g))}
              </div>
              <ChevronRight />
            </button>
          ))}
        </div>
        {!stock.length && (
          <p>
            {p.mira
              ? 'Sold out. Win a mission or refresh to see new items.'
              : 'Ask Mira to prepare your first eight offers.'}
          </p>
        )}
        <Button disabled={used || working.value} onClick={refresh}>
          <RefreshCw />
          {used
            ? 'Refresh used · resets at midnight UTC'
            : p.mira
              ? 'Refresh stock · once daily'
              : 'Show my stock'}
        </Button>
      </Panel>
      <CurrentOffer item={item} />
    </>
  );
}

export function DisplayCase() {
  const p = me();
  const item = p.display?.item;
  const [slot, setSlot] = useState(item?.slot ?? SlotId.MainHand);
  const [tier, setTier] = useState(item?.tier ?? economy.storage.protectFrom);
  const [weapon, setWeapon] = useState(Math.max(0, item?.weapon ?? 0));
  const [level, setLevel] = useState(item?.level ?? 1);
  const allowed = !item || p.caseDay !== today();
  const cap = merchantLevel(p);
  const order = () => {
    const request = () =>
      void act(
        {
          type: 'display',
          tier,
          slot,
          level,
          weapon: slot === SlotId.MainHand ? weapon : undefined,
          revision: p.revision,
        },
        'Display case reserved',
      );
    if (!item) request();
    else
      ask(
        'Replace ' + item.name + '?',
        'This releases your current offer and uses today’s case swap. You keep all your savings.',
        'Replace offer',
        request,
      );
  };
  return (
    <>
      <Panel class="marketStock">
        <Head>Display case</Head>
        <div class="stack scroll grow">
          <p>
            Reserve one roll for free. Its price and stats stay fixed until you buy it or swap it. No room
            discounts apply.
          </p>
          <div class="caseTiers">
            {tiers.map(
              (t, i) =>
                i >= economy.storage.protectFrom && (
                  <button type="button" aria-pressed={tier === i} onClick={() => setTier(i)}>
                    <b style={{ color: t.color }}>
                      {t.icon} {t.name}
                    </b>
                    <small>{fmt(economy.base[i])} Gold base</small>
                  </button>
                ),
            )}
          </div>
          <label class="marketField">
            Equipment slot
            <select value={slot} onChange={(e) => setSlot(+e.currentTarget.value)}>
              {canonicalSlots.map((i) => (
                <option value={i}>{slotNames[i]}</option>
              ))}
            </select>
          </label>
          {slot === SlotId.MainHand && (
            <label class="marketField">
              Weapon family
              <select value={weapon} onChange={(e) => setWeapon(+e.currentTarget.value)}>
                {weapons.map((w, i) => (
                  <option value={i}>{w.name}</option>
                ))}
              </select>
            </label>
          )}
          {numberInput(level, setLevel, 'Item level · up to ' + cap, cap)}
          <small>
            Gold depends on rolls, sockets and forge levels. You can replace an offer once per UTC day.
          </small>
          {tier === tiers.length - 1 && (
            <p class="honey">
              Divine equipment also costs {economy.forge.divineShards} Crown Shards from Chaos or harder boss
              fights.
            </p>
          )}
          {item && <Button data-open-pane="2">View reserved item</Button>}
        </div>
        <Button
          accent="gold"
          data-open-pane="2"
          disabled={!allowed || level < 1 || level > cap || !Number.isInteger(level) || working.value}
          onClick={order}
        >
          {!allowed ? 'Swap used · resets at midnight UTC' : item ? 'Swap display item' : 'Reserve item'}
        </Button>
      </Panel>
      <CurrentOffer item={item} display />
    </>
  );
}

export function Sell({ items }: { items?: string[] }) {
  const p = me();
  const [id, choose] = useState(items?.[0] ?? '');
  const g = p.items.find((i) => i.id === id) ?? p.items.find((i) => !saleBlock(p, i)) ?? p.items[0];
  return (
    <>
      <Panel class="marketStock">
        <ClearOut atMira carried={items} inspect={(item) => choose(item.id)} />
      </Panel>
      <Panel class="marketSide itemInspector">
        {g && (
          <div class="scroll stack grow">
            <Head>Mira’s offer</Head>
            <GearDetails g={g} />
            {saleBlock(p, g) ? <p class="warn">{saleBlock(p, g)}</p> : <h3>{gold(offerPrice(g))}</h3>}
            <p>
              Receive {economy.sell.share * 100}% of appraisal up to Epic. Higher rarities pay a fixed amount
              adjusted by roll quality.
            </p>
            <PriceInfo item={g} />
          </div>
        )}
      </Panel>
    </>
  );
}

function MaterialSelect({
  title,
  value,
  change,
}: {
  title: string;
  value: number;
  change: (i: number) => void;
}) {
  const p = me();
  return (
    <label class="marketField">
      {title}
      <select value={value} onChange={(e) => change(+e.currentTarget.value)}>
        {regions.map((name, i) => (
          <option value={i}>
            {name} · {maps[i].name} ({fmt(p.materials[i])})
          </option>
        ))}
      </select>
    </label>
  );
}
export function Swap({ material = 1 }: { material?: number }) {
  const p = me();
  const [to, take] = useState(material);
  const [from, give] = useState(() =>
    p.materials.reduce(
      (best, n, i) => (i !== material && n > p.materials[best] ? i : best),
      material === 0 ? 1 : 0,
    ),
  );
  const [quantity, change] = useState(1);
  const need = quantity * economy.mira.exchange;
  const valid =
    from !== to &&
    quantity >= 1 &&
    quantity <= 1_000_000 &&
    Number.isInteger(quantity) &&
    p.materials[from] >= need;
  const submit = () => {
    ask(
      'Swap materials?',
      'Give ' + need + ' ' + regions[from] + ' for ' + quantity + ' ' + regions[to] + '.',
      'Swap',
      () => {
        void act({ type: 'exchange', from, to, quantity, revision: p.revision }, 'Materials exchanged');
      },
    );
  };
  return (
    <>
      <Panel class="marketStock">
        <Head>Swap materials</Head>
        <div class="stack scroll grow">
          <p>
            Trade {economy.mira.exchange} materials from one region for one from another. Crown Shards cannot
            be exchanged.
          </p>
          <MaterialSelect title="Give" value={from} change={give} />
          <MaterialSelect title="Receive" value={to} change={take} />
          {numberInput(quantity, change, 'Quantity to receive', 1_000_000)}
          <Button
            onClick={() => change(Math.min(1_000_000, Math.floor(p.materials[from] / economy.mira.exchange)))}
          >
            Use maximum
          </Button>
          {from === to ? (
            <p class="warn">Pick two different regions.</p>
          ) : (
            <CostLine cost={{ material: from, quantity: need }} />
          )}
        </div>
        <Button accent="gold" disabled={!valid || working.value} onClick={submit}>
          <ArrowRightLeft />
          Swap for {quantity} {regions[to]}
        </Button>
      </Panel>
      <Panel class="marketSide">
        <Head>After the swap</Head>
        <div class="stack scroll grow">
          {[from, to].map((i) => (
            <div class="stack tight">
              <Art sheet="lands" n={i} size={90} />
              <h3>{regions[i]}</h3>
              <span>{maps[i].name}</span>
              <b class="honey">
                {fmt(p.materials[i])} {valid && ' → ' + fmt(p.materials[i] + (i === from ? -need : quantity))}
              </b>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
