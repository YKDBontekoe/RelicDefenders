import { build, type Geometry } from '../core/sculpt';
import { drawGround } from './ground';
import { modelName, type GroundJob, type GroundModels } from './groundwork';

const port = globalThis as unknown as MessagePort;
port.onmessage = ({ data: { id, plan, wanted } }: MessageEvent<GroundJob>) => {
  const meshes = new Map<string, Geometry>();
  drawGround(
    {
      light() {},
      draw(key, model, _world, _tint, _opacity, _layer, _joints, detail = 1) {
        const name = modelName(key, detail);
        if (wanted.has(name) && !meshes.has(name) && typeof model === 'function')
          meshes.set(name, build(model, detail));
      },
    },
    plan,
  );
  const buffers = [...meshes.values()].flatMap((mesh) => [mesh.vertices.buffer, mesh.indices.buffer]);
  port.postMessage({ id, meshes } satisfies GroundModels, buffers);
};
