import type { Stage } from '../core/pipeline';
import type { Geometry } from '../core/sculpt';
import { drawGround, type GroundPlan } from './ground';

export type GroundJob = { id: number; plan: GroundPlan; wanted: Set<string> };
export type GroundModels = { id: number; meshes: Map<string, Geometry> };

/** A phone can need several seconds. Past this, assume the worker is stuck. */
const patience = 8000;
export const modelName = (key: string, detail = 1) => detail + key;

/** Tessellate mission terrain away from the display loop. During a battle the
 * previous ground stays visible until its replacement is complete. Arriving
 * somewhere new has nothing to show, so the caller holds the frame instead. */
export class Groundwork {
  private worker?: Worker;
  private unavailable = false;
  private serial = 0;
  private shown?: { plan: GroundPlan; signature: string };
  private job?: { id: number; signature: string; since: number; meshes?: GroundModels['meshes'] };
  constructor(
    private readonly start = () =>
      new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module', name: 'Mission ground' }),
    private readonly clock = () => performance.now(),
  ) {}

  /** Returns false while there is no ground to draw for this map. */
  prepare(stage: Stage, plan: GroundPlan): boolean {
    const signature = [plan.run, plan.key, plan.low, plan.overhead].join('/');
    if (this.shown?.signature === signature) {
      this.job = undefined;
      return true;
    }
    const wanted = this.unavailable ? undefined : this.missing(stage, plan);
    if (wanted?.size) {
      if (this.job?.signature !== signature) this.request(signature, plan, wanted);
      if (this.job && !this.job.meshes) {
        if (this.clock() - this.job.since < patience)
          return this.shown?.plan.run === plan.run && this.shown.plan.map === plan.map;
        this.disable();
      }
    }
    this.shown = { plan, signature };
    return true;
  }

  draw(stage: Stage, plan: GroundPlan) {
    const meshes = this.job?.meshes;
    const ground = this.shown?.plan ?? plan;
    if (!meshes) return drawGround(stage, ground);
    // Consumed on this frame. The model cache owns the geometry from here on.
    this.job = undefined;
    drawGround(
      {
        light: stage.light,
        draw(...args) {
          args[1] = meshes.get(modelName(args[0], args[7])) ?? args[1];
          stage.draw(...args);
        },
      },
      ground,
    );
  }

  private missing(stage: Stage, plan: GroundPlan) {
    if (!stage.cached) return;
    const wanted = new Set<string>();
    drawGround(
      {
        light() {},
        draw(key, _model, _world, _tint, _opacity, layer = 'opaque', _joints, detail = 1) {
          if (!stage.cached!(key, layer, detail)) wanted.add(modelName(key, detail));
        },
      },
      plan,
    );
    return wanted;
  }

  private request(signature: string, plan: GroundPlan, wanted: Set<string>) {
    const id = ++this.serial;
    try {
      if (!this.worker) {
        const worker = (this.worker = this.start());
        worker.onmessage = ({ data }: MessageEvent<GroundModels>) => {
          if (this.job?.id === data.id) this.job.meshes = data.meshes;
        };
        worker.onerror = worker.onmessageerror = () => {
          if (this.worker === worker) this.disable();
        };
      }
      this.worker.postMessage({ id, plan, wanted } satisfies GroundJob);
      this.job = { id, signature, since: this.clock() };
    } catch {
      this.disable();
    }
  }

  /** Fall back to building in the frame, as on hosts without workers. */
  private disable() {
    this.unavailable = true;
    this.dispose();
  }
  dispose() {
    this.worker?.terminate();
    this.worker = undefined;
    this.job = undefined;
    this.shown = undefined;
  }
}
