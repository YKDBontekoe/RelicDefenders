import { maps, classes, weapons } from '../../packages/content';
import { exhibitEnemy, exhibitTower } from '../../apps/client/render/world/exhibits';
import { Director } from '../../apps/client/render/core/camera';
import type { View } from '../../apps/client/render/core/api';
type MissionView = Extract<View, { mode: 'mission' }>;
/** Packed front line at the last bend on the route to Emberfall's crystal.
 * The player advanced 3.25 m from the fourth seat. Reproduce the Marshal
 * closing directly on the player and a second engineer crossing the lens. */
export function shoulderFixture(view: MissionView, key: string) {
  const snap = view.snapshot;
  const player = snap.players[0];
  player.x = -3.4;
  player.z = -4.75;
  player.deck[0].weapons[0] = 0;
  player.deck[0].weapon = 0;
  player.deck[0].reload = 28;
  const travel = Number(key.match(/gap(\d+)/)?.[1] ?? 10) / 100;
  const boss = { ...exhibitEnemy(0, true), id: 787, x: player.x + 0.017, y: 0, z: player.z + travel };
  snap.enemies = [
    boss,
    ...[-4.7, 1.98, 3.8, 5.2, 6.6].map((x, i) => ({
      ...exhibitEnemy(i % 2, false),
      x,
      z: -2.7 + 0.61 * i,
      id: 79 + i,
    })),
  ];
  snap.phase = 'combat';
  snap.bossIntro = 0;
  snap.tick = 459;
  for (const [i, x] of [0, -1.7, 1.7].entries()) {
    const peer = structuredClone(player);
    peer.id = 'ally' + i;
    peer.deck[0].classId = [2, 3, 1][i];
    const weapon = classes[peer.deck[0].classId].weapons[0];
    peer.deck[0].weapons[0] = weapon;
    peer.deck[0].elements[0] = weapons[weapon].element;
    peer.x = x;
    peer.z = -8;
    snap.players.push(peer);
  }
  view.focusEnemy = key.includes('free') ? undefined : boss.id;
  view.yaw = Math.atan2(0.017, travel);
  view.pitch = Math.atan2(maps[0].height * 0.55 - 1.35, Math.hypot(0.017, travel));
  view.shoulder = key.includes('left') ? -1 : 1;
  const camera = new Director();
  camera.update(view, 1280, 720, 1 / 60);
  const [x, y, z] = camera.eye;
  const [dx, , dz] = camera.forward;
  const depth = Number(key.match(/near(\d+)/)?.[1] ?? 10) / 100;
  if (key.includes('ally'))
    Object.assign(snap.players[1], { x: x + depth * dx, y: y - 1.48, z: z + depth * dz });
  if (key.includes('tower'))
    snap.towers.push({
      ...exhibitTower(8, 0, 3),
      id: 841,
      x: x + depth * dx,
      y: y - 1.12,
      z: z + depth * dz,
    });
  if (key.includes('passing'))
    Object.assign(snap.enemies[2], { x: x + depth * dx, y: y - 1.4, z: z + depth * dz });
}
