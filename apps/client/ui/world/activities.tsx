import { ModeId } from '../../../../packages/content/ids';
import {
  Castle,
  DoorClosed,
  Rabbit,
  Axe,
  Compass,
  Shield,
  CalendarDays,
  Infinity as Loop,
  ChevronLeft,
  ChevronRight,
  Search,
  Flame,
  Wind,
  Star,
  LockKeyhole,
  CircleCheck,
  History,
} from 'lucide-preact';
import {
  battlefield,
  difficultyName,
  indoorSiege,
  featured,
  modes,
  indoorMaps,
  maps,
  daily,
} from '../../../../packages/content';
import { type WorldSetup, patch } from './setup';
import { Panel, IconButton, Button } from '../common';
import { lastMission } from '../../preferences';
import { campaignLock } from '../../../../packages/progression';

// Preserve activity IDs in saves and proposals while surfacing both
// short and full-length missions at the start of the list.
const modesPlay = [
  [ModeId.Campaign, Castle],
  [indoorSiege, DoorClosed],
  [ModeId.Survival, Rabbit],
  [ModeId.BossHunt, Axe],
  [ModeId.Expedition, Compass],
  [ModeId.Raid, Shield],
  [ModeId.DailyChallenge, CalendarDays],
  [ModeId.EndlessRift, Loop],
] as const;
export function MissionSelector({ model }: { model: WorldSetup }) {
  const { choosing, browse, setFilter, mode } = model;
  return (
    <nav class="worldSwitch" aria-label="Mission selector">
      {choosing ? (
        <button type="button" onClick={() => browse(false)}>
          <ChevronLeft />
          Mission setup
        </button>
      ) : (
        <>
          <button
            type="button"
            aria-label="Choose activity"
            onClick={() => {
              setFilter(false);
              browse(true);
            }}
          >
            <Compass />
            {mode.name}
            <ChevronRight />
          </button>
          <button
            type="button"
            onClick={() => {
              setFilter(true);
              browse(true);
            }}
          >
            <Search />
            Find map
          </button>
        </>
      )}
    </nav>
  );
}
export function ActivityRail({ model }: { model: WorldSetup }) {
  const {
    filter,
    setFilter,
    browse,
    trace,
    setSwitches,
    setTab,
    choose,
    playable,
    dailyRun,
    selectActivity,
    p,
  } = model;
  const last = lastMission(p);
  return (
    <nav aria-label="Activity" class="stack worldRail">
      <Panel class="modes">
        <div class="row between">
          <div class="kicker">{filter ? 'Destinations' : 'Activity'}</div>
          <IconButton title={filter ? 'Activities' : 'Find map'} onClick={() => setFilter(!filter)}>
            {filter ? <ChevronLeft /> : <Search />}
            {filter ? 'Activities' : 'Find map'}
          </IconButton>
        </div>
        {filter ? <SearchResults model={model} /> : <Activities model={model} />}
      </Panel>
      {last && (
        <Button
          accent="bare"
          title={
            (last.mode === ModeId.DailyChallenge ? '' : battlefield(last.map, last.mode).name + ' · ') +
            difficultyName(last.difficulty)
          }
          onClick={() => {
            selectActivity(last.mode, last.map);
            patch(last);
          }}
        >
          <History />
          Last mission · {modes[last.mode].name}
        </Button>
      )}
      <Button
        accent="bare"
        onClick={() => {
          browse(false);
          trace(-1);
          setSwitches(0);
          patch({ map: featured(), mode: ModeId.Campaign });
          setTab(0);
        }}
      >
        <Flame class="honey" />
        Featured · +15% loot
      </Button>
      <Button
        accent="bare"
        onClick={() => choose(playable[Math.floor(Math.random() * playable.length)])}
        disabled={dailyRun || !playable.length}
      >
        <Wind />
        Random map
      </Button>
    </nav>
  );
}
function SearchResults({ model }: { model: WorldSetup }) {
  const {
    search,
    setSearch,
    star,
    setStar,
    ids,
    sites,
    map,
    choose,
    p,
    status,
    rooms,
    selectActivity,
    roomWins,
  } = model;
  return (
    <>
      <input
        aria-label="Map, boss, loot…"
        placeholder="Map, boss, loot…"
        type="search"
        value={search}
        onInput={(e) => setSearch(e.currentTarget.value)}
      />
      <Button aria-pressed={star} onClick={() => setStar(!star)}>
        <Star />
        Favorites
      </Button>
      <div class="scroll stack tight">
        {ids.map((i) => (
          <button class="mode" aria-label={sites[i].name} aria-pressed={i === map} onClick={() => choose(i)}>
            <span class="mapIndex">{String(i + 1).padStart(2, '0')}</span>
            <span>{sites[i].name}</span>
            {p.favorites.includes(i) && <Star />}
            {status[i] === 'locked' ? (
              <LockKeyhole aria-label="Locked" />
            ) : status[i] === 'cleared' ? (
              <CircleCheck class="aqua" aria-label="Cleared" />
            ) : null}
          </button>
        ))}
        {rooms.length > 0 && <div class="kicker">{modes[indoorSiege].name}</div>}
        {rooms.map((i) => (
          <button class="mode" aria-label={indoorMaps[i].name} onClick={() => selectActivity(indoorSiege, i)}>
            <DoorClosed />
            <span>{indoorMaps[i].name}</span>
            {roomWins.includes(i) && <CircleCheck class="aqua" aria-label="Cleared" />}
          </button>
        ))}
        {!ids.length && !rooms.length && <p>No matching destinations.</p>}
      </div>
    </>
  );
}
function Activities({ model }: { model: WorldSetup }) {
  const { selectActivity, d, personal, roomWins, access, map } = model;
  return (
    <div class="scroll stack tight">
      {modesPlay.map(([i, Icon]) => {
        const m = modes[i];
        return (
          <button
            class="mode"
            onClick={() => selectActivity(i)}
            aria-label={m.name}
            aria-pressed={i === d.mode}
          >
            <Icon />
            <span>{m.name}</span>
            {i === ModeId.Campaign ? (
              <small class="campaignCount" title="Campaign victories">
                {personal.cleared.length}/{maps.length}
              </small>
            ) : i === indoorSiege ? (
              <small class="campaignCount" title="Indoor victories">
                {roomWins.length}/{indoorMaps.length}
              </small>
            ) : campaignLock(access, { mode: i, map: i === ModeId.DailyChallenge ? daily().map : map }) ? (
              <LockKeyhole class="modeLock" aria-label="Locked" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
