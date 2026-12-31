import { useState } from 'preact/hooks';
import {
  Axe,
  CalendarDays,
  Castle,
  Compass,
  Crown,
  DoorClosed,
  Infinity as Loop,
  Rabbit,
  Shield,
  Tent,
  Trees,
} from 'lucide-preact';
import { classes } from '../../../../packages/content';
import { ModeId } from '../../../../packages/content/ids';
import type { Playtime } from '../../../../packages/progression';
import { Art, RegionArt } from '../common';
import { dayLabel, playedTime } from './format';
import { activities, battlegrounds, calendar } from './places';

const modeIcons: Record<number, typeof Castle> = {
  [ModeId.Campaign]: Castle,
  [ModeId.IndoorSiege]: DoorClosed,
  [ModeId.Survival]: Rabbit,
  [ModeId.BossHunt]: Axe,
  [ModeId.Expedition]: Compass,
  [ModeId.Raid]: Shield,
  [ModeId.DailyChallenge]: CalendarDays,
  [ModeId.EndlessRift]: Loop,
  [ModeId.Headquarters]: Tent,
  [ModeId.Frontier]: Trees,
};

/** The most played battlefield leads at full width. The next four follow in pairs. */
export function Battlegrounds({ time }: { time: Playtime }) {
  const places = battlegrounds(time).slice(0, 5);
  const most = places[0]?.seconds ?? 1;
  return (
    <section class="chronicleSection">
      <h3 class="kicker">Battlegrounds</h3>
      <ol class="chronicleGrounds">
        {places.map((place, i) => (
          <li key={place.key} style={{ '--share': place.seconds / most }}>
            <RegionArt map={place.map} mode={place.mode} />
            {!i && <span class="kicker">Most played</span>}
            <strong>{place.name}</strong>
            <span>{playedTime(place.seconds)}</span>
          </li>
        ))}
      </ol>
      {!places.length && <p>The first battlefield you defend appears here.</p>}
    </section>
  );
}
export function Heroes({ time }: { time: Playtime }) {
  const most = Math.max(...time.classes);
  const counted = time.classes.reduce((sum, seconds) => sum + seconds, 0);
  return (
    <section class="chronicleSection">
      <h3 class="kicker">Heroes in the field</h3>
      <ol class="chronicleHeroes">
        {classes.map((hero, id) => {
          const seconds = time.classes[id];
          const favorite = seconds > 0 && seconds === most;
          return (
            <li
              key={hero.name}
              class={favorite ? 'favorite' : seconds ? '' : 'unplayed'}
              style={{ '--class': hero.color, '--share': seconds / (most || 1) }}
            >
              <Art sheet="heroes" n={id} />
              {favorite && <Crown aria-label="Most played" />}
              <strong>{hero.name}</strong>
              <span>{seconds ? playedTime(seconds) : 'Not yet'}</span>
            </li>
          );
        })}
      </ol>
      {counted < time.seconds && <small>Earlier missions did not record their hero.</small>}
    </section>
  );
}
export function Activities({ time }: { time: Playtime }) {
  const list = activities(time).slice(0, 5);
  const most = list[0]?.seconds ?? 1;
  return (
    <section class="chronicleSection">
      <h3 class="kicker">Activities</h3>
      <ol class="chronicleActivities">
        {list.map(({ id, name, seconds }) => {
          const Icon = modeIcons[id] ?? Castle;
          return (
            <li key={id} style={{ '--share': seconds / most }}>
              <Icon />
              <span>{name}</span>
              <b>{playedTime(seconds)}</b>
              <i />
            </li>
          );
        })}
      </ol>
      {!list.length && <p>Every activity you try is counted here.</p>}
    </section>
  );
}
/** Point at or tap a day to read it. It rests on today. */
export function Calendar({ time, today }: { time: Playtime; today: number }) {
  const [picked, pick] = useState<number>();
  const { cells, months } = calendar(time.days, today);
  const day = picked ?? today;
  const seconds = cells.find((cell) => cell.day === day)?.seconds ?? 0;
  const active = cells.filter((cell) => cell.seconds).length;
  return (
    <section class="chronicleSection">
      <div class="row between">
        <h3 class="kicker">Last 12 weeks</h3>
        <span class="chronicleDay">
          {dayLabel(day, today)} · <b>{playedTime(seconds)}</b>
        </span>
      </div>
      <div class="chronicleMonths" aria-hidden="true">
        {months.map(({ name, column }) => (
          <small key={column} style={{ gridColumn: column }}>
            {name}
          </small>
        ))}
      </div>
      <div
        class="chronicleCalendar"
        role="img"
        aria-label={active + ' of the last ' + cells.length + ' days played'}
        onPointerLeave={() => pick(undefined)}
      >
        {cells.map((cell) => (
          <i
            key={cell.day}
            data-day={cell.day}
            data-level={cell.level}
            data-picked={cell.day === day}
            style={{ gridColumn: cell.column, gridRow: cell.row }}
            onPointerEnter={() => pick(cell.day)}
            onClick={() => pick(cell.day)}
          />
        ))}
      </div>
    </section>
  );
}
