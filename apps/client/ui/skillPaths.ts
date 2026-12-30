import { sharedRoots } from '../../../packages/progression/skills';
import { abilities, classes, defenses, elements, weapons } from '../../../packages/content';
import {
  addStats,
  formatStats,
  refundSkill,
  skillCost,
  skillDelta,
  skillRoute,
  skillWeb,
  statNames,
  type Hero,
  type Skill,
} from '../../../packages/progression';
import type { Stat } from '../../../packages/sim/types';

type PathKind = Skill['tree'] | 'weapon';
export type Branch = {
  tree: PathKind;
  subject: number;
  name: string;
  nodes: Skill[];
  title: string;
  summary: string;
  focus: string;
};

// Describe each branch independently. Routes can cross into other sectors.
type SharedRoot = (typeof sharedRoots)[keyof typeof sharedRoots];
type Focus = [title: string, summary: string];
const sharedFocus: Record<number, Focus> = {
  [sharedRoots.vigor]: ['Survival', 'Health, armor and recovery'],
  [sharedRoots.arcanum]: ['Abilities', 'Ability power, resource gain and shorter cooldowns'],
  [sharedRoots.siegecraft]: ['Defenses', 'Stronger, faster defenses with longer range'],
  [sharedRoots.swiftStep]: ['Movement', 'Speed, air dash and wall run'],
  [sharedRoots.bloodOath]: ['Weapons', 'Weapon damage, lifesteal and critical hits'],
  [sharedRoots.runesmith]: ['Elements', 'Elemental power, heavy slam and teleport'],
  [sharedRoots.rampart]: ['Fortification', 'Armor, repairs and tougher defenses'],
  [sharedRoots.fieldMedicine]: ['Healing', 'Healing, regeneration and pet cooldowns'],
  [sharedRoots.bondkeeper]: ['Pets', 'Pet attacks, pet commands and healing'],
  [sharedRoots.supplyLine]: ['Building', 'Mana income, cheaper building and repairs'],
  [sharedRoots.vantage]: ['Range', 'Range, weak points and critical hits'],
  [sharedRoots.cloudDancer]: ['Aerial travel', 'Jump height, glide and grapple'],
  [sharedRoots.sharpshooter]: ['Precision', 'Critical hits and weak-point damage'],
  [sharedRoots.bountyHunter]: ['Bosses & elites', 'Elite damage, boss damage and executions'],
  [sharedRoots.ordnance]: ['Area attacks', 'Area size, knockback and elemental power'],
  [sharedRoots.quartermaster]: ['Reloading', 'Reload speed, magazine size and fire rate'],
} satisfies Record<SharedRoot, Focus>;

function describe(nodes: Skill[]): Focus {
  const root = nodes[0];
  if (root.tree === 'ability')
    return [abilities[root.subject].ultimate ? 'Ultimate' : 'Ability', abilities[root.subject].description];
  if (root.tree === 'defense') return ['Defense', defenses[root.subject].description];
  if (root.weapon !== undefined) {
    const w = weapons[root.weapon];
    return ['Weapon', w.primary + ' · ' + w.alternate];
  }
  if (root.tree === 'shared') return sharedFocus[root.id];
  const stats = nodes.slice(0, 3).map((n) => statNames[primaryStat(n)]);
  return [stats[0], stats.join(' · ')];
}

function titleOf(tree: PathKind, subject: number) {
  if (tree === 'shared') return 'Hero path';
  if (tree === 'weapon') return 'Weapon';
  if (tree === 'class') return classes[subject].name + ' path';
  if (tree === 'defense') return classes[defenses[subject].classId].name + ' defense';
  const entry = abilities[subject];
  return classes[entry.classId].name + (entry.ultimate ? ' ultimate' : ' ability');
}

// Shared and class branches name their root after the branch. A weapon,
// defense or ability root has its own skill title.
export function isBranchTitle(node: Skill) {
  return (
    node.id === node.branchId && (node.tree === 'class' || (node.tree === 'shared' && node.weapon == null))
  );
}

export function primaryStat(n: Skill) {
  return Object.keys(n.stats)[0] as Stat;
}

