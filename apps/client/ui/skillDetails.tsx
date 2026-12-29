import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ReadonlySignal } from '@preact/signals';
import { abilities, elements } from '../../../packages/content';
import { formatStats, skillCost, skillTree, unlocked, type Hero } from '../../../packages/progression';
import { key } from '../settings';
import { touchUI } from '../play/touchViewport';
import { isBranchTitle, skillTip, type SkillPlan, type Star } from './skillPaths';

export const points = (count: number) => count + (count === 1 ? ' point' : ' points');

export function SkillEffect({ star, hero, plan }: { star: Star; hero: Hero; plan: SkillPlan }) {
  const { node: n, branch: b } = star;
  const tip = skillTip(n);
  const tool = b.tree === 'ability' || b.tree === 'defense';
  const unlock =
    n.unlock &&
    !unlocked(
      hero,
      b.tree === 'defense' ? 'defense' : abilities[b.subject].ultimate ? 'ultimate' : 'ability',
      b.subject,
    );
  const replacing = !plan.active && plan.delta.loss.length > 0;
  return (
    <div class="stack tight skillEffect">
      {unlock && <b class="honey">Unlock {b.name}</b>}
      {n.element && <b class="honey">Convert to {elements[n.element].name}</b>}
      {formatStats(n.stats, n.tree)
        .split(' · ')
        .map((stat) => (
          <b class={stat.startsWith('-') ? 'warn' : 'aqua'}>{stat}</b>
        ))}
      {tip && (
        <p>
          {tip} {n.mobility && !touchUI.value && <kbd>{key(n.mobility)}</kbd>}
        </p>
      )}
      {(tool || b.tree === 'weapon') && <small>Only affects {b.name} when equipped.</small>}
      {!!n.excludes?.length && (
        <small class={replacing ? 'warn' : ''}>
          {replacing ? 'Replaces ' : plan.active ? 'Excludes ' : 'Choose this or '}
          {skillTree[n.excludes[0]].name}.
        </small>
      )}
    </div>
  );
}

export function SkillPrice({ star, plan }: { star: Star; plan: SkillPlan }) {
  const { active, price, extra, delta } = plan;
  return (
    <div class="skillPrice">
      <div>
        <span>Skill cost</span>
        <b>{points(star.node.cost)}</b>
      </div>
      {!active && extra.length > 0 && (
        <div>
          <span>Earlier skills ({extra.length})</span>
          <b>{points(skillCost(extra.map((s) => s.id)))}</b>
        </div>
      )}
      {!active && delta.loss.length > 0 && (
        <div>
          <span>Keystone refund</span>
          <b>−{points(skillCost(delta.loss.map((s) => s.id)))}</b>
        </div>
      )}
      <div class="skillTotal">
        <span>Total to reach</span>
        <b>{points(active ? 0 : price)}</b>
      </div>
    </div>
  );
}

export type HoveredSkill = { star: Star; anchor: HTMLButtonElement; plan: SkillPlan };
export function SkillTooltip({
  hover,
  hero,
}: {
  hover: ReadonlySignal<HoveredSkill | undefined>;
  hero: Hero;
}) {
  const target = hover.value;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!target || !el) return;
    const rect = target.anchor.getBoundingClientRect();
    const area = el.parentElement!.getBoundingClientRect();
    const w = el.offsetWidth,
      h = el.offsetHeight;
    const right = rect.right - area.left + 12,
      left = rect.left - area.left - w - 12;
    const x = right + w + 8 <= area.width ? right : left;
    let y = rect.top - area.top + (rect.height - h) / 2;
    if (x < 8)
      y = rect.top - area.top > area.height / 2 ? rect.top - area.top - h - 10 : rect.bottom - area.top + 10;
    el.style.left = Math.max(8, Math.min(x, area.width - w - 8)) + 'px';
    el.style.top = Math.max(8, Math.min(y, area.height - h - 8)) + 'px';
    target.anchor.setAttribute('aria-describedby', el.id);
    return () => target.anchor.removeAttribute('aria-describedby');
  }, [target]);
  if (!target) return null;
  const { star, plan } = target;
  const { node, branch } = star;

  return (
    <div class="skillTooltip" id="skillTooltip" role="tooltip" ref={box} style={{ '--tone': star.color }}>
      <div class="kicker">
        {isBranchTitle(node) ? branch.focus : branch.name}
        {node.excludes?.length ? ' · Keystone' : ''}
      </div>
      <h3>{node.name}</h3>
      <div class="branchFocus">{branch.summary}</div>
      <SkillEffect star={star} hero={hero} plan={plan} />
      <SkillPrice star={star} plan={plan} />
      {plan.active && (
        <small class="aqua">{hero.skills.includes(node.id) ? 'Already learned' : 'In your plan'}</small>
      )}
      {plan.shortfall > 0 && (
        <small class="warn">
          {plan.shortfall} more {plan.shortfall === 1 ? 'point' : 'points'} needed
        </small>
      )}
    </div>
  );
}
