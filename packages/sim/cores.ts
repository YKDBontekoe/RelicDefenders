import {
  byDifficulty,
  coreGrade,
  coreGrades,
  coreCharge,
  coreRules as rules,
  defenses,
  helperDefenses,
  novaGrade,
  topGrade,
  twistScale,
  twistsOf,
  uniqueDrop,
  uniques,
  type FittedTwist,
} from '../content';
import type { Point } from '../content/layout';
import { type Arena, type EnemyState, type Member, type Structure, at, close, inPlay, toward } from './arena';
import { validateOperation } from './build';
import { direction, dist2, plus } from './move';
import { spawn } from './spawn';
import { rank } from '../content/assault';
import { EnemyId } from '../content/ids';
import type { CoreGrant } from './grants';

/** One player's core during a run. It lies on the ground, waits in hand or charges inside a tower. */
export interface CoreState extends CoreGrant {
  kind: number;
  charge: number;
  /** Position until its finder walks over it. */
  at?: Point;
  tower?: Structure;
  /** The twist shows once the core has worked in a defense. */
  known?: boolean;
}

const gapTo = (p: Point, q: Point): number => Math.abs(dist2(p, q) - rules.riftGap ** 2);
const label = (core: CoreState) => coreGrades[core.grade - 1] + ' ' + defenses[core.kind].name + ' core';
/** Publish the part of the core its owner may see. A working core shows on the tower instead. */
function publish(m: Member) {
  const { core } = m;
  if (!core || core.tower) {
    delete m.data.core;
    return;
  }
  m.data.core = {
    kind: core.kind,
    charge: Math.floor(core.charge),
    ...(core.known && { twist: core.twist }),
    ...(core.at && { at: core.at }),
  };
}
/** Swap the working twist of a tower and keep its share of health. */
function refit(t: Structure, next: FittedTwist | undefined) {
  const v = t.view;
  const change = (trait: 'reach' | 'health') => twistScale(next, trait) / twistScale(t.twist, trait);
  const share = v.hp / v.maxHp;
  v.range *= change('reach');
  v.maxHp = Math.round(v.maxHp * change('health'));
  v.hp = Math.max(1, Math.round(v.maxHp * share));
  if (t.twist?.id !== next?.id) t.tally = t.focus = undefined;
  t.twist = next;
  if (next) v.twist = next.id;
  else delete v.twist;
  if (next?.perfect) v.perfect = true;
  else delete v.perfect;
}
/** Take the core out of its tower, which returns to the twist it was built with. */
function lift(m: Member) {
  const tower = m.core?.tower;
  if (!tower) return;
  delete m.core!.tower;
  delete tower.view.core;
  if (tower.view.hp > 0) refit(tower, tower.fitted);
}
/** Return a core to its owner's hand when its tower is sold or left behind. */
export function reclaimCore(m: Member) {
  if (!m.core) return;
  lift(m);
  delete m.core.at;
  publish(m);
}
/** Remove the core from the run and return what it was worth keeping. */
export function takeCore(m: Member): CoreGrant | undefined {
  const { core } = m;
  if (!core) return;
  lift(m);
  delete m.core;
  publish(m);
  return { twist: core.twist, grade: core.grade };
}
/** Break the core for good. Its shards travel with the next settlement. */
export function shatterCore(m: Member) {
  const lost = takeCore(m);
  if (!lost) return;
  (m.earn.shattered ??= []).push(lost.grade);
}
/** A destroyed tower takes its core with it. */
export function towerLost(a: Arena, t: Structure) {
  const { core } = t.owner;
  if (core?.tower !== t) return;
  a.fx('explosion', t.view, 3, 20, { owner: t.view.owner, element: 1 });
  a.announce(t.owner.view.name + '’s ' + label(core) + ' shattered');
  shatterCore(t.owner);
}

/** Drop a sealed core for one player, favoring the defenses they have on the field. */
function dropCore(a: Arena, m: Member, event: number, where: Point) {
  const kinds = [...new Set(m.build.flatMap((h) => h.defenses.map((t) => t.id)))].flatMap((id) =>
    a.structures.some((t) => t.owner === m && t.view.kind === id && !t.view.temporary) ? [id, id, id] : [id],
  );
  const pick = <T>(list: readonly T[], purpose: string) =>
    list[Math.floor((a.streams.core(purpose, m.view.id, event) / 2 ** 32) * list.length)];
  const kind = pick(kinds, 'kind');
  if (kind === undefined) return;
  m.core = { kind, twist: pick(twistsOf(kind), 'twist').id, grade: 1, charge: 0, at: where };
  m.coreWave = a.world.wave;
  m.coreMisses = 0;
  publish(m);
}
const canFind = (a: Arena, m: Member) =>
  !a.training && !a.activity.rules.weaponsOnly && inPlay(m) && !m.core && m.coreWave !== a.world.wave;
