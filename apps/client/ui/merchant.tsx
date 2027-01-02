import { useEffect, useRef, useState } from 'preact/hooks';
import { Coins, Flame, LockKeyhole, Sparkles } from 'lucide-preact';
import { equipmentIcon } from './equipmentArt';
import { FacilityId, WeaponId } from '../../../packages/content';
import {
  bagSpace,
  categories,
  outcomes,
  resale,
  sealQuote,
  seals,
  tiers,
  type Gear,
} from '../../../packages/progression';
import { compareGear } from '../play/pickups';
import { sealSound } from '../play/sound';
import { settings } from '../settings';
import { act, ask, back, localPlayer, me, pocket, selectedHero, working } from '../store';
import { Art, Button, HeroChoice, ItemArt, Panel, Shell, useScene } from './common';
import { EquipmentSummary } from './equipmentSummary';
import './merchant.css';

type Phase = 'closed' | 'opening' | 'cracked' | 'revealed';
function useReveal(initial?: Gear) {
  const [id, choose] = useState(initial?.id);
  const [phase, set] = useState<Phase>(initial ? 'revealed' : 'closed');
  const reduced = settings.value.reducedMotion;
  const item = me().items.find((i) => i.id === id && i.location === 'bag');
  useEffect(() => {
    if (id && !item) {
      choose(undefined);
      set('closed');
    }
  }, [id, item]);
  const busy = phase === 'opening' || phase === 'cracked';
  const outcome = item?.merchant?.outcome;
  const sound = useRef(false);
  const show = (next?: Gear, animate = false) => {
    choose(next?.id);
    sound.current = animate;
    set(!next ? 'closed' : animate && !reduced ? 'opening' : 'revealed');
  };
  useEffect(() => {
    if (!sound.current || outcome === undefined) return;
    if (phase === 'revealed') {
      sealSound('reveal', outcome);
      sound.current = false;
      return;
    }
    if (!busy) return;
    if (reduced) {
      set('revealed');
      return;
    }
    const opening = phase === 'opening';
    sealSound(opening ? 'seal' : 'crack');
    const timer = setTimeout(() => set(opening ? 'cracked' : 'revealed'), opening ? 1370 : 1060);
    return () => clearTimeout(timer);
  }, [phase, reduced, id, busy, outcome]);
  return { item, phase, busy, show, skip: () => set('revealed') };
}

function Odds() {
  return (
    <div class="sealOdds" aria-label="Outcome probabilities">
      <small>Outcome</small>
      <small>Rarity</small>
      <small>Chance</small>
      {outcomes.map((o) => (
        <>
          <b class={o.curses ? 'inkViolet' : ''}>
            {o.name}
            {o.curses > 0 && <> · {o.curses}✧</>}
          </b>
          <span>
            {tiers[o.low].name}
            {o.high !== o.low ? ' – ' + tiers[o.high].name : ''}
          </span>
          <b>{o.weight / 10}%</b>
        </>
      ))}
    </div>
  );
}

function Offers({
  category,
  band,
  change,
  buy,
  blocked,
}: {
  category: number;
  band: number;
  change: (n: number) => void;
  buy: () => void;
  blocked: string;
}) {
  const quote = sealQuote(me(), category, band);
  return (
    <>
      <div class="scroll grow stack">
        <div class="kicker">Unidentified</div>
        <h2>{categories[category].name}</h2>
        <div class="sealBands">
          {seals.map((seal, i) => {
            const q = sealQuote(me(), category, i);
            return (
              <button aria-pressed={i === band} key={i} onClick={() => change(i)}>
                <b>{seal.name}</b>
                <small>
                  Lv. {q.min}
                  {q.min === q.max ? '' : '–' + q.max}
                </small>
                <span class="honey">{q.request.price} gold</span>
              </button>
            );
          })}
        </div>
        <Odds />
        <p class="inkViolet">✧ Curses grant a bonus and a penalty while equipped.</p>
        <small>
          Each seal contains one bound item. Higher prices change the level range. All three seals share these
          odds.
        </small>
      </div>
      {blocked && (
        <div class="warn" role="status">
          {blocked}
        </div>
      )}
      <Button class="cta" accent="gold" disabled={!!blocked || working.value} onClick={buy}>
        <Coins />
        Buy seal · {quote.request.price} gold
      </Button>
    </>
  );
}

