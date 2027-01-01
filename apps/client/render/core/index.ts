import { frontierStyle, siegeNear } from '../world/siegeWeather';
import { BattleSky } from '../world/battleSky';
import { flashLight, StormFront, type Weather } from '../world/stormScene';
import type { AssaultView } from '../../../../packages/sim/types';
import type { Renderer, View } from './api';
import type { RealmTarget } from './realms';
import { Director } from './camera';
import { makePipeline, DAY, type Environment, type Mood } from './pipeline';
import { prefetchSurfaces } from './model-bank';
import { CAMP, NIGHT, indoorStyles, regionStyle, type Region } from '../world/regions';
import { showCamp, showWorld, showHero, showTitle } from './menus';
import { MissionScene } from './mission';
import { clamp } from './sculpt';
import { surfaceScale } from './resolution';
import { scoutMap } from '../world/scout';
import { pavingFor } from './terrain-shader';
export type * from './api';

const reportSky: Environment['mood']['horizon'] = [0.008, 0.0145, 0.0195];
const scoutSky: Environment['mood']['horizon'] = [0.018, 0.027, 0.059];
function initialMood(view: View, location?: Environment['mood']): Environment['mood'] {
  const sky = view.mode === 'world' && view.scout?.report ? reportSky : scoutSky;
  return (view.mode === 'mission' && view.overhead) || (view.mode === 'world' && view.scout !== undefined)
    ? {
        ...DAY,
        density: 0,
        horizon: sky,
        zenith: sky,
        clouds: 0,
        stars: 0,
      }
    : (location ??
        (view.mode === 'camp' || view.mode === 'title'
          ? CAMP
          : view.mode === 'world'
            ? { ...DAY, density: 0 }
            : NIGHT));
}

const landscapes = () => import('../world/realms/scenery');
/** Start the downloads that createRenderer needs, without touching WebGPU. */
export function prefetch() {
  prefetchSurfaces();
  void landscapes().catch(() => {});
}

type Mission = Extract<View, { mode: 'mission' }>;
/** Menus have no region, siege or weather of their own. */
const nowhere: { style?: Region; siege?: AssaultView; mood?: Mood; weather?: Weather } = {};
function place(view: Mission, camera: Director): { style: Region; siege?: AssaultView } {
  const { map, frontier } = view.snapshot;
  if (camera.layout.indoor) return { style: indoorStyles[map] };
  if (!frontier) return { style: regionStyle(map, view.home) };
  const siege = siegeNear(frontier, view.me, camera.eye);
  return { style: frontierStyle(frontier, camera.eye, siege), siege };
}
/** The sky and the weather of the current mission, with their transitions. */
class Air {
  private readonly sky = new BattleSky();
  private readonly front = new StormFront();
  update(view: Mission, base: Mood, dt: number, flash: number, siege?: AssaultView) {
    const mood = this.sky.update(base, view.snapshot, dt, siege);
    if (view.overhead) return { mood };
    const weather = this.front.update(view.snapshot, dt, siege);
    return { mood: flashLight(mood, weather, flash), weather };
  }
}

/** One WebGPU surface shared by the lobby, inspection turntable and live arena. */
export async function createRenderer(
  canvas: HTMLCanvasElement,
  onLost?: (reason: string) => void,
  multisample = true,
): Promise<Renderer> {
  // Fetch the scenery module alongside the WebGPU setup. Only visible
  // scenery uploads geometry to the renderer's bounded model cache.
  const [stage, { Scenery }] = await Promise.all([makePipeline(canvas, onLost, multisample), landscapes()]);
  return bindRenderer(canvas, stage, multisample, new Scenery());
}

