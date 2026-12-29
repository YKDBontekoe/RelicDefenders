import { appendFileSync, readdirSync, writeFileSync } from 'node:fs';
import { modes, battlefield } from '../packages/content';
import { chestGrade, economy, senses } from '../packages/progression/economy';
import type { Sense } from '../packages/progression';
import { complete, output, record, records, type Trace } from './economy/record';
import { simulate, type Outcome, type Scenario, type Report } from './economy/model';

const [task, part = '0', count = '1', description = 'default'] = process.argv.slice(2);
const traces = () =>
  readdirSync(output)
    .filter((f) => /^combat-(\d+|veteran)\.jsonl$/.test(f))
    .flatMap((f) => records(output + '/' + f))
    .sort((a, b) => a.seed - b.seed);
function cases(t: Trace, outcome: Outcome) {
  switch (outcome) {
    case 'failed':
      return t.outcome === 'defeat';
    case 'early':
      return t.policy === 'extract' && t.outcome === 'extract';
    default:
      return t.policy === 'fight' && t.outcome !== 'defeat';
  }
}

function* scenarios(t: Trace): Generator<Scenario> {
  const { mode, size, difficulty } = t;
  const ref = economy.study.level[difficulty];
  const base = { mode, size, difficulty };
  if (task === '--diagnose') {
    for (const level of [...new Set([1, 50, 100, ref])]) {
      for (const outcome of ['success', 'flawless'] as const)
        yield { ...base, sense: 'keen', level, outcome };
    }
    return;
  }
  if (task === '--pilot' || task === '--sweep') {
    yield { ...base, sense: 'keen', level: ref, outcome: 'flawless' };
    return;
  }
  if (task === '--gate') {
    if (mode !== 0) return;
    for (const sense of ['seeker', 'keen'] as const)
      yield { ...base, sense, level: 100, outcome: 'flawless' };
    yield { ...base, sense: 'keen', level: ref, outcome: 'success' };
    if (size === 1)
      for (const outcome of ['silver', 'restart'] as const)
        yield { ...base, sense: 'seeker', level: 100, outcome };
    return;
  }
  for (const outcome of ['success', 'flawless', 'early', 'failed'] as const) {
    for (const level of [1, 50, 100])
      for (const sense of Object.keys(senses) as Sense[]) yield { ...base, sense, level, outcome };
    if (![1, 50, 100].includes(ref)) yield { ...base, sense: 'keen', level: ref, outcome };
  }
  for (const outcome of ['silver', 'restart'] as const) {
    yield { ...base, sense: 'keen', level: ref, outcome };
    if (ref !== 100) yield { ...base, sense: 'keen', level: 100, outcome };
  }
}
function alreadyFlawless(t: Trace) {
  const { rules } = modes[t.activity],
    limit = rules.waves ?? battlefield(t.waves[0].region, t.activity).waves;
  return t.waves.every(
    (w, i) =>
      i + 1 === limit || chestGrade(rules.weaponsOnly, w.down, rules.weaponsOnly ? w.hurt : w.breached) === 2,
  );
}

function groupsOf(all: Trace[]) {
  const groups = new Map<string, Trace[]>();
  for (const t of all) {
    const k = [t.mode, t.size, t.difficulty].join('/');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(t);
  }
  return groups;
}

function checkScenarios(all: Trace[]) {
  const expected = new Map<string, number>();
  for (const group of groupsOf(all).values()) {
    for (const s of scenarios(group[0])) {
      const n = group.filter((t) => cases(t, s.outcome)).length;
      if (!n && s.outcome === 'early' && !group.some((t) => modes[t.activity].risk)) continue;
      if (!n) throw Error('Missing mission sample for ' + JSON.stringify(s));
      expected.set([s.mode, s.size, s.difficulty, s.outcome, s.level, s.sense].join('/'), n);
    }
  }
  return expected;
}

function roll(all: Trace[]) {
  const groups = groupsOf(all);
  let index = 0;
  const file = output + '/' + description + '-' + part + '.jsonl';
  writeFileSync(file, '');
  for (const group of [...groups.values()].sort(
    (a, b) => a[0].mode - b[0].mode || a[0].size - b[0].size || a[0].difficulty - b[0].difficulty,
  )) {
    if (index++ % Number(count) !== Number(part)) continue;
    const complete = new Map<string, Report>();
    for (const scenario of scenarios(group[0])) {
      const { mode, size, difficulty, outcome, level, sense } = scenario;
      const subset = group.filter((t) => cases(t, outcome));
      if (!subset.length) continue;
      const start = performance.now();
      const key = [sense, level].join('/');
      const shared = outcome === 'flawless' && subset.every(alreadyFlawless) && complete.get(key);
      const report = shared
        ? { ...shared, outcome }
        : simulate(
            scenario,
            subset,
            task === '--diagnose' ? 2000 : task === '--pilot' ? 10000 : economy.study.samples,
          );
      if (outcome === 'success') complete.set(key, report);
      appendFileSync(file, JSON.stringify(report) + '\n');
      const s = report.summary;
      console.log(
        [
          mode,
          size,
          difficulty,
          outcome,
          level,
          sense,
          Math.round(performance.now() - start),
          ...[s.items, s.rarePct, s.mission, s.sold, s.gross, s.sellAll].map((a) => Math.round(a[0])),
        ].join(' '),
      );
    }
  }
}
if (task === '--record') await record(Number(part), Number(count));
else if (task === '--complete') await complete(traces());
else if (task === '--report') {
  const { report } = await import('./economy/report');
  const all = traces();
  report(process.argv[3] ?? 'default', all, checkScenarios(all));
} else if (['--diagnose', '--pilot', '--sweep', '--gate', '--roll'].includes(task)) roll(traces());
else
  throw Error(
    'Use --record, --complete, --pilot, --diagnose, --sweep, --gate, --roll or --report <prefix>. Recording and roll tasks are followed by part index, part count and optional output prefix.',
  );
