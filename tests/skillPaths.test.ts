import test from 'node:test';
import assert from 'node:assert/strict';
import { classes } from '../packages/content';
import {
  refundSkill,
  skillBudget,
  skillCost,
  skillPoints,
  skillPreview,
  skillRoute,
  skillTree,
  skillWeb,
  treeCost,
} from '../packages/progression';
import {
  findSkills,
  layoutSkills,
  pathBonuses,
  planPath,
  planSkill,
  skillTip,
} from '../apps/client/ui/skillPaths';
import { parseAction } from '../packages/db/validation';
import { fixture } from './progress.fixture';

void test('one connected skill map includes every eligible skill once for every class', () => {
  for (const [id] of classes.entries()) {
    const { h } = fixture(id);
    const map = layoutSkills(id);
    const { parents } = skillWeb(h);
    const allowed = skillTree.filter((n) => n.tree !== 'class' || n.subject === id);
    assert.deepEqual(
      [...map.stars.keys()].sort((a, b) => a - b),
      allowed.map((n) => n.id),
    );
    assert.equal(map.stars.size, 1008);
    assert.equal(map.links.filter((l) => l.from === -1).length, 6);
    assert.ok(
      map.branches.every(
        (b) => b.summary && b.focus && b.nodes.every((n) => n.branch === b.name && skillTip(n)),
      ),
    );
    const reached = new Set([-1]);
    for (const { from, to } of map.links) {
      assert.ok(reached.has(from));
      assert.ok(from === -1 ? !parents(skillTree[to]).length : parents(skillTree[to]).includes(from));
      reached.add(to);
    }
    assert.equal(reached.size, map.stars.size + 1);
    const stars = [...map.stars.values()];
    for (const [i, a] of stars.entries()) {
      for (let j = 0; j < i; j++) {
        const b = stars[j];
        assert.ok((a.x - b.x) ** 2 + (a.y - b.y) ** 2 > 55 ** 2);
      }
    }
  }
});

void test('search finds exact tools, stats and movement skills across the whole map', () => {
  const { h } = fixture(2);
  const map = layoutSkills(h.classId);
  const find = (text: string) => findSkills(map, text);
  assert.equal(find('gravity well')[0].branch, 'Gravity well');
  assert.equal(find('survival')[0].branch, 'Vigor');
  assert.equal(find('movement')[0].branch, 'Swift step');
  assert.equal(find('cheaper building')[0].branch, 'Supply line');
  assert.equal(find('steel oath').length, 0);
  assert.equal(find('foundry')[0].tree, 'class');
  assert.ok(find('health').some((n) => n.branch === 'Vigor'));
  const dash = find('air dash')[0];
  assert.equal(dash.mobility, 'airDash');
  assert.match(pathBonuses(skillRoute(h, [], dash).map((id) => skillTree[id])), /Air dash/);
});

void test('skill effects explain mobility, hero recovery and rounded per-cast costs separately', () => {
  const { branches } = layoutSkills(2);
  const branch = (name: string) => branches.find((b) => b.name === name)!.nodes;
  const momentum = branch('Shield rush')[1];
  assert.equal(momentum.description, '+9% Casting efficiency');
  assert.equal(pathBonuses([momentum]), momentum.description);
  assert.match(skillTip(momentum)!, /at 12 resource per cast/);
  assert.match(skillTip(branch('Singularity')[1])!, /from 30 to 28 resource per cast/);
  assert.match(branch('Arcanum')[1].description, /Resource gain/);
  assert.match(skillTip(branch('Runesmith')[1])!, /145 base damage/);
});

void test('route preview totals repeated stats, respects point limits and swaps keystones', () => {
  const { h, p, act } = fixture();
  const plan = skillRoute(h, [], skillTree[5]);
  assert.equal(skillCost(plan), 4);
  assert.equal(skillPreview(h, plan, skillPoints(p, h)), '');
  assert.equal(pathBonuses(plan.map((id) => skillTree[id])), '+4% Health · +5% Regeneration · +5% Healing');
  assert.deepEqual(refundSkill(h, plan, skillTree[0]), []);
  const sun = skillRoute(h, plan, skillTree[8]);
  assert.throws(() => act({ type: 'skills', hero: h.id, skills: sun }), /Insufficient/);
  assert.deepEqual(h.skills, []);
  h.level = 100;
  const moon = skillRoute(h, sun, skillTree[9]);
  assert.equal(skillPreview(h, moon, skillPoints(p, h)), '');
  assert.ok(moon.includes(9) && !moon.includes(8));
});

void test('either side of a junction sustains its outward routes after refunds', () => {
  const { h, p, act } = fixture();
  const { rings, parents } = skillWeb(h);
  const target = rings[1][1][0];
  const [left, right] = parents(target).map((id) => skillTree[id]);
  const viaLeft = skillRoute(h, [], left);
  const viaRight = skillRoute(h, [], right);
  assert.deepEqual(skillRoute(h, viaRight, target), [...viaRight, target.id]);
  assert.equal(skillPreview(h, [...viaLeft, target.id], skillPoints(p, h)), '');
  act({ type: 'skills', hero: h.id, skills: [...viaLeft, ...viaRight, target.id] });
  const kept = refundSkill(h, h.skills, left);
  assert.ok(kept.includes(target.id));
  assert.equal(skillPreview(h, kept, skillPoints(p, h)), '');
  assert.ok(!refundSkill(h, kept, right).includes(target.id));
  assert.throws(() => act({ type: 'skills', hero: h.id, skills: [target.id] }), /Connect/);
});

