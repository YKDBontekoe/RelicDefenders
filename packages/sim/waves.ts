import { ModeId, ModifierId } from '../content/ids';
import { enemies, battlefield, indoorMaps, indoorSiege, maps, modifiers } from '../content';
import { openingState } from '../content/layout';
import { random } from '../content/random';
import { type Arena, type Spawn, alive, buildOf, inPlay, playerCount } from './arena';
import { initialMana, resetHeroes, spawnPlayer } from './party';
import { bodyAt, HZ } from './move';
import { closeWave, settle } from './rewards';
import { spawn } from './spawn';

/** Return connected participants eligible for readiness, excluding players who extracted. */
export function voters(a: Arena) {
  return [...a.members.values()].filter((m) => m.view.connected && inPlay(m));
}
function finale(a: Arena) {
  const w = a.world;
  return (
    w.wave === w.waves ||
    (a.mode === ModeId.Expedition && w.wave % 3 === 0) ||
    ((a.mode === ModeId.Raid || a.mode === ModeId.EndlessRift || a.mode === ModeId.Survival) &&
      w.wave % 5 === 0)
  );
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
  if (a.mode === ModeId.Expedition && a.stage < 2) {
    const next = random(a.config.seed ^ ((a.stage + 1) * 283));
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
/** Seeded forecasts are rebuilt on roster changes, never after combat starts. */
export function prepare(a: Arena) {
  const w = a.world;
  if (w.phase !== 'prep') return;
  const scene = battlefield(w.map, a.mode),
    size = Math.max(1, playerCount(a));
  const rand = random((a.config.seed + 583 * w.wave + 61 * w.map) >>> 0);
  a.modifier = a.config.difficulty >= 4 ? [0, 1, 2, 3, 5][Math.floor(rand() * 5)] : -1;
  w.modifier = a.modifier;
  planRoutes(a);
  const boss = finale(a);
  const hunt = a.mode === ModeId.BossHunt;
  const raid = a.mode === ModeId.Raid;
  const endless = a.mode === ModeId.Survival || a.mode === ModeId.EndlessRift;
  const expedition = a.mode === ModeId.Expedition;
  const formation = a.mode === indoorSiege ? indoorMaps[w.map].formation : undefined;
  const duration = formation
    ? 48 + w.wave * 9
    : hunt
      ? [72, 86, 139][w.wave - 1]
      : raid
        ? 112 + w.wave * 2
        : expedition
          ? 109 + w.wave * 3
          : endless
            ? Math.min(96, 44 + w.wave * 3)
            : (scene.waves === 5 ? 98 : scene.waves === 7 ? 78 : scene.waves === 10 ? 57 : 35) +
              w.wave * (scene.waves === 5 ? 10 : scene.waves === 7 ? 3 : scene.waves === 10 ? 2 : 1.6);
  const strength = Math.min(w.wave, 23);
  const pace = formation
    ? 0.53 + w.wave * 0.084
    : hunt
      ? 0.43
      : raid
        ? 0.74
        : endless
          ? 0.5 + strength * 0.052
          : 0.41 + strength * 0.047 + w.map * 0.013;
  const amount = Math.max(8, Math.round(duration * pace * (1 + (size - 1) * 0.23)));
  const roster = scene.roster.slice(
    0,
    Math.min(scene.roster.length, 2 + Math.floor(w.wave * 1.3) + a.config.difficulty),
  );
  // Fifteen raid waves share one time budget. Release the same packs
  // a little closer together to allow for their march from the new passes.
  const dispatch = raid ? duration - 13 : duration;
  const list: Spawn[] = [];
  w.forecast = Array(enemies.length).fill(0);
  for (let n = 0; n < amount; n++) {
    // Release in small packs so area control and lane switching both matter.
    const group = formation ? 3 + Math.floor(w.wave / 2) : 2 + Math.min(4, Math.floor(w.wave / 3));
    const groupNo = Math.floor(n / group);
    const gates = formation?.[(groupNo + 2 * (w.wave - 1)) % formation.length];
    const lane = gates ? gates[(n % group) % gates.length] : (groupNo + Math.floor(rand() * 2)) % scene.gates;
    const kind = n < 2 && w.wave === 1 ? 0 : rand() < 0.4 ? 0 : roster[Math.floor(rand() * roster.length)];
    const chance =
      (a.has(ModifierId.Vanguard) ? 0.19 : 0) +
      (a.config.difficulty ? Math.min(0.4, 0.055 * a.config.difficulty) : 0) +
      a.danger * 0.045;
    const due =
      8 + Math.round(((dispatch - 8) * HZ * groupNo) / Math.ceil(amount / group)) + (n % group) * 14;
    list.push({ kind, due, lane, boss: -1, elite: rand() < chance });
    w.forecast[kind]++;
  }
  w.bossCount = boss ? (a.has(ModifierId.Twins) || a.config.difficulty >= 5 ? 2 : 1) : 0;
  for (let i = 0; i < w.bossCount; i++) {
    const lane = (w.wave + i * Math.ceil(scene.gates / 2)) % scene.gates;
    list.push({
      kind: -1,
      boss: w.map,
      lane,
      due: Math.round(dispatch * HZ * (hunt ? 0.43 : 0.74)),
      elite: false,
    });
  }
  if (a.bonusSummoned) {
    list.push({ kind: -1, boss: (w.map + 9) % 10, lane: 0, due: 3 * HZ, elite: false });
    w.bossCount++;
  }
  a.queue = list.sort((x, y) => x.due - y.due);
  w.toSpawn = list.length;
  if (a.modifier >= 0) a.announce('Wave modifier · ' + modifiers[a.modifier].name);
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
/**
 * Advance preparation one tick and start combat on timeout or a strict connected majority. The first
 * raid wave requires four connected participants.
 */
export function checkReady(a: Arena) {
  const w = a.world;
  if (w.phase !== 'prep') return;
  const online = voters(a);
  if (!online.length || (a.mode === ModeId.Raid && w.wave === 1 && online.length < 4)) return;
  if (w.remaining > 0) w.remaining--;
  if (w.remaining === 0 || online.filter((m) => m.view.ready).length > online.length / 2) start(a);
}
/**
 * Advance wave and battle clocks one tick. Spawn due entries in queue order up to the foe limit,
 * leaving excess entries queued for later steps.
 */
export function spawnWave(a: Arena) {
  a.waveTime++;
  a.battleTime++;
  const w = a.world;
  if (w.bossIntro > 0) w.bossIntro--;
  while (a.queue.length && a.queue[0].due <= a.waveTime && a.foes.length < 240) {
    const event = a.queue.shift()!;
    spawn(
      a,
      event.kind,
      event.lane,
      event.boss,
      event.elite,
      undefined,
      false,
      event.boss >= 0 && event.boss !== w.map,
    );
  }
  w.toSpawn = a.queue.length;
  for (const o of w.objectives) if (o.hit > 0) o.hit--;
}
/**
 * Enter a terminal phase and settle each participating seat. Repeated calls leave the first
 * result and its queued rewards unchanged.
 */
export function finish(a: Arena, victory: boolean) {
  if (a.world.phase === 'victory' || a.world.phase === 'defeat') return;
  a.world.phase = victory ? 'victory' : 'defeat';
  a.world.remaining = 0;
  a.world.bossIntro = 0;
  for (const m of a.members.values()) if (inPlay(m)) settle(a, m, victory ? 'victory' : 'defeat');
  a.announce(victory ? 'Heartstone secured' : 'The defense has fallen');
}
function advanceRegion(a: Arena) {
  const w = a.world;
  w.previousMaps!.push({ map: w.map, state: w.state, heat: [...w.heat] });
  if (a.mode === ModeId.Expedition) {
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
  a.structures.length = 0;
  w.towers = [];
  a.newGeometry();
  a.setCores();
  let index = 0;
  for (const m of a.members.values())
    if (inPlay(m)) {
      m.data.route = undefined;
      m.view.mana = Math.max(m.view.mana, initialMana(a, buildOf(m)));
      Object.assign(m.view, bodyAt(spawnPlayer(a, index++)));
    }
  a.lastControl = -Infinity;
}
/**
 * Check defeat before victory. Wait for queued foes, portals and corpses before closing a wave.
 * Settle the final wave or prepare the next one, changing region when required.
 */
export function resolveWave(a: Arena) {
  const w = a.world;
  if (
    w.objectives.some((o) => o.hp <= 0) ||
    !playerCount(a) ||
    (a.mode === ModeId.Survival && ![...a.members.values()].some((m) => alive(m) || m.view.state === 'down'))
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
  a.delayed = [];
  a.shells.length = 0;
  w.projectiles = [];
  a.zones.length = 0;
  if ((a.mode === ModeId.Expedition && w.wave % 3 === 0) || (a.mode === ModeId.Raid && w.wave % 5 === 0)) {
    w.effects = [];
    advanceRegion(a);
  } else {
    // The enemy dies and preparation starts on the same tick. Keep the
    // last shot, contact and defeat until their normal expiry so even a
    // client receiving every other tick can confirm the kill. No hazards.
    w.effects = w.effects.filter(
      (f) =>
        !f.hostile && (f.victim != null || f.weapon != null || (f.ultimate != null && f.kind !== 'mark')),
    );
    a.announce('Wave cleared · Prepare your defenses');
  }
  w.phase = 'prep';
  w.wave++;
  w.remaining = 45 * HZ;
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
