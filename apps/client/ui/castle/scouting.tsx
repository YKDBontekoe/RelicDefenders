import { useState } from 'preact/hooks';
import { ArrowDown, Castle, Check, Square, Swords } from 'lucide-preact';
import { difficulties, difficultyName, enemyById, maps } from '../../../../packages/content';
import { rank, enemyPressure } from '../../../../packages/content/assault';
import {
  challenges,
  compass,
  formationSeed,
  scout,
  siegeMultiplier,
  siegeRules,
  waveGold,
  type Risk,
  type Scouting,
} from '../../../../packages/content/frontier/siege';
import type { Estate } from '../../../../packages/content/frontier/estate';
import { castleRules } from '../../../../packages/content/frontier/rules';
import { invested, repairBalance } from '../../../../packages/content/frontier/economy';
import { conditions, rankChoice, prepareSiege } from '../../play/fieldActions';
import { fieldPending } from '../../net';
import { showField } from '../../play/frontier';
import { Button, fmt } from '../common';
import type { FieldProps } from '../frontier';

const groups = ['Enemies', 'Weather', 'Heroes'] as const;
const modifiers = Object.keys(challenges) as Risk[];

function Compass({ bearings }: { bearings: number[] }) {
  return (
    <div class="siegeDial" aria-hidden="true">
      <Castle />
      {compass.map((dir, i) => (
        <div
          key={dir}
          class={bearings.includes(i) ? 'invasion' : ''}
          style={{ transform: 'rotate(' + i * 45 + 'deg)' }}
        >
          {bearings.includes(i) ? <ArrowDown /> : <i />}
          <span style={{ transform: 'rotate(' + -i * 45 + 'deg)' }}>{dir}</span>
        </div>
      ))}
    </div>
  );
}
export function ScoutingReport({
  plan,
  wave,
  difficulty,
  risks,
}: {
  plan: Scouting;
  wave: number;
  difficulty: number;
  risks: Risk[];
}) {
  const health =
    (rank(difficulty).health / rank(0).health) *
    enemyPressure(difficulty, true) *
    (risks.includes('reinforced') ? siegeRules.health : 1);
  const pressure = plan.count * (1 + plan.elite) * health * (1 + wave / 10);
  const threat = pressure < 30 ? 'Guarded' : pressure < 75 ? 'High' : pressure < 190 ? 'Severe' : 'Extreme';
  return (
    <div class="fieldBand siegeReport">
      <Compass bearings={plan.bearings} />
      <div class="grow stack tight">
        <div class="row wrap">
          <span class="kicker">Scout report · Wave {wave}</span>
          <b class="fieldError">{threat} threat</b>
        </div>
        <h3>
          {fmt(plan.count)} attackers · {plan.bearings.map((i) => compass[i]).join(' / ')}
        </h3>
        {plan.boss >= 0 && (
          <b class="fieldError">
            {plan.major ? 'Major boss' : 'Boss'} · {maps[plan.boss].boss}
          </b>
        )}
        <p>
          {plan.types
            .slice(-5)
            .map((k) => enemyById[k].name)
            .join(' · ')}
        </p>
        <small>
          About {Math.round(plan.elite * 100)}% elite · Expect flanking attacks from other directions.
        </small>
      </div>
    </div>
  );
}
function Modifiers({ risks, onToggle }: { risks: Risk[]; onToggle: (r: Risk) => void }) {
  const [group, select] = useState<(typeof groups)[number]>('Enemies');
  return (
    <>
      <div class="row wrap between">
        <h3>Challenges · {risks.length}</h3>
        <div class="fieldFilters">
          {groups.map((k) => (
            <button key={k} aria-pressed={group === k} onClick={() => select(k)}>
              {k}
            </button>
          ))}
        </div>
      </div>
      <div class="fieldCatalog">
        {modifiers
          .filter((k) => challenges[k].group === group)
          .map((k) => {
            const item = challenges[k],
              selected = risks.includes(k);
            return (
              <button
                class="fieldEntry siegeRisk"
                key={k}
                onClick={() => onToggle(k)}
                aria-pressed={selected}
              >
                {selected ? <Check /> : <Square />}
                <span class="grow">
                  <b>{item.name}</b>
                  <small>{item.description}</small>
                </span>
                <span class="fieldPrice">+{item.percent}%</span>
              </button>
            );
          })}
      </div>
      {group === 'Weather' && <small>Only one weather condition can be active.</small>}
    </>
  );
}
export function SiegeSetup({ s, p, e }: { e: Estate } & FieldProps) {
  const c = e.castle!;
  const difficulty = rankChoice.value,
    choose = (v: number) => {
      rankChoice.value = v;
    };
  const risks = conditions.value,
    update = (v: Risk[]) => {
      conditions.value = v;
    };
  function toggle(k: Risk) {
    if (risks.includes(k)) return update(risks.filter((q) => q !== k));
    const other = risks.filter((q) => challenges[q].group !== 'Weather' || challenges[k].group !== 'Weather');
    update([...other, k]);
  }
  const multiplier = siegeMultiplier(difficulty, risks);
  const plan = scout(formationSeed(s.config.seed, c, e.history.started), 1, difficulty, risks, 1);
  const gold = invested(c);
  const repairs = repairBalance(c);
  const near = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) <= castleRules.service;
  function start() {
    showField();
    prepareSiege();
  }
  return (
    <>
      <div class="row wrap between">
        <h3>Defend your castle</h3>
        <div class="row wrap">
          <select
            aria-label="Siege difficulty"
            value={Math.min(6, difficulty)}
            onChange={(event) => choose(Number(event.currentTarget.value))}
          >
            {difficulties.map((d, i) => (
              <option key={i} value={i}>
                {d.name}
              </option>
            ))}
          </select>
          {difficulty >= 6 && (
            <input
              type="number"
              aria-label="Rift level"
              min="1"
              max="10000"
              value={difficulty - 5}
              onInput={(event) =>
                choose(Math.min(10000, Math.max(1, Math.floor(+event.currentTarget.value))) + 5)
              }
            />
          )}
        </div>
      </div>
      <ScoutingReport plan={plan} wave={1} difficulty={difficulty} risks={risks} />
      <div class="fieldStats">
        {[
          ['At risk', fmt(gold) + ' gold'],
          ['Core health', fmt(c.hp) + ' / ' + fmt(c.maxHp)],
          ['Repairs', fmt(repairs) + ' gold'],
          ['Unfinished', c.jobs.length],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <div class="row wrap between siegeCommit">
        <div class="stack tight">
          <b class="honey">
            {difficultyName(difficulty)} · {multiplier}× rewards · Wave 1 pays {fmt(waveGold(1, multiplier))}{' '}
            gold
          </b>
          <small>{risks.map((k) => challenges[k].name).join(' · ') || 'No challenges selected'}</small>
        </div>
        <Button accent="red" disabled={!near || p.riding != null || !!fieldPending.value} onClick={start}>
          <Swords />
          Prepare siege
        </Button>
      </div>
      <p>
        {!near || p.riding != null ? 'Approach the core on foot to begin. ' : ''}
        <b class="fieldError">Losing the core destroys your castle and all unclaimed rewards.</b> You defend
        first. Nearby players can join after the siege starts. Difficulty and challenges stay locked until the
        end.
      </p>
      <Modifiers risks={risks} onToggle={toggle} />
      <div class="row wrap">
        <Button onClick={() => showField('Repairs')}>Review repairs</Button>
        <Button onClick={() => showField('Defenses')}>Place defenses</Button>
      </div>
    </>
  );
}
