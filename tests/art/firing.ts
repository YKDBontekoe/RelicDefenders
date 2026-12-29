import type { View } from '../../apps/client/render/core/api';
import { exhibitEnemy } from '../../apps/client/render/world/exhibits';
import { enemyById, weapons } from '../../packages/content';
import { packImpact } from '../../packages/content/impact';

type MissionView = Extract<View, { mode: 'mission' }>;
/** A repeatable release, impact and follow-through at default play distance.
 * Frame 20 exposes the first attack. A chain includes the full lead-in
 * so the hero carries the previous pose into the next cut. Benchmarks repeat
 * the exchange, with a different set of victims in each volley. */
export function firingSequence(view: MissionView, key: string) {
  const snap = view.snapshot;
  const player = snap.players[0];
  const hero = player.deck[0];
  const weapon = Number(key.match(/salvo(\d+)/)?.[1] ?? 0),
    spec = weapons[weapon];
  const targetKind = Number(key.match(/mob(\d+)/)?.[1] ?? 1);
  const kill = key.includes('kill'),
    headshot = key.includes('weak');
  const alt = key.includes('beam');
  const parry = weapon === 13 && key.includes('parry');
  const block = parry || (weapon === 13 && (alt || key.includes('guard')));
  const crowd = key.includes('stress');
  const age = Math.min(120, Number(key.match(/age(\d+)/)?.[1] ?? (kill ? 17 : spec.melee ? 7 : 3)));
  hero.weapons[0] = weapon;
  hero.weapon = 0;
  hero.elements[0] = spec.element;
  snap.phase = 'combat';
  const victim = exhibitEnemy(targetKind, false);
  victim.id = 937;
  victim.z = player.z + (spec.melee ? 2.16 : 6.23);
  victim.x = spec.melee ? 0.18 : 0.754;
  const info = enemyById[targetKind] ?? { radius: 0.5, height: 1.8 };
  const hitY = info.height * (headshot ? 0.823 : 0.517);
  view.pitch = Math.atan2(hitY - 1.785, victim.z - player.z + 4.7);
  const facing = Math.atan2(victim.x - player.x, victim.z - player.z);
  const foes = crowd
    ? snap.enemies
    : snap.map === 10 && targetKind === 20
      ? [victim]
      : [
          victim,
          ...[-2.45, 3.54].map((x, i) => ({
            ...exhibitEnemy(i ? 0 : 8, false),
            x,
            z: victim.z + 1.93,
            id: 888 + i,
          })),
        ];
  const removed = new Set<number>();
  const chain = spec.melee && !alt ? Number(key.match(/chain([123])/)?.[1] ?? 1) : 1;
  const interval = spec.melee && alt ? Math.round(spec.interval * 1.8) : spec.interval;
  const period = crowd ? 8 : chain > 1 ? interval : 28;
  function fire(n: number) {
    const frame = n - Math.max(0, 20 - age);
    const local = frame < 0 ? -1 : frame % (2 * period);
    snap.tick = 60 + Math.floor(frame / 2);
    const start = snap.tick - Math.floor(local / 2);
    hero.block = block && local >= 0;
    if (local < 0 || (hero.block && !parry)) {
      snap.enemies = foes;
      return;
    }
    const tick = Math.floor(local / 2);
    const targets = crowd ? foes.slice(0, 66) : [victim];
    if (!local && !hero.block) {
      removed.clear();
      player.lastShot = { tick: start, seq: start, weapon, alt, charge: 0, interval };
    }
    if (local >= 0 && local % 2 === 0) {
      snap.effects = [];
      if (alt && (weapon === 9 || weapon === 12) && tick < 10) {
        const radius = spec.range * (weapon === 9 ? 1.6 : 3.5);
        snap.effects.push({
          id: 9372,
          kind: 'shock',
          owner: player.id,
          weapon,
          start,
          end: start + 10,
          x: player.x,
          y: player.y + 1,
          z: player.z,
          to: { x: player.x, y: player.y, z: player.z + radius },
          hostile: false,
          radius,
          element: spec.element,
        });
      }
      if (parry) {
        snap.effects.push({
          id: 9371,
          kind: 'shield',
          owner: player.id,
          start,
          end: start + 12,
          x: player.x,
          y: player.y + 1,
          z: player.z,
          hostile: false,
          radius: 1.35,
          element: 0,
        });
      }
      for (const [j, foe] of targets.entries()) {
        const dead = kill && (!crowd || (j + Math.floor(frame / (2 * period))) % 4 === 0);
        const guard = foe.kind === 8;
        const t = start - (crowd ? j % 7 : 0);
        const impact = packImpact({
          kind: foe.kind,
          boss: -1,
          source: 'weapon',
          weapon,
          yaw: facing,
          pitch: view.pitch ?? 0,
          guard,
          weak: headshot,
          interrupt: parry,
          broken: false,
          lethal: dead,
        });
        const point = {
          x: foe.x,
          y: crowd ? foe.y + 1 : hitY,
          z: foe.z - (enemyById[foe.kind]?.radius ?? 0.5),
        };
        const base = {
          id: 1000 + 100 * j + 10000 * Math.floor(frame / (2 * period)),
          radius: 0.055,
          element: spec.element,
          owner: player.id,
          start: t,
          hostile: false,
        };
        foe.hit = Math.max(0, 5 - tick);
        const pellets = weapon === 1 && !crowd ? 8 : 1;
        for (let i = 0; i < pellets; i++) {
          const to = {
            ...point,
            x: point.x + Math.sin(i * 3.834) * 0.333,
            y: point.y + Math.sin(i * 9.826) * 0.374,
          };
          if (!spec.melee)
            snap.effects.push({
              ...base,
              weapon,
              id: base.id + i * 2,
              kind: alt ? 'beam' : 'shot',
              x: player.x,
              y: player.y + 1.35,
              z: player.z,
              radius: alt ? 0.14 : 0.055,
              to,
              end: t + (alt ? 6 : 4),
            });
          snap.effects.push({
            ...to,
            ...base,
            id: base.id + i * 2 + 1,
            kind: 'spark',
            amount: 97,
            crit: headshot,
            impact,
            victim: foe.id,
            end: t + 10,
          });
        }
        if (dead) {
          removed.add(foe.id);
          snap.effects.push({
            ...base,
            id: base.id + 57,
            kind: 'death',
            x: foe.x,
            y: foe.y + 0.65,
            z: foe.z,
            radius: 1.2,
            impact,
            victim: foe.id,
            end: t + 21,
          });
        }
      }
      snap.enemies = removed.size ? foes.filter((f) => !removed.has(f.id)) : foes;
    }
  }
  fire.extraFrames = 2 * period * (chain - 1) + Math.max(0, age - 20);
  return fire;
}
