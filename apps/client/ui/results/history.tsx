import type { RecordEntry } from '../../../../packages/progression';
import { me, destination, go, display, selectedHero } from '../../store';
import { useState } from 'preact/hooks';
import { Panel, timer, Tabs, Head, fmt, Button, useScene, Shell, RegionArt, Crest } from '../common';
import { modes, difficultyName, battlefield, modifiers } from '../../../../packages/content';
import { tone, resultText, when, total, goal } from './summary';
import { Trophy, ArrowRight } from 'lucide-preact';
import { ModeId } from '../../../../packages/content/ids';
import { TacticalValues, Timeline } from './performance';
import { TowerTable } from './towers';
import { SavedReport } from '../savedReport';

function RecordDetails({ entry }: { entry: RecordEntry }) {
  const p = me();
  const best = p.bests[[entry.map, entry.mode, entry.difficulty].join('-')];
  const [tab, setTab] = useState(0);
  return (
    <Panel class="rdRecordDetails grow">
      <div class="row between">
        <div>
          <small>
            {modes[entry.mode].name} · {difficultyName(entry.difficulty)}
          </small>
          <h2>{battlefield(entry.map, entry.mode).name}</h2>
        </div>
        <div class="rdSum">
          <h3 class={tone(entry.result)}>{resultText[entry.result] ?? entry.result}</h3>
          <small>
            Wave {entry.wave} · {timer(entry.seconds)}
          </small>
        </div>
      </div>
      <div class="row between wrap">
        <small>
          {when(entry.date)}
          {entry.scaling &&
            ' · ' + { open: 'Unrestricted', sync: 'Synchronized', mentor: 'Mentor' }[entry.scaling]}
        </small>
        {best !== undefined && (
          <small class="honey">
            <Trophy /> Personal best ·{' '}
            {([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(entry.mode)
              ? 'Wave ' + best
              : timer(best)}
          </small>
        )}
      </div>
      {!!entry.modifiers?.length && (
        <small>{entry.modifiers.map((i) => modifiers[i].name).join(' · ')}</small>
      )}
      <Tabs tabs={['Performance', 'Defenses']} value={tab} onChange={setTab} />
      <div class="scroll stack grow" key={tab}>
        {tab === 0 ? (
          <>
            <Head extra={<span class="honey">{fmt(total(entry.stats))}</span>}>Total damage</Head>
            <TacticalValues stats={entry.stats} seconds={entry.seconds} />
            <Timeline stats={entry.stats} seconds={entry.seconds} />
          </>
        ) : (
          <TowerTable r={entry.stats} />
        )}
      </div>
      <Button
        accent="gold"
        onClick={() => {
          destination.value = {
            map: entry.map,
            mode: entry.mode,
            difficulty: entry.difficulty,
            modifiers: entry.modifiers ?? [],
            scaling: entry.scaling ?? 'open',
          };
          go('world');
        }}
      >
        {entry.mode === ModeId.DailyChallenge ? 'View today’s challenge' : 'View mission'}
        <ArrowRight />
      </Button>
    </Panel>
  );
}
export function History() {
  const p = me();
  const [selected, pick] = useState(p.records[0]?.runId ?? '');
  const [mode, setMode] = useState(-1);
  const [outcome, setOutcome] = useState('');
  const entries = p.records.filter(
    (r) => (mode < 0 || r.mode === mode) && (!outcome || r.result === outcome),
  );
  const chosen = entries.find((r) => r.runId === selected) ?? entries[0];
  useScene({ mode: 'hero', hero: display(p, selectedHero(p)) });
  return (
    <Shell
      title="Run history"
      class="dark rdHistory"
      panes={['Missions', 'Report']}
      initialPane={p.records.length ? 0 : 1}
    >
      <Panel class="rdArchive" kicker={p.records.length + ' / 30 saved runs'} title="Recent missions">
        <div class="grid">
          <select value={mode} aria-label="Activity" onChange={(e) => setMode(+e.currentTarget.value)}>
            <option value="-1">All activities</option>
            {modes.map(
              (m, i) =>
                i !== 7 && (
                  <option key={i} value={i}>
                    {m.name}
                  </option>
                ),
            )}
          </select>
          <select value={outcome} aria-label="Outcome" onChange={(e) => setOutcome(e.currentTarget.value)}>
            <option value="">All outcomes</option>
            {Object.entries(resultText).map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div class="scroll stack tight grow">
          {entries.map((r) => (
            <button
              key={r.runId}
              class="listrow rdRecord"
              data-open-pane="1"
              aria-pressed={chosen?.runId === r.runId}
              onClick={() => pick(r.runId)}
            >
              <RegionArt map={r.map} mode={r.mode} />
              <div class="stack tight grow">
                <h3>{battlefield(r.map, r.mode).name}</h3>
                <small>
                  {modes[r.mode].name} · {difficultyName(r.difficulty)}
                </small>
                <div class="row between">
                  <small class={tone(r.result)}>{resultText[r.result] ?? r.result}</small>
                  <small>{goal(r)}</small>
                </div>
              </div>
            </button>
          ))}
        </div>
      </Panel>
      {chosen ? (
        <SavedReport
          key={[p.id, p.realm, chosen.runId].join('/')}
          profile={p}
          entry={chosen}
          details={RecordDetails}
        />
      ) : (
        <Panel class="rdEmpty grow">
          <Crest />
          <h2>{p.records.length ? 'No matching runs' : 'Your first expedition awaits'}</h2>
          <p>
            {p.records.length
              ? 'Change a filter to find a different mission.'
              : 'Completed runs appear here with your damage, support and defense statistics.'}
          </p>
          {p.records.length ? (
            <Button
              onClick={() => {
                setMode(-1);
                setOutcome('');
              }}
            >
              Clear filters
            </Button>
          ) : (
            <Button accent="gold" onClick={() => go('world')}>
              World map <ArrowRight />
            </Button>
          )}
        </Panel>
      )}
    </Shell>
  );
}