/** Roll the core drop of a fallen foe for one player. */
export function rollCore(a: Arena, m: Member, e: EnemyState, where: () => Point) {
  if (!canFind(a, m)) return;
  const { boss, elite, id } = e.view;
  // A horde holds more elites, so each of its troops carries a smaller share of the usual finds.
  const share = Math.min(1, e.credit * rank(a.config.difficulty).count);
  const chance =
    boss >= 0 ? rules.boss : a.world.carrier === id ? rules.carrier : elite ? rules.eliteDrop * share : 0;
  if (chance && a.streams.core('foe', m.view.id, e.serial) / 2 ** 32 < chance)
    dropCore(a, m, e.serial, where());
}
/**
 * Roll the named core of a fallen boss for one player. It needs no slot and no charging, and it banks at
 * once, so nothing in the battle can take it away. Everyone sees who found it.
 */
export function rollUnique(a: Arena, m: Member, e: EnemyState): CoreGrant | undefined {
  const { boss } = e.view;
  const chance = byDifficulty(uniqueDrop, a.config.difficulty);
  if (boss < 0 || !chance || a.training || a.activity.rules.weaponsOnly || !inPlay(m)) return;
  if (a.streams.core('unique', m.view.id, e.serial) / 2 ** 32 >= chance) return;
  const { id } = uniques[boss];
  const { relic } = a.world;
  const together = relic?.start === a.tick && relic.twist === id ? relic.finders : [];
  a.world.relic = {
    twist: id,
    finders: [...together, { id: m.view.id, name: m.view.name }],
    at: at(e.view),
    start: a.tick,
    end: a.tick + rules.reveal,
  };
  return { twist: id, grade: novaGrade };
}
/** A cleared wave without a core makes the next one likelier. */
export function rollWaveCore(a: Arena, m: Member, where: Point) {
  if (!canFind(a, m) || a.world.wave === a.world.waves) return;
  m.coreMisses++;
  if (a.streams.core('wave', m.view.id, a.world.wave) / 2 ** 32 < rules.clear * m.coreMisses)
    dropCore(a, m, a.world.wave, where);
}
/**
 * Pick a core up by walking over it. Only its finder can see it, so this adds nothing to the shared
 * world. A public effect here would take an entity ID and nudge an otherwise identical battle.
 */
export function collectCore(m: Member) {
  const at = m.core?.at;
  if (!at || m.view.state !== 'alive' || dist2(m.view, at) > rules.pickup ** 2) return;
  delete m.core!.at;
  publish(m);
}

/** Set the held core into one of the player's own defenses of the same kind. */
export function slotCore(a: Arena, m: Member, id: number): string | null {
  const { core } = m;
  if (!core || core.tower || core.at) return 'You are not holding a core.';
  const tower = a.structures.find((t) => t.view.id === id);
  if (!tower) return 'This defense no longer exists.';
  const error = validateOperation(a.world, m.view, tower.view);
  if (error) return error;
  if (tower.owner !== m) return 'Slot the core into a defense you built.';
  if (tower.view.kind !== core.kind) return 'This core only fits a ' + defenses[core.kind].name + '.';
  core.tower = tower;
  core.known = true;
  tower.fitted = tower.twist;
  refit(tower, { id: core.twist, grade: core.grade });
  tower.view.core = Math.floor(core.charge);
  publish(m);
  a.fx('summon', tower.view, 1.6, 24, { element: tower.view.element, owner: m.view.id });
  a.announce(m.view.name + ' woke a ' + defenses[core.kind].name + ' core');
  return null;
}

