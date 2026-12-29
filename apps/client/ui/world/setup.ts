import type { RunChoice } from '../../../../packages/contracts';
import { missionChoice, scoutRoute, matchingSites } from './destinations';
import { destination, me, party, toast, orbit } from '../../store';
import { ModeId } from '../../../../packages/content/ids';
import { daily, indoorMaps, maps, indoorSiege, modes, featured } from '../../../../packages/content';
import { campaignAccess, campaignLock, nextCampaign, dropOdds } from '../../../../packages/progression';
import { useState, useMemo } from 'preact/hooks';
import { openingState, layout } from '../../../../packages/content/layout';
import { useScene } from '../common';

export function patch(d: Partial<RunChoice>) {
  const current = missionChoice(destination.peek());
  const next = { ...current, ...d };
  if (next.mode === ModeId.DailyChallenge)
    Object.assign(next, { map: daily().map, modifiers: daily().modifiers });
  else if (current.mode === ModeId.DailyChallenge) next.modifiers = [];
  destination.value = missionChoice(next);
}
function progression(
  p: ReturnType<typeof me>,
  group: typeof party.value,
  indoor: boolean,
  d: RunChoice,
  map: number,
  sites: typeof indoorMaps | typeof maps,
) {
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
  return { personal, access, locked, roomWins, cleared, hasBossStyle, chapter, status };
}
function useControls() {
  const [tab, setTab] = useState(0),
    [filter, setFilter] = useState(false),
    [choosing, browse] = useState(false),
    [search, setSearch] = useState(''),
    [star, setStar] = useState(false),
    [scout, setScout] = useState(false),
    [gate, trace] = useState(-1),
    [switches, setSwitches] = useState(0);
  return {
    tab,
    setTab,
    filter,
    setFilter,
    choosing,
    browse,
    search,
    setSearch,
    star,
    setStar,
    scout,
    setScout,
    gate,
    trace,
    switches,
    setSwitches,
  };
}
function travel(
  controls: ReturnType<typeof useControls>,
  dailyRun: boolean,
  map: number,
  indoor: boolean,
  chapter: number,
  ids: number[],
) {
  const { browse, trace, setSwitches, setTab, setScout, setFilter, setSearch, setStar } = controls;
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
    patch({ map: chapter, mode: ModeId.Campaign, modifiers: [] });
  }
  function advance(i: number) {
    if (!ids.length) return;
    choose(ids[(ids.indexOf(map) + i + ids.length) % ids.length]);
  }
  return { choose, selectActivity, campaign, advance };
}
export function useWorldSetup() {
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
  const controls = useControls();
  const { switches, scout, gate, search, star } = controls;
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
  const progress = progression(p, group, indoor, d, map, sites);
  const { ids, rooms } = matchingSites(p.favorites, indoor, dailyRun, search, star);
  const playable = ids.filter((i) => progress.status[i] !== 'locked');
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
  return {
    p,
    canScale,
    d,
    dailyRun,
    map,
    indoor,
    sites,
    zone,
    mode,
    ...controls,
    state,
    dimensions,
    scouting,
    terrain,
    gates,
    selectedGate,
    length,
    best,
    fav,
    actual,
    activity,
    ...progress,
    ids,
    rooms,
    playable,
    bonus,
    odds,
    limit,
    ...travel(controls, dailyRun, map, indoor, progress.chapter, ids),
  };
}
export type WorldSetup = ReturnType<typeof useWorldSetup>;
