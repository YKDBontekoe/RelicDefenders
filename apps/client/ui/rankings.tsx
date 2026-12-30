import { useEffect, useState } from 'preact/hooks';
import { CalendarDays, Map, RefreshCw, Trophy } from 'lucide-preact';
import {
  battlefield,
  daily,
  difficulties,
  difficultyName,
  modes,
  modifiers,
} from '../../../packages/content';
import { ModeId } from '../../../packages/content/ids';
import type { DailyPlace, DailyStandings } from '../../../packages/progression';
import { go, me, openMap, rankingBoard } from '../store';
import { Button, Head, IconButton, Panel, Shell, Tabs, timer } from './common';
import { NoItems } from './buildsCommon';
import { DailyReset } from './journal/challenges';
import { useRankings, utcDay } from './rankings/data';
import './rankings.css';

function Place({ place }: { place: DailyPlace }) {
  return (
    <li class={'rankingPlace' + (place.you ? ' you' : '')} data-rank={place.rank}>
      <b>{place.rank}</b>
      <span>
        {place.name}
        {place.you && <small>You</small>}
      </span>
      <time>{timer(place.seconds)}</time>
    </li>
  );
}
/** Rift ranks appear once the player has a time there or arrives from one. */
function difficultyChoices(current: number, played: { difficulty: number }[]) {
  const values = new Set([...difficulties.keys()].filter((i) => i < 6));
  values.add(current);
  for (const board of played) values.add(board.difficulty);
  return [...values].sort((a, b) => a - b);
}
type Board = { difficulty: number; party: number };
const partyLabel = (size: number) => (size === 1 ? 'Solo' : size + ' players');

function BoardPicker({
  ago,
  chooseDay,
  board,
  choose,
  played,
}: {
  ago: number;
  chooseDay: (ago: number) => void;
  board: Board;
  choose: (board: Board) => void;
  played: Board[];
}) {
  const p = me();
  const mission = daily(utcDay() - ago);
  const { difficulty, party } = board;
  return (
    <Panel>
      <Head extra={<small>{p.realm === 'eternal' ? 'Eternal' : p.season}</small>}>
        <CalendarDays /> Daily challenge
      </Head>
      <Tabs tabs={['Today', 'Yesterday']} value={ago} onChange={chooseDay} />
      <div class="scroll grow stack">
        <div>
          <h2>{battlefield(mission.map, mission.mode).name}</h2>
          <p>{modes[mission.mode].name}</p>
          <small>{mission.modifiers.map((id) => modifiers[id].name).join(' · ')}</small>
        </div>
        <label class="inputStack">
          Difficulty
          <select value={difficulty} onChange={(e) => choose({ difficulty: +e.currentTarget.value, party })}>
            {difficultyChoices(difficulty, played).map((value) => (
              <option key={value} value={value}>
                {difficultyName(value)}
              </option>
            ))}
          </select>
        </label>
        <label class="inputStack">
          Party size
          <select value={party} onChange={(e) => choose({ difficulty, party: +e.currentTarget.value })}>
            {[1, 2, 3, 4].map((size) => (
              <option key={size} value={size}>
                {partyLabel(size)}
              </option>
            ))}
          </select>
        </label>
        <small>
          Your fastest victory counts, using combat time only. The largest group during the run sets the party
          size.
        </small>
      </div>
      {!ago && (
        <Button accent="gold" onClick={() => openMap(mission.map, ModeId.DailyChallenge)}>
          <Map />
          View today’s challenge
        </Button>
      )}
      <DailyReset />
    </Panel>
  );
}
function Times({ standings, past }: { standings: DailyStandings; past: boolean }) {
  const { places, mine } = standings;
  if (!places.length)
    return (
      <NoItems title="No times yet">
        <p>{past ? 'Nobody set a time on this board.' : 'Win today’s challenge to claim first place.'}</p>
      </NoItems>
    );
  return (
    <>
      <ol class="scroll grow rankingList">
        {places.map((place, i) => (
          <Place key={i} place={place} />
        ))}
      </ol>
      {mine && !places.some((place) => place.you) && (
        <ol class="rankingList" aria-label="Your place">
          <Place place={mine} />
        </ol>
      )}
    </>
  );
}
function GuestNote() {
  return (
    <div class="buildBand row between">
      <small>Link an account to appear here. Your friends can already see your times.</small>
      <Button onClick={() => go('account')}>Account</Button>
    </div>
  );
}
/** Compare the fastest Daily clears for one day, difficulty and party size. */
export function Rankings() {
  const today = utcDay();
  const [opening] = useState(() => rankingBoard.peek());
  useEffect(() => {
    rankingBoard.value = undefined;
  }, []);
  const [ago, chooseDay] = useState(opening?.day === today - 1 ? 1 : 0);
  const [choice, choose] = useState<Partial<Board>>({
    difficulty: opening?.difficulty,
    party: opening?.party,
  });
  const [audience, listen] = useState(0);
  const { data, loading, failed, retry } = useRankings({ day: today - ago, ...choice });
  const board = {
    difficulty: choice.difficulty ?? data?.difficulty ?? 0,
    party: choice.party ?? data?.party ?? 1,
  };
  const standings = loading ? undefined : audience ? data?.everyone : data?.friends;
  return (
    <Shell
      title="Daily rankings"
      panes={['Board', 'Times']}
      initialPane={1}
      class="dark buildScreen rankingScreen"
      tools={
        <>
          <Button accent="bare" onClick={() => go('challenges')}>
            <Trophy />
            Challenges
          </Button>
          <IconButton title="Refresh rankings" onClick={retry}>
            <RefreshCw />
          </IconButton>
        </>
      }
    >
      <div class="rankingColumns">
        <BoardPicker
          ago={ago}
          chooseDay={chooseDay}
          board={board}
          choose={choose}
          played={data?.played ?? []}
        />
        <Panel>
          <Head
            extra={
              standings && <small>{standings.total === 1 ? '1 player' : standings.total + ' players'}</small>
            }
          >
            {difficultyName(board.difficulty)} · {partyLabel(board.party)}
          </Head>
          <Tabs tabs={['Friends', 'Everyone']} value={audience} onChange={listen} />
          {!!audience && data && !data.listed && <GuestNote />}
          {failed ? (
            <NoItems title="Could not load rankings">
              <Button onClick={retry}>Try again</Button>
            </NoItems>
          ) : standings ? (
            <Times key={ago + '-' + audience} standings={standings} past={!!ago} />
          ) : (
            <p class="grow" role="status">
              Loading times…
            </p>
          )}
        </Panel>
      </div>
    </Shell>
  );
}
