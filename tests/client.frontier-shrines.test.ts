import assert from 'node:assert/strict';
import test from 'node:test';
import { Director } from '../apps/client/render/core/camera';
import { field, sitesNear, villageTrail } from '../packages/content/frontier/land';
import { onLand, rite } from '../packages/content/frontier/trails';
import { initPhysics } from '../packages/sim';
import { homestead, fieldConfig, land } from './frontier.fixture';

await initPhysics();

void test('the camera clears all three shrine stones on both shoulders at compact and wide angles', (t) => {
  const { world, id } = homestead(2);
  t.after(() => world.dispose());
  const snapshot = structuredClone(world.frame(id, fieldConfig));
  const player = snapshot.players.find((q) => q.id === id)!;
  const towns = sitesNear(land.seed, field.spawn, 1480).filter((q) => q.kind === 'settlement');
  const biomes = new Set<number>();
  const blocked: string[] = [];
  for (const town of towns) {
    if (biomes.has(town.biome)) continue;
    biomes.add(town.biome);
    const { shrine } = villageTrail(land.seed, town);
    snapshot.frontier!.sites = [shrine];
    for (const stone of rite(land.seed, shrine)) {
      for (const [width, height] of [
        [1210, 708],
        [390, 844],
      ]) {
        for (const shoulder of [-1, 1] as const) {
          for (const [x, z] of [
            [0, 0],
            [0.65, 0],
            [-0.65, 0],
            [0, 0.65],
            [0, -0.65],
          ]) {
            Object.assign(player, onLand(land.seed, stone, x, z));
            for (let n = 0; n < 8; n++) {
              const yaw = (n * Math.PI) / 4;
              const camera = new Director();
              camera.update(
                { mode: 'mission', snapshot, me: id, yaw, pitch: -0.12, shoulder },
                width,
                height,
                1 / 30,
              );
              const room = Math.hypot(camera.eye[0] - player.x, camera.eye[2] - player.z);
              const opacity = camera.foreground([player.x, player.y, player.z], 0.42, 1.82, 'self');
              if (room < 2.1 || opacity < 1)
                blocked.push(
                  [town.name, stone.name, width, shoulder, x, z, n, room.toFixed(2), opacity.toFixed(2)].join(
                    '/',
                  ),
                );
            }
          }
        }
      }
    }
  }
  assert.equal(biomes.size, 6);
  assert.equal(blocked.length, 0, blocked.slice(0, 8).join(' '));
});
