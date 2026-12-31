import assert from 'node:assert/strict';
import test from 'node:test';
import { weapons } from '../packages/content';
import { packImpact, type Impact } from '../packages/content/impact';
import { Mission, type Input } from '../packages/sim';
import type { Effect } from '../packages/sim/types';
import { basicHero, config } from './sim.fixture';
import { combatState } from './client.fixture';
import { TriggerQueue } from '../apps/client/play/trigger';
import { soundFor } from '../apps/client/play/audioEffects';
import { contactMix, shotMix, triggerMix } from '../apps/client/play/combatMix';
import { sampleRate } from '../apps/client/play/transient';
import { renderSample, samples, variations } from '../apps/client/play/weaponBank';
import { alternate, primary, reloadCue } from '../apps/client/play/weaponTimbres';

const cmd = (seq: number, mod: Partial<Input> = {}) => ({ seq, x: 0, z: 0, pitch: 0, yaw: 0, ...mod });

void test('all weapon triggers match live 30 Hz discharges with delayed 15 Hz snapshots, no replay', () => {
  let total = 0;
  for (const [weapon, w] of weapons.entries()) {
    const m = new Mission(config({ map: 10, mode: 7 }));
    try {
      const hero = basicHero();
      hero.weapons[0] = { id: weapon };
      m.join('a', 'Vale', [hero]);
      const local = new TriggerQueue();
      let previous = m.snapshot();
      let now = previous;
      let count = 0;
      for (let seq = 1; seq <= 210; seq++) {
        // Include taps, sustained input, charge release, ammo depletion and a manual reload.
        const input = cmd(seq, {
          fire: seq === 1 || (seq >= 4 && seq < 70) || seq >= 186,
          alt: seq >= 80 && seq <= 160,
          reload: seq === 175,
        });
        const pred = local.submit(now, now.players[0], input);
        assert.equal(m.input('a', input), true);
        m.step();
        const shot = m.snapshot().players[0].lastShot;
        if (shot?.seq === seq) {
          const { tick, ...confirmed } = shot;
          assert.ok(tick > 0);
          assert.deepEqual(pred, { kind: 'shot', ...confirmed }, w.name + ' at ' + seq);
          assert.ok(local.consume(confirmed));
          assert.ok(!local.consume(confirmed));
          count++;
        } else assert.notEqual(pred?.kind, 'shot', w.name + ' unconfirmed prediction at ' + seq);
        if (seq % 2 === 0) {
          now = previous;
          previous = m.snapshot();
        }
      }
      assert.ok(count > 0);
      total += count;
    } finally {
      m.dispose();
    }
  }
  assert.ok(total > 140);
});

void test('a mastery move takes over the trigger without predicting shots that never happen', () => {
  for (const [weapon, w, rank] of weapons.flatMap((w, id) => [[id, w, 3] as const, [id, w, 5] as const])) {
    const m = new Mission(config({ map: 10, mode: 7 }));
    try {
      const hero = basicHero();
      hero.weapons[0] = { id: weapon, technique: rank };
      m.join('a', 'Vale', [hero]);
      const local = new TriggerQueue();
      let previous = m.snapshot();
      let now = previous;
      let phantom = 0,
        moves = 0,
        shots = 0;
      for (let seq = 1; seq <= 300; seq++) {
        // Hold the trigger down through a held move, its flight and the return to ordinary fire.
        const input = cmd(seq, {
          fire: seq > 4,
          technique: (seq >= 60 && seq < 95) || (seq >= 130 && seq < 165),
        });
        const pred = local.submit(now, now.players[0], input);
        m.input('a', input);
        m.step();
        const shot = m.snapshot().players[0].lastShot;
        const fired = shot?.seq === seq;
        moves ||= +(m.snapshot().players[0].deck[0].rest![0] > 0);
        if (fired && shot.technique) {
          assert.equal(local.consume(shot), false, 'a move plays its own confirmed cue');
        } else if (fired) shots++;
        if (pred?.kind === 'shot' && !(fired && !shot.technique)) phantom++;
        if (seq % 2 === 0) {
          now = previous;
          previous = m.snapshot();
        }
      }
      assert.ok(shots > 0, w.name);
      assert.ok(moves, w.name);
      assert.ok(phantom <= 2, w.name + ' predicted ' + phantom + ' shots that never happened');
    } finally {
      m.dispose();
    }
  }
});

