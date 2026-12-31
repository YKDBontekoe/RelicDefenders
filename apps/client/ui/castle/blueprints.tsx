import { useState, useMemo } from 'preact/hooks';
import { Pencil, Save, Trash2 } from 'lucide-preact';
import { castleRules, specification } from '../../../../packages/content/frontier/rules';
import type { Blueprint, Estate } from '../../../../packages/content/frontier/estate';
import { availablePlans, quotePlan, rebuildIssue } from '../../play/fieldPlans';
import { me } from '../../store';
import { review } from '../../play/fieldActions';
import { frontier } from '../../net';
import { Button, fmt } from '../common';

function Footprint({ plan }: { plan: Blueprint }) {
  const drawing = useMemo(() => {
    const colors = ['#d0b882', '#70dfc7', '#c28462', '#a1bdeb', '#a6c76f', '#efcd61'];
    const paths = colors.map(() => [] as string[]);
    for (const p of plan.pieces) {
      const { w, d, group } = specification(p);
      const index = p.defense
        ? 1
        : ['Structure', 'Fortification', 'Interior', 'Facility', 'Production', 'Prize'].indexOf(group);
      const dx = (Math.cos(p.yaw) * w) / 2,
        dz = (Math.sin(p.yaw) * w) / 2;
      const side = (Math.sin(p.yaw) * d) / 2,
        rise = (Math.cos(p.yaw) * d) / 2;
      const a = p.x - dx - side,
        b = -p.z - dz + rise;
      paths[index].push(
        'M' +
          a +
          ',' +
          b +
          'l' +
          2 * dx +
          ',' +
          2 * dz +
          ' ' +
          2 * side +
          ',' +
          -2 * rise +
          ' ' +
          -2 * dx +
          ',' +
          -2 * dz +
          'z',
      );
    }
    return paths.map((row, i) => (
      <path key={i} d={row.join('')} fill={colors[i]} stroke="#142322" stroke-width=".08" />
    ));
  }, [plan]);
  const r = plan.radius + 1;
  return (
    <svg
      role="img"
      aria-label="Blueprint preview from above"
      class="fieldDraft"
      viewBox={[-r, -r, r * 2, r * 2].join(' ')}
    >
      <circle r={plan.radius} fill="#07162888" stroke="#f4d28a" stroke-width=".3" />
      <path d={'M-' + r + ' 0H' + r + 'M0 -' + r + 'V' + r} stroke="#71b8c645" stroke-width=".25" />
      {drawing}
      <circle r="1.8" fill="#ffdd86" />
    </svg>
  );
}
function SelectedPlan({ e, plan, pre }: { e: Estate; plan: Blueprint; pre: boolean }) {
  const profile = me();
  const { price, seconds, unavailable, quantities } = useMemo(
    () => quotePlan(plan, profile),
    [plan, profile],
  );
  const [name, rename] = useState(plan.name);
  const issue = rebuildIssue(e.castle, plan, profile, price, unavailable);
  function rebuild() {
    review(
      'Rebuild ' + plan.name + '?',
      'Spend ' +
        fmt(price) +
        ' gold on ' +
        plan.pieces.length +
        ' pieces. Builders will construct the full design in order.',
      'Rebuild',
      () => frontier({ type: 'rebuild', id: pre ? 'preSiege' : plan.id, limit: price, confirm: true }),
    );
  }
  return (
    <div class="fieldPlan">
      <Footprint plan={plan} />
      <div class="stack">
        <h3>{plan.name}</h3>
        <p>
          Core level {plan.level} · {plan.radius} m radius · {plan.height} m height
        </p>
        <b>
          {plan.pieces.length} components · {fmt(seconds)} builder seconds
        </b>
        <small>{quantities.map(([kind, count]) => count + ' × ' + kind).join(' · ')}</small>
        <Button disabled={!!issue} onClick={rebuild} accent="gold">
          Rebuild {unavailable ? '' : '· ' + fmt(price) + ' gold'}
        </Button>
        {issue && <small class="honey">{issue}</small>}
        {plan.id > 0 && (
          <div class="row wrap">
            <input
              maxLength={30}
              aria-label="Rename blueprint"
              value={name}
              onInput={(event) => rename(event.currentTarget.value)}
            />
            <Button
              disabled={!name.trim() || name === plan.name}
              onClick={() => frontier({ type: 'renamePlan', id: plan.id, name })}
            >
              <Pencil />
              Rename
            </Button>
            <Button
              accent="red"
              onClick={() =>
                review(
                  'Delete ' + plan.name + '?',
                  'This removes the saved design. Your castle stays intact.',
                  'Delete',
                  () => frontier({ type: 'deletePlan', id: plan.id, confirm: true }),
                )
              }
            >
              <Trash2 />
              Delete
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
export function Plans({ e }: { e: Estate }) {
  const [name, set] = useState(''),
    [chosen, select] = useState(-1);
  const plans = availablePlans(e);
  const current = plans[chosen] ?? plans[0];
  return (
    <>
      <p>
        Save your layout, heroes and upgrades. Each rebuild uses new materials and the current gold prices.
      </p>
      <div class="row wrap">
        <input
          placeholder="Design name"
          aria-label="Design name"
          value={name}
          maxLength={30}
          onInput={(event) => set(event.currentTarget.value)}
        />
        <Button
          accent="teal"
          disabled={!name.trim() || !e.castle?.parts.length || e.plans.length >= castleRules.plans}
          onClick={() => frontier({ type: 'savePlan', name }, () => set(''))}
        >
          <Save />
          Save layout
        </Button>
        <small>
          {e.plans.length} / {castleRules.plans} saved
        </small>
      </div>
      {plans.length > 0 ? (
        <>
          <div class="fieldFilters">
            {plans.map((plan, i) => (
              <button key={i} aria-pressed={plan === current} onClick={() => select(i)}>
                {plan.name}
              </button>
            ))}
          </div>
          <SelectedPlan
            key={current === e.beforeSiege ? 'pre' : current.id}
            e={e}
            plan={current}
            pre={current === e.beforeSiege}
          />
        </>
      ) : (
        <p>
          Your first layout will appear here automatically. A separate copy protects your design before every
          siege.
        </p>
      )}
    </>
  );
}
