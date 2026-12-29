import { ModeId } from '../../../packages/content/ids';
import { useMemo, useState } from 'preact/hooks';
import { layout, openingState } from '../../../packages/content/layout';
import {
  ArrowRight,
  Axe,
  CalendarDays,
  Castle,
  DoorClosed,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Crown,
  DoorOpen,
  Flame,
  Heart,
  LockKeyhole,
  CircleCheck,
  Infinity as Loop,
  Map as MapIcon,
  Mountain,
  Route,
  Rabbit,
  Search,
  Shield,
  ShieldCheck,
  Star,
  Swords,
  TriangleAlert,
  Users,
  Wind,
} from 'lucide-preact';
import {
  daily,
  difficulties,
  difficultyName,
  enemies,
  featured,
  indoorMaps,
  indoorSiege,
  maps,
  modes,
  modifiers,
} from '../../../packages/content';
import {
  campaignAccess,
  campaignLock,
  nextCampaign,
  canonicalSlots,
  dropOdds,
  regions,
  slotNames,
  styleReward,
  tiers,
  uniqueChance,
  uniques,
} from '../../../packages/progression';
import type { RunChoice, Visibility } from '../../../packages/contracts';
import { act, destination, go, me, orbit, party, privacy, toast } from '../store';
import { join } from '../net';
import { Button, Head, Header, IconButton, Panel, RegionArt, Tabs, timer, useScene } from './common';
import { Pins } from './camp';
import { Preview } from './preview';
import './world.css';
const levels = difficulties.map((x) => x.name);
// Preserve activity IDs in saves and proposals while surfacing both
// short and full-length missions at the start of the list.
const modesPlay = [
  [0, Castle],
  [indoorSiege, DoorClosed],
  [1, Rabbit],
  [2, Axe],
  [3, Compass],
  [4, Shield],
  [5, CalendarDays],
  [6, Loop],
] as const;
function missionChoice(choice: RunChoice): RunChoice {
  if (choice.mode === ModeId.Headquarters) return { ...choice, mode: 0, map: 0 };
  if (choice.mode === indoorSiege && !indoorMaps[choice.map]) return { ...choice, map: 0 };
  return choice;
}
function patch(d: Partial<RunChoice>) {
  const current = missionChoice(destination.peek());
  const next = { ...current, ...d };
  if (next.mode === ModeId.DailyChallenge)
    Object.assign(next, { map: daily().map, modifiers: daily().modifiers });
  else if (current.mode === ModeId.DailyChallenge) next.modifiers = [];
  destination.value = missionChoice(next);
}
function scoutRoute(terrain: ReturnType<typeof layout> | null, gate: number) {
  const gates = terrain?.lanes.map(([p], i) => (p.y > 0 ? 'High gate ' : 'Gate ') + (i + 1));
  const lane = terrain?.lanes[gate];
  const selectedGate = lane ? gate : -1;
  const length = lane?.reduce(
    (sum, p, i) => (i ? sum + Math.hypot(p.x - lane[i - 1].x, p.y - lane[i - 1].y, p.z - lane[i - 1].z) : 0),
    0,
  );
  return { gates, selectedGate, length };
}
function matchingSites(
  favorites: number[],
  indoor: boolean,
  dailyRun: boolean,
  search: string,
  star: boolean,
) {
  const sites = indoor ? indoorMaps : maps;
  const query = search.trim().toLowerCase();
  const matches = (i: number, inside: boolean) => {
    const site = inside ? indoorMaps[i] : maps[i];
    const fields = [site.name, site.boss, uniques[i].name, regions[i]];
    if (inside) fields.push(modes[indoorSiege].name, indoorMaps[i].briefing);
    return (!star || favorites.includes(i)) && fields.join(' ').toLowerCase().includes(query);
  };
  const ids = sites.flatMap((_, i) => (matches(i, indoor) ? [i] : []));
  const rooms =
    !indoor && !dailyRun && query ? indoorMaps.flatMap((_, i) => (matches(i, true) ? [i] : [])) : [];
  return { ids, rooms };
}
export function World() {
  const p = me();
  const group = party.value;
  const canScale = !group || group.leader === p.id;
  const proposed = missionChoice(destination.value);
  const d = canScale ? proposed : { ...proposed, scaling: group.choice.scaling ?? 'open' };
  const dailyRun = d.mode === ModeId.DailyChallenge,
    map = dailyRun ? daily().map : d.map,
    indoor = d.mode === indoorSiege,
    sites = indoor ? indoorMaps : maps,
    zone = sites[map],
    mode = modes[d.mode];
  const [tab, setTab] = useState(0),
    [filter, setFilter] = useState(false),
    [choosing, browse] = useState(false),
    [search, setSearch] = useState(''),
    [star, setStar] = useState(false),
    [scout, setScout] = useState(false),
    [gate, trace] = useState(-1),
    [switches, setSwitches] = useState(0);
  const state = openingState(map) ^ switches;
  const field = useMemo(() => layout(map, 0, state, d.mode), [map, state, d.mode]);
  const dimensions = indoor
    ? indoorMaps[map].halfWidth * 2 + ' × ' + indoorMaps[map].halfDepth * 2 + ' m'
    : field.bounds * 2 + ' m across';
  const scouting = indoor || scout;
  const terrain = scouting ? field : null;
  const { gates, selectedGate, length } = scoutRoute(terrain, gate);
  const best = p.bests[[map, d.mode, d.difficulty].join('-')];
  const fav = p.favorites.includes(map),
    actual = dailyRun ? daily().mode : d.mode;
  const activity = modes[actual];
  const personal = campaignAccess(p);
  const together = !!group && group.size > 1;
  const access = together && group.campaign ? group.campaign : personal;
  const locked = campaignLock(access, { mode: d.mode, map }, together);
  const records = Object.keys(p.bests);
  const roomWins = indoorMaps.flatMap((_, i) =>
    records.some((key) => key.startsWith(i + '-' + indoorSiege + '-')) ? [i] : [],
  );
  const cleared = (indoor ? roomWins : personal.cleared).includes(map);
  const hasBossStyle = p.cosmetics.includes(map + 1);
  const chapter =
    access.available.includes(map) && !access.cleared.includes(map) ? map : nextCampaign(access);
  const status = sites.map((_, i) =>
    campaignLock(access, { mode: d.mode, map: i })
      ? ('locked' as const)
      : (indoor ? roomWins : access.cleared).includes(i)
        ? ('cleared' as const)
        : ('open' as const),
  );
  const { ids, rooms } = matchingSites(p.favorites, indoor, dailyRun, search, star);
  const playable = ids.filter((i) => status[i] !== 'locked');
  const bonus = d.modifiers.length * 10 + (map === featured() ? 15 : 0) + (dailyRun ? 20 : 0);
  const odds = dropOdds(d.difficulty, bonus);
  const limit = party.value?.size || 1;
  useScene({
    mode: 'world',
    selected: map,
    center: 0.42,
    scout: scouting
      ? { gate: selectedGate, state, survival: actual === ModeId.Survival, activity: actual }
      : undefined,
  });
  function choose(n: number) {
    if (dailyRun) {
      toast('The daily challenge has a fixed destination.');
      return;
    }
    browse(false);
    trace(-1);
    setSwitches(0);
    patch({ map: n });
    setTab(0);
  }
  function selectActivity(mode: number, selected = map) {
    browse(false);
    trace(-1);
    setSwitches(0);
    if (indoor || mode === indoorSiege) {
      setScout(false);
      orbit.yaw = orbit.pitch = 0;
      setFilter(false);
      setSearch('');
      setStar(false);
    }
    patch({ mode, map: selected });
    setTab(0);
  }
  function campaign() {
    browse(false);
    setFilter(false);
    trace(-1);
    setSwitches(0);
    setTab(0);
    patch({ map: chapter, mode: 0, modifiers: [] });
  }
  function advance(i: number) {
    if (!ids.length) return;
    choose(ids[(ids.indexOf(map) + i + ids.length) % ids.length]);
  }
  return (
    <main class={'shell worldPage' + (scouting ? ' scouting' : '')}>
      <Header title="World map">
        <Button accent="bare" onClick={() => go('party')}>
          <Users />
          Find party
        </Button>
      </Header>
      <div class="stage galleryStage" data-choosing={choosing}>
        {!scouting && <Preview />}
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
        <nav aria-label="Activity" class="stack worldRail">
          <Panel class="modes">
            <div class="row between">
              <div class="kicker">{filter ? 'Destinations' : 'Activity'}</div>
              <IconButton title={filter ? 'Activities' : 'Find map'} onClick={() => setFilter(!filter)}>
                {filter ? <ChevronLeft /> : <Search />}
                {filter ? 'Activities' : 'Find map'}
              </IconButton>
            </div>
            {filter ? (
              <>
                <input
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
                    <button
                      class="mode"
                      aria-label={sites[i].name}
                      aria-pressed={i === map}
                      onClick={() => choose(i)}
                    >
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
                    <button
                      class="mode"
                      aria-label={indoorMaps[i].name}
                      onClick={() => selectActivity(indoorSiege, i)}
                    >
                      <DoorClosed />
                      <span>{indoorMaps[i].name}</span>
                      {roomWins.includes(i) && <CircleCheck class="aqua" aria-label="Cleared" />}
                    </button>
                  ))}
                  {!ids.length && !rooms.length && <p>No matching destinations.</p>}
                </div>
              </>
            ) : (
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
                      {i === 0 ? (
                        <small class="campaignCount" title="Campaign victories">
                          {personal.cleared.length}/{maps.length}
                        </small>
                      ) : i === indoorSiege ? (
                        <small class="campaignCount" title="Indoor victories">
                          {roomWins.length}/{indoorMaps.length}
                        </small>
                      ) : campaignLock(access, { mode: i, map: i === 5 ? daily().map : map }) ? (
                        <LockKeyhole class="modeLock" aria-label="Locked" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>
          <Button
            accent="bare"
            onClick={() => {
              browse(false);
              trace(-1);
              setSwitches(0);
              patch({ map: featured(), mode: 0 });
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
        <div class="centerTrack">
          {scouting && <Preview />}
          <div class="mapControls">
            <IconButton title="Previous map" onClick={() => advance(-1)}>
              <ChevronLeft />
            </IconButton>
            {indoor ? (
              <select
                aria-label="Indoor map"
                class="indoorChoice"
                value={map}
                onChange={(ev) => choose(Number(ev.currentTarget.value))}
              >
                {indoorMaps.map((site, i) => (
                  <option value={i}>{site.name}</option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                class="scoutToggle"
                title="Drag to rotate"
                aria-label={scout ? 'All regions' : 'Scout map'}
                aria-pressed={scout}
                onClick={() => {
                  setScout(!scout);
                  setSwitches(0);
                  trace(-1);
                  orbit.yaw = orbit.pitch = 0;
                }}
              >
                {scout ? <MapIcon /> : <Mountain />}
                <span>{scout ? 'All regions' : 'Scout map'}</span>
              </button>
            )}
            <IconButton title="Next map" onClick={() => advance(1)}>
              <ChevronRight />
            </IconButton>
          </div>
        </div>
        <Panel class="details">
          <div class="sceneCard">
            <RegionArt map={map} mode={d.mode} key={d.mode + '-' + map} />
            <div key={'region' + map}>
              <div class="kicker">
                {d.mode === ModeId.Campaign ? 'Chapter' : indoor ? 'Interior' : 'Region'}{' '}
                {String(map + 1).padStart(2, '0')} · {cleared ? 'Cleared' : locked ? 'Locked' : dimensions} ·{' '}
                {zone.weather}
              </div>
              <h2>{zone.name}</h2>
            </div>
            <IconButton
              title={indoor ? 'Favorite region' : 'Favorite map'}
              aria-pressed={fav}
              onClick={() => void act({ type: 'map', map })}
            >
              <Star fill={fav ? 'currentColor' : 'none'} />
            </IconButton>
          </div>
          <div class="facts row between">
            <span title="Party size">
              <Users /> {activity.min}–{activity.max}
            </span>
            <span title="Expected duration">
              <Clock /> {activity.duration}
            </span>
            <span>
              <DoorOpen /> {zone.gates} gates
            </span>
            {actual === ModeId.Survival ? (
              <span title="No towers or abilities">
                <Swords /> Weapons only
              </span>
            ) : (
              <span title="Heartstones">
                <Heart /> {zone.objectives} {zone.objectives === 1 ? 'stone' : 'stones'}
              </span>
            )}
          </div>
          {terrain && gates && (
            <div class="scoutLine">
              <Route />
              <select
                aria-label="Trace gate"
                value={selectedGate}
                onChange={(event) => trace(Number(event.currentTarget.value))}
              >
                <option value={-1}>All gates</option>
                {gates.map((label, i) => (
                  <option value={i} key={i}>
                    {label}
                  </option>
                ))}
              </select>
              <small aria-live="polite">
                {actual === ModeId.Survival
                  ? 'Survival enemies pursue you'
                  : selectedGate >= 0 && length !== undefined
                    ? '≈ ' +
                      Math.round(length) +
                      ' m → Heartstone' +
                      (zone.objectives > 1
                        ? ' ' + String.fromCharCode(65 + terrain.routes[selectedGate])
                        : '')
                    : indoor && !cleared
                      ? 'Choose a gate to trace its route'
                      : dimensions + ' · Choose a gate'}
              </small>
            </div>
          )}
          <Tabs
            tabs={[
              'Mission',
              'Modifiers' + (d.modifiers.length ? ' (' + d.modifiers.length + ')' : ''),
              'Loot',
              'Party',
            ]}
            value={tab}
            onChange={setTab}
          />
          <div class="scroll stack grow missionCopy" key={map + '-' + d.mode + '-' + tab}>
            {tab === 0 ? (
              <>
                <Head
                  extra={
                    <small class={'missionRisk ' + (activity.risk ? 'warn' : 'aqua')}>
                      {activity.risk ? (
                        <>
                          <TriangleAlert /> Loot at risk
                        </>
                      ) : (
                        <>
                          <ShieldCheck /> Keep pickups
                        </>
                      )}
                    </small>
                  }
                >
                  {dailyRun ? 'Today · ' : ''}
                  {activity.name}
                </Head>
                {locked ? (
                  <p class="campaignRule">{locked}</p>
                ) : d.mode === ModeId.Campaign ? (
                  <p>
                    {cleared
                      ? 'Campaign complete here. Replay for loot and a faster time.'
                      : 'Win to open ' +
                        (maps[map + 1] ? maps[map + 1].name + ' and ' : '') +
                        'this region in other modes.'}
                  </p>
                ) : (
                  <p>{indoor ? indoorMaps[map].briefing : activity.description}</p>
                )}
                <div class="missionMechanic">
                  <strong>
                    {actual === ModeId.Campaign || indoor ? zone.waves + ' waves' : 'Region tactic'}
                  </strong>
                  <p>{zone.mechanic}</p>
                  {terrain && (
                    <div class="scoutLevers">
                      <small>{terrain.switches.length === 1 ? 'Preview switch' : 'Preview switches'}</small>
                      {terrain.switches.map((_, i) => (
                        <button
                          type="button"
                          key={i}
                          aria-label={'Preview console ' + (i + 1)}
                          aria-pressed={Boolean(state & (1 << i))}
                          onClick={() => setSwitches(switches ^ (1 << i))}
                        >
                          {terrain.switches.length > 1 ? (i === 0 ? 'W · ' : 'E · ') : ''}
                          {zone.choices[(state >> i) & 1]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <hr />
                <Head
                  extra={
                    <small class="honey" title="Signature item">
                      {uniques[map].name}
                    </small>
                  }
                >
                  <Crown /> {zone.boss}
                </Head>
                <p>{zone.counter}</p>
                <small class="rosterPreview">
                  {zone.roster.map((i) => (
                    <span title={enemies[i].counter}>{enemies[i].name}</span>
                  ))}
                </small>
                <div class="difficultyText">
                  <small>{difficulties[Math.min(6, d.difficulty)].description}</small>
                  {best !== undefined && (
                    <small>
                      Best{' '}
                      {([ModeId.Survival, ModeId.EndlessRift] as number[]).includes(d.mode)
                        ? 'wave ' + best
                        : timer(best)}
                    </small>
                  )}
                </div>
              </>
            ) : tab === 1 ? (
              <>
                {modifiers.map((m, i) => (
                  <button
                    class="listrow"
                    disabled={dailyRun}
                    aria-pressed={d.modifiers.includes(i)}
                    onClick={() =>
                      patch({
                        modifiers: d.modifiers.includes(i)
                          ? d.modifiers.filter((id) => id !== i)
                          : [...d.modifiers, i],
                      })
                    }
                  >
                    <div class="grow">
                      <h3>{m.name}</h3>
                      <small>{m.description}</small>
                    </div>
                    <b>{d.modifiers.includes(i) ? '◆' : '◇'}</b>
                  </button>
                ))}
                <p>Each modifier adds 10% loot weight.</p>
              </>
            ) : tab === 2 ? (
              <>
                <Head extra={<span class="honey">+{bonus}% loot</span>}>{regions[map]}</Head>
                <div class="row honey">
                  {hasBossStyle ? <CircleCheck /> : <LockKeyhole />}
                  {styleReward(map + 1)} · {hasBossStyle ? 'Unlocked' : 'Defeat ' + zone.boss}
                </div>
                <p>
                  {zone.boss} can drop <b class="honey">{uniques[map].name}</b> ·{' '}
                  {uniqueChance(p, map, bonus + (actual === ModeId.BossHunt ? 20 : 0))}% chance. Guaranteed by
                  the 15th eligible drop. {p.pity[map]} misses.
                </p>
                <label class="stack tight">
                  Target equipment
                  <select
                    value={p.target}
                    onChange={(e) => void act({ type: 'options', target: +e.currentTarget.value })}
                  >
                    <option value={-1}>Any slot</option>
                    {canonicalSlots.map((slot) => (
                      <option value={slot}>{slotNames[slot]}</option>
                    ))}
                  </select>
                </label>
                <div class="kicker">Standard drop odds</div>
                {tiers.map((t, i) => (
                  <div class="row between">
                    <b style={{ color: t.color }}>
                      {t.icon} {t.name}
                    </b>
                    <span>{Number(odds[i].toPrecision(3))}%</span>
                  </div>
                ))}
              </>
            ) : (
              <>
                <Head>
                  Party · {limit} / {mode.max}
                </Head>
                <label class="stack tight">
                  Visibility
                  <select
                    value={party.value?.visibility ?? privacy.value}
                    disabled={!!party.value}
                    onChange={(e) => (privacy.value = e.currentTarget.value as Visibility)}
                  >
                    <option value="private">Invite only</option>
                    <option value="public">Public</option>
                    <option value="friends">Friends only</option>
                  </select>
                </label>
                <label class="stack tight">
                  Hero scaling
                  <select
                    disabled={!canScale}
                    value={d.scaling}
                    onChange={(e) => patch({ scaling: e.currentTarget.value as RunChoice['scaling'] })}
                  >
                    <option value="open">Unrestricted</option>
                    <option value="sync">Synchronized</option>
                    <option value="mentor">Mentor</option>
                  </select>
                </label>
                <p>
                  {!canScale && 'The party leader sets hero scaling. '}
                  {d.scaling === 'open'
                    ? 'Use each hero’s full build.'
                    : d.scaling === 'sync'
                      ? 'Scale all core stats to the encounter. Unique effects stay active.'
                      : 'Higher-level heroes scale down to the encounter level.'}
                </p>
                <p>
                  Share the party link from the party menu during setup.{' '}
                  {d.mode === ModeId.Raid ? 'Raids need four players to start.' : ''}
                </p>
                <Button onClick={() => go('party')}>
                  <Users />
                  Lobby browser
                </Button>
              </>
            )}
          </div>
          {locked ? (
            <>
              <div class="level lockState" title={locked} aria-live="polite">
                <LockKeyhole />
                <span>{locked}</span>
                <b>Locked</b>
              </div>
              <Button accent="gold" class="cta" onClick={campaign} title={'Campaign · ' + maps[chapter].name}>
                <Castle />
                Go to Campaign
              </Button>
            </>
          ) : (
            <>
              <div class="row between level">
                <IconButton
                  title="Lower difficulty"
                  disabled={d.difficulty === 0}
                  onClick={() => patch({ difficulty: d.difficulty - 1 })}
                >
                  <ChevronLeft />
                </IconButton>
                <select
                  aria-label="Difficulty"
                  value={d.difficulty}
                  onChange={(e) => patch({ difficulty: +e.currentTarget.value })}
                >
                  {levels.map((s, i) => (
                    <option value={i}>{i === 6 ? 'Rift 1' : s}</option>
                  ))}
                  {d.difficulty > 6 && <option value={d.difficulty}>{difficultyName(d.difficulty)}</option>}
                </select>
                {d.difficulty >= 6 && (
                  <input
                    type="number"
                    aria-label="Rift level"
                    min={1}
                    max={10000}
                    value={d.difficulty - 5}
                    onChange={(e) =>
                      patch({ difficulty: Math.max(1, Math.min(10000, +e.currentTarget.value)) + 5 })
                    }
                  />
                )}
                <IconButton
                  title="Raise difficulty"
                  disabled={d.difficulty >= 10005}
                  onClick={() => patch({ difficulty: d.difficulty + 1 })}
                >
                  <ChevronRight />
                </IconButton>
              </div>
              <Button
                class="cta"
                accent="gold"
                disabled={limit > mode.max}
                onClick={() => void join(undefined, undefined, { ...d, map })}
              >
                {party.value
                  ? 'Propose mission'
                  : d.mode === ModeId.Raid
                    ? 'Open raid lobby'
                    : 'Start mission'}
                <ArrowRight />
              </Button>
            </>
          )}
        </Panel>
        {gates ? (
          <Pins
            kind="world"
            count={gates.length}
            names={gates}
            click={(i) => trace(i === selectedGate ? -1 : i)}
            select={selectedGate}
          />
        ) : (
          <Pins
            kind="world"
            count={sites.length}
            names={sites.map((m) => m.name)}
            click={choose}
            select={map}
            status={status}
          />
        )}
      </div>
    </main>
  );
}
