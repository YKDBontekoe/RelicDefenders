/**
 * Solo policy comparison. Run with node --import tsx tests/sim.balance.ts
 * [policy, indoor or *] [class number or *] [seed or *] [--rows] [--no-boons] [--slots=2,3,1].
 * Uses fresh profiles and public commands. No injected combat or equipment state.
 */
import assert from 'node:assert/strict';
import { classes, indoorMaps, indoorSiege } from '../packages/content';
import { applyReward, toLoadout } from '../packages/progression';
import { HZ, initPhysics } from '../packages/sim';
import { revision } from '../scripts/revision';
import { fixture } from './progress.fixture';
import { config, driver, play, type Driver } from './sim.fixture';

const plans = [
  [2, 0, 1],
  [1, 0, 2],
  [0, 2],
  [0, 1],
  [2, 1],
  [1, 0, 3],
];
const seeds = [42, 256, 1789];
interface Policy {
  name: string;
  style: Driver['style'];
  mode: number;
  map?: number;
  extractAt?: number;
  sweep?: boolean;
}
const policies: Policy[] = [
  { name: 'hybrid', style: 'hybrid', mode: 0 },
  { name: 'guard', style: 'hybrid', mode: 0 },
  { name: 'build', style: 'build', mode: 0 },
  { name: 'gun', style: 'gun', mode: 0 },
  { name: 'support', style: 'support', mode: 0 },
  { name: 'hunt', style: 'hybrid', mode: 2 },
  { name: 'survive', style: 'gun', mode: 1, extractAt: 7 },
  { name: 'rift', style: 'hybrid', mode: 6, extractAt: 7 },
  { name: 'sweep', style: 'gun', mode: 1, extractAt: 7, sweep: true },
  { name: 'deep', style: 'hybrid', mode: 6, extractAt: 12 },
];
function simulate(policy: Policy, id: number, seed: number) {
  const { p, ctx, h } = fixture(id);
  const pilot: Driver = {
    ...driver(0, policy.style),
    deck: toLoadout(p),
    id: p.id,
    blueprint: slots ?? plans[id],
    guardCore: policy.name === 'guard' || id === 0 || id === 4 || id === 5,
    extractAt: policy.extractAt,
    noBoons: args.includes('--no-boons'),
  };
  if (policy.sweep) {
    pilot.kite = true;
    pilot.alternate = true;
  }
  const bosses = new Set<number>();
  const floor = new Set<string>();
  let lastInterval = '';
  const { result, rewards, pockets } = play(
    config({ seed, mode: policy.mode, map: policy.map ?? 0 }),
    [pilot],
    HZ * 1450,
    (s, session) => {
      for (const enemy of s.enemies) if (enemy.boss >= 0) bosses.add(enemy.id);
      if (s.phase !== 'prep' && s.phase !== 'postmatch') return;
      const interval = s.phase + s.wave;
      if (interval === lastInterval) return;
      lastInterval = interval;
      for (const drop of session.privateState(p.id).drops) floor.add(drop.loot.id);
    },
  );
  // Timed victory credit precedes manual post-match pickup receipts.
  const last = rewards.findLast((reward) => reward.result !== 'pickup'),
    secured = pockets[0].secured!;
  assert.ok(last, 'expected at least one receipt');
  assert.ok(
    result.phase === 'victory' || result.phase === 'defeat',
    [policy.name, classes[id].name, seed, 'did not settle by the tick limit at wave', result.wave].join(' '),
  );
  assert.equal(last.result, result.phase === 'defeat' ? 'defeat' : policy.extractAt ? 'extract' : 'victory');
  assert.equal(
    secured.xp,
    rewards.reduce((total, x) => total + x.xp, 0),
  );
  assert.equal(secured.count, rewards.flatMap((x) => x.loot).length);
  for (const reward of rewards) applyReward(p, reward, ctx);
  const report = result.reports[p.id];
  const heroShare = Math.round((100 * report.damage) / (report.damage + report.defenseDamage || 1));
  return {
    policy: policy.name,
    hero: classes[id].name,
    seed,
    result: last.result,
    wave: result.wave,
    seconds: last.seconds,
    bossesSeen: bosses.size,
    bossesBanked: rewards.flatMap((x) => x.bosses).length,
    hp: result.objectives.length
      ? Math.round(100 * Math.min(...result.objectives.map((o) => o.hp / o.maxHp)))
      : null,
    heroShare,
    heroDamage: report.damage,
    towerDamage: report.defenseDamage,
    deaths: report.deaths,
    xp: secured.xp,
    level: h.level,
    loot: secured.count,
    floor: floor.size,
    lost: secured.lost,
    checkpoints: rewards.filter((x) => x.result === 'checkpoint').map((x) => x.wave),
  };
}
type Run = ReturnType<typeof simulate>;
function summary(policy: Policy, id: number, runs: Run[]) {
  const wins = runs.filter((r) => r.result !== 'defeat');
  const total = (read: (r: Run) => number) => runs.reduce((sum, r) => sum + read(r), 0);
  const mean = (read: (r: Run) => number) => Math.round(total(read) / runs.length);
  const values = (read: (r: Run) => number) => {
    const entries = runs.map(read);
    const min = Math.min(...entries),
      max = Math.max(...entries);
    return min === max ? String(min) : min + '–' + max;
  };
  return {
    policy: policy.name,
    hero: classes[id].name,
    clears: wins.length + '/' + runs.length,
    lossWaves:
      runs
        .filter((r) => r.result === 'defeat')
        .map((r) => r.wave)
        .join(',') || '-',
    bosses: total((r) => r.bossesBanked) + '/' + total((r) => r.bossesSeen),
    seconds: values((r) => r.seconds),
    heroPct: mean((r) => r.heroShare),
    towerPct: 100 - mean((r) => r.heroShare),
    hpPct: runs.every((r) => r.hp !== null) ? mean((r) => r.hp!) : '-',
    deaths: total((r) => r.deaths),
    level: values((r) => r.level),
    xp: values((r) => r.xp),
    loot: values((r) => r.loot),
    floor: values((r) => r.floor),
    lost: total((r) => r.lost),
  };
}
await initPhysics();
const args = process.argv.slice(2);
const [task = '*', hero = '*', seed = '*'] = args.filter((x) => !x.startsWith('--'));
const order = args.find((x) => x.startsWith('--slots='))?.slice(8);
if (order !== undefined) assert.match(order, /^[0-3](,[0-3]){0,11}$/, 'Use 1–12 defense slots from 0 to 3');
const slots = order?.split(',').map(Number);
const results: ReturnType<typeof summary>[] = [];
const rows = args.includes('--rows');
if (!rows) console.log({ revision: revision(), node: process.version });
// Keep the original Emberfall matrix comparable. Run the same hybrid
// plan in every compact room only when requested.
const selected: Policy[] =
  task === 'indoor'
    ? indoorMaps.map((site, map) => ({ name: site.name, style: 'hybrid', mode: indoorSiege, map }))
    : policies.filter((policy) => task === '*' || task === policy.name);
for (const policy of selected) {
  for (const id of classes.keys()) {
    if (hero !== '*' && Number(hero) !== id) continue;
    if (policy.sweep && id !== 0 && id !== 4) continue;
    const runs = seeds.filter((s) => seed === '*' || s === Number(seed)).map((s) => simulate(policy, id, s));
    assert.ok(runs.length > 0, 'Choose 42, 256 or 1789 as the seed.');
    if (rows) for (const run of runs) console.log(JSON.stringify(run));
    results.push(summary(policy, id, runs));
  }
}
assert.ok(results.length > 0, 'No matching policy and class.');
if (!rows) console.table(results);