void test('an old independent tool survives loadout restore but cannot be purchased disconnected', () => {
  const { h, p, act } = fixture();
  const [tool] = findSkills(layoutSkills(h.classId), 'Gravity well');
  const apply = (skills: number[]) => act({ type: 'skills', hero: h.id, skills });
  h.skills = [tool.id];
  act({ type: 'loadout', hero: h.id, op: 'save', index: 0, name: 'Old build' });
  apply([tool.id, 0]);
  apply([]);
  assert.throws(() => apply([tool.id]), /Connect/);
  act({ type: 'loadout', hero: h.id, op: 'apply', index: 0 });
  assert.deepEqual(h.skills, [tool.id]);
  assert.equal(skillPreview(h, h.skills, skillPoints(p, h)), '');
});

void test('skill quotes include prerequisites, respect draft points and credit replaced keystones', () => {
  const { h, p } = fixture();
  const [tool] = findSkills(layoutSkills(h.classId), 'Gravity well');
  const draft: number[] = [];
  const route = planSkill(h, draft, tool, skillPoints(p, h));
  assert.equal(tool.cost, 2);
  assert.equal(route.extra.length, 6);
  assert.equal(route.price, 8);
  assert.equal(route.shortfall, 2);
  assert.deepEqual(draft, []);
  assert.deepEqual(h.skills, []);
  const partial = planSkill(h, [0], skillTree[5], skillPoints(p, h));
  assert.equal(partial.price, 3);
  assert.equal(partial.extra.length, 2);
  const dash = planSkill(h, [], skillTree[31], skillPoints(p, h));
  assert.equal(dash.price, 3);
  assert.equal(dash.extra.length, 1);
  h.level = 100;
  const sun = planSkill(h, [], skillTree[8], skillPoints(p, h));
  const moon = planSkill(h, sun.next, skillTree[9], skillPoints(p, h));
  assert.deepEqual(moon.delta.loss, [skillTree[8]]);
  assert.equal(moon.price, 1);
  assert.equal(moon.shortfall, 0);
  assert.equal(planSkill(h, moon.next, skillTree[9], skillPoints(p, h)).active, true);
  assert.equal(skillPreview(h, moon.next, skillPoints(p, h)), '');
});

void test('a full tree is one of each keystone pair plus everything else, and it can be learned', () => {
  for (const classId of classes.keys()) {
    const { h, p, act } = fixture(classId);
    const { rings } = skillWeb(h);
    const full = rings.flat(2).filter((n) => !n.excludes?.length || n.id < n.excludes[0]);
    const ids = full.map((n) => n.id);
    assert.equal(ids.length, 918);
    assert.equal(skillCost(ids), treeCost(classId));
    h.level = 100;
    p.mastery = Math.ceil((treeCost(classId) - 125) / 2) - 1;
    assert.throws(() => act({ type: 'skills', hero: h.id, skills: ids }), /Insufficient/);
    p.mastery++;
    assert.equal(skillPoints(p, h), treeCost(classId));
    act(parseAction({ type: 'skills', hero: h.id, skills: ids }));
    assert.equal(h.skills.length, 918);
    p.mastery += 500;
    assert.equal(skillPoints(p, h), treeCost(classId), 'Points stop at a full tree');
  }
});

void test('skill points come from levels, milestones, prestige and mastery', () => {
  const { h, p, act } = fixture();
  const at = (level: number) => {
    h.level = level;
    return skillPoints(p, h);
  };
  p.mastery = 30;
  assert.deepEqual([1, 9, 10, 50, 99].map(at), [6, 14, 17, 65, 122]);
  assert.equal(at(100), 125 + 60);
  act({ type: 'prestige', hero: h.id, confirm: true });
  assert.equal(skillPoints(p, h), 6 + 10 + 60);
  // Another hero earns its own way to the account's mastery points.
  act({ type: 'create', name: 'Reed', classId: 0 });
  assert.equal(skillPoints(p, p.heroes[1]), 6);
});

void test('a build learned under older prices survives and can shrink but never grow', () => {
  const { h, p, act } = fixture();
  h.level = 2;
  h.skills = skillRoute(h, [], skillTree[8]);
  assert.equal(skillCost(h.skills), 9);
  assert.equal(skillPoints(p, h), 7);
  assert.equal(skillBudget(p, h), 9);
  const apply = (skills: number[]) => act({ type: 'skills', hero: h.id, skills });
  assert.throws(() => apply([...h.skills, 2]), /Insufficient/);
  act({ type: 'loadout', hero: h.id, op: 'save', index: 0, name: 'Old prices' });
  // Rearranging within the present cost is fine.
  apply([...h.skills]);
  apply(refundSkill(h, h.skills, skillTree[8]));
  assert.equal(skillBudget(p, h), 7);
  assert.throws(() => apply([...h.skills, 8]), /Insufficient/);
  // A preset is a new purchase, so it cannot smuggle points past a refund or prestige.
  assert.throws(() => act({ type: 'loadout', hero: h.id, op: 'apply', index: 0 }), /Insufficient/);
});

void test('learning a path fills it as far as points allow and leaves the keystone choice open', () => {
  const { h, p } = fixture();
  const vigor = layoutSkills(h.classId).branches.find((b) => b.name === 'Vigor')!;
  const short = planPath(h, [], vigor, 6);
  assert.deepEqual([short.count, short.price], [6, 6]);
  const whole = planPath(h, [], vigor, 50);
  assert.deepEqual(whole.next, [0, 1, 2, 3, 4, 5, 6, 7]);
  const chosen = planPath(h, skillRoute(h, [], skillTree[9]), vigor, 50);
  assert.ok(chosen.next.includes(9) && !chosen.next.includes(8));
  assert.equal(chosen.next.length, 9);
  assert.equal(skillPreview(h, whole.next, skillPoints(p, h) + 2), '');
});
