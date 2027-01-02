import { useMemo } from 'preact/hooks';
import { X } from 'lucide-preact';
import { compass } from '../../../../packages/content/frontier/siege';
import { maps, enemyById } from '../../../../packages/content';
import { type ScoutingReport, siegeScale, siegeFootprints } from '../../play/siegeChart';
import { toggleMap } from '../../play/controls';
import { chartThreat } from '../../play/wayfinding';
import { IconButton } from '../common';
import type { FieldProps } from '../frontier';

type Props = FieldProps & { report: ScoutingReport };

function FloorPlan({ report }: Pick<Props, 'report'>) {
  const paths = useMemo(() => siegeFootprints(report.keep.parts), [report.keep.parts]);
  return (
    <g stroke="#12212d" stroke-width=".215" stroke-linejoin="round">
      <path d={paths.walls} fill="#dfceac" />
      <path d={paths.building} fill="#96a8b7" fill-opacity=".4" stroke-dasharray=".46 .26" />
      <path class="scoutWeapons" d={paths.weapons} fill="#63ebce" />
      <path d={paths.broken} fill="#ff9859" />
    </g>
  );
}

function Overview({ s, p, report }: Props) {
  const { keep, bearings } = report;
  const { project, visible, radius, range, fire } = siegeScale(keep, p);
  const local = project(p);
  const unit = range / 100;
  const headings = bearings.map((i) => compass[i]).join(', ');
  return (
    <div class="fieldChart">
      <strong>N</strong>
      <svg
        viewBox={[-range, -range, range * 2, range * 2].join(' ')}
        class="scoutDiagram"
        role="img"
        aria-label={'Castle plan. Attackers from ' + headings + '.'}
      >
        <circle
          r={radius}
          stroke="#ac9c72"
          stroke-width={unit * 0.67}
          fill="#0a1a28"
          fill-opacity=".64"
          stroke-dasharray={unit * 3 + ' ' + unit * 1.6}
        />
        {bearings.map((i) => {
          const { x, y } = fire(i);
          return (
            <g
              key={i}
              class="scoutFire"
              data-tip={'Signal fire · ' + compass[i]}
              transform={`translate(${x} ${y}) rotate(${45 * i}) scale(${unit})`}
            >
              <path d="M-17 -2 Q0 -11 17 -2 L0 33Z" fill="#ff8c43" opacity=".145" />
              <path d="M-8 -4 0 0 8 -4 0 7Z" fill="#ff884b" stroke="#351408" stroke-width=".75" />
              <path d="M-5 5 0 9 5 5 0 14Z" fill="#ffdb92" />
            </g>
          );
        })}
        <FloorPlan report={report} />
        <path
          d="M0 -5.2 4.3 0 0 5.2 -4.3 0Z"
          fill="#ffce5f"
          stroke="#fff1ba"
          stroke-width=".8"
          transform={'scale(' + Math.max(unit, 0.43) + ')'}
        />
        {s.enemies
          .filter((e) => chartThreat(p, e) && visible(e))
          .map((e) => {
            const { x, y } = project(e);
            return (
              <circle
                key={e.id}
                cx={x}
                cy={y}
                r={unit * (e.boss >= 0 ? 3.5 : e.elite ? 2.23 : 1.55)}
                stroke={e.boss >= 0 ? '#ffe9b7' : '#6e1226'}
                stroke-width={unit * 0.5}
                fill="#ff6364"
              />
            );
          })}
        {s.players
          .filter((q) => q.id !== p.id && q.state === 'alive' && visible(q))
          .map((q) => {
            const { x, y } = project(q);
            return (
              <circle
                key={q.id}
                cx={x}
                cy={y}
                r={unit * 2.35}
                fill="#93ccff"
                stroke="#102838"
                stroke-width={unit * 0.95}
              />
            );
          })}
        <path
          d="M 0 -7 4.3 4.4 0 2.6 -4.3 4.4Z"
          fill="#f3fffe"
          stroke="#052438"
          stroke-width="1.05"
          transform={`translate(${local.x} ${local.y}) rotate(${(p.yaw * 180) / Math.PI}) scale(${unit})`}
        />
      </svg>
    </div>
  );
}

/** Same optional map and close control as the road atlas, scoped to this defense. */
export function ScoutMap(props: Props) {
  const { wave, battle, plan, keep, bearings } = props.report;
  const boss = plan.boss >= 0 ? maps[plan.boss].boss : undefined;
  const count = battle?.combat ? battle.enemies + ' left' : plan.count + ' expected';
  return (
    <div class="fieldAtlas" role="region" aria-label="Local map">
      <Overview {...props} />
      <div class="fieldLegend">
        <div class="row between">
          <div>
            <h2>
              {battle?.combat ? 'Defending' : 'Scout'} · Wave {wave}
            </h2>
            <p>
              {count} · {bearings.map((i) => compass[i]).join(' / ')}
            </p>
          </div>
          <IconButton title="Close map" onClick={toggleMap}>
            <X />
          </IconButton>
        </div>
        <div class="scroll stack tight scoutLegend">
          <div>
            <b>Core {Math.ceil((keep.hp / keep.maxHp) * 100)}%</b> · {keep.hp} / {keep.maxHp} HP
          </div>
          <div>
            <span class="scoutWeapon">Defenses</span> · <span class="scoutBreach">Half health or less</span>
          </div>
          {boss && (
            <strong>
              {plan.major ? 'Major boss' : 'Boss'} · {boss}
            </strong>
          )}
          {plan.types.length > 0 && <div>{plan.types.map((i) => enemyById[i].name).join(' · ')}</div>}
        </div>
      </div>
    </div>
  );
}
