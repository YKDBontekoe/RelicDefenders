import { Trophy } from 'lucide-preact';
import { ModeId } from '../../../../packages/content/ids';
import type { DailyRankings, RecordEntry } from '../../../../packages/progression';
import { go, rankingBoard } from '../../store';
import { Button, timer } from '../common';
import { placing, useRankings, utcDay } from './data';
import './standing.css';

function openBoard({ day, difficulty, party }: DailyRankings) {
  // The screen shows two days. Open an older run's difficulty and party size on today's board.
  rankingBoard.value = { day: day >= utcDay() - 1 ? day : undefined, difficulty, party };
  go('rankings');
}
const places = (data: DailyRankings) =>
  [placing(data.friends, 'among friends'), placing(data.everyone, 'overall')].filter(Boolean).join(' · ');

/** Today's place for the difficulty and party size currently chosen on the world map. */
export function BriefingRank({ difficulty, party }: { difficulty: number; party: number }) {
  const { data, loading } = useRankings({ day: utcDay(), difficulty, party });
  const mine = data?.friends.mine;
  const line = loading
    ? 'Checking today’s times…'
    : !data
      ? 'Rankings are unavailable right now.'
      : mine
        ? 'Your best ' + timer(mine.seconds) + (places(data) ? ' · ' + places(data) : '')
        : 'Win to set a time on this board.';
  return (
    <div class="dailyRank row between">
      <small role="status">{line}</small>
      <Button
        accent="bare"
        onClick={() => {
          rankingBoard.value = { difficulty, party };
          go('rankings');
        }}
      >
        <Trophy />
        Daily rankings
      </Button>
    </div>
  );
}
/** Mount only after the victory is saved, so the board already includes this run. */
export function ReportRank({ entry }: { entry?: RecordEntry }) {
  if (entry?.mode !== ModeId.DailyChallenge || entry.result !== 'victory') return null;
  return <RunRank run={entry.runId} />;
}
function RunRank({ run }: { run: string }) {
  const { data } = useRankings({ run });
  const mine = data?.friends.mine;
  if (!data || !mine) return null;
  return (
    <button type="button" class="dailyResult" title="Daily rankings" onClick={() => openBoard(data)}>
      <Trophy />
      Daily best <strong>{timer(mine.seconds)}</strong>
      {places(data)}
    </button>
  );
}
