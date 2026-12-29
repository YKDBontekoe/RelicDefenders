import type { Director } from '../../core/camera';
import type { Environment, Stage } from '../../core/pipeline';
import { neighbor } from '../../core/realms';
import type { Models, Request } from './bake';
import { activeHero, backgrounds, type Menu } from './index';

type Pending = { id: number; meshes?: Models['meshes'] };

/** Keep at most the two neighbouring sets in CPU memory. A first visit
 * consumes the whole transfer, including any meshes we already cached.
 * The ordinary renderer still owns GPU eviction. */
export class Scenery {
  private readonly pending = new Map<number, Pending>();
  private worker?: Worker;
  private serial = 0;
  private current = -1;
  private unavailable = false;
  constructor(
    private readonly start = () =>
      new Worker(new URL('./scenery.worker.ts', import.meta.url), {
        type: 'module',
        name: 'Menu landscapes',
      }),
  ) {}

  private request(job: Request) {
    try {
      if (!this.worker) {
        const worker = (this.worker = this.start());
        worker.onmessage = ({ data }: MessageEvent<Models>) => {
          const entry = this.pending.get(data.index);
          if (entry?.id === data.id) entry.meshes = data.meshes;
          if ([...this.pending.values()].every((slot) => slot.meshes)) {
            worker.terminate();
            if (this.worker === worker) this.worker = undefined;
          }
        };
        worker.onerror = worker.onmessageerror = () => {
          if (this.worker === worker) this.disable();
        };
      }
      this.pending.set(job.index, { id: job.id });
      this.worker.postMessage(job);
    } catch {
      this.disable();
    }
  }

  private anticipate(index: number, stage: Stage, view: Menu, low: boolean) {
    if (index === this.current || this.unavailable) return;
    this.current = index;
    const adjacent = [neighbor(index, 1), neighbor(index, -1)];
    for (const key of this.pending.keys()) if (!adjacent.includes(key)) this.pending.delete(key);
    for (const next of adjacent) {
      if (this.unavailable || this.pending.has(next) || stage.cached?.('realm/frame/' + next, 'backdrop', 0))
        continue;
      this.request({ id: ++this.serial, index: next, low, hero: activeHero(view) });
    }
  }

  private take(index: number, stage: Stage): Stage {
    const entry = this.pending.get(index);
    if (!entry) return stage;
    this.pending.delete(index);
    const meshes = entry.meshes;
    if (!meshes) return stage;
    return {
      light: stage.light,
      draw(...args) {
        const mesh = meshes.get((args[7] ?? 1) + args[0]);
        if (mesh) args[1] = mesh;
        stage.draw(...args);
      },
    };
  }

  draw(stage: Stage, view: Menu, env: Environment, lens: Director) {
    const realm = view.realm;
    if (!realm) return backgrounds(stage, view, env, lens);
    const incoming = neighbor(realm.index, realm.slide);
    const targets = backgrounds(this.take(incoming, stage), view, env, lens);
    if (!realm.slide) this.anticipate(realm.index, stage, view, env.low);
    return targets;
  }

  private disable() {
    this.unavailable = true;
    this.dispose();
  }
  dispose() {
    if (this.current === -1) return;
    this.current = -1;
    this.worker?.terminate();
    this.worker = undefined;
    this.pending.clear();
  }
}