export type Point = { x: number; y: number };
export type Star = Point & { node: Skill; branch: Branch; tier: number; color: string };
export type Link = { from: number; to: number; bend?: Point };
export const radii = [174, 651, 1102, 1613];
export const treeRadius = radii[radii.length - 1] + 400;
const palette = ['#89e3b1', '#bb9aff', '#ffc276', '#76d8ff', '#ff8882', '#8caaff'];
const offsets = [
  [0, 0],
  [70, -67],
  [70, 67],
  [137, -67],
  [137, 67],
  [187, 0],
  [244, -52],
  [244, 52],
  [310, -74],
  [310, 74],
  [370, -51],
  [370, 51],
];

function polar(angle: number, radius: number, tangent = 0) {
  return {
    x: Math.cos(angle) * radius - Math.sin(angle) * tangent,
    y: Math.sin(angle) * radius + Math.cos(angle) * tangent,
  };
}

export function layoutSkills(classId: number) {
  const { rings, parents } = skillWeb({ classId, skills: [] });
  const stars = new Map<number, Star>();
  const links: Link[] = [];
  const branches: Branch[] = [];
  for (const [tier, ring] of rings.entries()) {
    const radius = radii[tier];
    const arc = (Math.PI * 2) / ring.length;
    ring.forEach((nodes, i) => {
      const root = nodes[0];
      const tree = root.weapon === undefined ? root.tree : 'weapon';
      const subject = root.weapon ?? root.subject;
      const [focus, summary] = describe(nodes);
      const branch: Branch = {
        tree,
        subject,
        name: root.branch,
        nodes,
        title: titleOf(tree, subject),
        summary,
        focus,
      };
      branches.push(branch);
      const color = palette[Math.floor((i * palette.length) / ring.length)];
      const angle = (i + 0.5) * arc - Math.PI / 2;
      nodes.forEach((node, j) => {
        const [distance, side] = offsets[j];
        // Leave the two-line labels below the large starting skills clear.
        const gap = tier === 0 && j > 0 ? 26 : 0;
        stars.set(node.id, { node, branch, tier, color, ...polar(angle, radius + distance + gap, side) });
        if (j === 0 && tier === 0) links.push({ from: -1, to: node.id });
        for (const from of parents(node)) {
          // Neighboring approaches meet at a common waypoint between the two spokes.
          const bend = j === 0 ? polar(angle + (i % 2 ? 0.5 : -0.5) * arc, radii[tier - 1] + 219) : undefined;
          links.push({ from, to: node.id, bend });
        }
      });
    });
  }
  return { stars, links, branches };
}
export type SkillMap = ReturnType<typeof layoutSkills>;

export function findSkills(map: SkillMap, text: string) {
  const term = text.trim().toLowerCase();
  if (!term) return [];
  const matches: Skill[] = [];
  const exact: Skill[] = [];
  for (const b of map.branches) {
    if (b.name.toLowerCase() === term) exact.unshift(b.nodes[0]);
    else if ([b.name, b.title, b.tree, b.focus].join(' ').toLowerCase().includes(term))
      matches.push(b.nodes[0]);
    else {
      const count = matches.length + exact.length;
      for (const n of b.nodes) {
        if (n.name.toLowerCase() === term) exact.push(n);
        else if ([n.name, n.description, skillTip(n)].join(' ').toLowerCase().includes(term)) matches.push(n);
      }
      if (matches.length + exact.length === count && b.summary.toLowerCase().includes(term))
        matches.push(b.nodes[0]);
    }
  }
  return [...exact, ...matches];
}

// The tooltip and the Learn button quote the same draft, including points
// already planned and any credit for replacing an exclusive keystone.
export function planSkill(hero: Hero, draft: number[], node: Skill, points: number) {
  const active = draft.includes(node.id);
  const next = active ? refundSkill(hero, draft, node) : skillRoute(hero, draft, node);
  const delta = skillDelta(draft, next);
  const extra = (active ? delta.loss : delta.gain).filter((v) => v.id !== node.id);
  const cost = skillCost(next);
  const price = cost - skillCost(draft);
  const shortfall = Math.max(0, cost - points);
  return { active, next, delta, extra, price, shortfall };
}
export type SkillPlan = ReturnType<typeof planSkill>;

// Fill in a path as far as the points allow. Keystones exclude each other, so
// that choice stays with the player.
export function planPath(hero: Hero, draft: number[], { nodes }: Branch, points: number) {
  let next = draft;
  for (const node of nodes) {
    if (node.excludes?.length || next.includes(node.id)) continue;
    const route = skillRoute(hero, next, node);
    if (skillCost(route) <= points) next = route;
  }
  return { next, count: next.length - draft.length, price: skillCost(next) - skillCost(draft) };
}
export type PathPlan = ReturnType<typeof planPath>;

