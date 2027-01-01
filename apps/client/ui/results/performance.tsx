import type { Report, Snapshot, Player } from '../../../../packages/sim/types';
import { total, compact } from './summary';
import { fmt, timer, Art, Bar } from '../common';
import { useState } from 'preact/hooks';
import { timelineBars } from './timeline';
import { combatTotals, standings, sortBy, type Order, type SortColumn } from './scoreboard';
import { TowerTable } from './towers';
import { PrestigeMark } from '../insignia';
import { me } from '../../store';
import { classes } from '../../../../packages/content';
import { ChevronDown, ChevronUp, Gem } from 'lucide-preact';

const metrics: [label: string, read: (r: Report) => number, unit?: string][] = [
  ['Total damage', total],
  ['Hero damage', (r) => r.damage],
  ['Defense damage', (r) => r.defenseDamage],
  ['Boss damage', (r) => r.bossDamage],
  ['Support', (r) => r.support],
  ['Control time', (r) => Math.round(r.control / 30), ' s'],
  ['Repairs', (r) => r.repairs],
  ['Critical hits', (r) => r.crits],
  ['Kills', (r) => r.kills],
  ['Revives', (r) => r.revives],
  ['Times downed', (r) => r.deaths],
];

type Stats = { stats: Report; seconds?: number };
export function TacticalValues({ stats, seconds }: Stats) {
  return (
    <div class="rdValues">
      <div>
        <small>Damage / s</small>
        <b>{seconds ? (total(stats) / seconds).toFixed(1) : '—'}</b>
      </div>
      {metrics.slice(1).map(([label, read, unit]) => (
        <div key={label}>
          <small>{label}</small>
          <b>
            {fmt(read(stats))}
            {unit}
          </b>
        </div>
      ))}
    </div>
  );
}

export function Timeline({ stats, seconds: duration }: Stats) {
  // A different player may keep fighting after extraction. Show their
  // recorded 10-second buckets without assuming the viewer’s finish time.
  const seconds = duration ?? stats.timeline.length * 10;
  const [scrub, setScrub] = useState(-1);
  const { step, bars, peak } = timelineBars(stats.timeline, seconds);
  const idx = Math.min(bars.length - 1, scrub);
  const interval =
    idx < 0 ? 'All combat' : timer(10 * step * idx) + ' – ' + timer(Math.min(seconds, 10 * step * (idx + 1)));
  const hero = idx < 0 ? stats.damage : bars[idx][0];
  const defense = idx < 0 ? stats.defenseDamage : bars[idx][1];
  const ticks = bars.length >= 5 ? [1, 2, 3, 4].map((n) => Math.round((n * bars.length) / 5)) : [];
  return (
    <div class="rdTimeline">
      <div class="row between wrap rdLegend">
        <h3>Damage over time</h3>
        <span>Hero · {fmt(hero)}</span>
        <span>Defenses · {fmt(defense)}</span>
      </div>
      <div class="rdPlot">
        <div class="rdScaleY">
          <span>{compact(peak)}</span>
          {peak >= 4 && <span>{compact(peak * 0.75)}</span>}
          {peak >= 2 && <span>{compact(peak / 2)}</span>}
          {peak >= 4 && <span>{compact(peak * 0.25)}</span>}
          <span>0</span>
        </div>
        <div
          class="rdChart events"
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setScrub(-1);
          }}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setScrub(Math.max(0, Math.floor(((e.clientX - rect.left) * bars.length) / rect.width)));
          }}
        >
          {bars.map(([h, t], i) => (
            <div key={i} class={i === idx ? 'focused' : ''}>
              <i style={{ height: (100 * h) / peak + '%' }} />
              <b style={{ height: (100 * t) / peak + '%' }} />
            </div>
          ))}
          {!total(stats) && <div class="rdChartEmpty">No damage dealt</div>}
          <input
            type="range"
            min="0"
            max={bars.length - 1}
            aria-label="Inspect damage timeline"
            value={Math.max(0, idx)}
            aria-valuetext={interval + ' · ' + fmt(hero) + ' hero, ' + fmt(defense) + ' defense damage'}
            onFocus={() => setScrub(Math.max(0, idx))}
            onBlur={() => setScrub(-1)}
            onInput={(e) => setScrub(+e.currentTarget.value)}
          />
        </div>
        <div class="row between rdScaleX" title={10 * step + ' s intervals'}>
          <span>0:00</span>
          {idx >= 0 ? (
            <span class="aqua">{interval}</span>
          ) : ticks.length ? (
            ticks.map((n) => (
              <span class="rdTick" key={n} style={{ left: (100 * n) / bars.length + '%' }}>
                {timer(n * step * 10)}
              </span>
            ))
          ) : (
            <span>{10 * step} s intervals</span>
          )}
          <span>{duration == null ? 'Last interval' : timer(seconds)}</span>
        </div>
      </div>
    </div>
  );
}

type PlayerSelection = {
  s: Snapshot;
  player: Player;
  change: (id: string) => void;
};

const columns: [SortColumn, string][] = [
  ['name', 'Defender'],
  ['kills', 'Kills'],
  ['damage', 'Hero dmg'],
  ['defenseDamage', 'Defense dmg'],
  ['bossDamage', 'Boss dmg'],
  ['revives', 'Revives'],
];

