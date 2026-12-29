import type { Report, Snapshot, Player } from '../../../../packages/sim/types';
import { total, compact } from './summary';
import { fmt, timer, Panel, Art, Bar } from '../common';
import { useState } from 'preact/hooks';
import { timelineBars } from './timeline';
import { me } from '../../store';
import { classes } from '../../../../packages/content';

const metrics: [string, (r: Report) => number][] = [
  ['Total damage', total],
  ['Hero damage', (r) => r.damage],
  ['Defense damage', (r) => r.defenseDamage],
  ['Boss damage', (r) => r.bossDamage],
  ['Support', (r) => r.support],
  ['Control time', (r) => Math.round(r.control / 30)],
  ['Repairs', (r) => r.repairs],
  ['Critical hits', (r) => r.crits],
  ['Defeats', (r) => r.kills],
  ['Revives', (r) => r.revives],
  ['Times downed', (r) => r.deaths],
];
export function TacticalValues({ stats, seconds }: { stats: Report; seconds: number }) {
  const values: [string, number][] = [
    ['Damage / s', Math.round(total(stats) / Math.max(1, seconds))],
    ...metrics.slice(1).map(([label, read]): [string, number] => [label, read(stats)]),
  ];
  return (
    <div class="rdValues">
      {values.map(([label, n]) => (
        <div key={label}>
          <small>{label}</small>
          <b>
            {fmt(n)}
            {label === 'Control time' ? ' s' : ''}
          </b>
        </div>
      ))}
    </div>
  );
}
export function Timeline({ stats, seconds }: { stats: Report; seconds: number }) {
  const [scrub, setScrub] = useState(-1);
  const { step, bars, peak } = timelineBars(stats.timeline, seconds);
  const idx = Math.min(bars.length - 1, scrub);
  const interval =
    idx < 0 ? 'All combat' : timer(10 * step * idx) + ' – ' + timer(Math.min(seconds, 10 * step * (idx + 1)));
  const hero = idx < 0 ? stats.damage : bars[idx][0];
  const defense = idx < 0 ? stats.defenseDamage : bars[idx][1];
  return (
    <div class="rdTimeline stack tight">
      <div class="row between wrap">
        <h3>Damage timeline</h3>
        <small>{interval}</small>
      </div>
      <div class="row rdLegend">
        <span class="aqua">◆ Hero · {fmt(hero)}</span>
        <span class="honey">▰ Defenses · {fmt(defense)}</span>
      </div>
      <div
        class="rdChart events"
        onPointerLeave={() => setScrub(-1)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setScrub(Math.max(0, Math.floor(((event.clientX - rect.left) * bars.length) / rect.width)));
        }}
      >
        {bars.map(([h, t], i) => (
          <div key={i} class={i === idx ? 'focused' : ''}>
            <i style={{ height: (100 * h) / peak + '%' }} />
            <b style={{ height: (100 * t) / peak + '%' }} />
          </div>
        ))}
        {peak <= 1 && <div class="rdChartEmpty">No damage dealt</div>}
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
      <div class="row between">
        <small>0:00</small>
        <small>{10 * step} s intervals</small>
        <small>{timer(seconds)}</small>
      </div>
    </div>
  );
}
function PlayerList({
  s,
  selected,
  change,
}: {
  s: Snapshot;
  selected: string;
  change: (id: string) => void;
}) {
  const [metric, setMetric] = useState(0);
  const [label, read] = metrics[metric];
  const max = Math.max(1, ...s.players.map((p) => read(s.reports[p.id])));
  return (
    <Panel class="rdRoster" kicker="Party comparison">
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
      <div class="scroll stack tight grow">
        {s.players.map((p) => {
          const hero = p.deck[p.active],
            value = read(s.reports[p.id]);
          return (
            <button
              key={p.id}
              class="listrow rdHero"
              data-open-pane="1"
              aria-pressed={p.id === selected}
              onClick={() => change(p.id)}
            >
              <Art sheet="heroes" n={hero.classId} />
              <div class="stack tight grow">
                <div class="row between">
                  <b class="truncate">
                    {p.name}
                    {p.id === me().id ? ' · You' : ''}
                  </b>
                  <b>
                    {compact(value)}
                    {label === 'Control time' ? ' s' : ''}
                  </b>
                </div>
                <Bar val={value} max={max} color={p.id === selected ? 'gold' : ''} />
              </div>
            </button>
          );
        })}
      </div>
      <hr />
      <div class="row between">
        <h3>Party total</h3>
        <h3 class="honey">
          {fmt(s.players.reduce((n, p) => n + read(s.reports[p.id]), 0))}
          {label === 'Control time' ? ' s' : ''}
        </h3>
      </div>
    </Panel>
  );
}
export function Performance({
  s,
  seconds,
  player,
  change,
}: {
  s: Snapshot;
  seconds: number;
  player: Player;
  change: (id: string) => void;
}) {
  const stats = s.reports[player.id],
    hero = player.deck[player.active];
  return (
    <>
      <PlayerList s={s} selected={player.id} change={change} />
      <Panel class="grow rdDetails">
        <div class="scroll stack grow" key={player.id}>
          <div class="row">
            <Art sheet="heroes" n={hero.classId} />
            <div class="grow">
              <small>
                {classes[hero.classId].name} · {hero.name}
              </small>
              <h2>{player.name}</h2>
            </div>
            <div class="rdSum">
              <small>Total damage</small>
              <h2 class="honey">{fmt(total(stats))}</h2>
            </div>
          </div>
          <TacticalValues stats={stats} seconds={seconds} />
          <Timeline stats={stats} seconds={seconds} />
          <small>
            Hero damage includes spells and companions. Boss damage counts toward total damage. Control time
            adds up across enemies.
          </small>
        </div>
      </Panel>
    </>
  );
}
