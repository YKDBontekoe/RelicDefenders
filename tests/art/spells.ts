import type { View } from '../../apps/client/render/core/api';
import type { Anchor } from '../../apps/client/render/actors/arms';
import { T } from '../../apps/client/render/core/sculpt';
import { ElementId, WeaponId } from '../../packages/content/ids';
import { point } from '../../packages/content/layout';
import { Mission } from '../../packages/sim';
import { enqueue, readInput } from '../../packages/sim/input';
import type { Mobility } from '../../packages/sim/types';
import type { FormId } from '../../packages/content';
import { cast } from '../../packages/sim/abilities';
import { petOnDodge, tickPets } from '../../packages/sim/companions';
import { active, Arena, still } from '../../packages/sim/arena';
import { ageEnemy } from '../../packages/sim/damage';
import { addPlayer, clockMember } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { fire, projectiles } from '../../packages/sim/weapons';
import { arrivalFrames } from './arrivals';
import { skyFrames } from './skies';
import { wildFrames } from './wild';
import { blastFrames } from './blasts';
import { techniqueFrames } from './techniques';
import { powerFrames } from './powers';
import { levelFrames } from './levels';
import { coreFrames, flightFrames, relicFrames, sealFrames } from './flight';
import { basicHero, commands, config } from '../sim.fixture';

export type CombatView = Extract<View, { mode: 'mission' }>;

/** A moving first-wave encounter using only normal player inputs and actions. */
function fightFrames() {
  const mission = new Mission(config({ difficulty: 1 }), 20800);
  try {
    const me = 'mage';
    const send = commands(mission);
    mission.join(me, 'Aster', [basicHero(1)]);
    const ready = send(me, { type: 'ready', wave: mission.snapshot().wave, choice: true });
    if (ready) throw Error(ready);
    for (let i = 0; i < 610; i++) mission.step();
    const frames: CombatView[] = [];
    let snapshot = mission.snapshot();
    for (let t = -8; t <= 55; t++) {
      const p = snapshot.players[0];
      const yaw = Math.atan2(4.3 - p.x, -4.5 - p.z);
      mission.input(me, { seq: snapshot.tick + 1, x: 0.31, z: -0.27, yaw, pitch: -0.08, fire: t >= 5 });
      mission.step();
      if (t === 0 || t === 23) {
        const reason = send(me, { type: 'cast', slot: t === 0 ? 0 : 1 });
        if (reason) throw Error(reason);
      }
      snapshot = mission.snapshot();
      frames.push({
        mode: 'mission',
        snapshot,
        me,
        yaw,
        pitch: -0.13,
        distance: 4.7,
        fov: 61,
        effectQuality: 'high',
        smoothing: 0,
      });
    }
    return frames;
  } finally {
    mission.dispose();
  }
}

export const moves = ['airDash', 'wallRun', 'glide', 'grapple', 'slam', 'teleport'] satisfies Mobility[];

function travelFrames(key: string, skill: Mobility) {
  const a = new Arena(config({ runId: 'vfx-' + key }));
  try {
    const build = basicHero(3);
    build.mobility = [skill];
    const m = addPlayer(a, 'ranger', 'Archer', [build, basicHero(0)]);
    const p = m.view;
    const hook = skill === 'grapple',
      wall = skill === 'wallRun',
      blink = skill === 'teleport';
    const yaw = hook ? Math.PI / 2 : 0;
    const start = wall ? point(9.56, -21, 2.1) : hook ? point(1, -16.2) : point(2, -13, blink ? 0 : 4.7);
    Object.assign(p, start, { yaw, grounded: hook || blink });
    a.world.phase = 'combat';
    a.world.effects.length = 0;
    const frames: CombatView[] = [];
    for (let t = -8; t <= 43; t++) {
      a.world.tick = 100 + t;
      if (t >= 0) {
        const held = t === 0 || ((wall || skill === 'glide') && t < 24);
        const input = {
          seq: t + 1,
          x: 0,
          z: blink ? 0 : 1,
          yaw,
          pitch: hook ? 0.34 : 0,
          moveSkill: held ? skill : undefined,
        };
        if (!enqueue(a, p.id, input)) throw Error('Rejected movement fixture');
        readInput(a, m);
        a.sweep();
      }
      frames.push({
        mode: 'mission',
        snapshot: structuredClone(a.world),
        me: p.id,
        yaw: yaw + (wall ? 0.32 : hook ? -0.26 : blink ? 1.09 : 0.66),
        pitch: hook ? 0.14 : -0.22,
        distance: blink ? 8 : 5.7,
        fov: 61,
        effectQuality: 'high',
        smoothing: 0,
        lowEffects: key.includes('low'),
        reducedMotion: key.includes('still'),
      });
    }
    return frames;
  } finally {
    a.dispose();
  }
}

