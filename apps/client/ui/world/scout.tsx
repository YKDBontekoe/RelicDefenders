import type { WorldSetup } from './setup';
import { Preview } from '../preview';
import { IconButton, RegionArt } from '../common';
import {
  ChevronLeft,
  Map as MapIcon,
  Mountain,
  ChevronRight,
  Star,
  Users,
  Clock,
  DoorOpen,
  Swords,
  Heart,
  Route,
} from 'lucide-preact';
import { indoorMaps } from '../../../../packages/content';
import { orbit, act } from '../../store';
import { ModeId } from '../../../../packages/content/ids';

export function MapControls({ model }: { model: WorldSetup }) {
  const { scouting, advance, indoor, map, choose, scout, setScout, setSwitches, trace } = model;
  return (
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
  );
}
export function MapFacts({ model }: { model: WorldSetup }) {
  const {
    map,
    d,
    indoor,
    cleared,
    locked,
    dimensions,
    zone,
    fav,
    activity,
    actual,
    terrain,
    gates,
    selectedGate,
    trace,
    length,
  } = model;
  return (
    <>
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
                  (zone.objectives > 1 ? ' ' + String.fromCharCode(65 + terrain.routes[selectedGate]) : '')
                : indoor && !cleared
                  ? 'Choose a gate to trace its route'
                  : dimensions + ' · Choose a gate'}
          </small>
        </div>
      )}
    </>
  );
}
