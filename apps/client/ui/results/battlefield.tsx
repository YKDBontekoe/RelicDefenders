import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TargetedPointerEvent, TargetedWheelEvent } from 'preact';
import { ChessRook, Diamond, Minus, Plus, RotateCcw, RotateCw, Route, Scan } from 'lucide-preact';
import type { Player, Snapshot, Tower } from '../../../../packages/sim/types';
import { layout } from '../../../../packages/content/layout';
import { battlefield, defenses } from '../../../../packages/content';
import { ModeId } from '../../../../packages/content/ids';
import type { View } from '../../render/core/api';
import { killDensity } from '../../render/world/killDensity';
import { view } from '../../store';
import { fmt, useScene } from '../common';
import { Preview } from '../preview';
import { HeatLegend, useHeatProbe } from './heat';
import './battlefield.css';

const home = { yaw: -0.235, pitch: 0.1, zoom: 1 };
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
type Touch = TargetedPointerEvent<HTMLDivElement>;
function useMapCamera() {
  const [pose, set] = useState(home);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  useLayoutEffect(() => {
    const clear = () => pointers.current.clear();
    window.addEventListener('blur', clear);
    window.addEventListener('resize', clear);
    return () => {
      window.removeEventListener('blur', clear);
      window.removeEventListener('resize', clear);
    };
  }, []);
  const rotate = (yaw: number, pitch = 0) =>
    set((p) => ({ ...p, yaw: p.yaw + yaw, pitch: clamp(p.pitch + pitch, -0.38, 0.52) }));
  const zoom = (factor: number) => set((p) => ({ ...p, zoom: clamp(p.zoom * factor, 0.75, 2.5) }));
  const release = (e: Touch) => pointers.current.delete(e.pointerId);
  const events = {
    onPointerDown(e: Touch) {
      if (e.button !== 0 || e.target !== e.currentTarget || pointers.current.size >= 2) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerMove(e: Touch) {
      const p = pointers.current.get(e.pointerId);
      if (!p) return;
      const other = [...pointers.current.values()].find((q) => p !== q);
      if (other) {
        const before = Math.hypot(p.x - other.x, p.y - other.y);
        if (before > 1) zoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / before);
      } else rotate((e.clientX - p.x) * 0.008, (p.y - e.clientY) * 0.006);
      p.x = e.clientX;
      p.y = e.clientY;
    },
    onLostPointerCapture: release,
    onPointerCancel: release,
    onPointerUp: release,
    onWheel(e: TargetedWheelEvent<HTMLDivElement>) {
      if (e.ctrlKey || e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      zoom(Math.exp(clamp(-e.deltaY * 0.002, -0.25, 0.25)));
    },
  };
  return { pose, rotate, zoom, reset: () => set(home), events };
}

function CameraTools({ camera }: { camera: ReturnType<typeof useMapCamera> }) {
  const actions = [
    ['Rotate left', RotateCcw, () => camera.rotate(-Math.PI / 8)],
    ['Rotate right', RotateCw, () => camera.rotate(Math.PI / 8)],
    ['Zoom out', Minus, () => camera.zoom(0.8)],
    ['Zoom in', Plus, () => camera.zoom(1.25)],
    ['Reset camera', Scan, camera.reset],
  ] as const;
  return (
    <div class="rdCameraTools">
      {actions.map(([label, Icon, click]) => (
        <button key={label} aria-label={label} title={label} onClick={click}>
          <Icon />
        </button>
      ))}
    </div>
  );
}

const layers = { gates: true, routes: true, hearts: true, defenses: true, heat: true };
type Layer = keyof typeof layers;
function Legend({
  shown,
  toggle,
  survival,
  final,
  peak,
}: {
  shown: typeof layers;
  toggle: (key: Layer) => void;
  survival: boolean;
  final: boolean;
  peak: number;
}) {
  const items = [
    ['gates', 'Gate', Diamond],
    ['routes', 'Routes', Route],
    ['hearts', 'Heartstone', Diamond],
    ['defenses', 'Defense', ChessRook],
  ] as const;
  return (
    <div class="rdMapLegend" role="group" aria-label="Battlefield layers">
      {items.map(([key, name, Icon]) => {
        if (survival && (key === 'routes' || key === 'hearts')) return null;
        if (!final && key === 'defenses') return null;
        return (
          <button
            key={key}
            class={key}
            title={name}
            aria-label={name}
            aria-pressed={shown[key]}
            onClick={() => toggle(key)}
          >
            <Icon /> <span>{name}</span>
          </button>
        );
      })}
      <HeatLegend peak={peak} shown={shown.heat} toggle={() => toggle('heat')} />
    </div>
  );
}

function TowerPin({
  tower,
  owner,
  focused,
  select,
}: {
  tower: Tower;
  owner?: string;
  focused: boolean;
  select: () => void;
}) {
  const label =
    defenses[tower.kind].name + ' · Tier ' + tower.tier + ' · ' + (owner ?? tower.ownerName ?? 'Ally');
  return (
    <button
      class="rdMapPin rdTowerPin"
      data-pin="world"
      aria-label={label}
      title={label}
      aria-pressed={focused}
      onClick={select}
    >
      <ChessRook aria-hidden="true" />
    </button>
  );
}

function RegionPicker({
  stages,
  index,
  activity,
  onChange,
}: {
  stages: { map: number }[];
  index: number;
  activity: number;
  onChange: (i: number) => void;
}) {
  if (stages.length === 1) return null;
  return (
    <select
      aria-label="Battlefield region"
      value={index}
      onChange={(e) => onChange(Number(e.currentTarget.value))}
    >
      {stages.map((region, i) => (
        <option key={i} value={i}>
          {i + 1} · {battlefield(region.map, activity).name}
        </option>
      ))}
    </select>
  );
}

function useReportScene(scene: Extract<View, { mode: 'world' }>) {
  useLayoutEffect(
    () => () => {
      const current = view.peek();
      if (current?.mode === 'world' && current.scout?.report) view.value = undefined;
    },
    [],
  );
  useScene(scene);
}

type BattlefieldProps = { s: Snapshot; player: Player; kind?: number };
export function Battlefield({ s, player, kind }: BattlefieldProps) {
  const camera = useMapCamera();
  const [stageIndex, change] = useState(s.previousMaps?.length ?? 0);
  const [shown, show] = useState(layers);
  const [gate, chooseGate] = useState(-1);
  const [selected, select] = useState<number>();
  const stages = [...(s.previousMaps ?? []), s];
  const stage = stages[stageIndex] ?? s;
  const final = stage === s;
  const activity = s.activity ?? s.config.mode;
  const survival = activity === ModeId.Survival;
  const { seed } = s.config;
  const { map, state } = stage;
  const scene = useMemo(() => layout(map, seed, state, activity), [map, seed, state, activity]);
  const density = useMemo(() => killDensity(stage.heat), [stage.heat]);
  const probe = useHeatProbe(shown.heat && density.peak ? stage.heat : undefined);
  const towers = final && shown.defenses ? s.towers.filter((t) => !t.temporary) : [];
  const tower = towers.find((t) => t.id === selected);
  const coverage = tower
    ? [tower.id]
    : towers.filter((t) => t.owner === player.id && t.kind === kind).map((t) => t.id);
  const hearts = shown.hearts && !survival;
  useLayoutEffect(() => select(undefined), [player.id, kind]);
  useReportScene({
    mode: 'world',
    selected: map,
    yaw: camera.pose.yaw,
    pitch: camera.pose.pitch,
    scout: {
      gate,
      state,
      survival,
      activity,
      report: {
        seed,
        zoom: camera.pose.zoom,
        liftStep: final ? s.liftStep : undefined,
        routes: shown.routes,
        hearts,
        heat: shown.heat ? density.levels : undefined,
        towers,
        coverage,
      },
    },
  });
  const toggle = (key: Layer) => {
    if (key === 'gates' || key === 'routes') chooseGate(-1);
    if (key === 'defenses') select(undefined);
    show({ ...shown, [key]: !shown[key] });
  };
  return (
    <div class="rdFieldHolder">
      <div class="rdMapViewport" {...camera.events} {...probe.events}>
        <Preview />
        {probe.readout}
        {scene.lanes.map((_, i) => (
          <button
            key={i}
            class="rdMapPin rdGatePin"
            data-pin="world"
            aria-label={'Gate ' + (i + 1)}
            hidden={!shown.gates}
            aria-pressed={gate === i}
            onClick={() => {
              chooseGate(gate === i ? -1 : i);
              show({ ...shown, routes: true });
            }}
          >
            <span>{i + 1}</span>
          </button>
        ))}
        <div class="rdMapTowers" data-focused={!!coverage.length}>
          {towers.map((t) => (
            <div key={t.id} data-owner={t.owner === player.id}>
              <TowerPin
                tower={t}
                focused={coverage.includes(t.id)}
                owner={s.players.find((p) => p.id === t.owner)?.name}
                select={() => select(selected === t.id ? undefined : t.id)}
              />
            </div>
          ))}
        </div>
        {hearts &&
          scene.objectives.map((_, i) => (
            <span key={i} data-pin="world" class="rdMapPin rdHeartPin" aria-label={'Heartstone ' + (i + 1)}>
              <Diamond />
            </span>
          ))}
        <div class="rdMapTools">
          <RegionPicker
            stages={stages}
            index={stageIndex}
            activity={activity}
            onChange={(i) => {
              change(i);
              chooseGate(-1);
              select(undefined);
              camera.reset();
            }}
          />
          <CameraTools camera={camera} />
        </div>
        {!final && <div class="rdMapCaption">Defense positions available in the final region only</div>}
        {tower && (
          <div class="rdMapCaption">
            {defenses[tower.kind].name} · Tier {tower.tier} · {tower.range.toFixed(1)} m · {fmt(tower.kills)}{' '}
            kills
          </div>
        )}
        {final && shown.defenses && kind !== undefined && !coverage.length && (
          <div class="rdMapCaption">
            No surviving {defenses[kind].name} for {player.name}
          </div>
        )}
      </div>
      <Legend shown={shown} final={final} survival={survival} toggle={toggle} peak={density.peak} />
    </div>
  );
}
