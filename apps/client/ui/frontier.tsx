import { PowerHud, SignatureReveal } from './powers';
import { useRef } from 'preact/hooks';
import {
  Castle,
  ChevronLeft,
  ChevronRight,
  Users,
  X,
  Navigation,
  Tent,
  Caravan,
  Shield,
  Skull,
  Gem,
  House,
  Archive,
  Trees,
  Landmark,
  Tornado,
  BookOpen,
  Hammer,
  ChessKnight,
} from 'lucide-preact';
import { terrainSeed, biomeAt, biomes, field, type Cell } from '../../../packages/content/frontier/land';
import { ScoutMap } from './castle/scoutMap';
import { scoutingReport } from '../play/siegeChart';
import { chartPoint, chartLabels } from '../play/fieldChart';
import {
  chartSites,
  alreadyOpened,
  chartThreat,
  guideToLandmark,
  markedSite,
  landmarkBearing,
} from '../play/wayfinding';
import { roadRules } from '../../../packages/content/frontier/roads';
import { claimNearby } from '../play/fieldPlacement';
import type { Estate } from '../../../packages/content/frontier/estate';
import type { Snapshot, Player, AssaultView } from '../../../packages/sim/types';
import { key, padActive, padKey, settings } from '../settings';
import { fieldButtons } from '../play/fieldPad';
import { cores } from '../../../packages/content/frontier/rules';
import { fieldFocus, type FieldFocus } from '../play/fieldKit';
import { RaceClock } from './castle/circuits';
import {
  chosenMount,
  optionIndex,
  switchOption,
  scouting,
  rankChoice,
  conditions,
  reviewOrder,
  ride,
} from '../play/fieldActions';
import { AbilityTray } from './tactical';
import { TouchReload } from './touch';
import { touchAim } from '../play/touchControls';
import { touchUI } from '../play/touchViewport';
import { fieldPending } from '../net';
import { fieldTab, construction, showField, chooseAction, beginFieldBuild } from '../play/frontier';
import { SiegeHud, AtHorn } from './castle/combat';
import { Management, Review } from './castle/management';
import { SiteHud } from './castle/build';
import { mapView, me, pocket, captured } from '../store';
import { toggleMap } from '../play/controls';
import { IconButton } from './common';

import './frontier.css';

export type FieldProps = { s: Snapshot; p: Player };

const metres = (p: Cell, q: Cell) => Math.round(Math.hypot(p.x - q.x, p.z - q.z));
const siteIcons = {
  camp: Tent,
  caravan: Caravan,
  fort: Shield,
  boss: Skull,
  stone: Gem,
  settlement: House,
  treasure: Archive,
  hollow: Trees,
  ruins: Landmark,
  rift: Tornado,
};

function Atlas({ s, p }: FieldProps) {
  const world = s.frontier!;
  const info = pocket.value?.frontier;
  const report = scoutingReport(
    s,
    info,
    scouting.value ? { rank: rankChoice.value, risks: conditions.value } : undefined,
  );
  if (report) return <ScoutMap s={s} p={p} report={report} />;
  const canGuide = p.state === 'alive' && !info?.active && !info?.circuit;
  const marked = markedSite(p.id);
  const places = chartSites(world, info?.caches)
    .filter((q) => metres(p, q) < (q.kind === 'hollow' ? field.glade : field.view - 7))
    .sort((a, b) => metres(p, a) - metres(p, b));
  const spent = new Map<string, string>();
  for (const q of places) {
    if (q.cleared) spent.set(q.id, 'Cleared');
    else if (alreadyOpened(q, info?.estate, world.now)) spent.set(q.id, 'Opened');
  }
  const threats = s.enemies.filter((q) => chartThreat(p, q));
  const pins = [
    ...world.holdings.filter((q) => metres(p, q) < field.view),
    ...s.players.filter((q) => q.id !== p.id && metres(p, q) < field.view),
    ...places,
  ];
  const labels = chartLabels(p, pins, threats);
  return (
    <div class="fieldAtlas" role="region" aria-label="Local map">
      <div class="fieldChart">
        <strong>N</strong>
        {pins.map((q) => {
          const Icon = 'kind' in q ? siteIcons[q.kind] : 'owner' in q ? Castle : Users;
          const state =
            q.id === marked
              ? ' guiding'
              : spent.has(q.id)
                ? ' spent'
                : Icon === Castle
                  ? ' home'
                  : Icon === Users
                    ? ' traveler'
                    : '';
          const label = labels.get(q);
          return (
            <div key={q.id} class={'fieldPin' + state} style={chartPoint(p, q)} title={q.name}>
              <Icon />
              {label && <small style={label}>{q.name}</small>}
            </div>
          );
        })}
        {threats.map((q) => (
          <i key={q.id} class={'fieldThreat' + (q.boss >= 0 ? ' boss' : '')} style={chartPoint(p, q)} />
        ))}
        <Navigation
          class="fieldArrow"
          style={{ transform: 'translate(-50%, -50%) rotate(' + (p.yaw - Math.PI / 4) + 'rad)' }}
        />
      </div>
      <div class="fieldLegend">
        <div class="row between">
          <div>
            <h2>{biomes[biomeAt(terrainSeed(world.land), p.x, p.z)].name}</h2>
            <p>
              {Math.round(p.x)} · {Math.round(p.z)} · {field.view} m radius
            </p>
          </div>
          <IconButton title="Close map" onClick={toggleMap}>
            <X />
          </IconButton>
        </div>
        <div class="scroll stack tight">
          {places.map((q) => {
            const { direction, turn } = landmarkBearing(p, q);
            const distance = metres(p, q);
            const status = spent.get(q.id);
            return (
              <button
                type="button"
                class="row between"
                key={q.id}
                disabled={!canGuide || ((distance < 4 || !!status) && q.id !== marked)}
                aria-description={distance + ' m ' + direction}
                aria-label={
                  (q.id === marked ? 'Dismiss guide to ' : status ? status + ' · ' : 'Guide to ') + q.name
                }
                aria-pressed={q.id === marked}
                onClick={() => {
                  guideToLandmark(p, q);
                  toggleMap();
                }}
              >
                <b>
                  {q.id === marked ? <X /> : <Navigation style={{ transform: 'rotate(' + turn + 'rad)' }} />}
                  {q.name}
                </b>
                <span>{status ?? distance + ' m'}</span>
              </button>
            );
          })}
        </div>
        <button class="row" onClick={() => showField('Travel')}>
          <BookOpen />
          Travel and records
        </button>
      </div>
    </div>
  );
}

