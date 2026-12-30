import { useEffect, useState } from 'preact/hooks';
import { RefreshCw, User, Users } from 'lucide-preact';
import type { Playtime as Played, PlaytimeReport } from '../../../packages/progression';
import { me, request } from '../store';
import { Button, Head, IconButton, Panel, Shell } from './common';
import { NoItems } from './buildsCommon';
import { dayLabel, playedTime } from './playtime/format';
import './playtime.css';

function usePlaytime(id: string) {
  const [reply, receive] = useState<{ id: string; data?: PlaytimeReport }>();
  const [attempt, again] = useState(0);
  useEffect(() => {
    let active = true;
    void request<PlaytimeReport>('playtime').then(
      (data) => {
        if (active) receive({ id, data });
      },
      () => {
        if (active) receive({ id });
      },
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);
  const current = reply?.id === id ? reply : undefined;
  return { data: current?.data, failed: !!current && !current.data, retry: () => again(attempt + 1) };
}

/** One bar per UTC day. Point at, tap or focus a bar to read its day. It starts on today. */
function RecentDays({ days, today, label }: { days: number[]; today: number; label: string }) {
  const [picked, pick] = useState(days.length - 1);
  const peak = Math.max(...days, 1);
  const first = today - days.length + 1;
  return (
    <figure class="playtimeDays" onPointerLeave={() => pick(days.length - 1)}>
      <figcaption class="row between">
        <span>Last {days.length} days</span>
        <span>
          {dayLabel(first + picked, today)} · <b>{playedTime(days[picked])}</b>
        </span>
      </figcaption>
      <div class="playtimeBars" role="group" aria-label={label}>
        {days.map((seconds, i) => (
          <button
            key={first + i}
            type="button"
            aria-label={dayLabel(first + i, today) + ', ' + playedTime(seconds)}
            data-picked={i === picked}
            onPointerEnter={() => pick(i)}
            onFocus={() => pick(i)}
            onClick={() => pick(i)}
          >
            <i style={{ height: (seconds / peak) * 100 + '%' }} />
          </button>
        ))}
      </div>
      <div class="row between playtimeAxis">
        <small>{dayLabel(first, today)}</small>
        <small>Today</small>
      </div>
    </figure>
  );
}
function Totals({ time, today, label }: { time: Played; today: number; label: string }) {
  const { missions, headquarters, days } = time;
  const week = days.slice(-7).reduce((sum, seconds) => sum + seconds, 0);
  const facts: [string, number][] = [
    ['In missions', missions],
    ['At headquarters', headquarters],
    ['Last 7 days', week],
  ];
  return (
    <>
      <strong class="playtimeTotal">{playedTime(missions + headquarters)}</strong>
      <dl class="playtimeFacts">
        {facts.map(([name, seconds]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{playedTime(seconds)}</dd>
          </div>
        ))}
      </dl>
      <RecentDays days={days} today={today} label={label} />
    </>
  );
}
/** Your own time beside the combined time of every player. */
export function Playtime() {
  const { data, failed, retry } = usePlaytime(me().id);
  const status = failed ? (
    <NoItems title="Could not load playtime">
      <Button onClick={retry}>Try again</Button>
    </NoItems>
  ) : (
    <p class="grow" role="status">
      Loading playtime…
    </p>
  );
  const players = data?.everyone.players ?? 0;
  return (
    <Shell
      title="Playtime"
      panes={['You', 'Everyone']}
      class="dark buildScreen playtimeScreen"
      tools={
        <IconButton title="Refresh playtime" onClick={retry}>
          <RefreshCw />
        </IconButton>
      }
    >
      <div class="playtimeColumns">
        <Panel>
          <Head>
            <User /> Your playtime
          </Head>
          {data ? (
            <div class="scroll grow stack">
              <Totals time={data.mine} today={data.today} label="Your time per day" />
              <small>
                Counts missions and Headquarters in both realms, about a minute behind. Camp menus, pauses and
                time away from the controls are left out.
              </small>
            </div>
          ) : (
            status
          )}
        </Panel>
        <Panel>
          <Head
            extra={
              data && (
                <small>{players.toLocaleString('en-US') + (players === 1 ? ' player' : ' players')}</small>
              )
            }
          >
            <Users /> Everyone’s playtime
          </Head>
          {data ? (
            <div class="scroll grow stack">
              <Totals time={data.everyone} today={data.today} label="Everyone’s time per day" />
              <small>The combined time of every player. Individual times are not listed.</small>
            </div>
          ) : (
            status
          )}
        </Panel>
      </div>
    </Shell>
  );
}
