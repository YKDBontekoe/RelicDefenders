import { Scenery } from '../../apps/client/render/world/realms/scenery';
import { getRenderTaskGpuTimings, setRenderTaskGpuTimingEnabled, waitForGpuIdle } from '@babylonjs/lite';
import { Groundwork } from '../../apps/client/render/world/groundwork';
import { MissionScene } from '../../apps/client/render/core/mission';
import { bindRenderer } from '../../apps/client/render/core/index';
import { makePipeline } from '../../apps/client/render/core/pipeline';
import { initPhysics } from '../../packages/sim';
import { spellFrames, type CombatView } from './spells';

const canvas = document.querySelector('canvas')!;
const params = new URLSearchParams(location.search);
const multisample = !params.has('single');
const stage = await makePipeline(
  canvas,
  (e) => {
    throw Error('Device lost: ' + e);
  },
  multisample,
);
await initPhysics();
let frames: CombatView[] = [];
let time = 0;
let previousTick = -9;
// Captures step a virtual clock, so terrain has to be ready on the first frame.
const ground = new Groundwork(() => {
  throw Error('Build terrain in the frame');
});
const renderer = bindRenderer(
  canvas,
  stage,
  multisample,
  new Scenery(),
  () => time,
  new MissionScene(ground),
);
const profile = params.has('profile');
if (profile) await setRenderTaskGpuTimingEnabled(stage.engine, true);
// Optional production labels, using only the disposable local fixture.
// The GPU comparison and the unadorned effect clips never load this path.
const labels = params.has('labels') ? await loadLabels() : undefined;
async function loadLabels() {
  const { drawLabels } = await import('../../apps/client/play/labels');
  const { graphics, profile, page } = await import('../../apps/client/store');
  const { freshProfile } = await import('../../packages/progression');
  const { settings } = await import('../../apps/client/settings');
  graphics.value = renderer;
  page.value = 'play';
  return (view: CombatView) => {
    if (profile.peek()?.id !== view.me)
      profile.value = freshProfile(view.me, 'sample', 'Defender', 'eternal', '', 0);
    if (settings.peek().reducedMotion !== !!view.reducedMotion)
      settings.value = { ...settings.peek(), reducedMotion: !!view.reducedMotion };
    drawLabels(view.snapshot, []);
  };
}
// Drive the presentation clock at 30 Hz even during an offline capture.
async function render(tick: number, save: boolean) {
  const view = frames[tick + 8];
  const prior = profile ? getRenderTaskGpuTimings(stage.engine).frameIndex : 0;
  time += (1000 / 30) * Math.max(1, tick - previousTick);
  previousTick = tick;
  const start = performance.now();
  if (!renderer.frame(view)) throw Error('Skipped capture frame');
  const cpu = performance.now() - start;
  labels?.(view);
  if (stage.pending || (labels && save)) await waitForGpuIdle(stage.engine);
  const image = save && !labels ? canvas.toDataURL('image/png').split(',')[1] : '';
  if (!profile) return { image, cpu, ...renderer.stats() };
  await waitForGpuIdle(stage.engine);
  const elapsedMs = performance.now() - start;
  let gpu = getRenderTaskGpuTimings(stage.engine);
  for (let i = 0; gpu.supported && gpu.enabled && gpu.frameIndex <= prior && i < 100; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    gpu = getRenderTaskGpuTimings(stage.engine);
  }
  if (gpu.supported && (gpu.status !== 'available' || gpu.frameIndex <= prior))
    throw Error('Missing GPU task readback');
  return { image, cpu, elapsedMs, gpu, ...renderer.stats() };
}
declare global {
  interface Window {
    spells: { start(key: string): number; render: typeof render };
  }
}
window.spells = {
  start(key) {
    previousTick = -9;
    frames = spellFrames(key);
    return frames.length;
  },
  render,
};
