import './economy/economy.css';
import { type ComponentChildren, type JSX } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { openResources } from './economy/links';
import { GearPower } from './powers';
import { CurseDetails } from './curseDetails';
import { PatchNotes, VersionLink } from './patchNotes';
import { Dialog } from './common/dialog';
import { TabButtons } from './common/tabs';
export { Rule } from './common/list';
export { Tabs } from './common/tabs';
import { Art } from './art';
export { Art, RegionArt } from './art';
import { Preview } from './preview';
import { cancelKey } from '../settings';
import { ChevronLeft, ChevronRight, Coins, LockKeyhole, Settings, Star, Users, X } from 'lucide-preact';
import { currencies, CurrencyMark, RarityMark } from './insignia';
import { equipmentIcon } from './equipmentArt';
import { upgradesHero } from './builds/verdict';
import { abilities, classes, defenses, elements, pets, weapons } from '../../../packages/content';
import {
  affixText,
  baseStats,
  gearFinish,
  currencyNames,
  effects,
  formatStats,
  quality,
  regions,
  rollQuality,
  runeTypes,
  sets,
  slotNames,
  tiers,
  tradeRule,
  type Cost,
  type Gear,
  type Money,
  type Profile,
} from '../../../packages/progression';
import type { View } from '../render/core/api';
import {
  back,
  busy,
  dialog,
  go,
  me,
  notices,
  page,
  profile,
  selected,
  selectedHero,
  view,
  working,
} from '../store';

