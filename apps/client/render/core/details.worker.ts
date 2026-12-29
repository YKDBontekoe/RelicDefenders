import { build } from './sculpt';
import { staff } from '../actors/portraits';
import { staffModel } from '../actors/uniforms';
import { visitorModel } from '../world/trades';
import { heroModel } from '../actors/costumes';
import type { DetailJob, DetailResult } from './details';

// Only the mesh crosses the thread boundary. Skinning, poses, visibility,
// transforms and GPU buffers remain under the live renderer's control.
const port = globalThis as unknown as MessagePort;
port.onmessage = ({ data: { key, recipe } }: MessageEvent<DetailJob>) => {
  const mesh = build((s) => {
    switch (recipe.kind) {
      case 'visitor':
        return visitorModel(s, recipe.id);
      case 'steward':
        return staffModel(s, staff[recipe.id]);
      case 'hero':
        return heroModel(s, recipe.appearance, recipe.id, recipe.hand);
    }
  });
  port.postMessage({ key, mesh } satisfies DetailResult, [mesh.vertices.buffer, mesh.indices.buffer]);
};