void test('no prep, conversation, guard or detonation falsely reports a discharge', () => {
  const s = combatState(),
    p = s.players[0];
  const queue = new TriggerQueue();
  s.phase = 'prep';
  assert.equal(queue.submit(s, p, cmd(1, { fire: true })), undefined);
  s.phase = 'fortress';
  assert.equal(queue.submit(s, p, cmd(2, { fire: true, interact: true })), undefined);
  const m = new Mission(config({ map: 10, mode: 7 }));
  try {
    m.join('a', 'Isen', [basicHero()]);
    const data = m.privateState('a');
    data.talkingTo = 0;
    assert.equal(queue.submit(s, p, cmd(3, { fire: true }), data), undefined);
  } finally {
    m.dispose();
  }
  const h = p.deck[0];
  for (const [weapon, kind] of [
    [13, 'guard'],
    [14, 'detonate'],
    [5, 'draw'],
    [0, 'draw'],
  ] as const) {
    h.weapons[0] = weapon;
    queue.clear();
    const held = weapon === 5 ? { fire: true } : { alt: true };
    assert.equal(queue.submit(s, p, cmd(3, held))?.kind, kind);
    assert.equal(queue.submit(s, p, cmd(4, held)), undefined);
    const release = queue.submit(s, p, cmd(5));
    assert.equal(release?.kind, kind === 'draw' ? 'shot' : undefined);
    if (release?.kind === 'shot') {
      assert.equal(release.charge, 2);
      assert.equal(release.alt, weapon === 0);
    }
  }
});

void test('late acknowledgements match one nearby launch only, with the same weapon and fire mode', () => {
  const s = combatState(),
    p = s.players[0];
  const q = new TriggerQueue();
  const h = p.deck[0];
  h.weapons[h.weapon] = 0;
  h.ammo[h.weapon] = 20;
  const e = q.submit(s, p, cmd(12, { fire: true }));
  assert.ok(e?.kind === 'shot');
  assert.equal(q.consume({ ...e, seq: 4 }), false);
  assert.equal(q.consume({ ...e, weapon: 3 }), false);
  assert.equal(q.consume({ ...e, alt: true }), false);
  assert.equal(q.consume({ ...e, seq: 11 }), true);
  assert.equal(q.consume(e), false);
});

void test('all weapon modes have distinct triggers, draw strength and reload mechanisms', () => {
  assert.equal(new Set([...primary, ...alternate]).size, weapons.length * 2);
  const shot = { weapon: 0, charge: 0, alt: false, seq: 22, interval: 7 };
  for (const [weapon] of weapons.entries()) {
    assert.equal(shotMix({ ...shot, weapon }, 0)[0].sample, primary[weapon]);
    assert.equal(shotMix({ ...shot, weapon, alt: true }, 0)[0].sample, alternate[weapon]);
  }
  const full = shotMix({ ...shot, weapon: 5, charge: 23 }, 0)[0];
  const tap = shotMix({ ...shot, weapon: 5, charge: 1 }, 0)[0];
  assert.ok(full.gain > tap.gain && full.rate < tap.rate);
  const burst = shotMix({ ...shot, alt: true, charge: 15 }, 0);
  assert.equal(burst.length, 5);
  assert.ok(burst[0].delay === 0 && burst[4].delay! < shot.interval / 30);
  assert.deepEqual(
    shotMix({ ...shot, weapon: 7 }, 2).map((s) => s.sample),
    ['orb', 'frost'],
  );
  const ally = shotMix(shot, 0, { pan: -0.8, volume: 0.73 });
  assert.equal(ally[0].pan, -0.8);
  assert.ok(ally[0].gain < shotMix(shot, 0)[0].gain);
  assert.equal(shotMix(shot, 0, { pan: 0, volume: 0 }).length, 0);
  assert.ok(triggerMix({ kind: 'draw', weapon: 5 }, 0)[0].windup);
  assert.equal(triggerMix({ kind: 'guard', weapon: 13 }, 0)[0].sample, 'block');
  assert.equal(triggerMix({ kind: 'detonate', weapon: 14 }, 0)[0].sample, 'remote');
  assert.deepEqual([0, 1, 3, 4, 6, 14].map(reloadCue), [
    'eject',
    'shells',
    'battery',
    'battery',
    'windlass',
    'shells',
  ]);
});

function contact(flags: Partial<Impact> = {}, fx: Partial<Effect> = {}): Effect {
  return {
    x: 4,
    y: 0,
    z: 0,
    id: 3,
    start: 20,
    end: 30,
    owner: 'a',
    victim: 1,
    kind: 'spark',
    amount: 11,
    radius: 0.6,
    element: 0,
    hostile: false,
    impact: packImpact({
      kind: 0,
      boss: -1,
      weapon: 0,
      source: 'weapon',
      pitch: 0,
      yaw: 0,
      weak: false,
      guard: false,
      interrupt: false,
      broken: false,
      lethal: false,
      ...flags,
    }),
    ...fx,
  };
}

