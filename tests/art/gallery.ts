import { makePipeline, DAY } from '../../apps/client/render/core/pipeline';
import { drawPet } from '../../apps/client/render/companions/companions';
import { unit, cross, PI } from '../../apps/client/render/core/sculpt';
import { Director } from '../../apps/client/render/core/camera';
const canvas = document.querySelector('canvas')!;
const p = await makePipeline(canvas);
const start = performance.now();
let last = start,
  n = 0;
const key = new URLSearchParams(location.search).get('scene') || 'zoo';
const reverse = key.includes('back'),
  low = key.includes('low'),
  rare = key.includes('rare'),
  gear = key.includes('gear');
const id = Number(key.match(/\d+/)?.[0] ?? 0);
const lens = new Director();
lens.width = innerWidth;
lens.height = innerHeight;
lens.eye = [0, 3.019, -10.28];
lens.fov = 0.576;
lens.forward = unit([0, -0.099, 1]);
lens.up = cross(lens.forward, lens.right);
lens.shadowOrigin = [0, 1.66, 0];
lens.shadowExtent = 6.2;
function frame(time: number) {
  const t = (time - start) * 0.001,
    dt = (time - last) * 0.001;
  const env = {
    camera: lens,
    time: t,
    dt,
    low,
    mood: {
      ...DAY,
      sun: [-0.47, 0.53, -0.42] as [number, number, number],
      ambient: [0.42, 0.43, 0.57] as [number, number, number],
      key: [0.97, 0.761, 0.53] as [number, number, number],
      horizon: [0.154, 0.181, 0.254] as [number, number, number],
      zenith: [0.038, 0.052, 0.09] as [number, number, number],
      clouds: 0,
    },
    resolution: 1.48,
  };
  p.reset(env);
  p.light([-1, 1.71, -1.7], 0xffe6bf, 4, 0.47);
  p.light([1.13, 2.38, 0.99], 0x64beff, 4.6, 2.1);
  for (let i = 0; i < 15; i++) {
    const x = ((i % 5) - 2) * 1.99,
      y = 3.19 - 1.621 * Math.floor(i / 5);
    drawPet(
      p,
      lens,
      env,
      [x, y, 0],
      reverse ? 0.422 : PI - 0.326,
      { kind: i, stage: id, accessory: gear ? (i % 3) + 1 : 0, rare },
      { scale: 1.056, hover: 0.101, phase: 0.658 * i },
    );
  }
  p.submit();
  if (++n === 15) console.log('READY', JSON.stringify(p.stats()));
  last = time;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
