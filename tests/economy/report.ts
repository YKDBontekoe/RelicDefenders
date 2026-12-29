import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { difficultyName, modes, ModeId } from '../../packages/content';
import { balance, economy, senses } from '../../packages/progression/economy';
import { hours } from './hours';
import { type Metric, type Report, type Scenario } from './model';
import { output, type Trace } from './record';

const keys = (r: Scenario) => [r.mode, r.size, r.difficulty, r.outcome, r.level, r.sense];
const id = (r: Scenario) => keys(r).join('/');
const cols = ['mean', 'median', 'p10', 'p90'];
const rounds = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(8)) : 'NA');

function files(prefix: string) {
  assert.match(prefix, /^[\w-]+$/);
  const items = readdirSync(output).filter((f) => new RegExp('^' + prefix + '-[0-9]+\\.jsonl$').test(f));
  return items
    .flatMap((f) =>
      readFileSync(output + '/' + f, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Report),
    )
    .sort((a, b) => id(a).localeCompare(id(b), 'en', { numeric: true }));
}

function exportRows(rows: Report[]) {
  const name = ['mode', 'players', 'difficulty', 'outcome', 'level', 'sense', 'traces', 'samples'];
  const metrics = Object.keys(rows[0].summary) as Metric[];
  const hoursKeys = ['find', 'findSet', 'buy', 'buySet', 'ascend', 'ascendSet'] as const;
  const labels = (s: string) => cols.map((c) => s + '_' + c);
  const main = [name.concat(metrics.flatMap(labels)).join(',')];
  const timing = [name.concat('tier', hoursKeys.flatMap(labels)).join(',')];
  for (const r of rows) {
    const values = [
      modes[r.mode].name,
      r.size,
      difficultyName(r.difficulty),
      r.outcome,
      r.level,
      senses[r.sense].name,
      r.traces,
      r.samples,
    ];
    main.push([...values, ...metrics.flatMap((m) => r.summary[m])].join(','));
    for (const item of hours(r))
      timing.push([...values, item.tier, ...hoursKeys.flatMap((k) => item[k].map(rounds))].join(','));
  }
  writeFileSync(output + '/balance.csv', main.join('\n') + '\n');
  writeFileSync(output + '/hours.csv', timing.join('\n') + '\n');
}

// Compare like for like. Level and strategy stay fixed across ranks. A planned
// fifth-wave exit is a completed endless route. HQ has no mission economy.
function audit(rows: Report[]) {
  const index = new Map(rows.map((r) => [id(r), r]));
  const issues: string[] = [];
  const comparisons = { ranks: 0, restarts: 0, early: 0, silver: 0, senseGroups: 0 };
  const reference = new Map<number, Report[]>();
  const check = (ok: boolean, why: string, r: Report) => {
    if (!ok) issues.push(why + ' ' + id(r));
  };
  for (const r of rows) {
    if (r.outcome !== 'success' && r.outcome !== 'flawless') continue;
    const d = r.difficulty;
    if (d > 0) {
      const other = index.get(id({ ...r, difficulty: d - 1 }));
      if (other) {
        comparisons.ranks++;
        for (const m of ['gross', 'net', 'sellAll'] as const)
          check(r.summary[m][0] > other.summary[m][0], 'reversal ' + m, r);
      }
    }
    if (r.outcome !== 'success') continue;
    if (r.sense === 'keen' && r.level === economy.sense.maximum) {
      const group = (Object.keys(senses) as Scenario['sense'][]).map((sense) =>
        index.get(id({ ...r, sense }))!,
      );
      comparisons.senseGroups++;
      for (const [metric, expected] of [
        ['rarePct', 'keen'],
        ['targeted', 'seeker'],
        ['quality', 'artisan'],
        ['materials', 'prospector'],
        ['runes', 'prospector'],
        ['eggs', 'prospector'],
      ] as const) {
        const score = group.find((a) => a.sense === expected)!.summary[metric][0];
        check(
          group.every((a) => a.sense === expected || a.summary[metric][0] < score),
          'Sense specialty ' + metric,
          r,
        );
      }
    }
    for (const outcome of ['early', 'restart', 'silver'] as const) {
      const alt = index.get(id({ ...r, outcome }));
      if (!alt) continue;
      if (outcome === 'silver') {
        comparisons.silver++;
        continue;
      }
      if (outcome === 'early') comparisons.early++;
      else comparisons.restarts++;
      for (const m of ['gross', 'sellAll'] as const)
        check(r.summary[m][0] > alt.summary[m][0], outcome + ' pays more ' + m, r);
    }
    if (r.sense === 'keen' && r.level === economy.study.level[d]) {
      if (!reference.has(d)) reference.set(d, []);
      reference.get(d)!.push(r);
    }
  }
  for (const [d, scenarios] of reference) {
    const rates = scenarios.map((r) => r.summary.gross[0]);
    const spread = Math.max(...rates) / Math.min(...rates) - 1;
    const main = scenarios.find((r) => r.mode === ModeId.Campaign && r.size === 1)!;
    const flawless = index.get(id({ ...main, outcome: 'flawless' }))!;
    const [low, high] = balance(d).target;
    const [mean, , tail] = flawless.summary.items;
    check(mean >= low && mean <= high && tail >= low - 2, 'density', flawless);
    check(spread <= 0.25, 'mode spread', main);
    const tier = [0, 0, 1, 2, -1, 3, 3][d];
    if (tier >= 0) {
      const [min, max] = economy.hours[tier];
      const budget = hours(main)[tier];
      for (const route of ['buy', 'ascend'] as const)
        check(budget[route][0] >= min && budget[route][0] <= max, route + ' hours ' + budget[route][0], main);
    }
    console.log(
      difficultyName(d),
      'mode spread',
      (spread * 100).toFixed(2) + '%',
      'density',
      mean,
      tail,
      'income',
      main.summary.gross[0],
    );
  }
  console.log({ comparisons, issues: issues.length });
  return issues;
}

