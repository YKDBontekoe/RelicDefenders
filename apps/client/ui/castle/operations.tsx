import { useState, useMemo } from 'preact/hooks';
import { ArrowUp, ArrowDown, ChevronsUp, Hammer, UserPlus, X, Clock } from 'lucide-preact';
import { regions } from '../../../../packages/progression';
import { specification, cores, production, parts } from '../../../../packages/content/frontier/rules';
import { biomeAt, biomes } from '../../../../packages/content/frontier/land';
import type { Castle, Estate, Project } from '../../../../packages/content/frontier/estate';
import { hireCost, yields, yieldPerDay } from '../../../../packages/content/frontier/economy';
import { builderSchedule } from '../../play/builderSchedule';
import { me } from '../../store';
import { review } from '../../play/fieldActions';
import { frontier } from '../../net';
import { Button, IconButton, Bar, timer, fmt } from '../common';
import { showField } from '../../play/frontier';
import { PageTurn } from './parts';
import { Rates } from './build';

function ManageJob({ job: j }: { job: Project }) {
  const send = (move: 'first' | 'up' | 'down' | 'cancel') => frontier({ type: 'queue', id: j.id, move });
  return (
    <div class="row">
      <IconButton title="Prioritize order" onClick={() => send('first')}>
        <ChevronsUp />
      </IconButton>
      <IconButton title="Move up" onClick={() => send('up')}>
        <ArrowUp />
      </IconButton>
      <IconButton title="Move down" onClick={() => send('down')}>
        <ArrowDown />
      </IconButton>
      <IconButton
        title="Cancel order"
        onClick={() =>
          review(
            'Cancel this order?',
            'Return ' + fmt(j.paid) + ' gold to your wallet.',
            'Cancel order',
            () => send('cancel'),
          )
        }
      >
        <X />
      </IconButton>
    </div>
  );
}
export function Builders({ e, now }: { e: Estate; now: number }) {
  const [page, turn] = useState(0);
  const c = e.castle!;
  const { builders } = e;
  const cost = hireCost(builders);
  const plan = useMemo(() => builderSchedule(c.jobs, builders), [c.jobs, builders]);
  const current = Math.min(page, Math.max(0, Math.ceil(c.jobs.length / 20) - 1));
  const pieces = useMemo(() => new Map(c.parts.map((p) => [p.id, p])), [c.parts]);
  return (
    <>
      <div class="fieldBand">
        <div class="grow">
          <h3>
            {Math.min(builders, c.jobs.length)} of {builders} builders working
          </h3>
          <p>{Math.max(0, c.jobs.length - builders)} waiting · Work continues while you’re away.</p>
        </div>
        <Button
          disabled={me().money.gold < cost}
          accent="gold"
          onClick={() =>
            review(
              'Hire a builder?',
              'Spend ' + fmt(cost) + ' gold to work on one more project at a time.',
              'Hire',
              () => frontier({ type: 'hire' }),
            )
          }
        >
          <UserPlus />
          Hire · {fmt(cost)} gold
        </Button>
      </div>
      {!c.jobs.length ? (
        <Button onClick={() => showField('Construction')}>
          <Hammer />
          Start construction
        </Button>
      ) : (
        c.jobs.slice(current * 20, current * 20 + 20).map((j) => (
          <div key={j.id} class="fieldLine">
            <div class="row wrap">
              <b>{j.part ? specification(pieces.get(j.part)!).name : 'Castle core'}</b>
              <span class="grow">{j.task === 'build' ? '' : j.task === 'repair' ? 'Repair' : 'Upgrade'}</span>
              {j.worker ? (
                <>
                  <span class="aqua">Builder {j.worker}</span>
                  <Clock />
                  {timer((j.finish - now) / 1000)}
                </>
              ) : (
                <>
                  <small>Waiting · Done in {timer((plan.finishes.get(j.id)! - now) / 1000)}</small>
                  <ManageJob job={j} />
                </>
              )}
            </div>
            {!!j.worker && <Bar val={now - j.start} max={j.finish - j.start} />}
          </div>
        ))
      )}
      <PageTurn page={current} count={c.jobs.length} onPage={turn} />
    </>
  );
}
export function CoreLevels({ e }: { e: Estate }) {
  const c = e.castle!;
  const next = cores[c.level],
    upgrading = c.jobs.some((j) => j.part === 0);
  return (
    <>
      <p>
        Your builders remember level {e.knowledge} designs even after a defeat. Each new core starts at level
        1.
      </p>
      {cores.map(({ hp, radius, height, seconds, cost }, i) => (
        <div class="fieldLine" key={i}>
          <div class="row between wrap">
            <b class={i + 1 === c.level ? 'aqua' : ''}>
              Level {i + 1}
              {i + 1 === c.level ? ' · Current' : ''}
            </b>
            <span>
              {radius} m radius · {height} m high · {fmt(hp)} HP
            </span>
            <span class="honey">
              {fmt(cost)} gold · {seconds / 60} min
            </span>
          </div>
          <small>
            {Object.values(parts)
              .filter((q) => q.level === i + 1 && q.group !== 'Prize')
              .map((q) => q.name)
              .join(' · ') || 'Expanded territory and stronger core'}
          </small>
        </div>
      ))}
      {next && (
        <Button
          disabled={upgrading || me().money.gold < next.cost}
          accent="gold"
          onClick={() =>
            review(
              'Upgrade your core?',
              'Spend ' +
                fmt(next.cost) +
                ' gold on level ' +
                (c.level + 1) +
                '. Construction takes ' +
                next.seconds / 60 +
                ' minutes.',
              'Upgrade core',
              () => frontier({ type: 'upgrade', id: 0 }),
            )
          }
        >
          {upgrading ? 'Core under construction' : 'Upgrade core · ' + fmt(next.cost) + ' gold'}
        </Button>
      )}
    </>
  );
}
function products(c: Castle, seed: number) {
  const rows = new Map<string, number>();
  const units = { farm: 'Gold', lumber: 'Essence', workshop: 'Rift Crystals', mine: '' };
  for (const p of c.parts)
    if (Object.hasOwn(production, p.kind)) {
      const resource =
        p.kind === 'mine'
          ? regions[biomes[biomeAt(seed, c.x + p.x, c.z + p.z)].region]
          : units[p.kind as keyof typeof units];
      const name = specification(p).name + ' · ' + resource;
      rows.set(name, (rows.get(name) ?? 0) + yieldPerDay(seed, c, p));
    }
  return [...rows];
}
export function Production({ c, seed, now }: { c: Castle; seed: number; now: number }) {
  const rates = useMemo(() => products(c, seed), [c, seed]);
  const amounts = yields(seed, c, now);
  const goods = [
    ['Gold', amounts.gold],
    ['Essence', amounts.essence],
    ['Rift Crystals', amounts.crystals],
    ...amounts.materials.map((n, i) => [regions[i], n] as const),
  ] as const;
  return (
    <>
      <div class="fieldBand">
        <div class="grow">
          <h3>Uncollected stock</h3>
          <Rates seed={seed} x={c.x} z={c.z} />
        </div>
        <Button
          disabled={goods.every(([, value]) => value < 1)}
          accent="gold"
          onClick={() => frontier({ type: 'collect' })}
        >
          Collect all
        </Button>
      </div>
      <div class="fieldStats">
        {goods
          .filter(([, n], index) => index < 3 || n > 0)
          .map(([name, n]) => (
            <div key={name}>
              <small>{name}</small>
              <b>{fmt(Math.floor(n))}</b>
            </div>
          ))}
      </div>
      <p>
        Collect at the core or a storehouse. Partial units carry over. There’s no limit while you’re away.
      </p>
      <h3>Daily production</h3>
      {rates.map(([name, rate]) => (
        <div class="fieldLine row between" key={name}>
          <b>{name}</b>
          <span class="aqua">+{Number(rate.toFixed(3))} per day</span>
        </div>
      ))}
      {!rates.length && (
        <p>
          Build a farm for gold, a lumber mill for Essence, a mine for local material or a workshop for Rift
          Crystals. All four work in every biome.
        </p>
      )}
      <Button onClick={() => showField('Construction')}>Open construction</Button>
    </>
  );
}
