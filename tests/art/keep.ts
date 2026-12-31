import type { View } from '../../apps/client/render/core';
import { elevation } from '../../packages/content/frontier/land';
import { hostileArea } from '../../packages/sim/damage';
import { channel } from '../../packages/sim/frontier/emergency';
import { advance } from '../../packages/sim/frontier/stakes';
import { keepBattle } from '../frontier.fort';

/** A playable battle at an authored defense. Jump the fixture to the specified round,
 * step the regular simulation and choose a viewpoint around the actual assault. */
export function keepScene(key: string, seed: number): View {
  const bridge = key.includes('bridge') ? (key.includes('raised') ? 'raised' : 'lowered') : undefined;
  const { world, settings, me, battle: s } = keepBattle(seed, key.includes('night'), bridge);
  try {
    const { a, b, c } = s;
    const wave = Number(key.match(/wave(\d+)/)?.[1] ?? 10);
    b.wave = wave - 1;
    b.combat = false;
    advance(b, b.wave);
    a.world.wave = b.wave;
    const seam = key.includes('seam');
    const quiet = seam || key.includes('gate') || bridge;
    const limit = Number(key.match(/age(\d+)/)?.[1] ?? (quiet ? 1 : 900));
    for (let i = 0; i < limit && b.combat && !s.lost; i++) {
      world.step(world.now + 1000 / 30);
      const chief = a.foes.find((q) => q.view.boss >= 0);
      if (!key.includes('age') && chief && Math.hypot(chief.view.x - c.x, chief.view.z - c.z) < 29) break;
    }
    const breach = key.includes('breach');
    if (breach) {
      const owner = a.members.get(me)!;
      Object.assign(owner.view, { x: c.x - 2.85, y: c.y, z: c.z - 3.68, yaw: 0.65 });
      hostileArea(a, c, 0.4, 500);
      channel(world.estates.get(me)!, owner, 0);
    }
    const snapshot = structuredClone(world.frame(me, settings));
    const p = snapshot.players.find((q) => q.id === me)!;
    const target = snapshot.enemies.find((q) => q.boss >= 0) ??
      snapshot.enemies[0] ?? { x: c.x + 4, z: c.z - 27 };
    const angle = Math.atan2(target.x - c.x, target.z - c.z);
    let yaw = 0,
      pitch = -0.075,
      distance = 5.56;
    if (breach) {
      const side = key.includes('side');
      yaw = side ? 0.11 : 0.56;
      pitch = side ? -0.04 : -0.16;
      distance = side ? 5.4 : 4.2;
    } else if (bridge) {
      p.x = -4.17;
      p.z = -22.96;
      p.y = elevation(seed, p.x, p.z);
      yaw = 0.36;
      pitch = -0.14;
      distance = 4.83;
    } else if (quiet) {
      p.x = -9;
      p.z = -29;
      p.y = elevation(seed, p.x, p.z);
      yaw = 0.39;
    } else if (key.includes('sortie')) {
      p.x = c.x + Math.sin(angle - 0.24) * 36;
      p.z = c.z + Math.cos(angle - 0.24) * 36;
      p.y = elevation(seed, p.x, p.z);
      yaw = Math.atan2((c.x + target.x) / 2 - p.x, (c.z + target.z) / 2 - p.z);
    } else {
      const front = Math.abs(target.z - c.z) > Math.abs(target.x - c.x);
      p.x = front ? c.x + Math.sign(target.x - c.x) * 2.65 : c.x + Math.sign(target.x - c.x) * 15;
      p.z = front ? c.z + (target.z < c.z ? -15 : 14) : c.z - 1;
      p.y = c.y + (front && target.z < c.z ? 6.4 : 3.2);
      yaw = Math.atan2(target.x - p.x, target.z - p.z);
      pitch = -0.39;
      distance = 6.9;
    }
    p.yaw = yaw;
    p.pitch = pitch;
    const lens = {
      mode: 'mission' as const,
      snapshot,
      me,
      yaw,
      pitch,
      distance,
      fov: 66,
      shoulder: 1 as const,
      smoothing: 0,
    };
    if (seam) {
      // Keep the lens just outside the clear face, so the join is visible in profile.
      const rear = key.includes('rear');
      const flank = key.includes('side');
      const z = rear ? 18.42 : -18.42;
      p.state = 'dead';
      const view = {
        ...lens,
        yaw: flank ? -Math.PI / 2 : rear ? Math.PI : 0,
        pitch: -0.024,
        watching: {
          key: 'keep/seam',
          x: c.x + (flank ? 18.42 : 11.6),
          y: c.y + (rear ? 2.45 : 3.34),
          z: c.z + (flank ? -10.8 : z),
          distance: rear ? 7.5 : 10.1,
        },
      };
      if (!key.includes('guide')) return view;
      const claim = snapshot.frontier!.holdings.find((q) => q.owner === me)!;
      const item = c.parts.find((q) => q.kind === 'wall' && q.x === 10 && q.z === -15)!;
      claim.parts = claim.parts.filter((q) => q.id !== item.id);
      return { ...view, site: { core: claim, level: claim.level, valid: true, staged: [], item } };
    }
    if (bridge && key.includes('guide')) {
      const claim = snapshot.frontier!.holdings.find((q) => q.owner === me)!;
      const item = c.parts.find((q) => q.kind === 'drawbridge')!;
      claim.parts = claim.parts.filter((q) => q.id !== item.id);
      return { ...lens, site: { core: claim, level: claim.level, valid: true, staged: [], item } };
    }
    if (!key.includes('watch')) return lens;
    p.state = 'dead';
    return { ...lens, watching: { key: 'keep/outer', x: p.x, y: p.y + 1.85, z: p.z, distance: 7.7 } };
  } finally {
    world.dispose();
  }
}
