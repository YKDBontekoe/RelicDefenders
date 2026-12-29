import { type Gear, breakdown, priceHint, currencyNames, tiers } from '../../../../packages/progression';
import { me, social } from '../../store';
import { Bar, Button, fmt, ItemArt } from '../common';
import { useState } from 'preact/hooks';

export function PriceInfo({ item, price }: { item: Gear; price?: number }) {
  const [open, toggle] = useState(false);
  const a = breakdown(item);
  const factor = (n: number) => '× ' + Number(n.toFixed(3));
  return (
    <div class="priceInfo">
      <button type="button" class="row between" onClick={() => toggle(!open)} aria-expanded={open}>
        <span>Price breakdown</span>
        <strong aria-hidden="true">{open ? '−' : '+'}</strong>
      </button>
      {open && (
        <div class="marketFacts">
          <span>{tiers[item.tier].name} base</span>
          <b>{fmt(a.base)}</b>
          <span>Roll quality · {a.score}%</span>
          <b>{factor(a.quality)}</b>
          <span>{item.sockets.length} sockets</span>
          <b>{factor(a.sockets)}</b>
          {a.growth > 1 && (
            <>
              <span>Level {item.level}</span>
              <b>{factor(a.growth)}</b>
            </>
          )}
          {!!a.forge && (
            <>
              <span>Forge levels</span>
              <b>+ {fmt(a.forge)}</b>
            </>
          )}
          <span>Appraisal</span>
          <b>{fmt(a.total)} Gold</b>
          {price !== undefined && price < a.total && (
            <>
              <span>Room savings</span>
              <b class="leaf">− {fmt(a.total - price)}</b>
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function Suggested({ item, apply }: { item: Gear; apply?: (n: number) => void }) {
  const hint = priceHint(item, social.value?.hints);
  return (
    <div class="stack tight">
      <div class="row between">
        <small>{hint.pairs ? 'Median · ' + hint.pairs + ' trading pairs' : 'Mira’s appraisal'}</small>
        <b class="honey">{fmt(hint.gold)} Gold</b>
      </div>
      {apply && <Button onClick={() => apply(hint.gold)}>Use suggested price</Button>}
    </div>
  );
}
export function Goal({ compact = false }: { compact?: boolean }) {
  const p = me();
  if (!p.display) return null;
  const { item, price } = p.display;
  return (
    <div class="caseGoal stack tight">
      {compact && (
        <div class="row">
          <ItemArt gear={item} size={38} />
          <div class="grow">
            <small>Display case</small>
            <b style={{ color: tiers[item.tier].color }}>{item.name}</b>
          </div>
        </div>
      )}
      {(['gold', 'shards'] as const).map((key) =>
        price[key] ? (
          <div class="stack tight" key={key}>
            <div class="row between">
              <small>{currencyNames[key]}</small>
              <b>
                {fmt(p.money[key] ?? 0)} / {fmt(price[key])}
              </b>
            </div>
            <Bar val={Math.min(p.money[key] ?? 0, price[key])} max={price[key]} />
          </div>
        ) : null,
      )}
    </div>
  );
}
