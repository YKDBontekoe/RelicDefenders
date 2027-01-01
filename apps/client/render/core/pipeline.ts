import { forms, reservedInstances } from './combat-shapes';
import {
  addRenderDraw,
  addTask,
  addToScene,
  computeSamplerBinding,
  computeStorageBufferBinding,
  computeTextureBinding,
  computeUniformBufferBinding,
  createComputeSampler,
  createComputeTextureResource,
  createCopyToTextureTask,
  createEngine,
  createBankedFreeCamera,
  createRenderBindingSet,
  createRenderDraw,
  createRenderDrawTask,
  createRenderShader,
  createRenderTargetTexture,
  createSceneContext,
  createStorageBuffer,
  createSurfaceRenderTargetTexture,
  createTexture2DFromExternalImage,
  createUniformBuffer,
  disposeEngine,
  disposeRenderBindingSet,
  disposeRenderShader,
  disposeRenderTargetTexture,
  disposeScene,
  disposeStorageBuffer,
  getEngineAdapterInfo,
  getTextureMetadata,
  getViewProjectionMatrix,
  invalidateComputeTextureResource,
  isGpuTimingSupported,
  onEngineDeviceLost,
  onEngineGpuError,
  onRenderTargetTextureResize,
  prepareRenderShader,
  registerScene,
  removeRenderDraw,
  renderFrame,
  setEngineSize,
  setGpuTimingEnabled,
  setRenderDrawCount,
  unregisterScene,
  updateStorageBuffer,
  updateUniformBuffer,
  waitForGpuIdle,
  withSampledDepthTexture,
  type ComputeBindingDecl,
  type ComputeBindingResources,
  type EngineContext,
  type RenderDraw,
  type RenderDrawTask,
  type RenderShaderOptions,
  type StorageBuffer,
} from '@babylonjs/lite';
import {
  build,
  clamp,
  cross,
  dot,
  ID,
  max,
  rgb,
  scale,
  sum,
  unit,
  UP,
  type Geometry,
  type M,
  type Recipe,
  type V,
} from './sculpt';
import { bloomSource, postSource, sceneSource, shadowSource, skySource } from './shaders';
import { TILE_SIZE } from './texture';
import type { Weather } from '../world/stormScene';
import type { Paving } from './terrain-shader';
import { surfaces, fetchStone, type AnimatedStone } from './model-bank';
import { DetailQueue, trimModels, type DetailRecipe } from './details';

const MAX_JOINTS = 32768,
  MAX_BATCHES = 640,
  MAX_FIELDS = 16;
