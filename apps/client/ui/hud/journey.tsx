import { useEffect, useRef } from 'preact/hooks';
import { assault } from '../../../../packages/content/assault';
import { maps } from '../../../../packages/content';
import { encounters, journeyRules, StopId, stops as catalog } from '../../../../packages/content/journey';
import type { Journey, JourneyStop, Player, Snapshot } from '../../../../packages/sim/types';
import {
  cancel,
  choosingStop,
  closeRoute,
  openRoadside,
  openRoute,
  openStops,
  routePick,
  routeView,
  slotKeys,
  voteStop,
} from '../../play/controls';
import { key, settings } from '../../settings';
import { localPlayer, pocket, snap } from '../../store';
import { Art, Button } from '../common';
import { Dialog } from '../common/dialog';
import { StopEmblem, stopTints } from './journeyArt';
import './journey.css';

/** Place of each stop in percent, along the road and across it. Phones turn the road upright. */
const along = [23, 50, 83];
const start = [4, 50] as const;
const fork = [66, 50] as const;
function place({ row, lane }: JourneyStop, { stops }: Journey) {
  const count = stops.filter((s) => s.row === row).length;
  const cross =
    count === 1
      ? 50
      : count === 2
        ? 27 + 46 * lane
        : 46 + (lane - (count - 1) / 2) * (count === 3 ? 27 : 24.5);
  // Bend each column so that the road does not look like a table.
  const bend = row === 2 ? 0 : 2.5 * Math.cos(lane * 2.3 + row);
  return [along[row] + bend, cross] as const;
}
type Point = readonly [number, number];
const curve = ([x, y]: Point, [u, v]: Point) => {
  const middle = (x + u) / 2;
  return [x, y, middle, y, middle, v, u, v];
};
function drawn(points: number[], upright: boolean) {
  const at = (i: number) =>
    upright ? `${points[i + 1]} ${100 - points[i]}` : `${points[i]} ${points[i + 1]}`;
  return `M${at(0)}C${at(2)} ${at(4)} ${at(6)}`;
}

