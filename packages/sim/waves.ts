import { ModifierId } from '../content/ids';
import { enemies, battlefield, indoorMaps, indoorSiege, maps, modifiers } from '../content';
import { openingState } from '../content/layout';
import { type Arena, type Spawn, alive, at, buildOf, inPlay, playerCount } from './arena';
import { awardBoons } from './boons';
import { clearPrompt } from './cues';
import { openRifts, reclaimCore, stirHunters } from './cores';
import { initialMana, resetHeroes, spawnPlayer } from './party';
import { bodyAt, HZ } from './move';
import { closeWave, markCarrier, settle } from './rewards';
import { spawn } from './spawn';
import { assault, rank, wavePlan } from '../content/assault';
import { troops } from './density';

const forecastSize = 1 + Math.max(...enemies.map((entry) => entry.kind));

/** Return connected participants eligible for readiness, excluding players who extracted. */
export function voters(a: Arena) {
  return [...a.members.values()].filter((m) => m.view.connected && inPlay(m));
}
function finale(a: Arena) {
  const w = a.world;
  const { bossEvery } = a.activity.rules;
  return w.wave === w.waves || (bossEvery > 0 && w.wave % bossEvery === 0);
}
/** Prefer the seeded route when it is cleared. Never send a party back
 * to a previous stage. With just one destination left the vote still
 * chooses the danger and reward of that final approach. */
function nextRegion(a: Arena, preferred: number, avoid?: number) {
  const w = a.world;
  let fallback: number | undefined;
  for (let offset = 0; offset < maps.length; offset++) {
    const map = (preferred + offset) % maps.length;
    if (map === w.map || w.previousMaps?.some((p) => p.map === map) || !a.routePool.includes(map)) continue;
    if (map !== avoid) return map;
    fallback = map;
  }
  if (fallback === undefined) throw Error('A route requires three distinct cleared regions.');
  return fallback;
}

/**
 * Build seeded safe and risky Expedition choices from shared clears. Reset votes if choices change.
 * Throws when a required unvisited region is unavailable.
 */
export function planRoutes(a: Arena) {
  const w = a.world;
  if (a.activity.rules.route === 'vote' && a.stage < 2) {
    const next = a.streams.route(a.stage);
    const safe = nextRegion(a, w.map + 1 + Math.floor(next() * 4));
    const risky = nextRegion(a, w.map + 5 + Math.floor(next() * 5), safe);
    if (w.routeOptions?.[0] !== safe || w.routeOptions?.[1] !== risky)
      for (const m of a.members.values()) m.data.route = undefined;
    w.routeOptions = [safe, risky];
    voteRoutes(a);
  } else {
    w.routeOptions = [];
    w.routeVotes = [0, 0];
  }
}
// Hardcore remains opt-in. Preserve this order for seeded Chaos draws.
const waveModifiers = [
  ModifierId.Haste,
  ModifierId.Drought,
  ModifierId.Volatile,
  ModifierId.Vanguard,
  ModifierId.Twins,
];

/** A sealed cache summons the previous region's boss both in combat and in the next forecast. */
export const echoBoss = (map: number) => (map + maps.length - 1) % maps.length;

/** Open with the local boss, then visit every other region once in a seeded order before repeating. */
function scheduledBoss(a: Arena) {
  const { map, wave } = a.world;
  const { rotateBosses, bossEvery } = a.activity.rules;
  if (!rotateBosses) return map;
  const next = a.streams.bosses();
  const order = maps
    .map((_, id) => ({ id, key: next() }))
    .filter(({ id }) => id !== map)
    .sort((x, y) => x.key - y.key)
    .map(({ id }) => id);
  return [map, ...order][(Math.floor(wave / bossEvery) - 1) % maps.length];
}

