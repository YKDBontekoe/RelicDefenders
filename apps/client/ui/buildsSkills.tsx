import { useMemo, useState } from 'preact/hooks';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Waypoints,
  X,
} from 'lucide-preact';
import { weapons, abilities, defenses } from '../../../packages/content';
import {
  buildHero,
  masteryRequired,
  proficiency,
  resetUnavailable,
  pointRules,
  pointSources,
  skillBudget,
  skillCost,
  skillDelta,
  skillPreview,
  skillTree,
  treeCost,
  unlocked,
  type Hero,
  type Skill,
} from '../../../packages/progression';
import { touchUI } from '../play/touchViewport';
import { act, ask, me, selectedHero, working } from '../store';
import { Art, Bar, Button, Header, HeroChoice, IconButton, Panel } from './common';
import { Training, useSource } from './buildsCommon';
import {
  isBranchTitle,
  findSkills,
  layoutSkills,
  pathBonuses,
  planPath,
  planSkill,
  type Branch,
  type PathPlan,
  type Star,
} from './skillPaths';
import { SkillEffect, SkillPrice, points } from './skillDetails';
import { SkillTree } from './skillMap';
import { glyph } from './skillIcons';
import { MoveInfo } from './techniques';
import './skillWeb.css';

function Assign({ h, b }: { h: Hero; b: Branch }) {
  const defense = b.tree === 'defense';
  const ult = b.tree === 'ability' && abilities[b.subject].ultimate;
  const kind = defense ? 'defense' : ult ? 'ultimate' : 'ability';
  const tools = defense ? h.defenses : ult ? [h.ultimate] : h.abilities;
  const [slot, pick] = useState(0);
  const k = ult ? 0 : slot;
  const available = unlocked(h, kind, b.subject);
  const item = defense ? defenses[b.subject] : abilities[b.subject];
  return (
    <div class="stack tight">
      <small>{'du' in item ? item.cost + ' mana · ' + item.du + ' DU' : item.cooldown + 's cooldown'}</small>
      {available ? (
        <div class="row">
          <select
            class="grow"
            aria-label="Tool slot"
            value={k}
            onChange={(e) => pick(+e.currentTarget.value)}
          >
            {tools.map((i, n) => (
              <option value={n}>
                {ult ? 'Ultimate' : n + 1} · {defense ? defenses[i].name : abilities[i].name}
              </option>
            ))}
          </select>
          <Button
            accent="teal"
            disabled={working.value || tools[k] === b.subject}
            onClick={() =>
              void act({ type: 'tool', hero: h.id, slot: k, id: b.subject, kind }, 'Loadout updated')
            }
          >
            {tools[k] === b.subject ? 'Equipped' : tools.includes(b.subject) ? 'Swap' : 'Equip'}
          </Button>
        </div>
      ) : (
        <small class="honey">
          Learn {b.nodes[0].name} and apply skills to equip {b.name}.
        </small>
      )}
    </div>
  );
}
function PointTotal({ cost, total, full }: { cost: number; total: number; full: number }) {
  return (
    <>
      <h3>
        {total - cost} / {total} points left
      </h3>
      <Bar val={total - cost} max={total} color="gold" />
      <small>
        Tree {(Math.floor((cost / full) * 1000) / 10).toFixed(1)}% complete · {cost} /{' '}
        {full.toLocaleString('en-US')} points
      </small>
    </>
  );
}
function LearnPath({ path, learn }: { path: PathPlan; learn: (skills: number[]) => void }) {
  if (path.count < 2) return null;
  return (
    <Button onClick={() => learn(path.next)}>
      <Waypoints />
      Learn path · {points(path.price)}
    </Button>
  );
}
function Sources({ h }: { h: Hero }) {
  const p = me();
  const { level, milestones, prestige, mastery, veteran } = pointSources(p, h);
  const next = (Math.floor(h.level / pointRules.milestoneLevels) + 1) * pointRules.milestoneLevels;
  const rows: [string, number, string][] = [
    ['Hero level', level, h.level < 100 ? '1 point per level' : 'Complete'],
    ['Milestones', milestones, h.level < 100 ? pointRules.milestone + ' more at level ' + next : 'Complete'],
    ['Prestige', prestige, pointRules.prestige + ' points per rank, kept for good'],
    [
      'Account mastery',
      mastery,
      veteran ? pointRules.mastery + ' points per rank' : 'Counts from level 100 onward',
    ],
  ];
  return (
    <details class="pointSources">
      <summary tabIndex={0}>How to earn points</summary>
      <div class="stack tight">
        {rows.map(([name, amount, hint]) => (
          <div class="row">
            <span class="grow">
              <b>{name}</b>
              <small>{hint}</small>
            </span>
            <b class="honey">{amount}</b>
          </div>
        ))}
      </div>
    </details>
  );
}
function Mastery() {
  const p = me();
  return (
    <details>
      <summary tabIndex={0}>Account mastery · {p.mastery}</summary>
      <div class="stack tight">
        <small>
          {p.masteryXp} / {masteryRequired} XP
        </small>
        <Bar val={p.masteryXp} max={masteryRequired} />
        <small>
          +{Math.min(10, p.mastery * 0.25)}% health, weapon and defense damage. Bonus caps at mastery 40.
        </small>
      </div>
    </details>
  );
}
function SkillEditor({ hero: h }: { hero: Hero }) {
  const p = me(),
    entry = useSource();
  const map = useMemo(() => layoutSkills(h.classId), [h.classId]);
  const [filter, setFilter] = useState(entry?.category === 'Defenses' ? entry.name : '');
  const matches = useMemo(() => findSkills(map, filter), [map, filter]);
  const [n, pick] = useState<Skill>(() => matches[0] ?? skillTree[h.skills.at(-1) ?? 0]);
  const [focus, setFocus] = useState<Star | undefined>(() =>
    matches.length || h.skills.length ? map.stars.get(n.id) : undefined,
  );
  const [expanded, expand] = useState(false);
  const [draft, setDraft] = useState<number[]>(h.skills);
  const selected = map.stars.get(n.id)!;
  const b = selected.branch;
  const Icon = glyph(n);
  const current = matches.indexOf(n);
  const jump = (node: Skill) => {
    pick(node);
    setFocus({ ...map.stars.get(node.id)! });
  };
  const search = (s: string) => {
    setFilter(s);
    const match = findSkills(map, s)[0];
    if (match) jump(match);
  };
  const step = (by: number) =>
    jump(matches[((current < 0 && by < 0 ? 0 : current) + by + matches.length) % matches.length]);
  const total = skillBudget(p, h);
  const plan = planSkill(h, draft, n, total);
  const { active, next, delta, price, shortfall, extra } = plan;
  const validation = skillPreview(h, next, total);
  const cost = skillCost(draft);
  const revision = skillDelta(h.skills, draft);
  const changed = revision.gain.length + revision.loss.length > 0;
  const preview = { ...h, skills: draft, abilities: [...h.abilities], defenses: [...h.defenses] };
  resetUnavailable(preview);
  const resets = [
    ...h.defenses.flatMap((v, i) => (preview.defenses[i] !== v ? [defenses[v].name] : [])),
    ...h.abilities.flatMap((v, i) => (preview.abilities[i] !== v ? [abilities[v].name] : [])),
    ...(h.ultimate === preview.ultimate ? [] : [abilities[h.ultimate].name]),
  ];
  const commit = () => {
    const count = (skills: Skill[]) => skills.length + (skills.length === 1 ? ' skill' : ' skills');
    const report = [
      'This build uses ' + cost + ' of ' + total + ' points.',
      revision.gain.length && 'Learn ' + count(revision.gain) + '.',
      revision.loss.length && 'Refund ' + count(revision.loss) + '.',
      resets.length && '\nReplace locked tools with native ones · ' + resets.join(', '),
    ]
      .filter(Boolean)
      .join(' ');
    ask(
      'Apply ' + h.name + '’s build?',
      report,
      'Apply skills',
      () =>
        void act({ type: 'skills', hero: h.id, skills: draft }, 'Skills applied').then((profile) => {
          if (profile) setDraft(profile.heroes.find((v) => v.id === h.id)!.skills);
        }),
    );
  };
  const changes = (label: string, values: Skill[], style: string) =>
    values.length ? (
      <div class="stack tight">
        <h4 class={style}>
          {label} · {values.length}
        </h4>
        {values.map((node) => (
          <div>
            <b>{isBranchTitle(node) ? node.name : node.branch + ' · ' + node.name}</b>
            <small>{node.description}</small>
          </div>
        ))}
      </div>
    ) : null;
  const learn = (layout: string) => (
    <Button
      class={layout}
      accent={active ? undefined : 'teal'}
      disabled={!!validation}
      onClick={() => setDraft(next)}
    >
      {active ? <Minus /> : <Plus />}
      {active ? 'Refund' : delta.loss.length ? 'Swap' : 'Learn'} · {points(Math.abs(price))}
    </Button>
  );
  const refund = (layout: string) => (
    <Button class={layout} disabled={!draft.length} onClick={() => setDraft([])}>
      Refund all
    </Button>
  );
  const status = active
    ? h.skills.includes(n.id)
      ? 'Learned'
      : 'In your plan'
    : n.excludes?.length
      ? 'Keystone'
      : selected.tier === 0 && !n.parents.length
        ? 'Starting skill'
        : b.title;
  return (
    <div class={'skillsColumns' + (expanded ? ' expanded' : '')}>
      <div class="mapWindow">
        <div class="skillSearch">
          <Search />
          <input
            aria-label="Search all skills and stats"
            placeholder="Find a skill, stat or tool"
            value={filter}
            onInput={(e) => search(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches.length) step(e.shiftKey ? -1 : 1);
            }}
          />
          {filter && (
            <>
              <small>
                {matches.length ? (current >= 0 ? current + 1 + ' / ' : '') + matches.length : 'No matches'}
              </small>
              {matches.length > 1 && (
                <>
                  <IconButton title="Previous match" onClick={() => step(-1)}>
                    <ChevronLeft />
                  </IconButton>
                  <IconButton title="Next match" onClick={() => step(1)}>
                    <ChevronRight />
                  </IconButton>
                </>
              )}
              <IconButton title="Clear search" onClick={() => search('')}>
                <X />
              </IconButton>
            </>
          )}
        </div>
        <SkillTree
          hero={h}
          map={map}
          draft={draft}
          points={total}
          selected={selected}
          select={pick}
          focus={focus}
          preview={active ? draft : next}
          matches={matches}
        />
        <small class="mapHint">
          {touchUI.value ? 'Drag to move · Pinch to zoom' : 'Drag to move · Scroll to zoom'}
        </small>
      </div>
      <Panel class="skillInspector">
        <div class="pointHeader">
          <div class="grow">
            <PointTotal cost={cost} total={total} full={treeCost(h.classId)} />
          </div>
          <IconButton title="Discard pending changes" disabled={!changed} onClick={() => setDraft(h.skills)}>
            <RotateCcw />
          </IconButton>
          <IconButton
            title="Toggle skill details"
            class="icon toggleDetails"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            <ChevronsUpDown />
          </IconButton>
        </div>
        <div class="scroll grow stack" key={n.id}>
          <div class="skillDetail stack">
            <div class="skillHeading" style={{ '--tone': selected.color }}>
              <span class="skillGem">
                {b.tree === 'ability' || b.tree === 'defense' ? (
                  <Art sheet={b.tree === 'defense' ? 'defenses' : 'abilities'} n={b.subject} />
                ) : b.tree === 'weapon' ? (
                  <Art sheet="equipment" n={weapons[b.subject].icon} />
                ) : (
                  <Icon />
                )}
              </span>
              <div>
                <div class="kicker">{status}</div>
                <h2>{n.name}</h2>
              </div>
            </div>
            <div class="branchFocus">
              <b>{isBranchTitle(n) ? b.focus : b.name}</b> · {b.summary}
            </div>
            <SkillEffect star={selected} hero={h} plan={plan} />
            {!active && (extra.length > 0 || delta.loss.length > 0) && (
              <SkillPrice star={selected} plan={plan} />
            )}
            {extra.length > 0 && (
              <details>
                <summary tabIndex={0}>
                  {active ? 'Also refunds ' : 'Includes '}
                  {extra.length} {active ? 'dependent' : 'earlier'} {extra.length === 1 ? 'skill' : 'skills'}
                </summary>
                <div class="stack tight">
                  {extra.map((skill) => (
                    <small>
                      <b>{isBranchTitle(skill) ? skill.name : skill.branch + ' · ' + skill.name}</b> ·{' '}
                      {skill.description}
                    </small>
                  ))}
                </div>
              </details>
            )}
            {validation && (
              <small class="warn">
                {shortfall > 0
                  ? 'You need ' + shortfall + (shortfall === 1 ? ' more point.' : ' more points.')
                  : validation}
              </small>
            )}
            {learn('fullAction')}
            <LearnPath path={planPath(h, draft, b, total)} learn={setDraft} />
          </div>
          {b.tree === 'shared' || b.tree === 'class' ? null : (
            <div class="stack tight">
              {b.tree === 'ability' || b.tree === 'defense' ? (
                <Assign h={h} b={b} key={b.name} />
              ) : b.tree === 'weapon' ? (
                <>
                  <small>
                    {buildHero(p, h).weapons.some((w) => w.id === b.subject) ? 'Equipped' : 'Not equipped'} ·
                    Proficiency {proficiency(p.weapons[b.subject])} / 50
                  </small>
                  <MoveInfo weapon={b.subject} trained={proficiency(p.weapons[b.subject])} />
                </>
              ) : null}
            </div>
          )}
          {changed ? (
            <details class="skillChanges">
              <summary tabIndex={0}>Pending changes · {revision.gain.length + revision.loss.length}</summary>
              {changes('Gain', revision.gain, 'leaf')}
              {changes('Lose', revision.loss, 'warn')}
            </details>
          ) : (
            <small class="skillHelp">
              Select any skill to preview its route. <b>Learn</b> adds the gold route to your plan.{' '}
              <b>Apply skills</b> saves it.
            </small>
          )}
          {resets.length > 0 && <p class="warn">Unavailable after refund · {resets.join(', ')}</p>}
          {draft.length > 0 && (
            <details>
              <summary tabIndex={0}>
                My build · {draft.length} {draft.length === 1 ? 'skill' : 'skills'}
              </summary>
              {map.branches.flatMap((branch) => {
                const nodes = branch.nodes.filter((v) => draft.includes(v.id));
                return nodes.length
                  ? [
                      <button type="button" class="buildItem" onClick={() => jump(nodes[nodes.length - 1])}>
                        <span class="grow">
                          <b>{branch.name}</b>
                          <small>{pathBonuses(nodes)}</small>
                        </span>
                        <ChevronRight />
                      </button>,
                    ]
                  : [];
              })}
            </details>
          )}
          {!!draft.length && refund('compactAction')}
          <Sources h={h} />
          <Mastery />
        </div>
        <div class="row">
          {learn('compactAction')}
          {refund('fullAction')}
          <Button
            class="grow"
            accent="gold"
            disabled={working.value || !changed || !!skillPreview(h, draft, total)}
            onClick={commit}
          >
            Apply skills
          </Button>
        </div>
      </Panel>
    </div>
  );
}
export function Skills() {
  const h = selectedHero();
  return (
    <main class="shell dark skillScreen">
      <Header title="Skills">
        <HeroChoice />
        <Training />
      </Header>
      <SkillEditor key={h.id} hero={h} />
    </main>
  );
}
