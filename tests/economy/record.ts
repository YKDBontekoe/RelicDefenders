import { wavePlan } from '../../packages/content/assault';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { classes, ClassId, daily, ModeId, modes } from '../../packages/content';
import { receive, rollItem, setEquipment, slots, toLoadout } from '../../packages/progression';
import { HZ, initPhysics, type Snapshot } from '../../packages/sim';
import { revision } from '../../scripts/revision';
import { fixture, source } from '../progress.fixture';
import { config, driver, play } from '../sim.fixture';

export const output = '.artifacts/economy';

export interface Wave {
  /** Reward share of each troop, below one in a horde. */
  worth: number;
  normal: number;
  elites: number;
  bosses: number;
  down: boolean;
  hurt: boolean;
  breached: boolean;
  region: number;
  seconds: number;
  cleared: boolean;
}

interface Scenario {
  mode: number;
  size: number;
  difficulty: number;
  seed: number;
  policy: 'fight' | 'stop' | 'extract';
  veteran?: boolean;
}
export interface Trace extends Scenario {
  activity: number;
  modifiers: number[];
  outcome: 'victory' | 'extract' | 'defeat';
  waves: Wave[];
  seconds: number;
  revision: string;
}

function cases() {
  const cases: Scenario[] = [];
  for (const [mode, rules] of modes.entries()) {
    if (mode === ModeId.Headquarters) continue;
    for (const size of rules.min === 4 ? [4, 8] : [1, 4]) {
      for (let difficulty = 0; difficulty <= 6; difficulty++) {
        const days = mode === ModeId.DailyChallenge ? [20816, 20803, 20826] : [42, 256, 1789];
        for (const seed of days) cases.push({ mode, size, difficulty, seed, policy: 'fight' });
        cases.push({ mode, size, difficulty, seed: days[0], policy: 'stop' });
        if (rules.risk || mode === ModeId.DailyChallenge)
          cases.push({ mode, size, difficulty, seed: days[2], policy: 'extract' });
      }
    }
  }
  return cases;
}

function equipped(seed: number, index: number, survival: boolean, veteran = false) {
  const { p, h, ctx } = fixture(survival ? ClassId.Arcanist : ClassId.Engineer);
  h.level = 100;
  const { rand } = source(seed + index);
  if (veteran) {
    p.weapons.fill(40000);
    p.defenses.fill(40000);
    p.mastery = 40;
  }
  for (const slot of slots.keys()) {
    const item = rollItem(ctx.uuid(), rand, slot, classes[h.classId].weapons[slot] ?? 0, 6, h.level, 0);
    if (veteran) {
      for (const a of item.affixes) a.masterwork = 3;
      for (let j = 0; j < item.sockets.length; j++) {
        const id = ctx.uuid();
        const [kind, spec] = [
          [5, 1],
          [9, 3],
          [1, 3],
          [7, 1],
          [2, 1],
        ][(slot + j) % 5];
        p.runes.push({ id, kind, level: 10, xp: 0, spec, favorite: false, escrow: false });
        item.sockets[j] = id;
      }
    }
    receive(p, item);
    setEquipment(p, h, slot, item.id);
  }
  return toLoadout(p);
}

