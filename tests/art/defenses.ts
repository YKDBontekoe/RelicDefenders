/** Compare all 24 defenses at one scale, using the same poses and lighting
 * as the in-game inspection screen. Choose grown or back to see variations. */
import { makePipeline } from '../../apps/client/render/core/pipeline';
import { NIGHT } from '../../apps/client/render/world/regions';
import { Director } from '../../apps/client/render/core/camera';
import { showHero } from '../../apps/client/render/core/menus';

import { defenses } from '../../packages/content';

const key = new URLSearchParams(location.search).get('scene') ?? '';
const grown = key.includes('grown');
const names = defenses.map((spec) => spec.name);
const cols = 4;
const canvas = document.querySelector('canvas')!;
canvas.style.cssText = 'position:absolute;width:664px;height:664px';
const stage = await makePipeline(canvas);
const gallery = document.createElement('main');
gallery.style.cssText = `position:relative;display:grid;grid-template-columns:repeat(${cols},1fr);height:100%;background:#12182f;gap:2px`;
document.body.append(gallery);
const camera = new Director();
for (const [n, name] of names.entries()) {
  const id = n;
  const yaw = key.includes('back')
    ? 3.442
    : key.includes('profile')
      ? 1.32
      : key.includes('face')
        ? 0.188
        : 0.582;

  const view = {
    mode: 'inspect',
    kind: 'defense',
    id,
    yaw,
    pitch: 0.08,
    tier: grown ? 5 : 1,
    variant: grown ? id % 8 : 0,
  } as const;
  camera.update(view, 664, 664, 1);
  const focus = Math.hypot(camera.eye[0], camera.eye[2]);
  const env = {
    camera,
    time: Number(key.match(/time([0-9]+)/)?.[1] ?? 20) / 10,
    dt: 1 / 60,
    resolution: 1.55,
    low: key.includes('low'),
    still: key.includes('still'),
    mood: NIGHT,
    focus,
  };

  camera.fov = 0.452;
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      stage.reset(env);

      showHero(stage, view, env, camera);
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
console.log('READY', JSON.stringify({ subjects: names.length, ...stage.stats() }));