function format(n: number) {
  return Number.isFinite(n)
    ? Number(n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : n >= 0.1 ? 2 : 5)).toLocaleString('en-US', {
        maximumFractionDigits: 5,
      })
    : '—';
}
const tuple = (a: number[]) => a.map(format).join(' / ');
function tables(rows: Report[]) {
  const ref = rows.filter(
    (r) => r.level === economy.study.level[r.difficulty] && r.sense === 'keen' && r.outcome === 'success',
  );
  const solo = ref.filter((r) => r.mode === ModeId.Campaign && r.size === 1);
  const chosen = rows.filter(
    (r) =>
      r.mode === ModeId.Campaign &&
      r.size === 1 &&
      r.difficulty === 5 &&
      r.level === 100 &&
      r.sense === 'keen' &&
      r.outcome === 'success',
  )[0];
  const out: string[] = [];
  const line = (...cells: (number | string)[]) => out.push('| ' + cells.join(' | ') + ' |');
  function head(...labels: string[]) {
    out.push('');
    line(...labels);
    line('---', ...labels.slice(1).map(() => '---:'));
  }
  for (const metrics of [
    ['items', 'drops', 'upgrades', 'autoPct'],
    ['mission', 'sold', 'gross', 'spent', 'net'],
    ['materials', 'crystals', 'shards', 'essence'],
    ['runes', 'eggs', 'power', 'inventorySeconds'],
    ['legendaryFound', 'mythicFound', 'ascendantFound', 'divineFound'],
  ] as const) {
    head('Difficulty', ...metrics);
    for (const r of solo) line(difficultyName(r.difficulty), ...metrics.map((m) => tuple(r.summary[m])));
  }
  head('Mode', 'Seats', ...economy.ranks.map((_, d) => difficultyName(d)));
  for (const r of ref.filter((r) => !r.difficulty))
    line(
      modes[r.mode].name,
      r.size,
      ...ref.filter((s) => s.mode === r.mode && s.size === r.size).map((s) => format(s.summary.gross[0])),
    );
  head('Difficulty', 'Tier', 'Find', 'Buy', 'Ascend', 'Find set', 'Buy set', 'Ascend set');
  for (const r of solo) {
    const i = [0, 0, 1, 2, -1, 3, 3][r.difficulty];
    if (i < 0) continue;
    const a = hours(r)[i];
    line(
      difficultyName(r.difficulty),
      a.tier,
      ...[a.find, a.buy, a.ascend, a.findSet, a.buySet, a.ascendSet].map(tuple),
    );
  }
  head('Level', 'Sense', 'Rare+ %', 'Targeted/h', 'Mean roll %', 'Pristine/h', 'Runes/h', 'Gold/h');
  for (const r of rows.filter(
    (r) =>
      r.mode === chosen.mode &&
      r.size === chosen.size &&
      r.difficulty === chosen.difficulty &&
      r.outcome === 'success',
  )) {
    const s = r.summary;
    line(
      r.level,
      senses[r.sense].name,
      ...[s.rarePct, s.targeted, s.quality, s.pristine, s.runes, s.gross].map((a) => format(a[0])),
    );
  }
  head('Outcome', 'Seats', 'Drops/h', 'Gold/h', 'Upgrades/h', 'Auto %');
  for (const r of rows.filter(
    (r) => r.mode === ModeId.EndlessRift && r.difficulty === 5 && r.sense === 'keen' && r.level === 100,
  )) {
    const s = r.summary;
    line(r.outcome, r.size, ...[s.drops, s.gross, s.upgrades, s.autoPct].map(tuple));
  }
  const scenarios = rows.filter((r) => r.outcome === 'success');
  for (const m of ['gross', 'sellAll', 'upgrades', 'materials', 'shards'] as const) {
    const best = scenarios.reduce((a, b) => (a.summary[m][0] >= b.summary[m][0] ? a : b));
    out.push(m + ' ' + id(best) + ' ' + tuple(best.summary[m]));
  }
  writeFileSync(output + '/tables.md', out.join('\n') + '\n');
}

export function report(prefix: string, all: Trace[], expected: Map<string, number>) {
  const rows = files(prefix);
  assert.equal(new Set(rows.map(id)).size, rows.length, 'Duplicate scenarios');
  assert.equal(rows.length, expected.size, 'Run every shard of --roll before reporting');
  for (const r of rows) {
    assert.equal(r.traces, expected.get(id(r)), id(r));
    assert.ok(r.samples >= economy.study.samples);
    for (const a of Object.values(r.summary)) {
      assert.ok(a.every(Number.isFinite));
      assert.ok(a[2] <= a[1] && a[1] <= a[3]);
    }
  }
  console.log(
    all.length +
      ' fights, ' +
      rows.length +
      ' scenarios, ' +
      rows.reduce((s, r) => s + r.samples, 0) +
      ' samples including shared flawless trials',
  );
  exportRows(rows);
  tables(rows);
  const issues = audit(rows);
  writeFileSync(output + '/audit.txt', issues.join('\n') + '\n');
  if (issues.length) throw Error('Balance checks require review. See ' + output + '/audit.txt');
}