/** Seeded forecasts are rebuilt on roster changes, never after combat starts. */
export function prepare(a: Arena) {
  const w = a.world;
  if (w.phase !== 'prep') return;
  const scene = battlefield(w.map, a.mode),
    size = Math.max(1, playerCount(a));
  const rand = a.streams.forecast(w.wave, w.map);
  a.modifier = a.config.difficulty >= 4 ? waveModifiers[Math.floor(rand() * waveModifiers.length)] : -1;
  w.modifier = a.modifier;
  planRoutes(a);
  const formation = a.mode === indoorSiege ? indoorMaps[w.map].formation : undefined;
  const roster = scene.roster.slice(
    0,
    Math.min(scene.roster.length, 2 + Math.floor(w.wave * 1.3) + a.config.difficulty),
  );
  // Fifteen raid waves share one time budget. Release the same packs
  // a little closer together to allow for their march from the new passes.
  const { count, dispatch } = wavePlan(a.mode, w.map, w.wave, a.config.difficulty, size);
  w.forecast = Array(forecastSize).fill(0);
  const list = troops(a, {
    size,
    gates: scene.gates,
    roster,
    formation,
    dispatch,
    count,
    rand,
  });
  appendBosses(a, list, scene.gates, dispatch);
  a.queue = list.sort((x, y) => x.due - y.due);
  w.toSpawn = list.length;
  if (a.modifier >= 0) a.announce('Wave modifier · ' + modifiers[a.modifier].name);
}
function appendBosses(a: Arena, list: Spawn[], gates: number, dispatch: number) {
  const w = a.world,
    rules = a.activity.rules,
    boss = finale(a);
  w.bossCount = boss ? (a.has(ModifierId.Twins) || a.config.difficulty >= 5 ? 2 : 1) : 0;
  const scheduled = boss ? scheduledBoss(a) : w.map;
  if (scheduled === w.map) delete w.waveBoss;
  else w.waveBoss = scheduled;
  for (let i = 0; i < w.bossCount; i++) {
    const lane = (w.wave + i * Math.ceil(gates / 2)) % gates;
    list.push({
      kind: -1,
      boss: scheduled,
      lane,
      due: Math.round(dispatch * HZ * rules.bossArrival),
      elite: false,
    });
  }
  if (a.bonusSummoned) {
    list.push({ kind: -1, boss: echoBoss(w.map), lane: 0, due: 3 * HZ, elite: false, echo: true });
    w.bossCount++;
  }
}
/**
 * Publish safe then risky vote counts. Retain votes from disconnected seats until they leave or
 * extract. An undecided player contributes to neither count.
 */
export function voteRoutes(a: Arena) {
  const votes = [0, 0];
  for (const m of a.members.values())
    if (inPlay(m) && m.data.route !== undefined) votes[Number(m.data.route)]++;
  a.world.routeVotes = votes;
}
function start(a: Arena) {
  const w = a.world;
  w.phase = 'combat';
  w.remaining = 0;
  a.waveTime = 0;
  a.coreDamaged = false;
  markCarrier(a);
  stirHunters(a);
  a.playersAtStart = Math.max(1, playerCount(a));
  a.bonusSummoned = false;
  for (const m of a.members.values()) m.view.ready = false;
  a.announce(
    'Wave ' +
      w.wave +
      (w.bossCount ? ' · Boss incoming' : '') +
      (a.modifier >= 0 ? ' · ' + modifiers[a.modifier].name : ''),
  );
}
/** Re-evaluate the clock on roster or vote changes, including while every seat is offline. */
export function syncCountdown(a: Arena, online = voters(a)) {
  const w = a.world;
  if (w.phase !== 'prep' && w.phase !== 'postmatch') return false;
  const gathering = w.phase === 'prep' && w.wave === 1 && online.length < a.activity.min;
  if (gathering || !online.some((m) => m.view.ready)) {
    w.remaining = -1;
    return false;
  }
  if (w.remaining < 0) w.remaining = a.readyTicks;
  return true;
}
/** Only this step advances the shared clock. Return true when the terminal snapshot is ready. */
export function checkReady(a: Arena, online = voters(a)) {
  if (!syncCountdown(a, online)) return false;
  if (!online.every((m) => m.view.ready) && --a.world.remaining > 0) return false;
  if (a.world.phase === 'postmatch') {
    showResults(a);
    return true;
  }
  start(a);
  return false;
}
function showResults(a: Arena) {
  a.world.phase = 'victory';
  a.world.remaining = 0;
  for (const m of a.members.values()) {
    m.view.ready = false;
    m.data.drops.length = 0;
    clearPrompt(m.data);
  }
}
/**
 * Advance wave and battle clocks one tick. Spawn due entries in queue order up to the foe limit,
 * leaving excess entries queued for later steps.
 */
export function spawnWave(a: Arena) {
  a.waveTime++;
  a.battleTime++;
  a.peakParty = Math.max(a.peakParty, playerCount(a));
  const w = a.world;
  if (w.bossIntro > 0) w.bossIntro--;
  while (
    a.queue.length &&
    a.queue[0].due <= a.waveTime &&
    a.foes.length < assault.maxActive - assault.reserves
  ) {
    const event = a.queue.shift()!;
    const foe = spawn(
      a,
      event.kind,
      event.lane,
      event.boss,
      event.elite,
      undefined,
      false,
      !!event.echo,
      event.boss < 0 ? rank(a.config.difficulty) : undefined,
    );
    if (event.carrier) {
      w.carrier = foe.view.id;
      a.announce('Treasure carrier spotted! Look for the gilded enemy.');
    }
  }
  openRifts(a);
  w.toSpawn = a.queue.length;
  for (const o of w.objectives) if (o.hit > 0) o.hit--;
}
/**
 * Settle once on victory, before players explore or disconnect. A completed extraction
 * has no participants left to vote and goes straight to results.
 */