const vertices: GPUVertexBufferLayout[] = [
  {
    arrayStride: 32,
    attributes: [
      { shaderLocation: 0, offset: 0, format: 'float32x3' },
      { shaderLocation: 1, offset: 12, format: 'float32x3' },
      { shaderLocation: 2, offset: 24, format: 'unorm8x4' },
      { shaderLocation: 3, offset: 28, format: 'float32' },
    ],
  },
];
export type Layer = 'opaque' | 'backdrop' | 'translucent' | 'add';
export interface Mood {
  /** Direction from a surface to the sun. */
  sun: V;
  strength: number;
  ambient: V;
  key: V;
  horizon: V;
  zenith: V;
  fog: V;
  exposure: number;
  near: number;
  density: number;
  stars: number;
  clouds: number;
  moon?: V;
  /** Sunlight scattered along a sightline, in linear radiance. */
  shafts?: number;
}
export const DAY: Mood = {
  sun: [-0.51, 0.8, -0.4],
  strength: 1.04,
  ambient: [0.39, 0.45, 0.57],
  key: [1.13, 0.91, 0.63],
  horizon: [0.84, 0.84, 0.83],
  zenith: [0.043, 0.31, 0.59],
  fog: [0.42, 0.58, 0.78],
  exposure: 1,
  near: 12,
  density: 0.018,
  stars: 0,
  clouds: 0.95,
};
export interface CameraFrame {
  readonly nearPlane: number;
  readonly farPlane: number;
  eye: V;
  forward: V;
  up: V;
  right: V;
  fov: number;
  width: number;
  height: number;
  shadowOrigin: V;
  shadowExtent: number;
}
export interface Environment {
  camera: CameraFrame;
  time: number;
  dt: number;
  low: boolean;
  mood: Mood;
  resolution: number;
  focus?: number;
  still?: boolean;
  gpuFrameMs?: number;
  touch?: boolean;
  sightlines?: Float32Array;
  flash?: number;
  bloom?: number;
  dialogue?: number;
  paving?: Paving;
  /** Moving weather over a mission. Its rain wets the ground and its wind bends the leaves. */
  weather?: Weather;
  /** Report only. One byte per kill-density sample, in miniature table units. */
  density?: { levels: Uint8Array; cellSize: number };
  /** Signed menu transition. Undefined keeps the game post-process unchanged. */
  slide?: number;
}
interface Batch {
  index: number;
  bytes: number;
  stream: Float32Array;
  length: number;
  joints: number;
  count: number;
  buffers: StorageBuffer[];
  layer: Layer;
  draw: RenderDraw;
  masked?: RenderDraw;
  needsMask: boolean;
  caster?: RenderDraw;
  lastFrame: number;
}
export type Model = Recipe | Geometry;
type Half = 'departing' | 'arriving';
export interface Stage {
  readonly heartstone?: AnimatedStone;
  cached?(key: string, layer: Layer, detail: number): boolean;
  /** A unique key is both geometry identity and an instancing group. */
  draw(
    key: string,
    model: Model,
    world?: M,
    tint?: number,
    opacity?: number,
    layer?: Layer,
    joints?: (M | undefined)[],
    detail?: number,
    upgrade?: DetailRecipe,
    coverage?: number,
    half?: Half,
  ): void;
  light(p: V, c: number, radius: number, brightness?: number): void;
  /** Project a sector directly onto terrain. If the pool fills up, callers
   * retain a geometric fallback so no gameplay warning can be dropped. */
  field?(
    p: V,
    radius: number,
    yaw: number,
    arc: number,
    c: number,
    strength: number,
    progress?: number,
    innerRadius?: number,
  ): boolean;
}

const blend = (additive: boolean): GPUBlendState => ({
  color: { srcFactor: 'src-alpha', dstFactor: additive ? 'one' : 'one-minus-src-alpha', operation: 'add' },
  alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' },
});
const sample = (name: string, binding: number, depth = false) =>
  computeTextureBinding(name, { group: 0, binding, sampleType: depth ? 'depth' : 'float' });
const sampler = (name: string, binding: number, compare = false) =>
  computeSamplerBinding(name, { group: 0, binding, type: compare ? 'comparison' : 'filtering' });
const storage = (name: string, binding: number) =>
  computeStorageBufferBinding(name, { group: 0, binding, access: 'read' });

/**
 * One Lite scene and permanent frame graph. Every model uses the same streams,
 * including its shadow caster. firstInstance indexes a page, then the instance
 * ID selects a run of joints inside that page. Unused models expire so changing
 * armour, regions or deck slots cannot retain the whole play history on GPU.
 */
