/**
 * Run via tests/art/capture.ts. Use scene keys bestiarysize2060x1648
 * bestiary-boss-size2250x900 and bestiary-hit-size1800x1440. The turntable is the codex renderer
 * with a tighter lens to fit five subjects across a contact sheet.
 */
import { makePipeline } from '../apps/client/render/core/pipeline';
import { NIGHT } from '../apps/client/render/world/regions';
import { Director } from '../apps/client/render/core/camera';
import { showHero } from '../apps/client/render/core/menus';
import { enemies, enemyById, maps } from '../packages/content';
import { drawEnemy, drawFallen, prepareBestiary } from '../apps/client/render/bestiary/bestiary';
import { exhibitEnemy } from '../apps/client/render/world/exhibits';
import { turntable } from '../apps/client/render/world/sanctuary';
import { sampleFrame, sampleImpact } from './sim.impact.fixture';

const key = new URLSearchParams(location.search).get('scene') ?? '';
const boss = key.includes('boss');
const hit = key.includes('hit');
const subjects = [0, 1, 8, 7];
const actions = ['Windup', 'Stagger', 'Release', 'Fall', 'Dissolve'];
const tiles = hit
  ? subjects.flatMap((id) => actions.map((label) => ({ id, name: enemyById[id].name + ' · ' + label })))
  : boss
    ? maps.map((m, id) => ({ id, name: m.boss }))
    : enemies.map(({ kind, name }) => ({ id: kind, name }));
const canvas = document.querySelector('canvas')!;
canvas.style.cssText = 'position:absolute;width:664px;height:664px';
const stage = await makePipeline(canvas);
const gallery = document.createElement('main');
gallery.style.cssText =
  'position:relative;display:grid;grid-template-columns:repeat(5,1fr);height:100%;background:#12182f;gap:2px';
document.body.append(gallery);
const camera = new Director();
for (const [n, { id, name }] of tiles.entries()) {
  const wings = id === (boss ? 6 : 7);
  const wide = boss ? [2, 3, 8].includes(id) : [6, 9, 10, 12, 16].includes(id);
  const yaw = key.includes('back') ? 3.64 : wings ? 1.091 : 0.493;
  const view = { mode: 'inspect', kind: boss ? 'boss' : 'enemy', id, yaw, pitch: 0.124 } as const;
  camera.update(view, 664, 664, 1 / 60);
  const focus = Math.hypot(camera.eye[0], camera.eye[2]);
  const env = { camera, time: 2, dt: 1 / 60, resolution: 1.55, low: false, mood: NIGHT, focus };
  camera.fov = wide ? 0.382 : 0.322;
  if (wings) camera.fov = 0.66;
  if (!boss && id === 6) camera.fov = 0.438;
  if (!boss && id === 15) camera.fov = 0.384;
  if (boss ? id === 0 : id === 8) camera.fov = 0.35;
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      stage.reset(env);
      if (hit) {
        const col = n % 5;
        const tick = Math.floor(n / 5) * 64 + [10, 13, 16, 21, 26][col];
        const foe = exhibitEnemy(id, false, Math.PI + 0.32);
        foe.id = 500 + id;
        foe.x = wings ? -0.12 : -0.48;
        foe.y = wings ? 0.7 : 0;
        foe.tell = col === 0 ? 19 : 0;
        foe.hit = col === 1 ? 3 : 0;
        const packet = sampleFrame(
          tick,
          col === 0
            ? []
            : [
                sampleImpact(
                  foe,
                  tick - (col === 1 ? 2 : col === 2 ? 1 : col === 3 ? 6 : 11),
                  { guard: id === 8, interrupt: col === 1 && id !== 8, weak: id !== 8, lethal: col >= 2 },
                  id !== 8,
                ),
              ],
        );
        env.time = tick / 30;
        camera.fov = wings ? 0.79 : 0.477;
        turntable(stage, env, camera);
        prepareBestiary(packet, camera, tick);
        if (col < 2) drawEnemy(stage, foe, env, camera, { scale: 1.82 / enemyById[id].height });
        drawFallen(stage, packet, env, camera);
      } else showHero(stage, view, env, camera);
      stage.submit();
      const tile = document.createElement('canvas');
      tile.width = 640;
      tile.height = 640;
      const ctx = tile.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, tile.width, tile.height);
      tile.style.cssText = 'object-fit:contain;display:block';
      const panel = document.createElement('div');
      panel.style.cssText = 'position:relative;min-width:0;min-height:0';
      const caption = document.createElement('span');
      caption.textContent = name;
      caption.style.cssText =
        'position:absolute;bottom:2px;left:8px;font:600 14px system-ui;color:#fff4d9;text-shadow:0 2px 6px #000';
      panel.append(tile, caption);
      gallery.append(panel);
      resolve();
    }),
  );
}
console.log('READY', JSON.stringify({ subjects: tiles.length, ...stage.stats() }));