function Result({
  gear,
  clear,
  buy,
  price,
  blocked,
}: {
  gear: Gear;
  clear: () => void;
  buy: () => void;
  price: number;
  blocked: string;
}) {
  const p = me(),
    h = selectedHero(p);
  const weapon = localPlayer()?.deck.find((hero) => hero.id === h.id)?.weapon ?? 0;
  const comparison = compareGear(p, { id: h.id, weapon }, gear);
  const canSell =
    gear.location === 'bag' &&
    !gear.favorite &&
    !gear.sockets.some(Boolean) &&
    !p.heroes.some((hero) => hero.loadouts.some((l) => l.gear.includes(gear.id)));
  const sell = () =>
    ask(
      'Sell equipment?',
      'Sell ' + gear.name + ' for ' + resale(gear) + ' gold? This removes it from your bag.',
      'Sell equipment',
      () => {
        void act({ type: 'vend', item: gear.id }, 'Sold to Vesper').then((result) => {
          if (result) clear();
        });
      },
    );
  const equip = async () => {
    if (!comparison) return;
    const updated = await act(
      { type: 'equip', hero: h.id, slot: comparison.slot, item: gear.id },
      'Equipped on ' + h.name,
    );
    if (updated) clear();
  };
  return (
    <>
      <div class="sealResult scroll grow" key={gear.id} style={{ '--loot': tiers[gear.tier].color }}>
        <HeroChoice />
        {comparison && <EquipmentSummary profile={p} view={comparison} />}
        {gear.merchant && <small>Bound · Paid {gear.merchant.price} gold</small>}
        {!canSell && <small>To sell, unlock it and remove its runes and saved builds.</small>}
      </div>
      <div class="sealActions">
        <Button accent="teal" disabled={!comparison || working.value} onClick={() => void equip()}>
          Equip
        </Button>
        <Button data-sound="back" onClick={clear}>
          Keep
        </Button>
        <Button disabled={!canSell || working.value} onClick={sell}>
          Sell · {resale(gear)}
        </Button>
        <Button onClick={back}>Close</Button>
      </div>
      {blocked && <small class="warn">{blocked}</small>}
      <Button accent="gold" disabled={!!blocked || working.value} onClick={buy}>
        Purchase again · {price} gold
      </Button>
    </>
  );
}

function offerBlock(here: boolean, space: number, gold: number, price: number) {
  if (!here) return 'Speak to Vesper in the castle.';
  if (space < 1) return 'Bag full. Store an item in the vault first.';
  if (gold < price) return 'You need ' + (price - gold) + ' more gold.';
  return '';
}

function sealPreview(phase: Phase, slot: number, item?: Gear) {
  const receipt = item?.merchant;
  return {
    phase,
    slot: phase === 'revealed' && item ? item.slot : slot,
    weapon: item?.weapon,
    element: item?.element,
    skin: item?.skin,
    tier: item?.tier,
    outcome: receipt?.outcome,
    cursed: !!receipt?.curses.length,
  };
}