void test('only confirmed enemy contacts get material, critical, interrupt and kill accents', () => {
  const listener = Object.assign(combatState().players[0], { x: 0, y: 0, z: 0, yaw: 0 });
  const heard = (...effects: Effect[]) => contactMix(listener, effects, 0, 20).map((e) => e.sample);
  assert.deepEqual(heard(contact()), ['flesh']);
  for (const rubble of ['stone', 'metal', 'timber'] as const) {
    const fx = contact({}, { kind: 'explosion', hostile: true, rubble });
    assert.deepEqual(heard(fx), [{ stone: 'collapse', metal: 'fracture', timber: 'wood' }[rubble]]);
  }
  assert.deepEqual(heard(contact({ kind: 1 })), ['armor']);
  assert.deepEqual(heard(contact({ kind: 1, weak: true })), ['flesh', 'vital']);
  assert.deepEqual(heard(contact({ kind: 20 })), ['wood']);
  assert.deepEqual(heard(contact({ guard: true }, { crit: true })), ['shield']);
  assert.deepEqual(heard(contact({ guard: true, broken: true })), ['shield', 'fracture']);
  assert.deepEqual(heard(contact({ interrupt: true })), ['flesh', 'interrupt']);
  assert.deepEqual(heard(contact({ source: 'spell' }, { element: 3 })), ['flesh', 'lightning']);
  assert.deepEqual(heard(contact({}, { crit: true, amount: 0 })), []);
  assert.deepEqual(heard(contact({}, { hostile: true })), []);
  assert.deepEqual(heard(contact({}, { victim: undefined })), []);
  assert.deepEqual(heard(contact({}, { impact: undefined })), []);
  assert.deepEqual(heard(contact({}, { start: 12 })), []);
  const impact = contact({ lethal: true }, { crit: true });
  const death: Effect = { ...impact, id: 4, kind: 'death' };
  const pelletCloud = Array.from({ length: 60 }, (_, i) => contact({}, { id: i + 5 }));
  assert.deepEqual(heard(...pelletCloud, impact, death), ['flesh', 'critical', 'fallen']);
  assert.deepEqual(heard(contact({ boss: 4, lethal: true }, { kind: 'death' })), ['collapse']);
  assert.equal(contactMix(listener, [impact, death], 4, 21).length, 0);
  assert.equal(soundFor(impact), undefined);
  assert.equal(soundFor(death), undefined);
  const trail = contact({}, { kind: 'shot', weapon: 1, impact: undefined });
  assert.equal(soundFor(trail), undefined);
  assert.deepEqual(heard(trail), []);
  const cast = contact(
    {},
    { kind: 'summon', cueKind: 'ability', text: 'Frost', element: 2, impact: undefined },
  );
  const blast = contact({}, { kind: 'explosion', element: 2, impact: undefined });
  assert.deepEqual(heard(cast, blast, contact({ source: 'spell' }, { element: 2 })), ['flesh', 'frost']);
  assert.deepEqual(heard({ ...cast, kind: 'bolt' }), ['lightning']);
  assert.deepEqual(heard({ ...blast, element: 1 }), ['blast']);
  assert.equal(soundFor(cast), undefined);
  assert.equal(soundFor(blast), undefined);
  assert.equal(soundFor({ ...cast, text: undefined }), undefined);
  assert.equal(soundFor({ ...cast, cueKind: undefined, text: undefined }), 'magic');
});

void test('distant personal impacts stay audible, turrets, pets and allies stay in the world', () => {
  const p = Object.assign(combatState().players[0], { x: 0, y: 0, z: 0, yaw: 0 });
  const close = contactMix(p, [contact()], 0, 20)[0];
  const far = contactMix(p, [contact({}, { x: 80 })], 0, 20)[0];
  assert.ok(close.pan > 0 && far.gain > 0.42 && close.gain > far.gain);
  for (const other of [
    contact({ source: 'defense' }),
    contact({ source: 'pet' }),
    contact({}, { owner: 'b' }),
  ]) {
    const world = contactMix(p, [{ ...other, crit: true }], 0, 20);
    assert.equal(world.length, 1);
    assert.equal(world[0].priority, 0);
    assert.ok(world[0].gain < close.gain && world[0].pan > close.pan);
    assert.equal(contactMix(p, [{ ...other, x: 80 }], 0, 20).length, 0);
  }
});

void test('the complete stereo mix uses a bounded bank of distinct, finite, unclipped mono sources', () => {
  let bytes = 0;
  for (const name of samples) {
    const first = renderSample(name, 0).data;
    for (let i = 0; i < variations; i++) {
      const { data } = renderSample(name, i);
      bytes += data.byteLength;
      assert.ok(data.length < sampleRate * 2 && data.length > sampleRate * 0.05, name);
      let peak = 0,
        power = 0;
      for (const v of data) {
        peak = Math.max(peak, Math.abs(v));
        power += v * v;
      }
      assert.ok(Number.isFinite(power) && power / data.length > 0.00015, name);
      assert.ok(peak < 1 && peak > 0.13, name);
      assert.ok(data[0] === 0 && data.at(-1) === 0, name);
      if (i)
        assert.ok(
          data.some((v, j) => v !== first[j]),
          name,
        );
      else
        assert.ok(
          data.every((v, j) => v === first[j]),
          name,
        );
    }
  }
  assert.ok(bytes < 8 * 1024 * 1024);
});