export function finish(a: Arena, victory: boolean) {
  const w = a.world;
  if (w.phase === 'victory' || w.phase === 'defeat') return;
  if (w.phase === 'postmatch') {
    if (!playerCount(a)) showResults(a);
    return;
  }
  w.phase = victory ? 'postmatch' : 'defeat';
  w.remaining = victory ? -1 : 0;
  w.bossIntro = 0;
  if (victory) {
    a.queue.length = 0;
    w.toSpawn = 0;
    a.clearShots();
    a.zones.length = 0;
    w.effects = w.effects.filter((f) => !f.hostile);
    delete w.routeOptions;
    delete w.routeVotes;
  }
  for (const m of a.members.values()) {
    m.view.ready = false;
    if (inPlay(m)) settle(a, m, victory ? 'victory' : 'defeat');
  }
  if (victory && !playerCount(a)) showResults(a);
  a.announce(victory ? 'Heartstone secured' : 'The defense has fallen');
}
function advanceRegion(a: Arena) {
  const w = a.world;
  w.previousMaps!.push({ map: w.map, state: w.state, heat: [...w.heat] });
  if (a.activity.rules.route === 'vote') {
    voteRoutes(a);
    const risky = w.routeVotes![1] > w.routeVotes![0];
    w.map = w.routeOptions![Number(risky)];
    if (risky) a.danger++;
    a.announce((risky ? 'Dangerous route · ' : 'Safe route · ') + maps[w.map].name);
  } else {
    w.map = nextRegion(a, w.map + 3 + a.stage);
    a.announce('Stronghold captured · ' + maps[w.map].name);
  }
  a.stage++;
  w.state = openingState(w.map);
  delete w.liftStep;
  w.heat.fill(0);
  for (const m of a.members.values()) reclaimCore(m);
  a.clearTowers();
  a.newGeometry();
  a.setCores();
  let index = 0;
  for (const m of a.members.values())
    if (inPlay(m)) {
      m.data.route = undefined;
      m.view.mana = Math.max(m.view.mana, initialMana(a, buildOf(m)));
      Object.assign(m.view, bodyAt(spawnPlayer(a, index++)));
      // Re-home remaining personal rolls at the arrival point, preserving their source region.
      for (const drop of m.data.drops) Object.assign(drop, at(m.view));
      clearPrompt(m.data);
    }
  a.lastControl = -Infinity;
}
/**
 * Check defeat before victory. Wait for queued foes, portals and corpses before closing a wave.
 * Settle the final wave or prepare the next one, changing region when required.
 */
export function resolveWave(a: Arena) {
  if (!a.inBattle) return;
  const w = a.world;
  if (
    w.objectives.some((o) => o.hp <= 0) ||
    !playerCount(a) ||
    (a.activity.rules.weaponsOnly &&
      ![...a.members.values()].some((m) => alive(m) || m.view.state === 'down'))
  ) {
    finish(a, false);
    return;
  }
  if (a.queue.length || a.foes.length || a.zones.some((z) => z.kind === 'portal' || z.kind === 'corpse'))
    return;
  for (const m of a.members.values())
    if (inPlay(m)) {
      closeWave(a, m);
      resetHeroes(a, m);
    }
  if (w.wave === w.waves) {
    finish(a, true);
    return;
  }
  const drafting = awardBoons(a);
  a.clearShots();
  a.zones.length = 0;
  if (a.activity.rules.route !== 'none' && finale(a)) {
    w.effects = [];
    advanceRegion(a);
  } else {
    // The enemy dies and preparation starts on the same tick. Keep the
    // last shot, contact and defeat until their normal expiry so even a
    // client receiving every other tick can confirm the kill. No hazards.
    w.effects = w.effects.filter(
      (f) =>
        !f.hostile &&
        (f.victim != null ||
          f.kind === 'explosion' ||
          (f.weapon != null && f.kind !== 'mark' && f.kind !== 'dash' && f.kind !== 'shield') ||
          (f.ultimate != null && f.kind !== 'mark')),
    );
    a.announce(drafting ? 'Boss defeated · Choose a boon' : 'Wave cleared · Prepare your defenses');
  }
  w.phase = 'prep';
  w.wave++;
  w.remaining = -1;
  for (const m of a.members.values()) m.view.ready = false;
  // Traps and support devices recharge between waves.
  for (const t of a.structures) {
    t.view.disabled = 0;
    t.cadence = undefined;
    t.boostFrom = undefined;
    t.boost = 0;
    t.due = a.tick;
  }
  prepare(a);
}