export function Merchant() {
  const p = me();
  const here = pocket.value?.talkingTo === FacilityId.CursedMerchant;
  const purchases = p.items.filter((i) => i.merchant && i.location === 'bag').reverse();
  const last = purchases.find((i) => i.id === p.lastUnseal);
  const [category, select] = useState(last?.merchant?.category ?? 0);
  const [band, change] = useState(last?.merchant?.band ?? 0);
  const { item, phase, busy, show, skip } = useReveal(last);
  const { request } = sealQuote(p, category, band);
  const receipt = item?.merchant;
  const blocked = offerBlock(here, bagSpace(p), p.money.gold, request.price);
  const right = useRef<HTMLDivElement>(null);
  useEffect(() => right.current?.parentElement?.scrollTo(0, 0), [phase, item?.id]);
  const inFlight = useRef(false);
  const buy = async () => {
    if (blocked || busy || inFlight.current) return;
    inFlight.current = true;
    try {
      const updated = await act(request);
      const gear = updated?.items.find((i) => i.id === updated.lastUnseal);
      if (gear?.merchant) show(gear, true);
    } finally {
      inFlight.current = false;
    }
  };
  const pick = (n: number, g?: Gear) => {
    if (busy || working.peek()) return;
    select(n);
    if (g?.merchant) change(g.merchant.band);
    show(g);
    right.current?.parentElement?.scrollTo(0, 0);
  };
  const slot = category === 0 ? -1 : categories[category].slots[0];
  useScene({
    mode: 'inspect',
    kind: 'seal',
    id: category,
    seal: sealPreview(phase, slot, item),
  });
  return (
    <Shell
      title="Cursed Merchant"
      class="merchant"
      gallery
      panes={['Seals', item ? 'Purchase' : 'Offer']}
      initialPane={last ? 1 : 0}
    >
      <SealShelf category={category} item={item} pick={pick} busy={busy} purchases={purchases} />
      <div class="centerTrack">
        <div class="sealLabel" aria-live="polite">
          {busy
            ? 'Breaking the seal…'
            : receipt
              ? outcomes[receipt.outcome].name
              : seals[band].name + ' seal'}
        </div>
      </div>
      <Panel class="wide sealPanel">
        <div class="sealDetails" ref={right}>
          {busy ? (
            <div class="sealOpening">
              <Flame size={38} />
              <h2>{phase === 'cracked' ? 'The seal cracks' : 'Dark energy gathers'}</h2>
              <Button onClick={skip}>Skip reveal</Button>
            </div>
          ) : item ? (
            <Result
              gear={item}
              clear={() => show()}
              buy={() => void buy()}
              price={request.price}
              blocked={blocked}
            />
          ) : (
            <Offers
              category={category}
              band={band}
              change={change}
              buy={() => void buy()}
              blocked={blocked}
            />
          )}
        </div>
      </Panel>
    </Shell>
  );
}

function SealShelf({
  category,
  item,
  pick,
  busy,
  purchases,
}: {
  category: number;
  item?: Gear;
  pick: (n: number, g?: Gear) => void;
  busy: boolean;
  purchases: Gear[];
}) {
  return (
    <Panel class="rail" title="Vesper" kicker="Veiled Alcove">
      <div class="scroll grow stack">
        {categories.map((c, i) => (
          <button
            key={i}
            class="listrow"
            data-open-pane="1"
            disabled={busy || working.value}
            aria-pressed={!item && category === i}
            onClick={() => pick(i)}
          >
            {i ? (
              <Art sheet="equipment" n={equipmentIcon(c.slots[0], i === 1 ? WeaponId.Greatsword : -1)} />
            ) : (
              <span class="unknownSeal">
                <Sparkles />
              </span>
            )}
            <div class="grow">
              <b>{c.name}</b>
              {i === 0 && <small>Save 25% on a random slot</small>}
            </div>
            <LockKeyhole size={15} />
          </button>
        ))}
        {!!purchases.length && !busy && (
          <>
            <div class="kicker">In your bag</div>
            {purchases.map((g) => (
              <button
                key={g.id}
                class="listrow"
                data-open-pane="1"
                aria-pressed={g === item}
                onClick={() => pick(g.merchant!.category, g)}
              >
                <ItemArt gear={g} size={33} />
                <b>{g.name}</b>
              </button>
            ))}
          </>
        )}
      </div>
    </Panel>
  );
}
