import { useState, useMemo } from 'preact/hooks';
import { Check, Square, Wrench } from 'lucide-preact';
import { specification } from '../../../../packages/content/frontier/rules';
import type { Castle } from '../../../../packages/content/frontier/estate';
import { repairPriority, repairQuote } from '../../../../packages/content/frontier/economy';
import { builderSchedule } from '../../play/builderSchedule';
import { me } from '../../store';
import { review } from '../../play/fieldActions';
import { frontier } from '../../net';
import { Button, fmt, timer } from '../common';
import { replacement } from '../../play/fieldPlans';
import { PageTurn } from './parts';

function repairRows(c: Castle) {
  const busy = new Set(c.jobs.map((j) => j.part));
  return [c, ...c.parts]
    .filter((p) => p.hp < p.maxHp)
    .sort(repairPriority)
    .map((p) => {
      const id = typeof p.id === 'number' ? p.id : 0;
      return {
        id,
        hp: p.hp,
        max: p.maxHp,
        discount: p.discount,
        busy: busy.has(id),
        name: 'kind' in p ? specification(p).name : 'Castle core',
        ...repairQuote(p),
      };
    });
}
type Rows = ReturnType<typeof repairRows>;
function summary(rows: Rows, gold = Infinity) {
  let cost = 0;
  const seconds: number[] = [];
  const ids: number[] = [];
  for (const q of rows) {
    if (q.busy || cost + q.cost > gold) continue;
    cost += q.cost;
    seconds.push(q.duration);
    ids.push(q.id);
  }
  return { cost, seconds, ids };
}
function Lost({ c }: { c: Castle }) {
  const [page, turn] = useState(0);
  const current = Math.min(page, Math.max(0, Math.ceil(c.lost.length / 20) - 1));
  return (
    <>
      <h3>Destroyed · {c.lost.length}</h3>
      {c.lost.slice(current * 20, current * 20 + 20).map((q, i) => {
        const price = replacement(q, me());
        const index = current * 20 + i;
        return (
          <div key={index} class="fieldLine row between wrap">
            <b>
              {specification(q).name} · Tier {q.tier}
            </b>
            <Button
              disabled={price == null || price > me().money.gold}
              onClick={() =>
                review(
                  'Rebuild ' + specification(q).name + '?',
                  'Spend ' + price + ' gold to replace the entire piece in its previous position.',
                  'Replace',
                  () => frontier({ type: 'replace', index }),
                )
              }
            >
              {price == null ? 'Source unavailable' : 'Replace · ' + price + ' gold'}
            </Button>
          </div>
        );
      })}
      <PageTurn page={current} count={c.lost.length} onPage={turn} />
    </>
  );
}
export function Repairs({ c, builders, now }: { c: Castle; builders: number; now: number }) {
  const plan = useMemo(() => builderSchedule(c.jobs, builders), [c.jobs, builders]);
  const [selected, select] = useState<number[]>([]);
  const [page, turn] = useState(0);
  const rows = useMemo(() => repairRows(c), [c]);
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 20) - 1));
  const all = summary(rows),
    affordable = summary(rows, me().money.gold),
    chosen = summary(rows.filter((q) => selected.includes(q.id)));
  function order(target: typeof chosen, bulk = false) {
    review(
      'Confirm repairs?',
      'Spend ' +
        fmt(target.cost) +
        ' gold on ' +
        target.ids.length +
        (target.ids.length === 1 ? ' repair.' : ' repairs.') +
        ' Estimated finish in ' +
        timer(plan.duration(now, target.seconds)) +
        '.',
      'Repair',
      () =>
        frontier(
          { type: 'repair', ids: bulk ? 'affordable' : target.ids, confirm: true, limit: target.cost },
          () => select([]),
        ),
    );
  }
  function toggle(id: number) {
    select(selected.includes(id) ? selected.filter((q) => q !== id) : [...selected, id]);
  }
  return (
    <>
      <div class="fieldBand">
        <div class="grow">
          <h3>
            {rows.length ? 'Repairs · ' + fmt(all.cost) + ' gold' : 'All standing structures are intact'}
          </h3>
          {!!rows.length && (
            <p>
              Builders start with the core, then defenses, fortifications and other structures. Select up to
              128 pieces to make your own order.
            </p>
          )}
        </div>
        {!!affordable.ids.length && (
          <Button accent="gold" onClick={() => order(affordable, true)}>
            Repair affordable · {fmt(affordable.cost)} gold
          </Button>
        )}
      </div>
      {!!chosen.ids.length && (
        <Button accent="teal" disabled={chosen.cost > me().money.gold} onClick={() => order(chosen)}>
          <Wrench />
          Repair selected · {fmt(chosen.cost)} gold · done in {timer(plan.duration(now, chosen.seconds))}
        </Button>
      )}
      {rows.slice(current * 20, current * 20 + 20).map((q) => (
        <div key={q.id} class="fieldLine">
          <button
            class="row wrap"
            aria-pressed={selected.includes(q.id)}
            disabled={q.busy || (!selected.includes(q.id) && selected.length >= 128)}
            onClick={() => toggle(q.id)}
          >
            {selected.includes(q.id) ? <Check /> : <Square />}
            <b>{q.name}</b>
            <span class="grow">
              {fmt(q.hp)} / {fmt(q.max)} HP · {fmt(q.missing)} missing
            </span>
            <small class="honey">
              {q.busy
                ? 'With builders'
                : (q.discount ? 'Discount · ' : '') + q.cost + ' gold · ' + q.duration + 's'}
            </small>
          </button>
        </div>
      ))}
      <PageTurn page={current} count={rows.length} onPage={turn} />
      {!!c.lost.length && <Lost c={c} />}
    </>
  );
}
