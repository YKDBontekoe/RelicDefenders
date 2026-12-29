import type { Renderer, View } from './api';
import { Director } from './camera';
import { makePipeline, DAY, type Environment } from './pipeline';
import { CAMP, NIGHT, indoorStyles, regionStyle } from '../world/regions';
import { showCamp, showWorld, showHero, showTitle } from './menus';
import { MissionScene } from './mission';
import { clamp } from './sculpt';
import { surfaceScale } from './resolution';
import { scoutMap } from '../world/scout';
import { pavingFor } from './terrain-shader';
export type * from './api';

/** One WebGPU surface shared by the lobby, inspection turntable and live arena. */
export async function createRenderer(
  canvas: HTMLCanvasElement,
  onLost?: (reason: string) => void,
  multisample = true,
): Promise<Renderer> {
  const stage = await makePipeline(canvas, onLost, multisample);
  const touch = matchMedia('(any-pointer: coarse)');
  const camera = new Director();
  const game = new MissionScene();
  let last = performance.now(),
    time = 0,
    dead = false;
  const frame = (view: View) => {
    if (dead) return false;
    const now = performance.now(),
      dt = clamp((now - last) * 0.001, 0.0001, 0.075);
    last = now;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return false;
    if (!view.reducedMotion) time += dt;
    camera.update(view, w, h, dt);
    if (stage.pending) return false;
    const low = !!view.lowEffects;
    const menu = view.mode !== 'mission';
    const portrait = menu || camera.dialogueBlend > 0.019;
    const res = surfaceScale(
      w,
      h,
      view.scale ?? 1,
      devicePixelRatio,
      touch.matches,
      portrait,
      low,
      multisample,
    );
    const style =
      view.mode === 'mission'
        ? camera.layout.indoor
          ? indoorStyles[view.snapshot.map]
          : regionStyle(view.snapshot.map, view.home)
        : undefined;
    const mood =
      (view.mode === 'mission' && view.overhead) || (view.mode === 'world' && view.scout !== undefined)
        ? {
            ...DAY,
            density: 0,
            horizon: [0.018, 0.027, 0.059] as [number, number, number],
            zenith: [0.018, 0.027, 0.059] as [number, number, number],
            clouds: 0,
            stars: 0,
          }
        : (style?.mood ??
          (view.mode === 'camp' || view.mode === 'title'
            ? CAMP
            : view.mode === 'world'
              ? { ...DAY, density: 0 }
              : NIGHT));
    const focus =
      menu && view.mode !== 'world'
        ? Math.hypot(camera.eye[0], camera.eye[2])
        : (camera.entrance?.distance ?? camera.dialogueDepth);
    const env: Environment = {
      camera,
      time,
      dt,
      low,
      mood,
      paving: pavingFor(view),
      resolution: res,
      focus,
      dialogue: camera.dialogueBlend,
      still: view.reducedMotion,
    };
    stage.reset(env);
    if (view.mode === 'mission') game.draw(stage, view, env, camera, style!);
    else if (view.mode === 'title') showTitle(stage, env, camera);
    else if (view.mode === 'camp') showCamp(stage, view, env, camera);
    else if (view.mode === 'world' && view.scout !== undefined)
      scoutMap(stage, camera, env, view.selected, view.scout);
    else if (view.mode === 'world') showWorld(stage, view, env, camera);
    else showHero(stage, view, env, camera);
    stage.submit();
    return true;
  };
  return {
    multisample,
    frame,
    project: (x, y, z) => camera.project(x, y, z),
    worldPins: () => camera.worldPins(),
    campPins: () => camera.campSlots.map(([x, y, z]) => camera.project(x, y + 2.19, z)),
    ray: (x, y) => camera.ray(x, y),
    aim: (x, y) => camera.aim(x, y),
    lineOfSight: (from, to) => camera.lineOfSight(from, to),
    fireAim: () => camera.fireAim(),
    stats: stage.stats,
    dispose() {
      if (dead) return;
      dead = true;
      stage.dispose();
    },
  };
}