export async function makePipeline(
  canvas: HTMLCanvasElement,
  onLost?: (reason: string) => void,
  multisample = true,
) {
  // The swapchain only receives a full-screen triangle. Geometry targets
  // below own the sample count and feed a single resolved picture to it.
  const engine = await createEngine(canvas, { msaaSamples: 1, maxDevicePixelRatio: 1 });
  try {
    return await configure(engine, canvas, multisample, onLost);
  } catch (err) {
    disposeEngine(engine);
    throw err;
  }
}
async function configure(
  engine: EngineContext,
  canvas: HTMLCanvasElement,
  multisample: boolean,
  onLost?: (reason: string) => void,
) {
  let dead = false;
  onEngineDeviceLost(engine, (info) => {
    if (!dead) onLost?.(info.message || 'Graphics device lost');
  });
  onEngineGpuError(engine, (error) => console.error('Relic Defenders GPU error', error.message));
  if (isGpuTimingSupported(engine)) setGpuTimingEnabled(engine, true);
  const info = getEngineAdapterInfo(engine);
  const adapter = [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' ');
  // A fallback WebGPU adapter can still be drawing the title long after
  // a room opens. Don't fill its queue with stale frames or stall input.
  // Hardware adapters keep their normal pipelined submissions.
  let pending = false;
  const completed = () => {
    pending = false;
  };

  const resources = await allocateTargets(engine, multisample);
  const { catalog, source, texture, scene, hdr, geometry, shadow, bloom } = resources;
  let heartstone: AnimatedStone | undefined;
  let model = catalog ? 'loading' : 'generated';
  if (catalog) {
    fetchStone(engine, catalog)
      .then((stone) => {
        if (dead) return;
        heartstone = stone;
        model = 'meshopt';
      })
      .catch((err) => {
        model = 'generated';
        if (!dead) console.warn('Using generated Heartstone geometry.', err);
      });
  }

  const passes = await compilePasses(engine, multisample, resources);
  const { release } = passes;
  const batches = createBatches(engine, passes);
  const { active, cache, upgrades, free, draw, orderLayers } = batches;
  const lighting = createLighting(engine, resources);
  const { field, light, updateLighting, resetLighting } = lighting;
  let environment: Environment;
  function reset(e: Environment) {
    if (dead) return;
    environment = e;
    const lens = e.camera;
    const w = Math.min(8192, max(1, Math.round(lens.width * e.resolution)));
    const h = Math.min(8192, max(1, Math.round(lens.height * e.resolution)));
    if (canvas.width !== w || canvas.height !== h) setEngineSize(engine, w, h);

    batches.begin();
    resetLighting();
    active.length = 0;
    trimModels(cache, batches.clock, batches.bytes, e.low, free);
    for (const b of cache.values()) {
      b.draw.enabled = false;
      if (b.masked) b.masked.enabled = false;
      if (b.caster) b.caster.enabled = false;
      b.length = 0;
    }
  }
  function submit() {
    if (dead) return;

    const e = environment;
    updateLighting(e);
    uploadInstances(engine, resources, active);
    orderLayers();
    renderFrame(engine, clamp(e.dt * 1000, 0.1, 80));
    if (info.isFallbackAdapter) {
      pending = true;
      void waitForGpuIdle(engine).then(completed, completed);
    }
  }
  function stats() {
    return {
      width: canvas.width,
      height: canvas.height,
      samples: multisample ? 4 : 1,
      mipLevels: getTextureMetadata(texture)?.mipLevelCount,
      draws: engine.drawCallCount,
      lights: lighting.count,
      gpuTiming: isGpuTimingSupported(engine),
      gpuMs: engine.gpuFrameTimeMs,
      adapter,
      model,
      surface: source,
      geometryMB: Math.round(batches.bytes / 10000) * 0.01,
      batches: cache.size,
      bones: batches.rows,
    };
  }
  function dispose() {
    if (dead) return;
    dead = true;
    upgrades.dispose();
    unregisterScene(scene);
    for (const [key, b] of cache) free(key, b);
    disposeScene(scene);
    for (const clean of release) clean();
    if (geometry !== hdr) disposeRenderTargetTexture(geometry);
    for (const rt of [shadow, hdr, bloom]) disposeRenderTargetTexture(rt);
    disposeEngine(engine);
  }
  return {
    reset,
    cached: (key: string, layer: Layer, detail: number) => cache.has(layer + detail + key),
    draw,
    light,
    field,
    submit,
    get pending() {
      return pending;
    },
    stats,
    dispose,
    engine,
    scene,
    get heartstone() {
      return heartstone;
    },
  };
}

