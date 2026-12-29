import {
  snap,
  me,
  started,
  localPlayer,
  selectedHero,
  party,
  display,
  go,
  destination,
  connected,
} from '../store';
import { History } from './results/history';
import type { RecordEntry } from '../../../packages/progression';
import { ModeId } from '../../../packages/content/ids';
import { maps, difficultyName } from '../../../packages/content';
import type { Snapshot } from '../../../packages/sim/types';
import { useState, useCallback, useEffect } from 'preact/hooks';
import { settings } from '../settings';
import { Celebration, Title } from './results/celebration';
import { useScene, Header, Tabs, Button, Stage, fmt } from './common';
import {
  Clock,
  Crosshair,
  Swords,
  Castle,
  Map,
  Tent,
  Users,
  ArrowRight,
  ArrowUp,
  RotateCcw,
} from 'lucide-preact';
import { Debrief } from './results/debrief';
import { compact, total } from './results/summary';
import { Spoils } from './results/spoils';
import { Performance } from './results/performance';
import { FieldReport } from './results/towers';
import { headquarters, leave, propose } from '../net';
import './results.css';

export { History };
let lastPresentation = '';
export function Results() {
  const s = snap.value;
  return s?.players.length ? <RunResults key={s.config.runId} s={s} /> : <History />;
}
function nextChapter(entry: RecordEntry | undefined) {
  return entry?.mode === ModeId.Campaign && entry.result === 'victory' && maps[entry.map + 1]
    ? entry.map + 1
    : undefined;
}
function ResultActions({ s, entry }: { s: Snapshot; entry?: RecordEntry }) {
  const group = party.value;
  const cfg = group?.choice ?? s.config;
  const next = nextChapter(entry);
  const together = group && group.size > 1;
  return (
    <footer class={'rdActions row' + (together ? ' rdTogether' : '')}>
      {together && (
        <Button
          accent="teal"
          title={'Vote to return to ' + group.host + '’s headquarters together'}
          disabled={!connected.value || !!group.proposal}
          onClick={() => void headquarters()}
        >
          <Castle />
          Return to Headquarters
        </Button>
      )}
      <Button onClick={() => void leave()}>
        <Tent />
        Return to camp
      </Button>
      <Button onClick={() => go('world')}>
        <Map />
        World map
      </Button>
      <div class="grow" />
      {together && (
        <Button accent="bare" onClick={() => go('party')}>
          <Users />
          Party · {group.size}
        </Button>
      )}
      {next != null ? (
        <Button
          disabled={!group || !!group.proposal}
          accent="gold"
          title={maps[next].name}
          onClick={() => {
            destination.value = {
              map: next,
              mode: ModeId.Campaign,
              modifiers: [...cfg.modifiers],
              difficulty: cfg.difficulty,
              scaling: cfg.scaling,
            };
            go('world');
          }}
        >
          <ArrowRight />
          Next chapter
        </Button>
      ) : (
        <Button
          disabled={!group || !!group.proposal || cfg.difficulty >= 10005}
          title={'Raise difficulty to ' + difficultyName(cfg.difficulty + 1)}
          onClick={() => propose({ ...cfg, difficulty: cfg.difficulty + 1 })}
        >
          <ArrowUp />
          Try {difficultyName(Math.min(10005, cfg.difficulty + 1))}
        </Button>
      )}
      <Button
        disabled={!group || !!group.proposal}
        accent={next != null ? 'bare' : 'gold'}
        onClick={() => propose(cfg)}
      >
        <RotateCcw />
        {together ? 'Vote to replay' : 'Play again'}
      </Button>
    </footer>
  );
}
function RunResults({ s }: { s: Snapshot }) {
  const p = me(),
    entry = p.records.find((r) => r.runId === s.config.runId);
  const baseline = started.value?.id === p.id ? started.value : p;
  const outcome = entry?.result ?? s.phase;
  const [celebrate, setCelebrate] = useState(
    outcome === 'victory' && !settings.value.reducedMotion && lastPresentation !== s.config.runId,
  );
  const skip = useCallback(() => setCelebrate(false), [setCelebrate]);
  const [tab, setTab] = useState(0);
  const self = localPlayer(s) ?? s.players[0];
  const [selected, change] = useState(self.id);
  const person = s.players.find((player) => player.id === selected) ?? self;
  const mainHero = p.heroes.find((h) => h.id === self.deck[self.active].id) ?? selectedHero(p);
  const seconds = entry?.seconds ?? Math.max(1, Math.ceil(s.tick / 30));
  useScene({
    mode: 'hero',
    hero: display(p, mainHero),
    celebrate: celebrate && !settings.value.reducedMotion,
  });
  useEffect(() => {
    lastPresentation = s.config.runId;
  }, [s.config.runId]);
  if (celebrate && !settings.value.reducedMotion) return <Celebration skip={skip} />;
  return (
    <main class={'shell rdReport ' + (tab ? 'dark' : '')}>
      <Header title="Mission report" exit={null}>
        <Tabs tabs={['Rewards', 'Performance', 'Battlefield']} value={tab} onChange={setTab} />
        <Button class="rdHistoryLink" accent="bare" title="Run history" onClick={() => go('history')}>
          <Clock />
          <span>Run history</span>
        </Button>
      </Header>
      <Stage
        class={'rdStage ' + (!tab ? 'rdSummary' : '')}
        panes={
          [
            ['Report', 'Loot'],
            ['Party', 'Statistics'],
            ['Map', 'Defenses'],
          ][tab]
        }
        gallery={!tab}
        key={tab}
      >
        {tab === 0 ? (
          <>
            <Debrief s={s} p={p} prior={baseline} entry={entry} />
            <div class="rdHeroStage">
              <Title result={outcome} />
              <div class="rdChampion">
                <h3>{mainHero.name}</h3>
                <div class="row">
                  <span>
                    <Crosshair /> {fmt(s.reports[self.id].kills)} kills
                  </span>
                  <span>
                    <Swords /> {compact(total(s.reports[self.id]))} damage
                  </span>
                </div>
              </div>
            </div>
            <Spoils p={p} prior={baseline} result={outcome} />
          </>
        ) : tab === 1 ? (
          <Performance s={s} seconds={seconds} player={person} change={change} />
        ) : (
          <FieldReport s={s} player={person} change={change} />
        )}
      </Stage>
      <ResultActions s={s} entry={entry} />
    </main>
  );
}