/** The player's own defense within reach that can take or give back their core. */
export function coreStation(a: Arena, m: Member) {
  const { core } = m;
  if (!core || core.at) return;
  const near = (t: Structure) => close(t.view, m.view, 2.2 + defenses[t.view.kind].radius);
  if (core.tower) return a.world.phase === 'prep' && near(core.tower) ? core.tower : undefined;
  return a.structures.find(
    (t) => t.owner === m && t.view.kind === core.kind && !t.view.temporary && t.view.hp > 0 && near(t),
  );
}
const weight = (elite: boolean) => (elite ? rules.elite : 1);
/** Measure the wave and turn some of its troops into elites for every defense that holds a core. */
export function stirHunters(a: Arena) {
  a.waveWeight = a.queue.reduce((sum, e) => sum + (e.boss < 0 ? weight(e.elite) : 0), 0);
  const end = a.queue.at(-1)?.due ?? 0;
  a.rifts = [];
  for (const m of a.members.values()) {
    // A core left on the ground flies to its finder when the fight begins.
    if (m.core?.at) reclaimCore(m);
    if (!m.core?.tower) continue;
    for (const part of rules.rifts) a.rifts.push({ at: Math.round(end * part), owner: m });
    const troops = a.queue.filter((e) => e.boss < 0 && !e.elite && !e.carrier);
    const hunters = Math.min(troops.length, rules.hunters * m.core.grade);
    for (let i = 0; i < hunters; i++) troops[Math.floor(((i + 0.5) * troops.length) / hunters)].elite = true;
  }
}
/** Open the rifts that are due. Their elites carry no loot. Each one that falls nearby feeds the core. */
export function openRifts(a: Arena) {
  if (!a.rifts.some((r) => r.at <= a.waveTime)) return;
  const due = a.rifts.filter((r) => r.at <= a.waveTime);
  a.rifts = a.rifts.filter((r) => r.at > a.waveTime);
  for (const { at, owner } of due) {
    const { core } = owner;
    const tower = core?.tower?.view;
    if (!core || !tower || tower.hp <= 0 || !inPlay(owner)) continue;
    // Arrive from the side the wave comes from.
    const lane = Math.floor(
      (a.streams.core('rift', owner.view.id, a.world.wave, at) / 2 ** 32) * a.scene.lanes.length,
    );
    const path = a.scene.lanes[lane];
    const near = path.reduce((x, y) => (gapTo(y, tower) < gapTo(x, tower) ? y : x));
    const pack = core.grade + (core.grade > 1 ? rules.riftExtra : 0);
    for (let i = 0; i < pack && a.foes.length < a.maxActive; i++) {
      const angle = toward(tower, near) + (i - (pack - 1) / 2) * 0.35;
      const where = a.nav.nearest(plus(tower, direction(angle), rules.riftGap));
      where.y = a.nav.height(where.x, where.z);
      const troop = rank(a.config.difficulty);
      const health = troop.health * (1 + byDifficulty(rules.hunterHealth, a.config.difficulty) * core.grade);
      spawn(a, EnemyId.Grunt, lane, -1, true, where, true, false, { ...troop, health }).hunter = true;
    }
    a.announce('A rift opens · Hunters want ' + owner.view.name + '’s core');
  }
}
/** Outlasting a wave adds charge, whatever the defense could reach. */
export function surviveWave(a: Arena, m: Member) {
  const { core } = m;
  if (core?.tower && core.tower.view.hp > 0) charge(a, m, core, core.tower, rules.survive);
}
/** Feed every working core that had a part in this death. */
export function feedCores(a: Arena, e: EnemyState, killer: Structure | undefined) {
  for (const m of a.members.values()) {
    const { core } = m;
    const tower = core?.tower;
    if (!core || !tower || tower.view.hp <= 0) continue;
    const helper = helperDefenses.has(core.kind);
    const reach = helper ? Math.max(rules.helperReach, tower.view.range) : tower.view.range;
    const share =
      killer === tower ? 1 : close(tower.view, e.view, reach) ? (helper ? rules.helper : rules.nearby) : 0;
    if (!share) continue;
    if (e.hunter) {
      charge(a, m, core, tower, byDifficulty(rules.hunterCharge, a.config.difficulty));
      continue;
    }
    const worth = e.view.boss >= 0 ? rules.bossShare : weight(e.view.elite) / Math.max(1, a.waveWeight);
    charge(a, m, core, tower, share * worth * byDifficulty(rules.wave, a.config.difficulty));
  }
}
function charge(a: Arena, m: Member, core: CoreState, tower: Structure, amount: number) {
  core.charge = Math.min(coreCharge[topGrade(a.config.difficulty) - 1], core.charge + amount);
  tower.view.core = Math.floor(core.charge);
  const grade = coreGrade(core.charge);
  if (grade === core.grade) return;
  core.grade = grade;
  refit(tower, { id: core.twist, grade });
  a.fx('ring', tower.view, 2 + grade * 0.4, 26, { owner: m.view.id, element: tower.view.element });
  a.fx('summon', tower.view, 1.2 + grade * 0.2, 26, { owner: m.view.id, element: tower.view.element });
  a.announce(m.view.name + '’s core burns brighter · ' + coreGrades[grade - 1]);
}
/** The core an elite can sense from here, if any. */
export function senseCore(a: Arena, e: EnemyState) {
  let best: Structure | undefined;
  let gap = Infinity;
  for (const m of a.members.values()) {
    const t = m.core?.tower;
    if (!t || t.view.hp <= 0) continue;
    // A foe on the ground cannot climb to a defense mounted overhead.
    if (!e.view.flying && Math.abs(t.view.y - e.view.y) > 2.2) continue;
    const d = dist2(t.view, e.view);
    if (d < (rules.sight + rules.sightStep * m.core!.grade) ** 2 && d < gap) {
      best = t;
      gap = d;
    }
  }
  return best;
}
/** Elites tear at the glowing defense harder as its core grows. */
export const coreFury = (difficulty: number, t: Structure, attacker?: EnemyState) =>
  attacker?.view.elite && t.view.core !== undefined
    ? 1 + byDifficulty(rules.fury, difficulty) * (t.owner.core?.grade ?? 0)
    : 1;