export function pathBonuses(nodes: Skill[]) {
  const total = addStats({}, ...nodes.map((n) => n.stats));
  const unlocks = nodes.flatMap((n) =>
    n.mobility ? [n.name] : n.element ? ['Convert to ' + elements[n.element].name] : [],
  );
  return [...unlocks, formatStats(total, nodes[0]?.tree)].join(' · ');
}

const movementTips = {
  airDash: 'Dash forward in midair at 24 m/s. Recharges in 1.53 seconds.',
  wallRun: 'Hold near a wall in midair to run along it 45% faster.',
  glide: 'Hold in midair to limit your fall speed to 1.9 m/s.',
  grapple: 'Hook a ledge up to 23 m away. Recharges in 3 seconds on a hit, instantly on a miss.',
  slam: 'Dive from midair. Outside Survival, land for 145 base damage and stun enemies within 5 m.',
  teleport: 'Blink up to 9 m forward on the ground or in the air. Recharges in 3.33 seconds.',
};

const tips: Partial<Record<Stat, string>> = {
  move: 'Run faster between lanes.',
  jump: 'Jump higher to reach ledges.',
  range: 'Reach targets farther away.',
  towerRange: 'Cover more of the lane with each defense.',
  elemental: 'Increase the power of elemental attacks.',
  duration: 'Keep timed effects active longer.',
  abilityDamage: 'Boost the power of your abilities.',
  petDamage: 'Boost the power of your pet’s attacks.',
  pierce: 'Hit more enemies in a line with a single shot.',
  eliteDamage: 'Deal more damage to elite enemies.',
  bossDamage: 'Deal more damage against bosses.',
  knockback: 'Push enemies farther away.',
  reload: 'Spend less time reloading.',
  magazine: 'Fire more rounds between reloads.',
  multishot: 'Fire extra projectiles with each shot.',
  ricochet: 'Bounce hits to nearby enemies.',
  health: 'Increase your maximum health.',
  regen: 'Recover more health every second.',
  armor: 'Take less damage from incoming hits.',
  healing: 'Restore more health when you heal.',
  damage: 'Deal more damage with weapon attacks.',
  lifesteal: 'Recover health by dealing damage.',
  speed: 'Attack more often with your weapons.',
  crit: 'Land critical hits more often.',
  critDamage: 'Deal more damage on a critical hit.',
  weakpoint: 'Deal more damage when you hit a weak point.',
  dodge: 'Recover spent dodges faster.',
  towerDamage: 'Make your defenses hit harder.',
  towerHealth: 'Your defenses can take more damage before breaking.',
  towerSpeed: 'Your defenses act more often.',
  towerCost: 'Spend less mana to build defenses.',
  mana: 'Earn more mana for building and repairs.',
  repair: 'Restore more health to damaged defenses.',
  cooldown: 'Wait less time between casts.',
  ultimate: 'Charge your ultimate faster.',
  petCooldown: 'Use your pet command more often.',
  splash: 'Cover more ground with area attacks.',
  execute: 'Raise the health threshold for instant kills on non-boss enemies, up to 35%.',
  echoes: 'Hit a surviving target again with a different element for 17% of the hit per echo, up to 3.',
  critBlast: 'Critical hits explode in a 3.5 m radius for 28% of the hit per stack, up to 3.',
  chainOnCrit: 'Critical hits chain lightning to 3 enemies within 8 m of each jump, starting at 60% damage.',
  split: 'Each fragment jumps to 2 nearby enemies within 4 m. Damage starts at 38% of the hit.',
};

export function skillTip(n: Skill) {
  if (n.mobility) return movementTips[n.mobility];
  if (n.element) return 'Change the damage type of this ' + (n.tree === 'defense' ? 'defense.' : 'ability.');
  const stat = primaryStat(n);
  if (stat === 'resource') {
    if (n.tree !== 'ability') return 'Replenish your class resource faster.';
    const base = abilities[n.subject].cost;
    const cost = Math.ceil(base / (1 + n.stats.resource! / 100));
    return cost === base
      ? 'Rounding keeps the cost at ' + base + ' resource per cast.'
      : 'Reduce the cost from ' + base + ' to ' + cost + ' resource per cast.';
  }
  return tips[stat];
}
