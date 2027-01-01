import { sequence } from '../../content/random';
import { type Arena, type EnemyState, type Member, refreshPrivate, still } from '../arena';
import { addPlayer, reconnect } from '../party';
import { lowerWeapons } from '../techniques';
import { memberTimers } from '../timers';
import type { BattleSave, DefenderSave, FrontierSave, InvaderSave } from '../types';

function enemySnapshot(e: EnemyState): InvaderSave {
  const { lure, poisoned, burning, chained: _chained, ...record } = e;
  return {
    ...record,
    taunt: lure ? 0 : record.taunt,
    burn: burning ? 0 : record.burn,
    poison: poisoned ? 0 : record.poison,
  };
}

/** Freeze the mechanical state at a tick boundary. Never serialize closures or references to a
 * live actor. Unresolved friendly attacks are discarded, and telegraphed hostile casts survive. */
export function checkpoint(a: Arena, save: FrontierSave, cursor: [number, number]) {
  const b = save.battle!;
  b.tick = a.tick;
  b.intro = a.world.bossIntro;
  b.cursor = cursor;
  b.enemies = a.foes.map(enemySnapshot);
  b.defenses = [];
  for (const t of a.structures) {
    const { view, due, boost, tally, spunAt, sparkAt, stoodWave, focus } = t;
    if (view.component == null) continue;
    const saved: BattleSave['defenses'][number] = {
      part: view.component,
      view,
      due,
      boost,
      tally,
      spunAt,
      sparkAt,
      stoodWave,
      focus,
    };
    if (t.soaked) {
      for (const e of a.foes) {
        const pulses = t.soaked.get(e);
        if (pulses) (saved.soaked ??= []).push([e.serial, pulses]);
      }
    }
    b.defenses.push(saved);
  }
  b.zones = [];
  for (const z of a.zones)
    if (z.kind !== 'gas' && z.kind !== 'rupture' && z.effect.end > a.tick)
      b.zones.push({
        effect: z.effect,
        kind: z.kind,
        hp: z.hp,
        due: z.due,
        lane: z.lane,
        ...(z.owner ? { owner: z.owner.serial } : {}),
      });
  b.shells = a.shells
    .filter((s) => s.view.hostile)
    .map(({ view, damage, radius, age, duration }) => ({ view, damage, radius, age, duration }));
  for (const d of b.defenders) {
    const m = a.members.get(d.hero.id)!;
    d.petCooldown = Math.max(0, m.petReady - a.tick);
    d.petCasts = m.petCasts;
    for (const k of Object.keys(memberTimers()) as (keyof DefenderSave['timers'])[]) d.timers[k] = m[k];
  }
  const copy = structuredClone(save);
  b.enemies = [];
  b.defenses = [];
  b.zones = [];
  b.shells = [];
  return copy;
}

/** Rebasing absolute deadlines keeps elapsed wave time independent of process uptime. */
export function resume(a: Arena, b: BattleSave) {
  const shift = a.tick - b.tick;
  if (b.lightning) {
    b.lightning.start += shift;
    b.lightning.end += shift;
    b.lightning.id = a.uid();
    a.world.effects.push(b.lightning);
  }
  const ids = new Map<number, number>();
  const foes = new Map<number, EnemyState>();
  // Reserve IDs for restored towers before rebinding a saboteur or a melee swing.
  // This process may already be hosting other battles with the old IDs.
  for (const t of b.defenses) {
    const id = a.uid();
    ids.set(t.view.id, id);
    t.view.id = id;
  }
  for (const e of b.enemies) {
    e.spotted ??= 0;
    e.resist ??= 0;
    ids.set(e.view.id, a.uid());
    e.view.id = ids.get(e.view.id)!;
    e.started += shift;
    e.phaseStart += shift;
    e.ability += shift;
    e.until += shift;
    if (e.warning) {
      e.warning.start += shift;
      e.warning.end += shift;
      e.warning.id = a.uid();
      a.world.effects.push(e.warning);
    }
    foes.set(e.serial, e);
    a.addFoe(e);
  }
  for (const e of b.enemies) if (typeof e.aimId === 'number') e.aimId = ids.get(e.aimId) ?? '';
  for (const z of b.zones) {
    z.effect.start += shift;
    z.effect.end += shift;
    z.effect.id = a.uid();
    a.world.effects.push(z.effect);
    a.zones.push({ ...z, due: z.due + shift, owner: z.owner ? foes.get(z.owner) : undefined });
  }
  for (const s of b.shells) {
    s.view.id = a.uid();
    a.addShot({ ...s, bounces: 0, remote: false });
  }
  for (const t of b.defenses) {
    t.due += shift;
    if (t.spunAt != null) t.spunAt += shift;
    if (t.sparkAt != null) t.sparkAt += shift;
    if (t.focus != null) t.focus = ids.get(t.focus);
    if (t.view.activated != null) t.view.activated += shift;
  }
  a.restoreSequence(b.draws, Math.max(b.lastSerial ?? 0, b.spawned, b.kills + foes.size, ...foes.keys()));
  a.battleTime = b.ticks;
  a.waveTime = b.waveTicks;
  a.world.bossIntro = b.intro;
  const combat = sequence(b.cursor?.[0] ?? b.seed),
    spawning = sequence(b.cursor?.[1] ?? b.seed ^ 0x7d37e3ab);
  a.streams.combat = combat;
  a.streams.spawning = spawning;
  return (): [number, number] => [combat.state(), spawning.state()];
}

/** Reuse the combat member during economic writes. Restore the frozen deck only on admission. */
export function bindDefender(a: Arena, d: DefenderSave, seat?: Member) {
  const { id, name } = d.hero;
  let m = a.members.get(id);
  if (!m) {
    m = addPlayer(a, id, name, d.build);
    Object.assign(m.view, d.hero);
    lowerWeapons(a, m);
    // Companion posts hold live references to their owner and targets. Recall on recovery.
    delete m.view.petPost;
    // Its tick belongs to the clock of the earlier arena.
    delete m.view.rise;
    m.build = d.build;
    m.earn = d.earn;
    Object.assign(m, d.timers);
    m.data.report = a.world.reports[id] = d.score;
    m.frame = still(m.view);
    if (seat) carryInput(m, seat);
    else reconnect(m, false);
    if (d.petCooldown != null) m.petReady = a.tick + d.petCooldown;
    if (d.petCasts != null) m.petCasts = d.petCasts;
    refreshPrivate(m);
  }
  d.hero = m.view;
  d.build = m.build;
  d.earn = m.earn;
  d.score = m.data.report;
  return m;
}
/** Entering a battle is not a network reconnect. Retain the acknowledged sequence and inputs. */
export function carryInput(target: Member, from: Member) {
  target.petReady = from.petReady;
  target.petCasts = from.petCasts;
  target.lootContext = from.lootContext;
  target.seq = from.seq;
  target.view.ack = from.view.ack;
  target.view.connected = from.view.connected;
  target.queue = from.queue;
  target.requests = from.requests;
  target.lastInput = from.lastInput;
  target.frame = still(target.view);
}
