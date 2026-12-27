import { useState } from 'preact/hooks';
import {
  Check,
  ChevronRight,
  Crown,
  Minus,
  Plus,
  RotateCcw,
  Sun,
  MoonStar,
  Heart,
  ArrowUpFromLine,
  Scale,
  ScanEye,
  Hourglass,
  Shield,
  Swords,
  Droplet,
  Feather,
  Bird,
  Crosshair,
  Castle,
  Gem,
  HeartPulse,
  Orbit,
  WandSparkles,
  PawPrint,
  Target,
  Skull,
  Bomb,
  PackageOpen,
  Wind,
  ShieldCheck,
  Dices,
  Cross,
  Hammer,
  Clock,
  Eye,
  Bolt,
  Flame,
  Zap,
  ArrowUpRight,
  Axe,
  Sprout,
  RefreshCw,
  Move,
  Hand,
  LockKeyholeOpen,
  Shell as ShellIcon,
  CircleDot,
  Waypoints,
} from 'lucide-preact';
import type { Stat } from '../../../packages/sim/types';
import { abilities, classes, defenses, weapons } from '../../../packages/content';
import {
  masteryRequired,
  proficiency,
  resetUnavailable,
  skillCost,
  skillDelta,
  skillPoints,
  skillPreview,
  skillTree,
  unlocked,
  type Hero,
  type Skill,
} from '../../../packages/progression';
import { act, ask, me, selectedHero, working } from '../store';
import { Art, Bar, Button, Head, HeroChoice, IconButton, Panel, Shell, Tabs, Tool } from './common';
import { NoItems, SearchFilter, Training, useSource } from './buildsCommon';