function Focus({ q, now }: { q: FieldFocus; now: number }) {
  const option = q.list[optionIndex(q)];
  const cycle = q.list.length > 1;
  if (!option) return null;
  return (
    <>
      <small>
        {q.name}
        {q.job
          ? ' · ' + Math.max(0, Math.ceil((q.job - now) / 1000)) + 's'
          : q.maxHp && q.hp !== q.maxHp
            ? ' · ' + Math.ceil((q.hp! * 100) / q.maxHp) + '%'
            : ''}
      </small>
      <div class="trailRow">
        {cycle && (
          <button aria-label="Previous action" onClick={() => switchOption(-1)}>
            <ChevronLeft />
          </button>
        )}
        <button class="trailPrimary" disabled={!!fieldPending.value} onClick={() => chooseAction()}>
          <kbd>{key('use')}</kbd>
          {option.text}
          {option.cost != null && ' · ' + option.cost + ' gold'}
        </button>
        {cycle && (
          <button aria-label="Next action" onClick={() => switchOption(1)}>
            {padActive.value && <kbd>{padKey(fieldButtons(settings.value.pad.indexOf('ready')).next)}</kbd>}
            <ChevronRight />
          </button>
        )}
      </div>
    </>
  );
}
function optionsFor(s: Snapshot, p: Player, e: Estate, focused: boolean, b?: AssaultView) {
  if (p.riding != null || b?.combat || b?.risks.includes('noBuilding') || (b && b.owner !== p.id)) return;
  if (e.castle) return metres(p, e.castle) <= cores[e.castle.level - 1].radius ? 'Build' : undefined;
  if (focused || !claimNearby(s.frontier!, e, p)) return;
  return e.ruins ? 'Reclaim ruins' : 'Found castle';
}
function Shortcuts({
  p,
  free,
  label,
  b,
  focused,
}: {
  p: Player;
  free: boolean;
  label?: string;
  b?: AssaultView;
  focused: boolean;
}) {
  if (b?.combat || (focused && !free)) return null;
  return (
    <div class="trailRow trailExtras">
      {label && (
        <button onClick={beginFieldBuild}>
          <kbd>{key('build')}</kbd>
          <Hammer />
          {label}
        </button>
      )}
      {(!focused || touchUI.value) && !b && (
        <button
          aria-label={p.riding == null ? 'Mount' : 'Dismount'}
          title={p.riding == null ? 'Mount' : 'Dismount'}
          onClick={ride}
        >
          <kbd>{key(padActive.value ? 'ready' : 'relocate')}</kbd>
          <ChessKnight />
          {p.riding != null && 'Dismount'}
        </button>
      )}
      {free && !padActive.value && (
        <button
          aria-label="Castle records"
          title="Castle records"
          onClick={() => showField(b ? 'Siege' : 'Overview')}
        >
          <kbd>{key('target')}</kbd>
          <BookOpen />
        </button>
      )}
    </div>
  );
}
function Context({ s, p }: FieldProps) {
  const w = s.frontier!,
    info = pocket.value?.frontier;
  if (!info || p.state !== 'alive') return null;
  if (reviewOrder.value) return <Review />;
  if (scouting.value) return <AtHorn s={s} e={info.estate} />;
  if (construction.value) return <SiteHud s={s} p={p} />;
  if (info.combat) {
    const prize = info.caches?.find((q) => Math.hypot(p.x - q.x, p.z - q.z) <= roadRules.reach);
    return prize ? (
      <div class="trailPrompt">
        <small>
          {prize.name} · Collect in {info.combat}s
        </small>
      </div>
    ) : null;
  }
  const b = w.assaults.find((q) => q.id === info.active);
  const focus = pocket.value?.promptKind
    ? undefined
    : fieldFocus(w, p, info.estate, me(), info.active, info.caches, info.circuit, chosenMount.value);
  const moving = Math.hypot(p.vx, p.vz) > 0.42;
  const free = !captured.value && !moving;
  const focused = !!focus?.list.length;
  if (!focused && (b?.combat || (moving && !touchUI.value))) return null;
  const label = optionsFor(s, p, info.estate, focused, b);
  if (!focused && !free && !label && !touchUI.value) return null;
  return (
    <div class={'trailPrompt' + (focused ? '' : ' quiet')}>
      {focus && <Focus q={focus} now={w.now} />}
      <Shortcuts p={p} free={free} b={b} label={label} focused={focused} />
    </div>
  );
}
function Vitals({ s, p }: Pick<FieldProps, 's' | 'p'>) {
  const h = p.deck[p.active];
  const fighting =
    !!pocket.value?.frontier?.active ||
    pocket.value?.frontier?.combat ||
    touchAim.value ||
    h.hp < h.maxHp ||
    h.fire ||
    h.reload ||
    h.cooldowns.some((cd) => cd > 0);
  if (!fighting || p.state !== 'alive' || construction.value || scouting.value || reviewOrder.value)
    return null;
  return (
    <>
      {touchUI.value && (
        <div class="abilitiesWrap">
          <AbilityTray player={p} />
        </div>
      )}
      <div class="trailVitals">
        <span>{Math.ceil(h.hp)} HP</span>
        <PowerHud s={s} />
        <div>
          <meter min={0} max={h.maxHp} value={h.hp} aria-label="Health" />
          <meter min={0} max={100} value={h.resource} aria-label="Energy" />
        </div>
        {h.capacity[h.weapon] > 0 && (
          <b>{h.reload ? '…' : h.ammo[h.weapon] + ' / ' + h.capacity[h.weapon]}</b>
        )}
        {touchUI.value ? (
          <TouchReload />
        ) : (
          h.cooldowns.map(
            (cd, i) =>
              cd > 0 && (
                <small key={i}>
                  {key((['skill1', 'skill2', 'skill3', 'skill4', 'ultimate', 'pet'] as const)[i])}{' '}
                  {Math.ceil(cd / 30)}
                </small>
              ),
          )
        )}
      </div>
    </>
  );
}
export function FrontierHud({ s, p }: FieldProps) {
  const w = s.frontier!;
  const biome = biomes[biomeAt(terrainSeed(w.land), p.x, p.z)];
  const arrival = useRef({ biome, until: w.now + 5200 });
  if (arrival.current.biome !== biome) arrival.current = { biome, until: w.now + 5200 };
  const info = pocket.value?.frontier;
  if (mapView.value) {
    arrival.current.until = 0;
    return fieldTab.value ? <Management s={s} p={p} /> : <Atlas s={s} p={p} />;
  }
  return (
    <div
      class="fieldScene"
      role="region"
      aria-label="Open World"
      data-x={Math.round(p.x)}
      data-z={Math.round(p.z)}
      data-mount={p.riding}
      data-riders={s.players.filter((q) => q.riding != null).length}
      data-nearby={s.players.length - 1}
      data-jobs={info?.estate.castle?.jobs.length}
      data-pieces={info?.estate.castle?.parts.length}
      data-touch={touchUI.value ? 'touch' : undefined}
      data-biome={biome.name}
    >
      {!info?.active &&
        w.now < arrival.current.until &&
        (!info?.recent || w.now > info.recent.date + 9500) && (
          <div key={biome.name} class="trailArrival">
            <strong>{biome.name}</strong>
          </div>
        )}
      {p.state === 'dead' && !info?.active && (
        <div class="skyBattle">
          <strong>Back at Greenvale in {Math.ceil(p.timer / 30)} s</strong>
        </div>
      )}
      {info?.circuit && <RaceClock s={s} run={info.circuit} />}
      <Context s={s} p={p} />
      <SiegeHud p={p} s={s} info={info} />
      <Vitals s={s} p={p} />
      <SignatureReveal s={s} />
    </div>
  );
}