/** Reproducible casts with real targeting, effects, damage and delayed actions.
 * Hold the spawn queue and enemy movement so captures stay aligned. Call
 * initPhysics once before constructing a sequence. Tick zero is the cast. */
export function spellFrames(key: string) {
  if (key === 'battle') return fightFrames();
  if (key.startsWith('arrival')) return arrivalFrames(key);
  if (key.startsWith('sky')) return skyFrames(key);
  if (key.startsWith('wild')) return wildFrames(key);
  if (key.startsWith('blast')) return blastFrames(key);
  if (key.startsWith('mastery')) return techniqueFrames(key);
  if (key.startsWith('power')) return powerFrames(key);
  if (key.startsWith('levelup')) return levelFrames(key);
  if (key.startsWith('flightrelic')) return relicFrames(key);
  if (key.startsWith('flightcore')) return coreFrames(key);
  if (key.startsWith('flightseals')) return sealFrames(key);
  if (key.startsWith('flight')) return flightFrames(key);
  const move = moves[Number(key.match(/move(\d+)/)?.[1])];
  if (move) return travelFrames(key, move);
  const pet = Number(key.match(/pet(\d+)/)?.[1] ?? -1);
  const form = key.match(/form(\d)/)?.[1];
  const skill = Number(key.match(/spell(\d+)/)?.[1] ?? 4);
  const ignition = key.startsWith('ignition');
  const weapon = ignition ? WeaponId.RocketLauncher : Number(key.match(/weapon(\d+)/)?.[1] ?? -1);
  const alt = key.includes('alt');
  const crowd = key.includes('crowd');
  const battery = key.includes('battery');
  const mixed = key.includes('mixed');
  const stars = key.includes('stars');
  const inside = key.includes('inside');
  const observer = key.includes('observer');
  const ids =
    battery || stars
      ? Array<number>(8).fill(stars ? 25 : 26)
      : mixed
        ? [25, 24, 26, 27, 28, 29, 25, 26]
        : crowd
          ? [25, 4, 5, 6, 7, 5, 6, 4]
          : ignition
            ? [skill, skill, skill]
            : [skill];
  const a = new Arena(config({ mode: ids.length > 4 ? 4 : 0, runId: 'vfx-' + key }));
  try {
    const party = ids.map((id, i) => {
      const hero = basicHero(weapon >= 0 ? 5 : id >= 24 ? id - 24 : Math.floor(id / 4));
      if (pet >= 0)
        hero.pet = {
          id: pet,
          stage: 2,
          rare: false,
          accessory: 0,
          form: form ? (Number(form) as FormId) : undefined,
        };
      if (ignition) hero.weapons[0] = { id: weapon, element: i === 1 ? ElementId.Poison : ElementId.Fire };
      else if (weapon >= 0) hero.weapons[0] = { id: weapon };
      const m = addPlayer(a, 'p' + i, 'Defender ' + i, [hero]);
      const offset = [0, -2.2, 2.2, -4.4, 4.4, -3.4, 3.4, -1.2][i];
      const z = weapon >= 9 && weapon <= 13 && !(weapon === 10 && alt) ? -5.33 : i < 5 ? -10 : -8;
      Object.assign(m.view, point(2 + offset, z), {
        yaw: Math.atan2(-offset, -3.4 - z),
        pitch: form ? -0.2 : 0.008,
      });
      active(m).resource = active(m).charge = 100;
      return m;
    });
    const spectator = observer || inside ? addPlayer(a, 'witness', 'Observer', [basicHero(3)]) : undefined;
    if (spectator)
      Object.assign(spectator.view, inside ? point(2, -1.59) : point(9, -5.4), { yaw: inside ? 0 : -1.32 });
    a.world.phase = 'combat';
    const positions = [
      [0, 0],
      [-2.7, 0.1],
      [2.4, 0.45],
      [1.08, 2.03],
      [-1.4, 1.8],
      [-3.6, 2.32],
      [3.8, 2.8],
      [0.2, 4.15],
    ];
    for (const [i, [x, z]] of positions.entries()) {
      const e = spawn(
        a,
        [1, 0, 8, 3, 10, 4, 11, 0][i],
        0,
        -1,
        false,
        point(2 + x * (form ? 1.7 : 1), z + (form ? -0.4 : key.includes('lane') ? 2.8 : -3.4)),
      );
      e.view.hp = e.view.maxHp = 30000;
      e.view.yaw = Math.PI + x * 0.11;
    }
    a.world.effects.length = 0;
    const frames: CombatView[] = [];
    for (let t = -8; t <= (form ? 150 : battery || mixed ? 70 : weapon === 14 ? 99 : 60); t++) {
      a.world.tick = 100 + t;
      for (const m of party) clockMember(a, m);
      for (const e of a.foes) ageEnemy(a, e);
      if (form) tickPets(a);
      if (form === '0' && t === 1) petOnDodge(a, party[0]);
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      if (t === 0 && ids.length > 1) a.fx('warn', point(4, -6), 1.8, 60, { hostile: true });
      for (const [i, m] of party.entries()) {
        if (weapon === 14 && alt && t === 4) fire(a, m, { ...still(m.view), alt: true });
        if (t !== (crowd ? [0, 3, 6, 10, 13, 18, 19, 21][i] : ignition ? [0, 9, 46][i] : 0)) continue;
        if (weapon >= 0) {
          // Start on the final charge tick for the burst rifle and longbow.
          if (weapon === 0 && alt) active(m).draw = 14;
          if (weapon === 5 && !alt) active(m).draw = 22;
          fire(a, m, { ...still(m.view), [alt && weapon !== 14 ? 'alt' : 'fire']: true });
        } else {
          const reason = cast(a, m, pet >= 0 ? 5 : ids[i] >= 24 ? 4 : ids[i] % 4);
          if (reason) throw Error(reason);
        }
      }
      projectiles(a);
      a.sweep();
      const snapshot = structuredClone(a.world);
      a.statusCues(snapshot);
      frames.push({
        mode: 'mission',
        snapshot,
        me: spectator?.view.id ?? party[0].view.id,
        distance: inside ? 1.8 : key.includes('near') ? 2.9 : key.includes('far') ? 8.6 : 4.7,
        fov: 61,
        pitch: key.includes('far') ? -0.36 : form ? -0.27 : -0.125,
        yaw: spectator?.view.yaw ?? (key.includes('side') ? 0.67 : -0.046),
        shoulder: inside ? 0 : undefined,
        smoothing: 0,
        effectQuality: key.includes('med') ? 'medium' : key.includes('auto') ? 'auto' : 'high',
        lowEffects: key.includes('low'),
        reducedMotion: key.includes('still'),
      });
    }
    return frames;
  } finally {
    a.dispose();
  }
}

/** Static sockets for CPU-only replays. The browser uses the actual rig. */
export function replaySockets(view: CombatView) {
  return new Map<string, Anchor>(
    view.snapshot.players.map((p) => [
      p.id,
      {
        muzzle: [p.x + 0.37, 1.43, p.z + 0.68],
        hand: [p.x + 0.28, 1.2, p.z + 0.2],
        palm: [p.x - 0.29, 1.4, p.z + 0.47],
        head: [p.x, 1.7, p.z],
        pet: [p.x - 1.42, p.y + 1.12, p.z + 0.36],
        weaponPose: T(),
      },
    ]),
  );
}

export function assignCasts(anchors: Map<string, Anchor>, frame: CombatView) {
  for (const [owner, anchor] of anchors) {
    const player = frame.snapshot.players.find((p) => p.id === owner);
    anchor.cast = anchor.petCast = undefined;
    for (const f of frame.snapshot.effects) {
      if (f.owner !== owner || f.kind !== 'summon') continue;
      if (f.pet == null) anchor.cast = f.id;
      else if (player?.active === f.casterSlot && player?.deck[player.active]?.pet === f.pet)
        anchor.petCast = f.id;
    }
  }
}
