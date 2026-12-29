import { makePipeline, DAY } from '../../apps/client/render/core/pipeline';
import { actor } from '../../apps/client/render/actors/actors';
import { Mat, O, cross, unit, T, PI } from '../../apps/client/render/core/sculpt';
const canvas = document.querySelector('canvas')!;
const p = await makePipeline(canvas);
const start = performance.now();
let last = start;
let n = 0;
const key = new URLSearchParams(location.search).get('scene') || 'hero2';
const id = Number(key.match(/\d+/)?.[0] ?? 2);
const row = key.startsWith('row');
const reverse = key.includes('back');
const moving = key.includes('run');
const strafe = key.includes('strafe');
const face = key.includes('side') ? Math.PI * 0.5 : reverse ? 0.228 : PI - 0.162;
const close = key.includes('close');
const fwd = unit([0, close ? -0.066 : -0.085, 1]);
function frame(time: number) {
  const t = (time - start) * 0.001,
    dt = (time - last) * 0.001;
  p.reset({
    camera: {
      eye: [0, close ? 1.569 : 1.291, row ? -5.7 : close ? -1.838 : -3.86],
      forward: fwd,
      right: [1, 0, 0],
      up: cross(fwd, [1, 0, 0]),
      fov: row ? 0.69 : 0.64,
      nearPlane: 0.045,
      farPlane: 480,
      width: innerWidth,
      height: innerHeight,
      shadowOrigin: O,
      shadowExtent: row ? 5 : 3.1,
    },
    time: t,
    dt,
    low: false,
    mood: {
      ...DAY,
      sun: [-0.47, 0.53, -0.42],
      ambient: [0.42, 0.43, 0.57],
      key: [0.97, 0.761, 0.53],
      horizon: [0.154, 0.181, 0.254],
      zenith: [0.038, 0.052, 0.09],
      clouds: 0,
    },
    resolution: 1.5,
  });
  p.light([-1, 1.71, -1.7], 0xffe6bf, 4, 0.47);
  p.light([1.13, 2.38, 0.99], 0x64beff, 4.6, 2.1);
  p.draw('field', (s) => s.cylinder([0, -0.116, 0], row ? 4.7 : 1.22, 0.22, 0x35384a, Mat.Stone, 48));
  for (let k = 0; k < (row ? 6 : 1); k++) {
    const n = row ? k : id % 6;
    actor(
      p,
      T(row ? (k - 2.5) * 1.12 : 0, 0, 0, face),
      { classId: n, appearance: key.includes('beast') ? { species: 3 } : undefined },
      {
        time: t,
        battle: reverse || moving,
        step: ((k + 0.173) / 6) * 2 * PI,
        speed: moving ? 7.2 : 0,
        sidestep: strafe ? PI * 0.49 : 0,
        detail: row ? 1 : 2,
      },
    );
  }
  p.submit();
  if (++n === 15) console.log('READY', JSON.stringify(p.stats()));
  last = time;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