/** Every road in the region. The ones already walked and the ones open now stand out. */
function Roads({ s, picked, upright }: { s: Snapshot; picked?: number; upright: boolean }) {
  const journey = s.journey!;
  const { stops, path } = journey;
  const choosing = choosingStop(s);
  const from = path.at(-1);
  const roads: { points: number[]; state: string }[] = [];
  const add = (a: number | undefined, b: number, points: number[]) => {
    const walked = path.includes(b) && (a === undefined || path.includes(a));
    const open = choosing && a === from && openStops(s).includes(b);
    roads.push({ points, state: walked ? 'walked' : open ? (b === picked ? 'picked' : 'open') : 'far' });
  };
  for (const [id, stop] of stops.entries()) {
    const here = place(stop, journey);
    if (!stop.row) add(undefined, id, curve(start, here));
    if (stop.row === 1) {
      const passed = path.includes(id);
      roads.push({
        points: curve(here, fork),
        state: passed ? (path.length > 2 ? 'walked' : 'open') : 'far',
      });
    } else for (const next of stop.next) add(id, next, curve(here, place(stops[next], journey)));
    if (stop.row === 2) add(path[1] ?? -1, id, curve(fork, here));
  }
  const order = ['far', 'open', 'picked', 'walked'];
  roads.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  return (
    <svg
      class={'roads ' + (upright ? 'upright' : 'level')}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {roads.map(({ points, state }) => (
        <path
          key={points.join()}
          class={state}
          d={drawn(points, upright)}
          vector-effect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

const stopName = (stop: JourneyStop) =>
  stop.kind !== StopId.Gate
    ? catalog[stop.kind].name
    : stop.map === undefined
      ? 'Final boss'
      : (stop.risky ? 'Dangerous road to ' : 'Safe road to ') + maps[stop.map].name;

function Place({ s, id, voters }: { s: Snapshot; id: number; voters: Player[] }) {
  const journey = s.journey!;
  const stop = journey.stops[id];
  const [x, y] = place(stop, journey);
  const open = choosingStop(s) ? openStops(s).indexOf(id) : -1;
  const state =
    journey.path.at(-1) === id && open < 0 && !choosingStop(s)
      ? 'here'
      : journey.path.includes(id)
        ? 'walked'
        : open >= 0
          ? 'open'
          : 'far';
  return (
    <button
      class={'place ' + state + (stop.kind === StopId.Gate ? ' gate' : '')}
      style={{
        '--along': x,
        '--cross': y,
        '--tint': stop.risky ? '#ff5148' : stopTints[stop.kind],
        '--order': id,
      }}
      aria-pressed={routePick.value === id}
      aria-label={stopName(stop) + (open >= 0 ? '. Open now' : state === 'here' ? '. You are here' : '')}
      onClick={() => {
        routePick.value = id;
      }}
      onDblClick={() => voteStop(id)}
    >
      <span class="face">
        {stop.map !== undefined && <Art sheet="lands" n={stop.map} />}
        <StopEmblem kind={stop.kind} />
      </span>
      {open >= 0 && <kbd>{key(slotKeys[open])}</kbd>}
      <span class="placeName">{stop.map === undefined ? stopName(stop) : maps[stop.map].name}</span>
      {voters.length > 0 && (
        <span class="voters">
          {voters.map((p) => (
            <span key={p.id} title={p.name}>
              <Art sheet="heroes" n={p.deck[p.active].classId} />
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

function Acts({ s }: { s: Snapshot }) {
  const { log, path, stops } = s.journey!;
  const acts = [...log, { map: s.map, kinds: path.map((id) => stops[id].kind) }];
  return (
    <ol class="acts">
      {Array.from({ length: journeyRules.acts }, (_, i) => {
        const act = acts.at(i);
        return (
          <li key={i} class={i === log.length ? 'now' : act ? 'past' : ''}>
            {act ? <Art sheet="lands" n={act.map} /> : <span class="unknown">?</span>}
            <span>
              <b>{act ? maps[act.map].name : 'Unknown'}</b>
              <span class="kinds">
                {act?.kinds.map((kind, n) => (
                  <i key={n} style={{ '--tint': stopTints[kind] }} title={catalog[kind].name}>
                    <StopEmblem kind={kind} />
                  </i>
                ))}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Details({ s, me, picked }: { s: Snapshot; me: Player; picked: number }) {
  const journey = s.journey!;
  const stop = journey.stops[picked];
  const choosing = choosingStop(s);
  const open = choosing && openStops(s).includes(picked);
  const group = s.players.filter((p) => p.connected && p.state !== 'extracted');
  const voted = journey.votes[me.id] === picked;
  const seconds =
    journey.closes === undefined ? undefined : Math.max(0, Math.ceil((journey.closes - s.tick) / 30));
  return (
    <div class="stopDetails" style={{ '--tint': stop.risky ? '#ff5148' : stopTints[stop.kind] }}>
      <StopEmblem kind={stop.kind} />
      <div class="grow">
        <h3>{stopName(stop)}</h3>
        <p>
          {stop.kind === StopId.Gate ? 'Defeat ' + maps[s.map].boss + '. ' : ''}
          {stop.kind !== StopId.Gate
            ? catalog[stop.kind].description
            : stop.map === undefined
              ? 'Victory ends the expedition and secures everything you carry.'
              : 'Then choose a boon and travel on.' +
                (stop.risky
                  ? ` Enemies are ${Math.round(100 * assault.dangerGrowth)}% stronger for the rest of the run, and rewards are better.`
                  : '')}
        </p>
      </div>
      {open ? (
        <Button accent="gold" disabled={voted} onClick={() => voteStop(picked)}>
          {group.length === 1 ? 'Travel here' : voted ? 'Voted' : 'Vote'}
          {seconds !== undefined && group.length > 1 && <small> · {seconds} s</small>}
        </Button>
      ) : (
        <small class="stopState">
          {journey.path.includes(picked)
            ? choosing || journey.path.at(-1) !== picked
              ? 'Behind you'
              : 'You are here'
            : choosing
              ? 'Not reachable yet'
              : 'Further on'}
        </small>
      )}
    </div>
  );
}

export function RouteMap() {
  const s = snap.value;
  const open = routeView.value === 'map';
  const valid = s?.phase === 'prep' && !!s.journey;
  const choosing = choosingStop(s);
  const chose = useRef(false);
  const showing = routeView.value !== undefined;
  useEffect(() => {
    if (showing && !valid) closeRoute();
  }, [showing, valid]);
  // Let the party see where it went, then meet whoever waits there.
  useEffect(() => {
    if (!open) {
      chose.current = false;
      return;
    }
    if (choosing) {
      chose.current = true;
      return;
    }
    if (!chose.current) return;
    routePick.value = snap.peek()?.journey?.path.at(-1);
    const timer = setTimeout(
      () => {
        chose.current = false;
        if (pocket.peek()?.stop) openRoadside();
        else closeRoute();
      },
      settings.peek().reducedMotion ? 300 : 1300,
    );
    return () => clearTimeout(timer);
  }, [open, choosing]);
  const me = localPlayer(s);
  if (!open || !valid || !me) return null;
  const { stops, votes } = s.journey!;
  const picked = Math.min(routePick.value ?? 0, stops.length - 1);
  return (
    <Dialog
      title="Choose your route"
      class="routeMap"
      dismiss={cancel}
      header={
        <div class="routeHeader">
          <h2>{choosing ? 'Choose your route' : 'Your route'}</h2>
          <Acts s={s} />
        </div>
      }
    >
      <div class="country">
        <Art sheet="lands" n={s.map} />
        <Roads s={s} picked={picked} upright={false} />
        <Roads s={s} picked={picked} upright />
        <span class="start" style={{ '--along': start[0], '--cross': start[1] }} aria-hidden="true" />
        {stops.map((_, id) => (
          <Place key={id} s={s} id={id} voters={s.players.filter((p) => votes[p.id] === id)} />
        ))}
      </div>
      <Details s={s} me={me} picked={picked} />
      <Button class="bare" data-pad-dismiss="" onClick={cancel}>
        {choosing ? 'Decide later' : 'Close map'}
      </Button>
    </Dialog>
  );
}

/** Preparation buttons beside Ready: the route, and whoever is waiting at this stop. */
export function JourneyControls({ s }: { s: Snapshot }) {
  const choosing = choosingStop(s);
  const { stops, path } = s.journey!;
  const stop = stops[path.at(-1)!];
  const visit = pocket.value?.stop;
  if (choosing)
    return (
      <Button class="draftBoon routeButton" onClick={openRoute}>
        <StopEmblem kind={StopId.Gate} /> Choose your route
      </Button>
    );
  return (
    <div class="journeyButtons">
      {visit && (
        <Button
          class="draftBoon routeButton"
          style={{ '--tint': stopTints[stop.kind] }}
          onClick={openRoadside}
        >
          <StopEmblem kind={stop.kind} />
          {visit.encounter === undefined ? catalog[stop.kind].name : encounters[visit.encounter].name}
        </Button>
      )}
      <Button class="routeButton" style={{ '--tint': stopTints[stop.kind] }} onClick={openRoute}>
        {!visit && <StopEmblem kind={stop.kind} />}
        {visit ? 'Route' : stopName(stop)}
      </Button>
    </div>
  );
}
