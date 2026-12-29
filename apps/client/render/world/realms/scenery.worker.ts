import { bake, type Request } from './bake';

const port = globalThis as unknown as MessagePort;
port.onmessage = ({ data }: MessageEvent<Request>) => {
  const result = bake(data);
  const buffers = [...result.meshes.values()].flatMap((mesh) => [mesh.vertices.buffer, mesh.indices.buffer]);
  port.postMessage(result, buffers);
};
