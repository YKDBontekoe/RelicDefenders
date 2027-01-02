import {
  snap,
  me,
  started,
  finished,
  pocket,
  receipts,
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
import { useState, useCallback, useEffect, useMemo } from 'preact/hooks';
import { settings } from '../settings';
import { Celebration } from './results/celebration';
import { useScene, Header, Tabs, Button } from './common';
import { Clock, Castle, Map, Tent, Users, ArrowRight, ArrowUp, RotateCcw } from 'lucide-preact';
import { Progression } from './results/debrief';
import { Banked, MissionHeading, Milestones, RewardLink } from './results/heading';
import { runRewards } from './results/rewards';
import { Spoils } from './results/spoils';
import { OverviewStats } from './results/performance';
import { Battlefield } from './results/battlefield';
import { headquarters, leave, propose } from '../net';
import './results.css';

export { History };
let lastPresentation = '';
let lastReveal = '';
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
function initialDefense(s: Snapshot, id: string) {
  const active = new Set(s.towers.filter((t) => t.owner === id && !t.temporary).map((t) => t.kind));
  return s.reports[id]?.deployments?.filter((t) => active.has(t.kind)).sort((a, b) => b.damage - a.damage)[0]
    ?.kind;
}

// Preserve the gear selection between tabs, and reveal settled gains only once per run.
function useReportTabs(run: string, saved: boolean) {
  const [tab, setTab] = useState(0);
  const [pane, setPane] = useState(0);
  const [visited, visit] = useState(false);
  const [reveal, setReveal] = useState(lastReveal !== run);
  useEffect(() => {
    if (tab && saved) lastReveal = run;
  }, [tab, saved, run]);
  function navigate(i: number) {
    if (i === tab) return;
    if (i) visit(true);
    else if (saved) setReveal(false);
    setTab(i);
    setPane(0);
  }
  return { tab, pane, setPane, navigate, visited, animate: !!tab && reveal && saved };
}

function RunResults({ s }: { s: Snapshot }) {
  const p = me();
  const run = s.config.runId;
  const start = started.value,
    end = finished.value,
    info = pocket.value,
    grants = receipts.value;
  const rewards = useMemo(
    () => runRewards(run, p, start, end, info, grants),
    [run, p, start, end, info, grants],
  );
  const { entry, prior, xp } = rewards;
  const outcome = entry?.result ?? s.phase;
  const [celebrate, setCelebrate] = useState(
    outcome === 'victory' && !settings.value.reducedMotion && lastPresentation !== run,
  );
  const skip = useCallback(() => setCelebrate(false), []);
  const { tab, pane, setPane, navigate, visited, animate } = useReportTabs(run, !!entry);
  const self = localPlayer(s) ?? s.players[0];
  const [selected, change] = useState(self.id);
  const [kind, pick] = useState(() => initialDefense(s, self.id));
  const person = s.players.find((player) => player.id === selected) ?? self;
  const hero = p.heroes.find((h) => h.id === self.deck[self.active].id) ?? selectedHero(p);
  const heading = { s, seconds: entry?.seconds, result: outcome, wave: entry?.wave ?? s.wave };
  const ownTime = person.id === self.id || (person.state !== 'extracted' && self.state !== 'extracted');
  const presenting = celebrate && !settings.value.reducedMotion;
  useScene(presenting ? { mode: 'hero', hero: display(p, hero), celebrate: true } : undefined);
  useEffect(() => {
    lastPresentation = run;
  }, [run]);
  if (presenting) return <Celebration skip={skip} />;
  return (
    <main class={'shell rdReport' + (tab ? ' rdRewards' : '')}>
      <Header title="Mission report" exit={null}>
        <Tabs tabs={['Overview', 'XP & Loot']} value={tab} onChange={navigate} />
        <Button
          class="rdHistoryLink"
          accent="bare"
          title="Run history"
          aria-label="Run history"
          onClick={() => go('history')}
        >
          <Clock />
          <span>Run history</span>
        </Button>
      </Header>
      {tab === 1 && <MissionHeading {...heading} banner />}
      <div class="rdPaneTabs">
        <Tabs tabs={tab ? ['Experience', 'Loot'] : ['Map', 'Party']} value={pane} onChange={setPane} />
      </div>
      {tab === 0 && (
        <div class="rdColumns rdOverview" data-pane={pane}>
          <div class="rdMapColumn">
            <MissionHeading {...heading} />
            <Battlefield s={s} player={person} kind={kind} />
            <Milestones rewards={rewards} s={s} />
          </div>
          <div class="rdCombat">
            <div class="rdCombatScroll scroll">
              <OverviewStats
                s={s}
                player={person}
                seconds={ownTime ? entry?.seconds : undefined}
                change={(id) => {
                  if (id !== selected) pick(undefined);
                  change(id);
                }}
                kind={kind}
                pick={pick}
              />
            </div>
            <RewardLink hero={hero} rewards={rewards} open={() => navigate(1)} />
          </div>
        </div>
      )}
      {visited && (
        <div class="rdColumns rdEarnings" data-pane={pane} hidden={!tab}>
          <div class="scroll rdProgress">
            <Progression
              key={entry ? 'saved' : 'pending'}
              s={s}
              p={rewards.p}
              prior={prior}
              xp={xp}
              animate={animate}
            />
          </div>
          <Spoils run={run} p={p} rewards={rewards} hero={hero} />
        </div>
      )}
      {tab === 1 && <Banked rewards={rewards} />}
      <ResultActions s={s} entry={entry} />
    </main>
  );
}
