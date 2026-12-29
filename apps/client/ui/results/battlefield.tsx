import type { Snapshot } from '../../../../packages/sim/types';
import { layout } from '../../../../packages/content/layout';
import { fieldDrawing } from '../../play/fieldDrawing';
import { battlefield, defenses } from '../../../../packages/content';
import { fmt } from '../common';

type HeatProps = { map: number; state: number; heat: number[] };
function Terrain({ scene, project }: { scene: ReturnType<typeof layout>; project: (n: number) => number }) {
  const b = scene.bounds;
  const sectors = Array.from({ length: 17 }, (_, i) => 14 + (i * 372) / 16);
  return (
    <>
      <rect x="14" y="14" width="372" height="372" fill="url(#rdSlate)" />
      {sectors.map((x) => (
        <path
          key={x}
          d={'M ' + x + ' 14V386 M14 ' + x + ' H386'}
          stroke="#acbddf"
          stroke-opacity=".16"
          fill="none"
          stroke-width=".8"
        />
      ))}
      {scene.water.map((o, i) => (
        <rect
          key={i}
          x={project(o.x - o.w / 2)}
          y={project(-o.z - o.d / 2)}
          width={(o.w * 186) / b}
          height={(o.d * 186) / b}
          fill="#399db3"
          fill-opacity=".52"
        />
      ))}
      {scene.solids.map(
        (o, i) =>
          !(o.indoor && o.kind === 'roof') && (
            <rect
              key={i}
              x={project(o.x - o.w / 2)}
              y={project(-o.z - o.d / 2)}
              width={(o.w * 186) / b}
              height={(o.d * 186) / b}
              rx="1"
              fill={o.approach ? '#ebbf89' : '#627997'}
              fill-opacity={o.approach ? 0.5 : 0.29}
              stroke="#71819c"
              stroke-opacity=".4"
              stroke-width=".8"
            />
          ),
      )}
      {scene.lanes.map((lane, i) => (
        <polyline
          key={i}
          points={lane.map((p) => project(p.x) + ',' + project(-p.z)).join(' ')}
          fill="none"
          stroke="#eecaa2"
          stroke-opacity=".71"
          stroke-width="2.2"
          stroke-dasharray="4 3"
        />
      ))}
    </>
  );
}
function Heat({ stage }: { stage: HeatProps }) {
  const max = Math.max(1, ...stage.heat);
  const marks = stage.heat.map((n, i) => ({ n, i })).filter((c) => c.n > 0);
  return (
    <>
      {marks.map(({ n, i }) => {
        const power = Math.sqrt(n / max);
        return (
          <circle
            key={i}
            cx={14 + (((i % 16) + 0.5) * 372) / 16}
            cy={386 - ((Math.floor(i / 16) + 0.5) * 372) / 16}
            r={13 + power * 29}
            fill="url(#rdHeat)"
            opacity={0.32 + power * 0.65}
          >
            <title>{n} defeated</title>
          </circle>
        );
      })}
    </>
  );
}
export function Field({
  s,
  stage,
  pick,
  kind,
}: {
  s: Snapshot;
  stage: HeatProps;
  pick: string;
  kind?: number;
}) {
  const scene = layout(stage.map, s.config.seed, stage.state, s.config.mode);
  const b = scene.bounds;
  const project = (n: number) => 200 + (n * 186) / b;
  const { floor, edge } = fieldDrawing(scene);
  const transform = 'translate(200 200) scale(' + 186 / b + ')';
  const towers = stage.map === s.map ? s.towers.filter((t) => !t.temporary && t.owner === pick) : [];
  return (
    <svg
      viewBox="0 0 400 400"
      class="rdField"
      role="img"
      aria-label={
        'Kill density in ' +
        battlefield(stage.map, s.config.mode).name +
        '. ' +
        fmt(stage.heat.reduce((n, count) => n + count, 0)) +
        ' enemies defeated.'
      }
    >
      <defs>
        <radialGradient id="rdHeat">
          <stop stop-color="#fff5a3" />
          <stop offset=".46" stop-color="#ff9139" stop-opacity=".85" />
          <stop offset="1" stop-color="#fa5143" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="rdSlate" x2="0" y2="1">
          <stop stop-color="#142440" />
          <stop offset="1" stop-color="#0b1326" />
        </linearGradient>
        <clipPath id="rdTerrain">
          <path d={floor} transform={transform} />
        </clipPath>
      </defs>
      <g clip-path="url(#rdTerrain)">
        <Terrain scene={scene} project={project} />
        <Heat stage={stage} />
        {towers
          .filter((t) => t.kind === kind)
          .map((t) => (
            <circle
              key={t.id}
              cx={project(t.x)}
              cy={project(-t.z)}
              r={(t.range * 186) / b}
              fill="#62f3ed"
              fill-opacity=".055"
              stroke="#62f3ed"
              stroke-opacity=".36"
              stroke-width="1.6"
            />
          ))}
        {towers.map((t) => (
          <circle
            key={t.id}
            cx={project(t.x)}
            cy={project(-t.z)}
            r={t.kind === kind ? 5 : 3.4}
            fill={t.kind === kind ? '#fff5b4' : '#62f3ed'}
            stroke="#101c33"
            stroke-width="1.6"
          >
            <title>{defenses[t.kind].name + ' · ' + fmt(t.damage) + ' damage'}</title>
          </circle>
        ))}
        {scene.objectives.map((p, i) => (
          <path
            key={i}
            d="M0 -9 7 0 0 9 -7 0Z"
            fill="#ddfbff"
            stroke="#50dbf5"
            stroke-width="2.5"
            transform={'translate(' + project(p.x) + ' ' + project(-p.z) + ')'}
          />
        ))}
      </g>
      <path
        d={edge}
        transform={transform}
        fill="none"
        stroke="#d7bb79"
        stroke-width={(1.5 * b) / 186}
        stroke-linecap="round"
      />
      {scene.lanes.map(([p], i) => (
        <rect
          key={i}
          x={project(p.x) - 4}
          y={project(-p.z) - 4}
          width="8"
          height="8"
          fill="#ff896c"
          stroke="#412d43"
          stroke-width="1.8"
        />
      ))}
    </svg>
  );
}
