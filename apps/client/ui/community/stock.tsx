import { weapons, pets, elements } from '../../../../packages/content';
import { localArmors, searchMatch, SearchBox, Empty } from './offers';
import {
  slotNames,
  armorSkins,
  buyCost,
  canPay,
  formatCost,
  bagSpace,
  codex,
  merchantLevel,
  type Discovery,
} from '../../../../packages/progression';
import { Art, ItemArt, Panel, Head, Tabs, Button, Rule, CostLine } from '../common';
import { Crown, Check, ChevronRight, ShoppingBag } from 'lucide-preact';
import { me, ask, act, inventoryItem, openInventory, working, go } from '../../store';
import { visitSource } from '../buildsCommon';
import { useState } from 'preact/hooks';

type Product = 'weapon' | 'armor' | 'egg' | 'cosmetic';
const shopTabs: Product[] = ['weapon', 'armor', 'egg', 'cosmetic'];
const shopLabels = ['Weapons', 'Armor & relics', 'Pet eggs', 'Valor styles'];
export const products: Record<Product, number[]> = {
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
function useStock(entry?: Discovery) {
  const p = me();
  const [purchase, remember] = useState<{ kind: Product; index: number; id: string }>();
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
  const level = merchantLevel(p);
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
        const item = gear && next?.items.at(-1);
        if (item) {
          inventoryItem.value = item.id;
          remember({ kind, index: n, id: item.id });
        }
      });
    });
  };
  const bought = purchase?.kind === kind && purchase.index === n ? purchase.id : undefined;
  return {
    p,
    tab,
    setTab,
    filter,
    setFilter,
    setChoice,
    kind,
    ids,
    n,
    owns,
    gear,
    cost,
    level,
    w,
    pet,
    buy,
    bought,
  };
}
function StockList({
  tab,
  setTab,
  filter,
  setFilter,
  setChoice,
  kind,
  ids,
  n,
  owns,
  level,
}: ReturnType<typeof useStock>) {
  return (
    <Panel class="marketStock">
      <Head extra={<small>{ids.length} available</small>}>Commissions & extras</Head>
      <small>
        Order hidden Rare rolls at the average price for your level. Eggs and styles have fixed prices.
      </small>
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
  );
}
function StockDetails({
  p,
  kind,
  n,
  owns,
  gear,
  cost,
  level,
  w,
  pet,
  buy,
  bought,
}: ReturnType<typeof useStock>) {
  return (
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
                  extra={<span style={{ color: elements[w.element].color }}>{elements[w.element].name}</span>}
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
            disabled={working.value}
            onClick={() =>
              pet
                ? visitSource(
                    'pets',
                    codex.find((d) => d.category === 'Pets' && d.kind === n)!,
                  )
                : gear
                  ? openInventory(bought)
                  : go('roster')
            }
          >
            {gear ? 'Open inventory' : pet ? 'Pet Sanctuary' : 'Open roster'}
            <ChevronRight />
          </Button>
        </>
      )}
    </Panel>
  );
}
export function Outfitter({ entry }: { entry?: Discovery }) {
  const model = useStock(entry);
  return (
    <>
      <StockList {...model} />
      <StockDetails {...model} />
    </>
  );
}
