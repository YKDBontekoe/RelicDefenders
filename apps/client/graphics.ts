import { telemetry } from './telemetry';
import { canvas, gpu, gpuMessage, graphics, status, toast } from './store';
import { adjust, settings } from './settings';
let restoring = false;
const renderer = () => import('./render/core/index');
/** Fetch the renderer and its first textures before the device is ready.
 * A failure is reported by surface(), which asks for the same files again. */
export function preload() {
  void renderer().then(
    ({ prefetch }) => prefetch(),
    () => {},
  );
}
export async function surface() {
  const { createRenderer } = await renderer();
  const useMsaa = settings.peek().multisample;
  const lost = (reason: string) => void restore(reason);
  try {
    graphics.value = await createRenderer(canvas, lost, useMsaa);
  } catch (error) {
    telemetry.error('gpu', error);
    if (!useMsaa) throw error;
    // Keep the game playable on WebGPU adapters with a small memory budget.
    graphics.value = await createRenderer(canvas, lost, false);
    adjust({ multisample: false });
    toast('4× anti-aliasing unavailable on this device');
  }
}
export async function restore(reason: string, changingSamples = false) {
  if (restoring) return;
  if (!changingSamples) telemetry.error('gpu', undefined);
  restoring = true;
  document.exitPointerLock?.();
  status.value = changingSamples ? 'Applying anti-aliasing…' : 'Restoring WebGPU…';
  try {
    const prior = graphics.peek();
    graphics.value = undefined;
    prior?.dispose();
    await surface();
    if (!changingSamples) toast('Graphics restored');
  } catch (e) {
    console.error(reason, e);
    gpuMessage.value =
      'Your graphics device stopped responding. Reload the game to restore the connection and return to your party.';
    gpu.value = 'lost';
  } finally {
    status.value = '';
    restoring = false;
  }
}