type Kids = { children?: ComponentChildren };
export function useScene(scene?: View) {
  useLayoutEffect(() => {
    if (scene) view.value = scene;
  });
}
export function Crest() {
  return <img class="crest" src="/sigil.svg" alt="" draggable={false} />;
}
export function Button({
  children,
  accent = '',
  class: cls = '',
  ...props
}: Omit<JSX.IntrinsicElements['button'], 'class'> & {
  class?: string;
  accent?: 'gold' | 'teal' | 'bare' | 'red' | '';
}) {
  return (
    <button type="button" class={`btn ${accent} ${cls}`} {...props}>
      {children}
    </button>
  );
}
export function IconButton({
  title,
  children,
  ...props
}: Kids & JSX.IntrinsicElements['button'] & { title: string }) {
  return (
    <button type="button" class="icon" title={title} aria-label={title} {...props}>
      {children}
    </button>
  );
}
export function Panel({
  title,
  kicker,
  children,
  class: cls = '',
}: Kids & { title?: ComponentChildren; kicker?: string; class?: string }) {
  return (
    <section class={'panel ' + cls}>
      {kicker && <div class="kicker">{kicker}</div>}
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function Bar({
  val,
  max = 100,
  color = '',
  children,
}: Kids & { val: number; max?: number; color?: string }) {
  return (
    <div class={'bar ' + color}>
      <i style={{ width: Math.min(100, Math.max(0, (100 * val) / (max || 1))) + '%' }} />
      {children && <span>{children}</span>}
    </div>
  );
}
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export function timer(s: number) {
  const n = Math.max(0, Math.ceil(s));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}
export function Tool({ kind, n }: { kind: 'abilities' | 'defenses' | 'pets'; n: number }) {
  const item = { abilities, defenses, pets }[kind][n];
  if (!item) return null;
  const text = 'description' in item ? item.description : item.ability;
  const detail = 'du' in item ? item.cost + ' mana · ' + item.du + ' DU' : item.cooldown + 's cooldown';
  return (
    <div class="row tooltip" title={text + ' ' + detail}>
      <Art sheet={kind} n={n} />
      <div>
        <b>{item.name}</b>
        <small>{detail}</small>
      </div>
    </div>
  );
}
export function ItemArt({ gear: g, size }: { gear: Pick<Gear, 'weapon' | 'slot' | 'tier'>; size?: number }) {
  return (
    <span
      class="itemart"
      style={{
        '--rarity': tiers[g.tier].color,
        width: size ? size + 'px' : undefined,
        height: size ? size + 'px' : undefined,
      }}
    >
      <Art sheet="equipment" n={equipmentIcon(g.slot, g.weapon)} finish={gearFinish(g.tier)} />
      <RarityMark tier={g.tier} />
    </span>
  );
}
export function CostLine({ cost, reservedGold = 0 }: { cost: Cost; reservedGold?: number }) {
  const p = me();
  const rows = currencies
    .filter((key) => cost[key])
    .map((key) => ({
      resource: true,
      name: currencyNames[key],
      required: cost[key]!,
      available: (p.money[key] ?? 0) + (key === 'gold' ? reservedGold : 0),
    }));
  if (cost.material !== undefined) {
    rows.push({
      resource: true,
      name: regions[cost.material],
      required: cost.quantity ?? 1,
      available: p.materials[cost.material],
    });
  }
  if (cost.effect !== undefined) {
    rows.push({
      resource: false,
      name: effects[cost.effect].name,
      required: 1,
      available: p.effects[cost.effect],
    });
  }
  return (
    <div class="costLine" role="group" aria-label="Cost and available resources">
      {rows.map(({ name, required, available, resource }) => (
        <div class="costRow" key={name}>
          <strong>{name}</strong>
          <span aria-label={fmt(available) + ' available · ' + fmt(required) + ' required'}>
            {fmt(available)} / {fmt(required)}
          </span>
          {available >= required ? (
            <b class="leaf">✓ Enough</b>
          ) : resource ? (
            <button type="button" class="shortfall" onClick={() => openResources(name)}>
              Need {fmt(required - available)} more {name} <ChevronRight />
            </button>
          ) : (
            <b class="warn">Extract {name} first</b>
          )}
        </div>
      ))}
      {!!reservedGold && <small>Includes {fmt(reservedGold)} Gold reserved in your bid.</small>}
      {cost.consume && (
        <strong class="warn">Consumes {p.items.find((item) => item.id === cost.consume)?.name}</strong>
      )}
      {!rows.length && !cost.consume && <strong class="leaf">Free</strong>}
    </div>
  );
}
export function Purse({ balances, header = false }: { balances?: Partial<Money>; header?: boolean }) {
  const money = balances ?? profile.value?.money;
  return money ? (
    <div class="money">
      {currencies.map(
        (key) =>
          money[key] !== undefined && (
            <span
              class={key}
              title={header ? undefined : currencyNames[key]}
              role={header ? 'group' : undefined}
              aria-label={header ? currencyNames[key] : undefined}
              tabIndex={header ? 0 : undefined}
            >
              {header && (
                <span aria-hidden="true" class="currencyName">
                  {currencyNames[key]}
                </span>
              )}
              <CurrencyMark coin={key} />
              {fmt(money[key])}
            </span>
          ),
      )}
    </div>
  ) : null;
}
export function HeaderPurse() {
  const [open, show] = useState(false);
  return (
    <div
      class="headerPurse"
      onFocusOut={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)))
          show(false);
      }}
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return;
        event.stopPropagation();
        event.currentTarget.querySelector('button')?.focus();
        show(false);
      }}
    >
      <button
        type="button"
        class="walletToggle"
        aria-label="Balances"
        title="Balances"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <Coins />
      </button>
      <Purse header />
    </div>
  );
}
export function Header({
  title,
  children,
  exit = back,
  account = false,
}: Kids & { title: string; exit?: (() => void) | null; account?: boolean }) {
  return (
    <header>
      {exit ? (
        <IconButton title={`Back (${cancelKey()})`} aria-label="Back" onClick={exit}>
          <ChevronLeft />
        </IconButton>
      ) : (
        <Crest />
      )}
      <h2>{title}</h2>
      {children}
      <div class="grow" />
      {page.value === 'settings' ? <VersionLink /> : profile.value && <HeaderPurse />}
      {account && (
        <Button accent="bare" onClick={() => go('party')}>
          <Users />
          {me().name}
        </Button>
      )}
      {page.value !== 'settings' && (
        <IconButton title="Settings" onClick={() => go('settings')}>
          <Settings />
        </IconButton>
      )}
    </header>
  );
}
type Sections = {
  /** Parallel desktop columns become labelled, independently scrollable panes. */
  panes?: string[];
  initialPane?: number;
  gallery?: boolean;
};
export function Stage({
  panes,
  initialPane = 0,
  children,
  gallery,
  class: cls = '',
}: Kids & Sections & { class?: string }) {
  const [active, select] = useState(initialPane);
  const index = panes && active < panes.length ? active : 0;
  return (
    <div
      class={`stage ${cls} ${panes ? 'paneStage' : ''} ${gallery ? 'galleryStage' : ''}`}
      data-pane={panes ? index : undefined}
      onClick={(event) => {
        if (!(event.target instanceof Element) || !panes) return;
        const next = event.target.closest('button')?.closest<HTMLElement>('[data-open-pane]')
          ?.dataset.openPane;
        if (next !== undefined && panes[+next]) select(+next);
      }}
    >
      {panes && panes.length > 1 && (
        <nav class="paneSwitch" aria-label="Panels">
          <TabButtons tabs={panes} value={index} onChange={select} />
        </nav>
      )}
      {children}
      {gallery && <Preview />}
    </div>
  );
}
export function Shell({
  children,
  title,
  class: cls = '',
  tools,
  ...sections
}: Kids & Sections & { title: string; class?: string; tools?: ComponentChildren }) {
  return (
    <main class={'shell ' + cls}>
      <Header title={title}>{tools}</Header>
      <Stage {...sections}>{children}</Stage>
    </main>
  );
}
export function Head({ children, extra }: Kids & { extra?: ComponentChildren }) {
  return (
    <div class="row between">
      <h3>{children}</h3>
      {extra}
    </div>
  );
}
export function HeroChoice() {
  const p = me();
  return (
    <select
      aria-label="Active hero"
      value={selectedHero(p)?.id}
      onChange={(e) => (selected.value = e.currentTarget.value)}
    >
      {p.heroes.map((h) => (
        <option value={h.id}>
          {h.name} · {classes[h.classId].name} {h.level}
        </option>
      ))}
    </select>
  );
}
export function Step({
  label,
  value,
  change,
  options,
}: {
  label: string;
  value: number;
  change: (v: number) => void;
  options: string[];
}) {
  return (
    <div class="step">
      <span>{label}</span>
      <IconButton
        title={'Previous ' + label}
        data-sound="select"
        onClick={() => change((value + options.length - 1) % options.length)}
      >
        <ChevronLeft />
      </IconButton>
      <b>{options[value]}</b>
      <IconButton
        title={'Next ' + label}
        data-sound="select"
        onClick={() => change((value + 1) % options.length)}
      >
        <ChevronRight />
      </IconButton>
    </div>
  );
}
export function GearDetails({
  g,
  p = me(),
  compact = false,
  large = false,
  children,
}: {
  g: Gear;
  /** Shown under the name. The inspector puts its comparison here. */
  children?: ComponentChildren;
  p?: Profile;
  compact?: boolean;
  large?: boolean;
}) {
  const t = tiers[g.tier],
    e = elements[g.element];
  const hero = selectedHero(p);
  return (
    <div class={large ? 'gearDetails large' : 'gearDetails'} style={{ '--grade': t.color }}>
      <div class="row">
        <ItemArt gear={g} size={large ? undefined : 52} />
        <div>
          <h3 style={{ color: t.color }}>
            {g.name}
            {g.favorite && <Star size={15} />}
          </h3>
          <small>
            {t.icon} {t.name} · Lv. {g.level} · {rollQuality(g)}% roll
          </small>
        </div>
      </div>
      {children}
      {!large && hero && upgradesHero(p, hero, g) && (
        <small class="upgradeBadge">↑ Upgrade for {hero.name}</small>
      )}
      {g.discovery && <strong class="aqua">{g.discovery}</strong>}
      <div class="row">
        <b style={{ color: e.color }}>{e.name}</b>
        <span>{g.weapon >= 0 ? weapons[g.weapon].name : slotNames[g.slot]}</span>
        <div class="grow" />
        <small>
          {tradeRule(g) === 'open'
            ? 'Tradable'
            : tradeRule(g) === 'party' && g.party.length > 1
              ? 'Party only'
              : 'Bound'}
        </small>
      </div>
      <GearPower gear={g} />
      {g.weapon >= 0 && !compact && (
        <p>
          {weapons[g.weapon].primary} / {weapons[g.weapon].alternate}
        </p>
      )}
      <p class="aqua">{formatStats(baseStats(g))}</p>
      {!compact &&
        g.affixes.map((a) => (
          <div class="row between itemAffix" style={{ '--quality': quality(a) + '%' }}>
            <span>
              {a.locked && <LockKeyhole size={13} />} {affixText(a)}
              {a.masterwork > 0 ? ' ★' + a.masterwork : ''}
            </span>
            <small title="Range · Roll quality">
              {a.min}–{a.max} · {quality(a)}%
            </small>
          </div>
        ))}
      <CurseDetails gear={g} />
      {g.effects.map((i) => (
        <p class="honey">
          <b>{effects[i].name}</b> {effects[i].description}
        </p>
      ))}
      {g.set >= 0 && <p class="leaf">{sets[g.set].name}</p>}
      {!compact &&
        g.sockets.map((id) => {
          const rune = p.runes.find((r) => r.id === id);
          return <small>◇ {rune ? runeTypes[rune.kind].name + ' · ' + rune.level : 'Open socket'}</small>;
        })}
    </div>
  );
}
export function Overlay() {
  const d = dialog.value;
  return (
    <>
      {working.value && <div class="saving" />}
      {busy.value && (
        <div class="scrim busy">
          <Crest />
          <h3>{busy.value}</h3>
        </div>
      )}
      {d && 'notesSince' in d ? (
        <PatchNotes since={d.notesSince} />
      ) : (
        d && (
          <Dialog
            title={d.title}
            dismiss={back}
            header={
              <div class="row between">
                <h2>{d.title}</h2>
                <IconButton title="Cancel" onClick={back}>
                  <X />
                </IconButton>
              </div>
            }
          >
            <p class="multiline">{d.message}</p>
            <div class="row end">
              <Button data-pad-dismiss="" onClick={back}>
                Cancel
              </Button>
              <Button
                accent="gold"
                onClick={() => {
                  dialog.value = undefined;
                  d.confirm();
                }}
              >
                {d.label}
              </Button>
            </div>
          </Dialog>
        )
      )}
      <div class="notices" role="status">
        {notices.value.map((n) => (
          <div class={n.bad ? 'warn' : ''} key={n.id}>
            {n.text}
          </div>
        ))}
      </div>
    </>
  );
}