/** Draw a scene outside a mission and report the camp places a player can choose. */
function drawMenu(
  stage: Awaited<ReturnType<typeof makePipeline>>,
  view: Exclude<View, { mode: 'mission' }>,
  env: Environment,
  camera: Director,
  scenery: import('../world/realms/scenery').Scenery,
): RealmTarget[] {
  if (view.mode === 'title' || view.mode === 'camp') {
    if (view.mode === 'title') showTitle(stage, env, camera);
    else showCamp(stage, view, env, camera);
    return scenery.draw(stage, view, env, camera);
  }
  if (view.mode === 'world' && view.scout !== undefined)
    scoutMap(stage, camera, env, view.selected, view.scout);
  else if (view.mode === 'world') showWorld(stage, view, env, camera);
  else showHero(stage, view, env, camera);
  return [];
}

/** Share the display driver with fixed-step WebGPU captures. */
export function bindRenderer(
  canvas: HTMLCanvasElement,
  stage: Awaited<ReturnType<typeof makePipeline>>,
  multisample: boolean,
  scenery: import('../world/realms/scenery').Scenery,
  clock = performance.now.bind(performance),
  game = new MissionScene(),
): Renderer {
  let targets: RealmTarget[] = [];
  const touch = matchMedia('(any-pointer: coarse)');
  const camera = new Director();
  const air = new Air();
  let inMission = false,
    loading = false;
  let last = clock(),
    time = 0,
    dead = false;
  const frame = (view: View) => {
    if (dead) return false;
    const now = clock(),
      dt = clamp((now - last) * 0.001, 0.0001, 0.075);
    last = now;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (view.mode !== 'title' && view.mode !== 'camp') scenery.dispose();
    if (view.mode !== 'mission') game.suspend();
    loading = false;
    if (!w || !h) return false;
    if (!view.reducedMotion) time += dt;
    camera.update(view, w, h, dt);
    if (stage.pending) return false;
    const low = !!view.lowEffects;
    const menu = view.mode !== 'mission';
    inMission = !menu;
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
    const { style, siege } = view.mode === 'mission' ? place(view, camera) : nowhere;
    if (view.mode === 'mission' && !game.prepare(stage, view, camera, style!, low)) {
      loading = true;
      return false;
    }
    const flash = view.reducedMotion ? 0 : clamp(view.screenFlash ?? 1);
    const { mood, weather } =
      view.mode === 'mission' ? air.update(view, style!.mood, dt, flash, siege) : nowhere;
    const focus =
      menu && view.mode !== 'world'
        ? Math.hypot(camera.eye[0], camera.eye[2])
        : (camera.entrance?.distance ?? camera.dialogueDepth);
    const env: Environment = {
      camera,
      time,
      dt,
      low,
      mood: initialMood(view, mood),
      paving: pavingFor(view),
      resolution: res,
      focus,
      dialogue: camera.dialogueBlend,
      still: view.reducedMotion,
      flash,
      weather,
      bloom: clamp(view.bloom ?? 1),
      gpuFrameMs: stage.engine.gpuFrameTimeMs,
      touch: touch.matches,
    };
    stage.reset(env);
    targets = [];
    if (view.mode === 'mission') game.draw(stage, view, env, camera, style!);
    else targets = drawMenu(stage, view, env, camera, scenery);
    stage.submit();
    return true;
  };
  return {
    multisample,
    get loading() {
      return loading;
    },
    frame,
    project: (x, y, z) => camera.project(x, y, z),
    worldPins: () => camera.worldPins(),
    reportSpot: (target) => camera.reportSpot(target),
    campPins: () => camera.campSlots.map(([x, y, z]) => camera.project(x, y + 2.19, z)),
    realmTargets: () => targets,
    ray: (x, y) => camera.ray(x, y),
    aim: (x, y) => camera.aim(x, y),
    lineOfSight: (from, to) => camera.lineOfSight(from, to),
    flushed: () => game.flushed(),
    fireAim: () => camera.fireAim(),
    stats: () => ({ ...stage.stats(), combat: inMission ? { ...game.combat.stats } : undefined }),
    dispose() {
      if (dead) return;
      dead = true;
      scenery.dispose();
      game.suspend();
      stage.dispose();
    },
  };
}