function sample(spec: Scenario, rev: string): Trace {
  const { mode, seed, size, difficulty, policy } = spec;
  const mission = mode === ModeId.DailyChallenge ? daily(seed) : { mode, map: 0, modifiers: [] };
  const activity = mission.mode;
  const survival = activity === ModeId.Survival;
  const pilots = Array.from({ length: size }, (_, i) => ({
    ...driver(i, survival || policy === 'stop' ? 'gun' : 'hybrid', 100),
    blueprint: [2, 0],
    guardCore: true,
    deck: equipped(seed, i, survival, spec.veteran),
    extractAt: policy === 'extract' ? 3 : modes[activity].rules.endless ? 6 : undefined,
  }));
  const waves: Wave[] = [];
  const wave = (n: number) =>
    (waves[n - 1] ??= {
      worth: 1,
      normal: 0,
      elites: 0,
      bosses: 0,
      down: false,
      hurt: false,
      breached: false,
      region: 0,
      seconds: 0,
      cleared: false,
    });
  let previousHP = 0,
    deaths = 0,
    previousWave = 0,
    start = 0,
    region = -1;
  function observe(s: Snapshot) {
    if (s.phase === 'postmatch' || s.phase === 'victory') return;
    if (s.phase === 'prep' && s.wave > 1) {
      wave(s.wave - 1).cleared = true;
      return;
    }
    const row = wave(s.wave);
    row.worth = wavePlan(activity, s.map, s.wave, difficulty, size).worth;
    if (s.wave !== previousWave) {
      start = s.tick - 4;
      previousWave = s.wave;
    }
    row.seconds = (s.tick - start) / HZ;
    row.region = s.map;
    const hp = s.objectives.reduce((n, o) => n + o.hp, 0);
    if (region === s.map && hp < previousHP) row.breached = true;
    region = s.map;
    previousHP = hp;
    const p = s.players[0];
    if (s.reports[p.id].deaths > deaths) row.down = true;
    deaths = s.reports[p.id].deaths;
    if (
      s.effects.some(
        (f) => f.hostile && f.kind === 'spark' && f.amount && f.owner === p.id && f.start > start,
      )
    )
      row.hurt = true;
    if (policy === 'stop' && s.wave >= 2) for (const pilot of pilots) pilot.style = 'idle';
  }
  const trial = play(
    config({ seed, mode, map: mission.map, difficulty, modifiers: mission.modifiers }),
    pilots,
    HZ * 3900,
    observe,
    {
      ignoreFloor: true,
      copies: 0,
      onKill: (n, boss, elite) => {
        wave(n)[boss >= 0 ? 'bosses' : elite ? 'elites' : 'normal']++;
      },
    },
  );
  const result = trial.rewards.findLast((r) => r.playerId === pilots[0].id && r.result !== 'pickup');
  if (!result || (result.result !== 'victory' && result.result !== 'defeat' && result.result !== 'extract'))
    throw Error('Pilot timed out ' + JSON.stringify(spec) + ' wave ' + trial.result.wave);
  if (result.result !== 'defeat') waves.at(-1)!.cleared = true;
  const total = waves.reduce((n, w) => n + w.seconds, 0);
  waves.at(-1)!.seconds += result.seconds - total;
  return {
    ...spec,
    activity,
    modifiers: mission.modifiers,
    outcome: result.result,
    waves,
    seconds: result.seconds,
    revision: rev,
  };
}

export function records(file: string): Trace[] {
  return existsSync(file)
    ? readFileSync(file, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((row) => JSON.parse(row))
    : [];
}

const label = (s: Scenario) => [s.mode, s.size, s.difficulty, s.seed, s.policy].join('-');

export async function record(part: number, count: number) {
  mkdirSync(output, { recursive: true });
  await initPhysics();
  const file = output + '/combat-' + part + '.jsonl';
  const rev = revision();
  const finished = new Set(records(file).map(label));
  const jobs = cases().filter((_, i) => i % count === part);
  for (const spec of jobs) {
    if (finished.has(label(spec))) continue;
    const start = performance.now();
    const run = sample(spec, rev);
    appendFileSync(file, JSON.stringify(run) + '\n');
    console.log(label(run), run.outcome, run.seconds, Math.round(performance.now() - start));
  }
}

// Hard routes can defeat all three baseline pilots. Record actual completions
// with fully specialized equipment, retaining the original failures as well.
export async function complete(all: Trace[]) {
  await initPhysics();
  const file = output + '/combat-veteran.jsonl';
  const rev = revision();
  const finished = new Set(records(file).map(label));
  const extra = cases()
    .filter((s) => s.mode === ModeId.Expedition && s.seed === 42 && s.policy === 'fight')
    .flatMap((s) => [37, 40, 46, 95, 153, 154, 159, 160].map((seed) => ({ ...s, seed })));
  for (const spec of [...cases(), ...extra]) {
    if (spec.policy === 'stop' || finished.has(label(spec))) continue;
    const runs = all.filter(
      (t) =>
        t.mode === spec.mode &&
        t.difficulty === spec.difficulty &&
        t.size === spec.size &&
        t.policy === spec.policy,
    );
    if (
      !runs.length ||
      (spec.policy === 'fight' && runs.length < 3) ||
      runs.some((t) => t.outcome !== 'defeat')
    )
      continue;
    const t = sample({ ...spec, veteran: true }, rev);
    appendFileSync(file, JSON.stringify(t) + '\n');
    all.push(t);
    console.log(label(t), t.outcome, t.seconds);
  }
}
