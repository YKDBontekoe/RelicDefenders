import type { Appearance } from '../../../../packages/progression/types';
import type { HandPose } from '../actors/costumes';
import type { Geometry } from './sculpt';

export type DetailRecipe =
  | { kind: 'visitor'; id: number }
  | { kind: 'steward'; id: number }
  | { kind: 'hero'; id: number; hand: HandPose; appearance: Appearance };
export type DetailJob = { key: string; recipe: DetailRecipe };
export type DetailResult = { key: string; mesh: Geometry };

/** A full costume can cost most of a frame to tessellate. Build close-range
 * town meshes on demand, retaining the distant rig at identical joint poses
 * until its replacement arrives. No worker is started for menus or combat. */
export class DetailQueue {
  private worker?: Worker;
  private unavailable = false;
  private pending = new Set<string>();
  private ready = new Map<string, Geometry>();
  constructor(
    private start = () =>
      new Worker(new URL('./details.worker.ts', import.meta.url), { type: 'module', name: 'Town models' }),
  ) {}

  /** null means keep drawing the current distant mesh. Undefined selects the
   * original synchronous recipe on hosts where the worker is unavailable. */
  request(key: string, recipe: DetailRecipe): Geometry | null | undefined {
    if (this.unavailable) return;
    const mesh = this.ready.get(key);
    if (mesh) {
      this.ready.delete(key);
      return mesh;
    }
    if (this.pending.has(key) || this.pending.size >= 16) return null;
    try {
      if (!this.worker) {
        this.worker = this.start();
        this.worker.onmessage = ({ data: { key, mesh } }: MessageEvent<DetailResult>) => {
          if (!this.pending.delete(key)) return;
          // The camera may have moved on during tessellation. Keep only a
          // small number of unclaimed transfers for the next turn around.
          if (this.ready.size >= 6) this.ready.delete(this.ready.keys().next().value!);
          this.ready.set(key, mesh);
        };
        this.worker.onerror = this.worker.onmessageerror = () => this.dispose();
      }
      this.pending.add(key);
      this.worker.postMessage({ key, recipe } satisfies DetailJob);
      return null;
    } catch {
      this.dispose();
      return;
    }
  }
  dispose() {
    this.unavailable = true;
    this.worker?.terminate();
    this.worker = undefined;
    this.ready.clear();
    this.pending.clear();
  }
}

/** Cache recent camera turns. Evict old scenes first, in short batches,
 * before evicting geometry that just went out of view. A large active town
 * can exceed the normal target on its own. Never recycle active pages. */
export function trimModels<T extends { lastFrame: number; bytes: number }>(
  cache: Map<string, T>,
  clock: number,
  bytes: number,
  low: boolean,
  free: (key: string, batch: T) => void,
) {
  const budget = low ? 64_000_000 : 104_000_000;
  const pressure = bytes > budget;
  if (!pressure && clock % 30 !== 0) return;
  const urgent = bytes > budget * 1.25;
  const age = urgent ? 3 : pressure ? 90 : 600;
  const cold: Array<[string, T]> = [];
  for (const entry of cache) if (clock - entry[1].lastFrame > age) cold.push(entry);
  cold.sort((a, b) => a[1].lastFrame - b[1].lastFrame || b[1].bytes - a[1].bytes);
  let count = 0;
  for (const [key, batch] of cold) {
    if (bytes <= budget * 0.92 && clock - batch.lastFrame <= 600) break;
    bytes -= batch.bytes;
    free(key, batch);
    if (++count >= (urgent ? 18 : 8)) break;
  }
}