const trees: Skill['tree'][] = ['shared', 'class', 'ability', 'defense'];
type Branch = { tree: Skill['tree']; subject: number; name: string; nodes: Skill[]; title: string };
const branches: Branch[] = [];
for (const n of skillTree) {
  const key = n.branch;
  let branch = branches.at(-1);
  if (!branch || branch.name !== key || branch.tree !== n.tree || branch.subject !== n.subject) {
    const c = n.tree === 'class' ? n.subject : n.subject >= 24 ? n.subject - 24 : Math.floor(n.subject / 4);
    branch = {
      tree: n.tree,
      subject: n.subject,
      name: key,
      nodes: [],
      title: n.tree === 'shared' ? (n.weapon === undefined ? 'Shared' : 'Weapon') : classes[c].name,
    };
    branches.push(branch);
  }
  branch.nodes.push(n);
}
function pathTo(n: Skill, from: number[]): number[] {
  if (from.includes(n.id)) return from;
  let path = from;
  if (n.parents.length && !n.parents.some((id) => from.includes(id))) {
    const choices = n.parents
      .map((id) => pathTo(skillTree[id], from))
      .sort((a, b) => skillCost(a) - skillCost(b));
    path = choices[0];
  }
  return [...path.filter((id) => !n.excludes?.includes(id)), n.id];
}
function removeSkill(n: Skill, from: number[]): number[] {
  let path = from.filter((id) => id !== n.id);
  for (;;) {
    const valid = path.filter(
      (id) => !skillTree[id].parents.length || skillTree[id].parents.some((key) => path.includes(key)),
    );
    if (valid.length === path.length) return valid;
    path = valid;
  }
}
const emblems: Partial<Record<Stat, typeof Heart>> = {
  health: Heart,
  armor: Shield,
  damage: Swords,
  move: Feather,
  jump: Bird,
  crit: Crosshair,
  towerDamage: Castle,
  mana: Gem,
  healing: Cross,
  elemental: Orbit,
  abilityDamage: WandSparkles,
  petDamage: PawPrint,
  eliteDamage: Skull,
  splash: Bomb,
  reload: PackageOpen,
  range: Target,
  regen: Sprout,
  dodge: Wind,
  weakpoint: Eye,
  lifesteal: Droplet,
  towerHealth: ShieldCheck,
  repair: Hammer,
  towerSpeed: Bolt,
  towerRange: ScanEye,
  towerCost: Gem,
  magazine: ShellIcon,
  duration: Hourglass,
  speed: Zap,
  resource: Flame,
  cooldown: Clock,
  petCooldown: RefreshCw,
  ultimate: Crown,
  bossDamage: Skull,
  pierce: ArrowUpRight,
  critDamage: Dices,
  execute: Axe,
  knockback: Hand,
  split: Waypoints,
  echoes: CircleDot,
};
function glyph(n: Skill) {
  if (n.name.endsWith(' · Sun')) return Sun;
  if (n.name.endsWith(' · Moon')) return MoonStar;
  if (n.name === 'Focus') return ScanEye;
  if (n.name === 'Balance') return Scale;
  if (n.name === 'Blood oath') return Droplet;
  if (n.name === 'Vantage') return Target;
  if (n.name === 'Field medicine') return HeartPulse;
  if (n.name === 'Sharpshooter') return Crosshair;
  if (n.unlock) return LockKeyholeOpen;
  if (n.mobility) return n.mobility === 'glide' ? Bird : n.mobility === 'wallRun' ? ArrowUpFromLine : Move;
  return emblems[Object.keys(n.stats)[0] as Stat] || Orbit;
}
function BranchIcon({ b }: { b: Branch }) {
  if (b.tree === 'ability') return <Art sheet="abilities" n={b.subject} />;
  if (b.tree === 'defense') return <Art sheet="defenses" n={b.subject} />;
  if (b.tree === 'class') return <Art sheet="heroes" n={b.subject} />;
  if (b.nodes[0].weapon !== undefined) return <Art sheet="equipment" n={b.nodes[0].weapon} />;
  const Icon = glyph(b.nodes[0]);
  return (
    <span class="pathEmblem">
      <Icon />
    </span>
  );
}
const columns = [50, 31, 69, 25, 75, 50, 30, 70, 24, 76, 29, 71];
const rows = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
function Tree({
  b,
  node,
  select,
  draft,
}: {
  b: Branch;
  node: Skill;
  select: (n: Skill) => void;
  draft: number[];
}) {
  const height = rows[b.nodes.length - 1] + 1;
  const y = (i: number) => ((rows[i] + 0.43) * 100) / height;
  const preview = pathTo(node, draft);
  return (
    <div class="skillScroll scroll grow">
      <div class="skillTree" style={{ minHeight: height * 5.57 + 'rem' }}>
        <svg class="orrery" aria-hidden="true" viewBox="-200 -200 400 400">
          <g fill="none" stroke="currentColor">
            {[92, 127, 137, 182, 187].map((r) => (
              <circle r={r} strokeWidth=".7" />
            ))}
            <circle r={133} strokeWidth="4" strokeDasharray=".75 14.19" />
            <circle r={179} strokeWidth="3" strokeDasharray="1 9" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <g transform={'rotate(' + a + ')'}>
                <path d="M0 -196 L8 -182 0 -162 -8 -182 Z M0 -172 V-139 M0 -124 V-89" />
                <path d="M0 -190 L3 -182 0 -176 -3 -182 Z" fill="currentColor" />
              </g>
            ))}
            <path d="M0 -138 97 97 -138 0 97 -97 0 138 -97 -97 138 0 -97 97Z" opacity=".51" />
          </g>
        </svg>
        <svg class="constellation" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {b.nodes.flatMap((n, i) =>
            n.parents.map((parent) => {
              const j = parent - b.nodes[0].id;
              return (
                <line
                  x1={columns[i]}
                  y1={y(i)}
                  x2={columns[j]}
                  y2={y(j)}
                  vector-effect="non-scaling-stroke"
                  class={
                    draft.includes(n.id) && draft.includes(parent)
                      ? 'lit'
                      : preview.includes(n.id) && preview.includes(parent)
                        ? 'planned'
                        : ''
                  }
                />
              );
            }),
          )}
        </svg>
        {b.nodes.map((n, i) => {
          const active = draft.includes(n.id);
          const Emblem = glyph(n);
          return (
            <button
              type="button"
              data-open-pane="2"
              class={'skillNode ' + (active ? 'active ' : '') + (n.excludes?.length ? 'keystone' : '')}
              aria-label={
                n.name +
                ' · ' +
                n.cost +
                ' ' +
                (n.cost === 1 ? 'point' : 'points') +
                (active ? ' · learned' : '')
              }
              aria-pressed={node.id === n.id}
              title={n.description}
              onClick={() => select(n)}
              style={{ left: columns[i] + '%', top: y(i) + '%' }}
            >
              <span class="constellationGem">
                <Emblem />
                {active ? (
                  <b>
                    <Check />
                  </b>
                ) : (
                  <b>{n.cost}</b>
                )}
              </span>
              <span class="nodeTitle truncate">{n.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
function Assign({ h, b }: { h: Hero; b: Branch }) {
  const defense = b.tree === 'defense';
  const ult = b.tree === 'ability' && b.subject >= 24;
  const kind = defense ? 'defense' : ult ? 'ultimate' : 'ability';
  const tools = defense ? h.defenses : ult ? [h.ultimate] : h.abilities;
  const [slot, pick] = useState(0);
  const k = ult ? 0 : slot;
  const available = unlocked(h, kind, b.subject);
  const item = defense ? defenses[b.subject] : abilities[b.subject];
  return (
    <div class="stack tight">
      <Tool kind={defense ? 'defenses' : 'abilities'} n={b.subject} />
      <p>{item.description}</p>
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
        <small>Commit the first node to equip this tool.</small>
      )}
    </div>
  );
}
function SkillEditor({ hero: h }: { hero: Hero }) {
  const p = me(),
    entry = useSource();
  const [category, choose] = useState(0),
    [filter, setFilter] = useState(entry?.category === 'Defenses' ? entry.name : ''),
    [id, pick] = useState(0);
  const [draft, setDraft] = useState<number[]>(h.skills);
  const term = filter.trim().toLowerCase();
  const visible = branches.filter(
    (b) =>
      (b.tree !== 'class' || b.subject === h.classId) &&
      (term
        ? b.nodes.some((n) =>
            [n.name, n.description, n.branch, b.title].join(' ').toLowerCase().includes(term),
          )
        : b.tree === trees[category]),
  );
  const b = visible.find((v) => v.nodes.some((n) => n.id === id)) ?? visible[0];
  const n =
    b?.nodes.find((v) => v.id === id) ??
    b?.nodes.find((v) => term && [v.name, v.description].join(' ').toLowerCase().includes(term)) ??
    b?.nodes[0];
  const active = n && draft.includes(n.id);
  const next = n ? (active ? removeSkill(n, draft) : pathTo(n, draft)) : draft;
  const validation = skillPreview(h, next);
  const cost = skillCost(draft),
    total = skillPoints(h);
  const revision = skillDelta(h.skills, draft);
  const delta = skillDelta(draft, next);
  const changed = revision.gain.length + revision.loss.length > 0;
  const preview = { ...h, skills: draft, abilities: [...h.abilities], defenses: [...h.defenses] };
  resetUnavailable(preview);
  const resets = [
    ...h.defenses.flatMap((v, i) => (preview.defenses[i] !== v ? [defenses[v].name] : [])),
    ...h.abilities.flatMap((v, i) => (preview.abilities[i] !== v ? [abilities[v].name] : [])),
    ...(h.ultimate === preview.ultimate ? [] : [abilities[h.ultimate].name]),
  ];
  const commit = () => {
    const report =
      'Spend ' +
      cost +
      ' of ' +
      total +
      ' points. Add ' +
      revision.gain.length +
      ' skills and refund ' +
      revision.loss.length +
      '.' +
      (resets.length ? '\nReplace locked tools with native ones · ' + resets.join(', ') : '');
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
            <b>{node.name}</b>
            <small>
              {node.branch} · {node.description}
            </small>
          </div>
        ))}
      </div>
    ) : null;
  return (
    <div class="buildColumns skillsColumns">
      <Panel>
        <Head
          extra={
            <small>
              {visible.length} {visible.length === 1 ? 'path' : 'paths'}
            </small>
          }
        >
          {classes[h.classId].name}
        </Head>
        <Tabs
          value={term ? -1 : category}
          tabs={['Shared', 'Class', 'Abilities', 'Defenses']}
          onChange={(i) => {
            choose(i);
            setFilter('');
            pick(-1);
          }}
        />
        <SearchFilter
          value={filter}
          label="Search all skills and stats"
          change={(s) => {
            setFilter(s);
            pick(-1);
          }}
        />
        <div class="scroll stack tight grow">
          {visible.map((branch) => {
            const count = branch.nodes.filter((v) => draft.includes(v.id)).length;
            return (
              <button
                type="button"
                class="buildItem"
                data-open-pane="1"
                aria-pressed={branch === b}
                onClick={() => pick(branch.nodes[0].id)}
              >
                <BranchIcon b={branch} />
                <div class="grow">
                  <b>{branch.name}</b>
                  <small>
                    {branch.title} · {count} / {branch.nodes.length} nodes
                  </small>
                </div>
                {count ? <Check class="leaf" /> : <ChevronRight />}
              </button>
            );
          })}
        </div>
        <div class="row between">
          <b>Mastery {p.mastery}</b>
          <small>
            {p.masteryXp} / {masteryRequired} XP
          </small>
        </div>
        <Bar val={p.masteryXp} max={masteryRequired} />
        <small>
          +{Math.min(10, p.mastery * 0.25)}% health, weapon and defense damage. Bonus caps at mastery 40.
        </small>
      </Panel>
      <Panel>
        {b ? (
          <>
            <div class="treeHeading">
              <span class="kicker">{b.title}</span>
              <h2>{b.name}</h2>
            </div>
            {b.tree === 'ability' || b.tree === 'defense' ? (
              <Assign h={h} b={b} key={b.name} />
            ) : b.nodes[0].weapon !== undefined ? (
              <small>
                Only applies to {weapons[b.nodes[0].weapon].name} · Proficiency{' '}
                {proficiency(p.weapons[b.nodes[0].weapon])} / 50
              </small>
            ) : (
              <small>Choose a skill to trace its path. Pick one of two keystones.</small>
            )}
            <Tree b={b} node={n} select={(s) => pick(s.id)} draft={draft} />
            <div class="row between">
              <small class="aqua">
                <Check /> Learned
              </small>
              <small>
                <Crown /> Keystone
              </small>
              <small class="honey">Gold path · Preview</small>
            </div>
          </>
        ) : (
          <NoItems title="No matching paths">
            <Button onClick={() => setFilter('')}>Clear search</Button>
          </NoItems>
        )}
      </Panel>
      <Panel>
        <Head
          extra={
            <IconButton
              title="Discard pending changes"
              disabled={!changed}
              onClick={() => setDraft(h.skills)}
            >
              <RotateCcw />
            </IconButton>
          }
        >
          {total - cost} / {total} points left
        </Head>
        <Bar val={cost} max={total} color="gold" />
        <div class="scroll grow stack">
          {n && (
            <>
              <div class="skillDetail stack">
                <div class="kicker">{n.excludes?.length ? 'Keystone' : n.branch}</div>
                <h2>{n.name}</h2>
                <b>{n.description}</b>
                {!!n.excludes?.length && <small>Exclusive with {skillTree[n.excludes[0]].name}</small>}
                {delta.gain.length + delta.loss.length > 1 && (
                  <>
                    {changes('Gain', delta.gain, 'leaf')}
                    {changes('Lose', delta.loss, 'warn')}
                  </>
                )}
                {validation && <small class="warn">{validation}</small>}
                <Button accent="teal" disabled={!!validation} onClick={() => setDraft(next)}>
                  {active ? <Minus /> : <Plus />}
                  {active ? 'Refund' : 'Learn'} · {Math.abs(skillCost(next) - cost)} pts
                </Button>
              </div>
            </>
          )}
          {changed ? (
            <>
              <Head>Pending changes</Head>
              {changes('Gain', revision.gain, 'leaf')}
              {changes('Lose', revision.loss, 'warn')}
              {resets.length > 0 && <p class="warn">Unavailable after refund · {resets.join(', ')}</p>}
            </>
          ) : (
            <small>
              Learn and refund freely. Your current build stays active until you apply the changes.
            </small>
          )}
        </div>
        <div class="row">
          <Button disabled={!draft.length} onClick={() => setDraft([])}>
            Refund all
          </Button>
          <Button
            class="grow"
            accent="gold"
            disabled={working.value || !changed || !!skillPreview(h, draft)}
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
    <Shell
      title="Skills"
      panes={['Paths', 'Skill tree', 'Plan']}
      class="dark buildScreen"
      tools={
        <>
          <HeroChoice />
          <Training />
        </>
      }
    >
      <SkillEditor key={h.id} hero={h} />
    </Shell>
  );
}