const sightlinesOffset = 144 + 12 * MAX_FIELDS;
const reportOffset = sightlinesOffset + 4 + 8 * 4;
async function allocateTargets(engine: EngineContext, multisample: boolean) {
  const maps = surfaces();
  const scene = createSceneContext(engine, { defaultRenderTask: false });
  const camera = createBankedFreeCamera({ x: 0, y: 2, z: -4 }, { x: 0, y: 1, z: 0 });
  addToScene(scene, camera);
  const uniforms = new Float32Array(reportOffset + 4 + 16 * 4);
  const bones = new Float32Array(16 * MAX_JOINTS),
    pages = new Uint32Array(2 * MAX_BATCHES);
  const globals = createUniformBuffer(engine, uniforms);
  const jointBuffer = createStorageBuffer(engine, bones, 'Joint transforms');
  const pageBuffer = createStorageBuffer(engine, pages, 'Model roots');
  const shadow = createRenderTargetTexture(
    engine,
    {
      lbl: 'Sun depth',
      dFormat: 'depth32float',
      samples: 1,
      size: { width: 2048, height: 2048 },
    },
    withSampledDepthTexture,
  );
  // Multisample the world, not the full-screen lighting passes. Resolve once
  // after transparent props and spell effects have used the same depth buffer.
  const hdr = createSurfaceRenderTargetTexture(engine, {
    lbl: 'Relic HDR',
    format: 'rgba16float',
    dFormat: multisample ? undefined : 'depth24plus',
    samples: 1,
    size: engine,
  });
  const geometry = multisample
    ? createSurfaceRenderTargetTexture(engine, {
        lbl: 'Relic geometry',
        format: 'rgba16float',
        dFormat: 'depth24plus',
        samples: 4,
        size: engine,
      })
    : hdr;
  const bloom = createSurfaceRenderTargetTexture(engine, {
    lbl: 'Crystal light',
    format: 'rgba16float',
    samples: 1,
    size: { surface: engine, scale: 0.2 },
  });
  const linear = createComputeSampler(engine, { magFilter: 'linear', minFilter: 'linear' });
  const wrap = createComputeSampler(engine, {
    magFilter: 'linear',
    minFilter: 'linear',
    mipmapFilter: 'linear',
    maxAnisotropy: 4,
    addressModeU: 'repeat',
    addressModeV: 'repeat',
  });
  const checker = createComputeSampler(engine, {
    compare: 'greater-equal',
    minFilter: 'linear',
    magFilter: 'linear',
  });
  const { catalog, pixels, source } = await maps;
  // Four independent linear masks. Premultiplication would darken the
  // stone, foliage and grain channels anywhere the fourth mask is faint.
  const texture = await createTexture2DFromExternalImage(
    engine,
    new ImageData(new Uint8ClampedArray(pixels), TILE_SIZE, TILE_SIZE),
    { invertY: false, srgb: false, premultiplyAlpha: false, mipMaps: true },
  );

  return {
    catalog,
    source,
    texture,
    scene,
    camera,
    uniforms,
    bones,
    pages,
    globals,
    jointBuffer,
    pageBuffer,
    shadow,
    hdr,
    geometry,
    bloom,
    linear,
    wrap,
    checker,
  };
}
type Resources = Awaited<ReturnType<typeof allocateTargets>>;
function renderTasks(engine: EngineContext, multisample: boolean, resources: Resources) {
  const { scene, shadow, geometry, hdr, bloom, globals } = resources;
  const task = (name: string, target: RenderDrawTask['target']) => {
    const t = createRenderDrawTask(engine, { name, target, clear: true });
    addTask(scene, t);
    return t;
  };
  const sun = task('Sunlight', shadow.rt),
    main = task('Arena', geometry.rt);
  if (multisample)
    addTask(
      scene,
      createCopyToTextureTask(
        { name: 'Resolve geometry', sourceTexture: geometry.rt, resolveTexture: hdr.rt },
        engine,
        scene,
      ),
    );
  const down = task('Highlights', bloom.rt),
    post = task('Tone mapping', engine.scRT);
  const release: (() => void)[] = [];
  const compiles: Promise<void>[] = [];
  function program(
    task: RenderDrawTask,
    name: string,
    src: string,
    layout: ComputeBindingDecl[],
    inputs: ComputeBindingResources,
    options: Partial<RenderShaderOptions> = {},
  ) {
    const shader = createRenderShader(engine, {
      name,
      renderSource: src,
      ...options,
      bindings: [computeUniformBufferBinding('globals', { group: 0, binding: 0 }), ...layout],
    });
    const set = createRenderBindingSet(shader, { globals, ...inputs });
    compiles.push(prepareRenderShader(shader, task.target));
    release.push(() => {
      disposeRenderBindingSet(set);
      disposeRenderShader(shader);
    });
    return { shader, set, task };
  }

  return { sun, main, down, post, program, release, compiles };
}
async function compilePasses(engine: EngineContext, multisample: boolean, resources: Resources) {
  const { scene, texture, shadow, hdr, bloom, jointBuffer, pageBuffer, linear, wrap, checker } = resources;
  const [brush, shadows, screen, glow] = await Promise.all([
    createComputeTextureResource(engine, texture),
    createComputeTextureResource(engine, shadow.texture, { sampleType: 'depth' }),
    createComputeTextureResource(engine, hdr.texture),
    createComputeTextureResource(engine, bloom.texture),
  ]);
  onRenderTargetTextureResize(hdr, () => invalidateComputeTextureResource(screen));
  onRenderTargetTextureResize(bloom, () => invalidateComputeTextureResource(glow));

  const { sun, main, down, post, program, release, compiles } = renderTasks(engine, multisample, resources);
  const bindings = [storage('bones', 1), storage('pages', 2)];
  const streams = { bones: jointBuffer, pages: pageBuffer };
  const depth = program(sun, 'Shadow casters', shadowSource, bindings, streams, {
    vertexBuffers: vertices,
    depth: { depthWriteEnabled: true },
  });
  const lit = (target: RenderDrawTask, additive?: boolean, masked = true) =>
    program(
      target,
      additive !== undefined ? 'Blended enamel' : masked ? 'Masked enamel' : 'Enamel',
      sceneSource(masked, additive !== undefined),
      [
        ...bindings,
        sample('shadows', 3, true),
        sampler('checker', 4, true),
        sample('brush', 5),
        sampler('wrap', 6),
      ],
      { ...streams, shadows, checker, brush, wrap },
      {
        vertexBuffers: vertices,
        depth: { depthWriteEnabled: additive === undefined },
        target: additive === undefined ? undefined : { blend: blend(additive) },
      },
    );
  const solid = lit(main, undefined, false),
    masked = lit(main),
    alpha = lit(main, false),
    spark = lit(main, true);
  const material = { opaque: solid, backdrop: solid, translucent: alpha, add: spark };
  function fill(
    t: RenderDrawTask,
    name: string,
    source: string,
    d: ComputeBindingDecl[],
    b: ComputeBindingResources,
  ) {
    const { shader, set } = program(t, name, source, d, b);
    const draw = createRenderDraw(shader, set, { vertexCount: 3 });
    addRenderDraw(t, draw);
    return draw;
  }
  const sky = fill(main, 'Atmosphere', skySource, [sample('brush', 1), sampler('wrap', 2)], { brush, wrap });
  fill(
    down,
    'Bright pass',
    bloomSource,
    [
      sample('screen', 1),
      sampler('filterScreen', 2),
      sample('sunDepth', 3, true),
      sampler('checker', 4, true),
    ],
    {
      screen,
      sunDepth: shadows,
      checker,
      filterScreen: linear,
    },
  );
  fill(
    post,
    'Illustration finish',
    postSource,
    [sample('screen', 1), sampler('filterScreen', 2), sample('bloom', 3)],
    { screen, filterScreen: linear, bloom: glow },
  );
  await Promise.all(compiles);
  await registerScene(scene);

  return { sun, main, sky, material, depth, solid, masked, release };
}
type Passes = Awaited<ReturnType<typeof compilePasses>>;
function createBatches(engine: EngineContext, passes: Passes) {
  const { sun, main, sky, material, depth, solid, masked } = passes;
  const frame = { clock: 0, rows: 0 };
  let bytes = 0;
  const cache = new Map<string, Batch>();
  const upgrades = new DetailQueue();
  const slots = Array.from({ length: MAX_BATCHES }, (_, i) => MAX_BATCHES - 1 - i);
  const active: Batch[] = [];
  // Keep the entire world in one render pass. Flushing a multisampled
  // color/depth pair between layers forces costly tile stores and reloads.
  // Compiled draws are appended. Restore layer order only on compilation.
  let layerOrderChanged = false;
  function orderLayers() {
    if (!layerOrderChanged) return;
    layerOrderChanged = false;
    removeRenderDraw(main, sky);
    addRenderDraw(main, sky);
    for (const layer of ['translucent', 'add']) {
      for (const batch of cache.values()) {
        if (batch.layer !== layer) continue;
        removeRenderDraw(main, batch.draw);
        addRenderDraw(main, batch.draw);
      }
    }
  }
  function free(key: string, b: Batch) {
    removeRenderDraw(material[b.layer].task, b.draw);
    if (b.masked) removeRenderDraw(main, b.masked);
    if (b.caster) removeRenderDraw(sun, b.caster);
    for (const a of b.buffers) {
      bytes -= a.byteLength;
      disposeStorageBuffer(a);
    }
    cache.delete(key);
    slots.push(b.index);
  }
  function compile(key: string, model: Model, layer: Layer, detail: number): Batch {
    if (!slots.length) for (const [k, b] of cache) if (!b.length && b.lastFrame < frame.clock) free(k, b);
    const index = slots.pop();
    if (index === undefined) throw new Error('Renderer instance page budget exceeded');
    const g = typeof model === 'function' ? build(model, detail) : model;
    if (!g.vertices.length || !g.indices.length) throw new Error('Empty model: ' + key);
    const v = createStorageBuffer(engine, g.vertices, { vertex: true, label: key });
    const i = createStorageBuffer(engine, g.indices, { index: true, label: key });
    bytes += v.byteLength + i.byteLength;
    const make = ({ task, shader, set }: typeof depth) => {
      const draw = createRenderDraw(shader, set, {
        firstInstance: index * 65536,
        vertexCount: g.indices.length,
        instanceCount: 0,
        enabled: false,
        vertexBuffers: [v],
        indexBuffer: i,
        indexFormat: 'uint32',
      });
      addRenderDraw(task, draw);
      return draw;
    };
    const b: Batch = {
      index,
      bytes: v.byteLength + i.byteLength,
      stream: new Float32Array(16 * g.joints),
      length: 0,
      joints: g.joints,
      count: g.indices.length,
      buffers: [v, i],
      layer,
      // Keep the ordinary opaque shader free of fragment discard, so hidden
      // fragments can be rejected before expensive shading. Both draw records
      // share the mesh and pose streams. Exactly one is enabled per batch.
      draw: make(material[layer]),
      masked: material[layer] === solid ? make(masked) : undefined,
      needsMask: false,
      caster: layer === 'opaque' ? make(depth) : undefined,
      lastFrame: frame.clock,
    };
    cache.set(key, b);
    layerOrderChanged = true;
    return b;
  }

  // Reserve shared silhouettes and streams during setup. These batches use the
  // same passes and GPU instance buffer as the rest of the scene.
  for (const shape of forms) {
    const b = compile(shape.layer + '1' + shape.key, shape.mesh, shape.layer, 1);
    b.lastFrame = Infinity;
    b.stream = new Float32Array(16 * reservedInstances(shape));
  }
  return {
    active,
    cache,
    upgrades,
    free,
    orderLayers,
    draw: batchWriter(cache, upgrades, compile, active, frame),
    get clock() {
      return frame.clock;
    },
    get bytes() {
      return bytes;
    },
    get rows() {
      return frame.rows;
    },
    begin() {
      frame.clock++;
      frame.rows = 0;
    },
  };
}
function batchWriter(
  cache: Map<string, Batch>,
  upgrades: DetailQueue,
  compile: (key: string, model: Model, layer: Layer, detail: number) => Batch,
  active: Batch[],
  frame: { clock: number; rows: number },
) {
  function requestBatch(uid: string, key: string, layer: Layer, model: Model, upgrade: DetailRecipe) {
    const mesh = upgrades.request(uid, upgrade);
    if (mesh === null) {
      const distant = layer + '0' + key;
      return cache.get(distant) ?? compile(distant, model, layer, 0);
    }
    if (mesh) return compile(uid, mesh, layer, 1);
  }
  function draw(
    key: string,
    model: Model,
    world = ID,
    tint = 0xffffff,
    opacity = 1,
    layer: Layer = 'opaque',
    joints?: (M | undefined)[],
    detail = 1,
    upgrade?: DetailRecipe,
    coverage = 1,
    half?: Half,
  ) {
    const uid = layer + detail + key;
    let b = cache.get(uid);
    if (!b && detail === 1 && upgrade) b = requestBatch(uid, key, layer, model, upgrade);
    b ??= compile(uid, model, layer, detail);
    if (frame.rows + b.joints > MAX_JOINTS) return;
    if (!b.length) {
      active.push(b);
      b.needsMask = false;
      if (b.lastFrame !== Infinity) b.lastFrame = frame.clock;
    }
    // One cutaway, dissolve or passing landscape opts this batch into clipping.
    b.needsMask ||= coverage < 1 || !!half || opacity < 0;
    const inc = b.joints * 16;
    if (b.length + inc > b.stream.length) {
      const next = new Float32Array(b.stream.length * 2);
      next.set(b.stream);
      b.stream = next;
    }
    // Pack the red byte and up to ten bits of mask data exactly in the
    // negative range of the tint lane. Alpha still carries hit flashes
    // and dissolution. Mesh, bone buffer and shadow pass stay shared.
    const r = (tint >>> 16) & 255;
    // Reserve values above full coverage for the two complementary halves
    // of the menu wipe. Neither requires a second camera or render target.
    const s = b.stream,
      red = half || coverage < 1 ? -(1 + r + 256 * maskBits(coverage, half)) : r / 255,
      green = ((tint >>> 8) & 255) / 255,
      blue = (tint & 255) / 255;
    for (let j = 0; j < b.joints; j++) {
      const k = b.length + j * 16;
      s.set(joints?.[j] ?? world, k);
      s[k + 12] = red;
      s[k + 13] = green;
      s[k + 14] = blue;
      s[k + 15] = opacity;
    }
    frame.rows += b.joints;
    b.length += inc;
  }

  return draw;
}
function maskBits(coverage: number, half?: Half) {
  return half === 'departing' ? 510 : half === 'arriving' ? 765 : Math.round(clamp(coverage) * 255);
}
function createLighting(engine: EngineContext, { camera, uniforms, globals }: Resources) {
  const common = uniforms.subarray(0, reportOffset + 4);
  const levels = new Uint8Array(uniforms.buffer, common.byteLength);
  let lights = 0,
    fields = 0;
  function light(p: V, c: number, radius: number, brightness = 1) {
    if (lights >= 8) return;
    const s = 68 + lights * 8;
    uniforms.set(p, s);
    uniforms[s + 3] = 1 / (radius * radius);
    const energy = rgb(c);
    uniforms.set(
      energy.map((e) => e * e * brightness),
      s + 4,
    );
    lights++;
  }
  function field(
    p: V,
    radius: number,
    yaw: number,
    arc: number,
    c: number,
    strength: number,
    progress = -1,
    innerRadius = 0,
  ) {
    if (fields >= MAX_FIELDS) return false;
    const k = 140 + 12 * fields++;
    uniforms.set(p, k);
    uniforms[k + 3] = radius;
    // W is warning progress [0,1] or -1 minus the horizontal blind radius.
    const sectorW = progress < 0 ? -1 - innerRadius : progress;
    uniforms.set([Math.sin(yaw), Math.cos(yaw), Math.cos(arc * 0.5), sectorW], k + 4);
    uniforms.set(
      rgb(c).map((x) => x * x),
      k + 8,
    );
    uniforms[k + 11] = strength;
    return true;
  }

  function updateLighting(environment: Environment) {
    const e = environment,
      lens = e.camera,
      m = e.mood;
    const sunDir = unit(m.sun),
      tangent = unit(cross(UP, sunDir)),
      binormal = unit(cross(sunDir, tangent));
    const extent = lens.shadowExtent,
      texel = extent / 1024;
    // Stabilize shadows by following the player in light-space texel increments.
    let center = lens.shadowOrigin;
    for (const axis of [tangent, binormal]) {
      const d = dot(axis, center);
      center = sum(center, scale(axis, Math.round(d / texel) * texel - d));
    }
    const aspect = lens.width / lens.height;
    const half = Math.tan(lens.fov * 0.5);
    camera.position.set(...lens.eye);
    camera.target.set(...sum(lens.eye, lens.forward));
    camera.upVector.set(...lens.up);
    camera.fov = lens.fov;
    camera.nearPlane = lens.nearPlane;
    camera.farPlane = lens.farPlane;
    uniforms.set(getViewProjectionMatrix(camera, aspect), 0);
    function put(start: number, v: V, w: number) {
      uniforms.set(v, start);
      uniforms[start + 3] = w;
    }
    put(16, lens.eye, e.time);
    put(20, lens.right, aspect * half);
    put(24, lens.up, half);
    put(28, lens.forward, lights);
    put(32, sunDir, m.strength);
    put(36, center, 1 / extent);
    put(40, tangent, 1 / (extent * 3 + 80));
    put(44, binormal, e.low ? 1 : -(e.focus ?? 0));
    put(48, m.ambient, m.exposure);
    put(52, m.key, m.near);
    put(56, m.horizon, m.density);
    put(60, m.zenith, m.stars);
    put(64, m.fog, m.clouds);
    uniforms[132] = e.dialogue ?? 0;
    uniforms.set(m.moon ?? [0, 0, 0], 133);
    uniforms[136] = fields;
    uniforms[137] = e.low ? 0 : (m.shafts ?? 0);
    uniforms[138] = m.shafts && m.strength > 1.3 ? 1 : 0;
    uniforms[139] = e.paving ?? 0;
    const slide = e.slide ?? 0;
    put(
      140 + 12 * MAX_FIELDS,
      [Math.abs(slide), Math.sign(slide), 1 / Math.max(1, Math.round(lens.width * e.resolution))],
      Number(e.slide !== undefined),
    );
    if (e.sightlines) uniforms.set(e.sightlines, sightlinesOffset);
    else uniforms[sightlinesOffset] = 0;
    uniforms[sightlinesOffset + 1] = e.bloom ?? 1;
    uniforms[sightlinesOffset + 2] = e.weather?.wet ?? 0;
    uniforms[sightlinesOffset + 3] = e.weather?.gust ?? 0;
    // The map shares the terrain pass and only uploads its grid during a report.
    const density = e.density;
    uniforms[reportOffset] = density ? 1 / density.cellSize : 0;
    if (density) levels.set(density.levels);
    updateUniformBuffer(engine, globals, density ? uniforms : common);
  }
  return {
    light,
    field,
    updateLighting,
    get count() {
      return lights;
    },
    resetLighting() {
      lights = fields = 0;
    },
  };
}
function uploadInstances(engine: EngineContext, resources: Resources, active: Batch[]) {
  const { pages, bones, pageBuffer, jointBuffer } = resources;
  let p = 0;
  for (const b of active) {
    pages[b.index * 2] = p / 16;
    pages[b.index * 2 + 1] = b.joints;
    bones.set(b.stream.subarray(0, b.length), p);
    p += b.length;
    const instances = b.length / (16 * b.joints);
    const draw = b.needsMask && b.masked ? b.masked : b.draw;
    draw.enabled = true;
    setRenderDrawCount(draw, b.count, instances);
    if (b.caster) {
      b.caster.enabled = true;
      setRenderDrawCount(b.caster, b.count, instances);
    }
  }
  updateStorageBuffer(engine, pageBuffer, pages);
  if (p) updateStorageBuffer(engine, jointBuffer, bones.subarray(0, p));
}