function Standings({ s, player, change }: PlayerSelection) {
  const [order, sort] = useState<Order>();
  return (
    <div class="scrollX rdRoster">
      <table class="rdTable" aria-label="Party scoreboard">
        <thead>
          <tr>
            {columns.map(([key, title]) => {
              const sorted = key === order?.column;
              return (
                <th
                  key={key}
                  scope="col"
                  aria-sort={sorted ? (order.ascending ? 'ascending' : 'descending') : undefined}
                >
                  <button title={'Sort by ' + title} onClick={() => sort(sortBy(order, key))}>
                    {title}
                    {sorted && (order.ascending ? <ChevronUp /> : <ChevronDown />)}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {standings(s, order).map(({ player: p, stats }) => {
            const hero = p.deck[p.active];
            const self = p.id === me().id;
            return (
              <tr key={p.id}>
                <th scope="row">
                  <button
                    class="rdChoose"
                    aria-pressed={p.id === player.id}
                    title={p.name + ' · ' + classes[hero.classId].name}
                    onClick={() => change(p.id)}
                  >
                    <Art sheet="heroes" n={hero.classId} />
                    <PrestigeMark rank={hero.prestige} />
                    <span class="truncate">{p.name}</span>
                    {self && <small class="aqua">You</small>}
                  </button>
                </th>
                <td>{fmt(stats.kills)}</td>
                <td>{fmt(stats.damage)}</td>
                <td>{fmt(stats.defenseDamage)}</td>
                <td>{fmt(stats.bossDamage)}</td>
                <td>{fmt(stats.revives)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Comparison({ s, player, change }: PlayerSelection) {
  const [metric, setMetric] = useState(0);
  const [, read, unit] = metrics[metric];
  const values = s.players.map((p) => read(s.reports[p.id]));
  const max = Math.max(1, ...values);
  return (
    <>
      <div class="row between">
        <select
          aria-label="Comparison metric"
          value={metric}
          onChange={(e) => setMetric(+e.currentTarget.value)}
        >
          {metrics.map(([title], i) => (
            <option key={i} value={i}>
              {title}
            </option>
          ))}
        </select>
        <small>
          Party total · {fmt(values.reduce((n, value) => n + value, 0))}
          {unit}
        </small>
      </div>
      {s.players.map((p, index) => (
        <button
          key={p.id}
          class="rdComparePlayer"
          aria-pressed={player.id === p.id}
          onClick={() => change(p.id)}
        >
          <span class="truncate">
            <PrestigeMark rank={p.deck[p.active].prestige} /> {p.name}
          </span>
          <Bar val={values[index]} max={max} color={player.id === p.id ? 'gold' : ''} />
          <span>
            {fmt(values[index])}
            {unit}
          </span>
        </button>
      ))}
    </>
  );
}

function Outcome({ s, sum }: { s: Snapshot; sum: ReturnType<typeof combatTotals> }) {
  return (
    <div class="row rdHealth wrap">
      <div class="grow">
        {s.objectives.map((o, i) => (
          <div class="row" key={i}>
            <Gem class="aqua" />
            <span>Heartstone{s.objectives.length > 1 ? ' ' + String.fromCharCode(65 + i) : ''}</span>
            <span>
              {fmt(o.hp)} / {fmt(o.maxHp)}
            </span>
            <div class="grow">
              <Bar val={o.hp} max={o.maxHp} />
            </div>
            <span>{fmt((100 * o.hp) / o.maxHp)}%</span>
          </div>
        ))}
      </div>
      <span>{fmt(sum.kills)} kills</span>
      <span>{fmt(sum.damage)} damage</span>
    </div>
  );
}

type OverviewProps = PlayerSelection & {
  seconds?: number;
  kind?: number;
  pick: (n?: number) => void;
};
export function OverviewStats({ s, seconds, player, change, kind, pick }: OverviewProps) {
  const stats = s.reports[player.id];
  const sum = combatTotals(standings(s));
  const [details, expand] = useState(false);
  return (
    <section class="rdStats">
      <Outcome s={s} sum={sum} />
      <div>
        <div class="rdStatTitle row between">
          <h2>Party</h2>
          <button aria-expanded={details} onClick={() => expand(!details)}>
            Detailed statistics
            {details ? <ChevronUp /> : <ChevronDown />}
          </button>
        </div>
        <Standings s={s} player={player} change={change} />
        {details && (
          <div class="stack rdDetailStats">
            <div class="row between wrap">
              <h3 class="truncate">
                {player.name} · {classes[player.deck[player.active].classId].name}
              </h3>
              <span>
                {fmt(total(stats))} damage ·{' '}
                {sum.damage ? ((100 * total(stats)) / sum.damage).toFixed(1) : '0'}% of party
              </span>
            </div>
            <TacticalValues stats={stats} seconds={seconds} />
            {s.players.length > 1 && <Comparison s={s} player={player} change={change} />}
            <small>
              Hero damage includes spells and companions. Boss damage counts toward total damage. Control time
              adds up across enemies.
            </small>
          </div>
        )}
      </div>
      <div>
        <div class="rdStatTitle row between">
          <h2 class="truncate">{player.name}’s defenses</h2>
          <span>{fmt(stats.defenseDamage)} damage</span>
        </div>
        <TowerTable r={stats} kind={kind} choose={(n) => pick(n === kind ? undefined : n)} />
        {details && (
          <small>
            Totals include sold and destroyed defenses. Select a type for surviving coverage on the final map.
          </small>
        )}
      </div>
      <Timeline key={player.id} stats={stats} seconds={seconds} />
    </section>
  );
}
