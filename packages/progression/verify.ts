import { validateMerchant } from './merchant';
import { SlotId } from './catalog';
import { abilities, classes, defenses, maps, weapons } from '../content';
import { countStats, effects, runeTypes, sets, statNames, tiers, uniques } from './catalog';
import { codex } from './collection';
import { requireRule } from './loot';
import { skillTree, skillWeb } from './skills';
import type { Stats } from '../sim/types';

/**
 * Rejects inconsistent drop tables, effects, codex entries or skill graphs with RuleError at startup.
 * Run before admitting players.
 */
export function validateProgression() {
  validateMerchant();
  requireRule(
    tiers.length === 8 && Math.abs(tiers.reduce((sum, t) => sum + t.chance, 0) - 100) < 1e-6,
    'Invalid reward distribution.',
  );
  requireRule(
    tiers.every(
      (t, i) =>
        t.affixes === i + 1 &&
        t.sockets === Math.max(0, i - 1) &&
        t.effects === (i >= 6 ? 2 : i >= 4 ? 1 : 0),
    ),
    'Invalid tier capacity.',
  );
  requireRule(
    uniques.length === maps.length &&
      new Set(uniques.map((u) => u.signature)).size === uniques.length &&
      uniques.every((u) => !!effects[u.signature]),
    'Missing boss equipment.',
  );
  requireRule(
    uniques.every((i) => (i.slot === SlotId.MainHand ? !!weapons[i.weapon] : i.weapon === -1)),
    'Invalid unique category.',
  );
  requireRule(new Set(codex.map((v) => v.id)).size === codex.length, 'Duplicate codex IDs.');
  requireRule(
    codex.every((v) => v.map < 0 || !!maps[v.map]),
    'Invalid codex source.',
  );
  const check = (stats: Stats) => {
    requireRule(Object.entries(stats).length > 0, 'An effect must change gameplay.');
    for (const [key, n] of Object.entries(stats)) {
      requireRule(key in statNames && Number.isFinite(n) && n !== 0, 'Invalid effect ' + key);
      if (countStats.has(key as keyof Stats))
        requireRule(Number.isInteger(n), 'Proc counts must be integral.');
    }
  };
  for (const set of sets) for (const bonus of set.bonuses) check(bonus);
  for (const e of effects) check(e.stats);
  for (const r of runeTypes) {
    requireRule(r.specs.length === 4, 'Missing rune specialization.');
    for (const spec of r.specs) check(spec.stats);
  }
  requireRule(skillTree.filter((n) => n.tree === 'shared').length >= 300, 'Shared paths missing.');
  for (const [tree, entries] of [
    ['class', classes],
    ['defense', defenses],
    ['ability', abilities],
  ] as const) {
    entries.forEach((v, i) => {
      const nodes = skillTree.filter((n) => n.tree === tree && n.subject === i);
      requireRule(
        tree === 'class' ? nodes.length === 50 : nodes.length >= 10 && nodes.length <= 15,
        'Invalid path length for ' + v.name,
      );
      if (tree !== 'class')
        requireRule(
          nodes.some((n) => n.unlock && !n.parents.length),
          'No unlock for ' + v.name,
        );
    });
  }
  classes.forEach((_, classId) => {
    const { rings, parents } = skillWeb({ classId, skills: [] });
    const seen = new Set<number>();
    for (const [index, ring] of rings.entries())
      for (const group of ring)
        for (const n of group) {
          requireRule(
            !seen.has(n.id) && (n.tree !== 'class' || n.subject === classId),
            'Invalid skill web membership.',
          );
          requireRule(
            (index === 0 || parents(n).length > 0) && parents(n).every((id) => seen.has(id)),
            'Broken skill web route.',
          );
          seen.add(n.id);
        }
    requireRule(
      seen.size === skillTree.filter((n) => n.tree !== 'class' || n.subject === classId).length,
      'Missing skill web entries.',
    );
  });
  skillTree.forEach((node, i) => {
    requireRule(node.id === i && node.cost > 0, 'Invalid skill id or cost.');
    check(node.stats);
    requireRule(
      node.parents.every((id) => id < i && skillTree[id]?.branchId === node.branchId),
      'Broken skill link ' + node.name,
    );
    requireRule(
      node.excludes?.every((id) => skillTree[id]?.excludes?.includes(i)) ?? true,
      'Asymmetric choices in ' + node.branch,
    );
  });
}
