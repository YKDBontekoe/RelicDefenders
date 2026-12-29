import { useEffect, useMemo } from 'preact/hooks';
import { useSignal, type ReadonlySignal } from '@preact/signals';
import { SkillTooltip, type HoveredSkill } from './skillDetails';
import { padActive } from '../settings';

import { weapons, classes } from '../../../packages/content';
import { skillWeb, type Hero, type Skill } from '../../../packages/progression';
import type { Stat } from '../../../packages/sim/types';
import { Art, IconButton } from './common';
import { useSkillCamera } from './skillCamera';
import {
  planSkill,
  primaryStat,
  radii,
  treeRadius,
  type Link,
  type Point,
  type SkillMap,
  type Star,
} from './skillPaths';
import {
  LocateFixed,
  Maximize,
  ZoomIn,
  ZoomOut,
  Compass,
  Check,
  Crown,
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
export function glyph(n: Skill) {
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
  return emblems[primaryStat(n)] || Orbit;
}
function CompassRose() {
  return (
    <g fill="none" stroke="#d7ae6b" aria-hidden="true">
      {radii.map((r, i) => (
        <g opacity={i ? 0.24 : 0.38}>
          <circle r={r - 7} />
          <circle r={r + 7} />
          <circle r={r} strokeDasharray="1 9" strokeWidth="6" />
          <circle r={r + 184} opacity=".7" />
          <circle r={r + 190} strokeDasharray="3 10" />
        </g>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <g transform={'rotate(' + i * 30 + ')'}>
          <path opacity=".3" d="M0 -105V-159 M-6 -174L0 -189 6 -174 0 -159Z M0 -194V-215" />
          <path d="M0 -137L-9 -89 0 -68 9 -89Z M0 -137V-73" fill="#192534" />
          <path d="M0 -123L-4 -92 0 -86 4 -92Z" fill="#cda568" />
          <path opacity=".45" d="M-51 -88 L51 -88 0 -52Z" />
        </g>
      ))}
      <circle r="77" strokeWidth="7" strokeDasharray="1.5 5.22" />
      <circle r="86" />
      <circle r="105" opacity=".6" />
      <circle r="112" opacity=".4" strokeDasharray="1 8.77" strokeWidth="4" />
      <circle r={treeRadius - 13} strokeWidth="8" opacity=".34" strokeDasharray="2 7" />
      <circle r={treeRadius} opacity=".5" />
    </g>
  );
}

function skillLink(map: SkillMap, { from, to, bend }: Link, state = '') {
  const a = map.stars.get(from) ?? { x: 0, y: 0 };
  const b = map.stars.get(to)!;
  if (!bend) return <line class={state} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
  const direction = Math.sign(a.x * bend.y - a.y * bend.x);
  const x = (a.x + bend.x) / 2 - direction * (bend.y - a.y) * 0.105;
  const y = (a.y + bend.y) / 2 + direction * (bend.x - a.x) * 0.105;
  const scale = 1 - 96 / radii[b.tier];
  const d = `M${a.x} ${a.y} Q${x} ${y} ${bend.x} ${bend.y} Q${b.x * scale} ${b.y * scale} ${b.x} ${b.y}`;
  return <path class={state} d={d} />;
}

function nodeArt(star: Star) {
  const { node, branch } = star;
  if (!node.parents.length) {
    if (branch.tree === 'ability' || branch.tree === 'defense')
      return <Art sheet={branch.tree === 'ability' ? 'abilities' : 'defenses'} n={branch.subject} />;
    if (branch.tree === 'weapon') return <Art sheet="equipment" n={weapons[branch.subject].icon} />;
  }
  const Icon = glyph(node);
  return <Icon />;
}

// Draw the background chart once. Additional strokes trace the draft over it.
function Chart({ map, classId }: { map: SkillMap; classId: number }) {
  const junctions = new Map<string, Point>();
  for (const { bend } of map.links)
    if (bend) junctions.set(Math.round(bend.x) + ',' + Math.round(bend.y), bend);
  return (
    <>
      <svg class="skillLines" viewBox="-2050 -2050 4100 4100" aria-hidden="true">
        <CompassRose />
        <g class="skillLinks" fill="none">
          {map.links.map((l) => skillLink(map, l))}
        </g>
        {Array.from(junctions.values(), (p) => (
          <g transform={'translate(' + p.x + ' ' + p.y + ') rotate(45)'}>
            <rect x="-9" y="-9" width="18" height="18" fill="#162435" stroke="#d3ae6b" />
            <rect x="-4" y="-4" width="8" height="8" fill="#e0bf79" />
          </g>
        ))}
      </svg>
      <div class="skillHero">
        <Art sheet="heroes" n={classId} />
        <b>{classes[classId].name}</b>
      </div>
    </>
  );
}

function nearest(map: SkillMap, star: Star, dx: number, dy: number) {
  let best = star,
    score = Infinity;
  for (const other of map.stars.values()) {
    const x = other.x - star.x,
      y = other.y - star.y;
    if (x * dx + y * dy < 1) continue;
    const distance = Math.hypot(x, y) + 2.4 * Math.abs(x * dy - y * dx);
    if (distance < score) {
      score = distance;
      best = other;
    }
  }
  return best;
}

// Preview a route without replacing the selected skill or the pending build.
function RouteOverlay({
  hover,
  map,
  owned,
  preview,
}: {
  hover: ReadonlySignal<HoveredSkill | undefined>;
  map: SkillMap;
  owned: Set<number>;
  preview: Set<number>;
}) {
  const plan = hover.value?.plan;
  const route = plan ? (plan.active ? owned : new Set(plan.next)) : preview;
  const strokes = map.links.flatMap((link) => {
    const { from, to } = link;
    if (!route.has(to) || (from !== -1 && !route.has(from))) return [];
    const lit = owned.has(to) && (from === -1 || owned.has(from));
    return [skillLink(map, link, lit ? 'lit' : 'planned')];
  });
  return (
    <svg
      class={'skillLines skillLinks' + (plan ? ' hoverRoute' : '')}
      fill="none"
      viewBox="-2050 -2050 4100 4100"
      aria-hidden="true"
    >
      {strokes}
      {plan?.delta.gain.map((node) => {
        const star = map.stars.get(node.id)!;
        return (
          <circle
            cx={star.x}
            cy={star.y}
            r={!node.parents.length ? (star.tier ? 32 : 40) : node.excludes?.length ? 34 : 25}
            class="planned"
          />
        );
      })}
    </svg>
  );
}

export function SkillTree({
  hero,
  map,
  selected,
  focus,
  select,
  draft,
  preview,
  matches,
}: {
  hero: Hero;
  map: SkillMap;
  selected: Star;
  focus?: Star;
  select: (n: Skill) => void;
  draft: number[];
  preview: number[];
  matches: Skill[];
}) {
  const camera = useSkillCamera(focus);
  // Keep hover updates local to the tooltip and the route overlay.
  const hover = useSignal<HoveredSkill>();
  useEffect(() => {
    const clear = () => {
      hover.value = undefined;
    };
    clear();
    window.addEventListener('blur', clear);
    window.addEventListener('resize', clear);
    window.addEventListener('keydown', clear);
    return () => {
      window.removeEventListener('blur', clear);
      window.removeEventListener('resize', clear);
      window.removeEventListener('keydown', clear);
    };
  }, [hover, hero, draft]);
  const owned = new Set(draft),
    route = new Set(preview),
    found = new Set(matches.map((n) => n.id));
  const { parents } = skillWeb(hero);
  const chart = useMemo(() => <Chart map={map} classId={hero.classId} />, [map, hero.classId]);
  const art = useMemo(() => new Map(Array.from(map.stars.values(), (s) => [s, nodeArt(s)])), [map]);
  function keys(e: KeyboardEvent) {
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    if (dx || dy) {
      const next = nearest(map, selected, dx, dy);
      select(next.node);
      camera.world.current
        ?.querySelector<HTMLButtonElement>('[data-skill="' + next.node.id + '"]')
        ?.focus({ preventScroll: true });
    } else if (e.key === 'Home') camera.home();
    else if (e.key === '+' || e.key === '=') camera.zoom(1.35);
    else if (e.key === '-') camera.zoom(1 / 1.35);
    else return;
    e.preventDefault();
  }
  return (
    <>
      <div class="mapControls">
        <IconButton title="Zoom out" onClick={() => camera.zoom(1 / 1.35)}>
          <ZoomOut />
        </IconButton>
        <IconButton title="Zoom in" onClick={() => camera.zoom(1.35)}>
          <ZoomIn />
        </IconButton>
        <IconButton title="Show whole tree" onClick={camera.overview}>
          <Maximize />
          <span>All {map.stars.size.toLocaleString('en-US')} skills</span>
        </IconButton>
        <IconButton title="Center on hero" onClick={camera.home}>
          <Compass />
        </IconButton>
        <IconButton title="Find selected skill" onClick={() => camera.jump(selected)}>
          <LocateFixed />
        </IconButton>
      </div>
      <div
        class="skillTree"
        ref={camera.surface}
        {...camera.handlers}
        onKeyDown={keys}
        onPointerDownCapture={() => {
          hover.value = undefined;
        }}
        onWheelCapture={() => {
          hover.value = undefined;
        }}
      >
        <div class="skillWorld" ref={camera.world}>
          {chart}
          <RouteOverlay hover={hover} map={map} owned={owned} preview={route} />
          {Array.from(map.stars.values(), (star) => {
            const { x, y, node: n, color, tier } = star;
            const root = !n.parents.length;
            const active = owned.has(n.id);
            const before = parents(n);
            const ready = !before.length || before.some((id) => owned.has(id));

            const major = root && !tier;
            const status = active ? 'active' : route.has(n.id) ? 'route' : ready ? 'ready' : '';
            const name = (n.name === n.branch ? '' : n.branch + ' · ') + n.name + ' · ' + n.description;
            return (
              <button
                type="button"
                class={[
                  'skillNode',
                  status,
                  root ? 'root' : '',
                  major ? 'major' : '',
                  n.excludes?.length ? 'keystone' : '',
                  found.has(n.id) ? 'found' : '',
                ].join(' ')}
                tabIndex={selected === star ? 0 : -1}
                data-skill={n.id}
                data-roving=""
                aria-label={
                  name +
                  ' · ' +
                  star.branch.summary +
                  ' · ' +
                  n.cost +
                  (n.cost === 1 ? ' point' : ' points') +
                  (active ? ' · in build' : '')
                }
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch' && !e.buttons)
                    hover.value = { star, anchor: e.currentTarget, plan: planSkill(hero, draft, n) };
                }}
                onPointerLeave={() => {
                  hover.value = undefined;
                }}
                aria-pressed={selected === star}
                style={{ left: x + 'px', top: y + 'px', '--tone': color }}
                onFocus={(e) => {
                  if (padActive.peek() || e.currentTarget.matches(':focus-visible')) {
                    camera.reveal(star);
                    select(n);
                  }
                }}
                onClick={() => {
                  camera.select(star);
                  select(n);
                }}
              >
                <span class="skillGem">
                  {art.get(star)}
                  {active && (
                    <b>
                      <Check />
                    </b>
                  )}
                </span>
                {root && (
                  <span
                    class={'skillLabel' + (!major && y > 0 ? ' above' : '')}
                    style={{
                      transform: major
                        ? 'translateX(' + (Math.abs(y) < 1 ? -Math.sign(x) * 25 : 0) + 'px)'
                        : 'translateX(' + (-x / radii[tier]) * 26 + 'px)',
                    }}
                  >
                    {n.branch}
                    <small>{star.branch.focus}</small>
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <SkillTooltip hover={hover} hero={hero} />
      </div>
    </>
  );
}
