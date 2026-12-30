import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ArrowRight, CalendarCheck, Flame, Hourglass, Percent, Swords, Trophy, Users } from 'lucide-preact';
import { classes } from '../../../packages/content';
import type { PlaytimeReport } from '../../../packages/progression';
import { go, me, request } from '../store';
import { Art, Button, Crest, RegionArt, Shell, Tabs } from './common';
import { NoItems } from './buildsCommon';
import { dayLabel, playedTime, share } from './playtime/format';
import { battlegrounds } from './playtime/places';
import { beaconFor, titleFor } from './playtime/ranks';
import { Activities, Battlegrounds, Calendar, Heroes } from './playtime/sections';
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

/** Set the units smaller than the numerals, as engraved on the mission report. */
function Hours({ seconds }: { seconds: number }) {
  return (
    <h1 class="chronicleHours" aria-label={playedTime(seconds)}>
      {playedTime(seconds)
        .split(' ')
        .map((part, i) => (/\d/.test(part) ? <span key={i}>{part}</span> : <small key={i}>{part}</small>))}
    </h1>
  );
}
/** A dial that fills toward the next title or beacon. */
function Medallion({ progress, children }: { progress: number; children: ComponentChildren }) {
  return (
    <div class="chronicleMedal">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="36" />
        <circle cx="50" cy="50" r="36" pathLength="100" stroke-dasharray={progress * 100 + ' 100'} />
      </svg>
      {children}
    </div>
  );
}
type Fact = [typeof Flame, string, ComponentChildren];
function Banner({
  place,
  kicker,
  seconds,
  title,
  progress,
  goal,
  medal,
  facts,
}: {
  place?: { map: number; mode: number };
  kicker: string;
  seconds: number;
  title: string;
  progress: number;
  goal: string;
  medal: ComponentChildren;
  facts: Fact[];
}) {
  return (
    <section class="chronicleBanner">
      <RegionArt map={place?.map ?? 0} mode={place?.mode ?? 0} />
      <div class="chronicleHead">
        <div class="kicker">{kicker}</div>
        <Hours seconds={seconds} />
        <div class="chronicleGoal">
          <strong>{title}</strong>
          <span>{goal}</span>
          <i style={{ '--share': progress }} />
        </div>
      </div>
      <Medallion progress={progress}>{medal}</Medallion>
      <dl class="chronicleFacts">
        {facts.map(([Icon, name, value]) => (
          <div key={name}>
            <Icon />
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
const lastWeek = (days: number[]) => days.slice(-7).reduce((sum, seconds) => sum + seconds, 0);
const plural = (n: number, unit: string) => n.toLocaleString('en-US') + ' ' + unit + (n === 1 ? '' : 's');

function Mine({ report: { mine, today } }: { report: PlaytimeReport }) {
  const rank = titleFor(mine.seconds);
  const played = Math.max(...mine.classes);
  // A hero with no recorded time yet falls back to the current deck.
  const p = me();
  const lead = p.heroes.find((hero) => hero.id === p.deck[0])?.classId ?? 0;
  const favorite = played ? mine.classes.indexOf(played) : lead;
  return (
    <Banner
      place={battlegrounds(mine)[0]}
      kicker={
        mine.first === undefined
          ? 'Your watch begins'
          : 'Your watch · Since ' + dayLabel(mine.first, today).replace('Today', 'today')
      }
      seconds={mine.seconds}
      title={rank.name}
      progress={rank.progress}
      goal={rank.next ? playedTime(rank.left) + ' to ' + rank.next : 'Highest title reached'}
      medal={<Art sheet="heroes" n={favorite} title={classes[favorite].name} />}
      facts={[
        [Flame, 'Streak', plural(mine.streak, 'day')],
        [CalendarCheck, 'Days played', mine.activeDays.toLocaleString('en-US')],
        [Hourglass, 'Last 7 days', playedTime(lastWeek(mine.days))],
        [Trophy, 'Longest day', playedTime(mine.longest?.seconds ?? 0)],
      ]}
    />
  );
}
function Everyone({ report: { mine, everyone } }: { report: PlaytimeReport }) {
  const beacon = beaconFor(everyone.seconds);
  return (
    <Banner
      place={battlegrounds(everyone)[0]}
      kicker="All defenders · Updated every 3 hours"
      seconds={everyone.seconds}
      title={plural(beacon.lit, 'beacon') + ' lit'}
      progress={beacon.progress}
      goal={
        beacon.next
          ? playedTime(beacon.left) + ' to the ' + beacon.next.toLocaleString('en-US') + ' h beacon'
          : 'Every beacon burns'
      }
      medal={<Crest />}
      facts={[
        [Users, 'Defenders', everyone.players.toLocaleString('en-US')],
        [Swords, 'Active this week', everyone.activeThisWeek.toLocaleString('en-US')],
        [Hourglass, 'Last 7 days', playedTime(lastWeek(everyone.days))],
        [Percent, 'Your share', share(mine.seconds, everyone.seconds)],
      ]}
    />
  );
}
function Chronicle({ report, shared }: { report: PlaytimeReport; shared: boolean }) {
  const time = shared ? report.everyone : report.mine;
  return (
    <div class="chronicleBody scroll" key={String(shared)}>
      {shared ? <Everyone report={report} /> : <Mine report={report} />}
      {time.seconds ? (
        <div class="chronicleGrid">
          <Battlegrounds time={time} />
          <Heroes time={time} />
          <div class="stack">
            <Calendar time={time} today={report.today} />
            <Activities time={time} />
          </div>
        </div>
      ) : (
        <div class="chronicleStart">
          <h2>The first hour is waiting</h2>
          <p>Defend a Heartstone and your battlefields, heroes and streaks are recorded here.</p>
          <Button accent="gold" class="cta" onClick={() => go('world')}>
            Choose a mission <ArrowRight />
          </Button>
        </div>
      )}
      <small class="chronicleNote">
        Missions and Headquarters in both realms, about a minute behind. Camp, pauses and idle time are left
        out.{' '}
        {shared
          ? 'Individual times are never listed.'
          : 'Missions before this update count combat time only.'}
      </small>
    </div>
  );
}
/** Your own time, or the combined time of every player. */
export function Playtime() {
  const { data, failed, retry } = usePlaytime(me().id);
  const [audience, listen] = useState(0);
  return (
    <Shell
      title="Playtime"
      class="dark chronicle"
      tools={<Tabs tabs={['You', 'Everyone']} value={audience} onChange={listen} />}
    >
      {data ? (
        <Chronicle report={data} shared={!!audience} />
      ) : failed ? (
        <NoItems title="Could not load playtime">
          <Button onClick={retry}>Try again</Button>
        </NoItems>
      ) : (
        <p role="status">Loading playtime…</p>
      )}
    </Shell>
  );
}
