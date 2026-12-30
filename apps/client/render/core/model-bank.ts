import {
  disposeMeshGpu,
  getContainerMeshes,
  getMeshGeometry,
  goToFrame,
  loadGltf,
  setMeshoptBaseUrl,
  type EngineContext,
  type Mesh,
  type SceneNode,
} from '@babylonjs/lite';
import { read, KHR_SUPERCOMPRESSION_ZLIB, VK_FORMAT_R8G8B8A8_UNORM } from 'ktx-parse';
import { brushPixels, TILE_SIZE } from './texture';
import { relicDuration, relicParts, type FileRecord, type ModelCatalog } from '../world/reliquary';
import type { Geometry, M } from './sculpt';

const directory = '/models/';
const signal = () => AbortSignal.timeout(6000);

export async function readCatalog(): Promise<ModelCatalog> {
  const response = await fetch(directory + 'catalog.json', { signal: signal(), cache: 'no-cache' });
  if (!response.ok) throw new Error('Missing art catalog');
  const c: ModelCatalog = await response.json();
  if (
    c.version !== 1 ||
    c.tiles !== TILE_SIZE ||
    c.swatches !== 32 ||
    c.geometry.parts !== relicParts.length ||
    c.clip.duration !== relicDuration
  )
    throw new Error('Incompatible art catalog');
  return c;
}
export async function checkedFile(r: FileRecord) {
  if (
    !/^[a-z]+\.[a-f\d]{20}\.(glb|ktx2)$/.test(r.file) ||
    !r.file.includes(r.sha256.slice(0, 20)) ||
    r.bytes < 1 ||
    r.bytes > 4 * 1024 * 1024
  )
    throw new Error('Invalid model record');
  const response = await fetch(directory + r.file, { signal: signal(), cache: 'force-cache' });
  if (!response.ok) throw new Error('Missing asset ' + r.file);
  const data = await response.arrayBuffer();
  if (data.byteLength !== r.bytes) throw new Error('Unexpected size for ' + r.file);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const digest = Array.from(hash, (x) => x.toString(16).padStart(2, '0')).join('');
  if (digest !== r.sha256) throw new Error('Incomplete asset ' + r.file);
  return data;
}
/** The two procedural textures are linear data. A local ZLIB decoder preserves
 * every byte of the material IDs and needs no external Basis transpiler. */
export async function decodeTexture(data: ArrayBuffer, size: number) {
  const k = read(new Uint8Array(data));
  if (
    k.vkFormat !== VK_FORMAT_R8G8B8A8_UNORM ||
    k.pixelHeight !== size ||
    k.pixelWidth !== size ||
    k.levels.length !== 1 ||
    k.levels[0].uncompressedByteLength !== size * size * 4 ||
    k.supercompressionScheme !== KHR_SUPERCOMPRESSION_ZLIB
  )
    throw new Error('Unexpected texture layout');
  const stream = new Blob([k.levels[0].levelData]).stream().pipeThrough(new DecompressionStream('deflate'));
  const pixels = new Uint8Array(await new Response(stream).arrayBuffer());
  if (pixels.byteLength !== size * size * 4) throw new Error('Incomplete texture');
  return pixels;
}
let early: ReturnType<typeof loadSurfaces> | undefined;
export function prefetchSurfaces() {
  early ??= loadSurfaces();
}
/** Hand over a prefetched result once, so its pixels are not kept in memory
 * and a restored device fetches current files. */
export function surfaces() {
  const maps = early ?? loadSurfaces();
  early = undefined;
  return maps;
}
async function loadSurfaces() {
  let catalog: ModelCatalog | undefined;
  try {
    catalog = await readCatalog();
    const pixels = await decodeTexture(await checkedFile(catalog.surface), catalog.tiles);
    return { catalog, pixels, source: 'ktx2' };
  } catch (err) {
    console.warn('Using generated surface textures.', err);
    return { catalog, pixels: brushPixels(), source: 'generated' };
  }
}
export interface AnimatedStone {
  parts: Geometry[];
  sample(seconds: number): M[];
}
function convert(mesh: Mesh, pigments: Uint8Array, size: number): Geometry {
  const source = getMeshGeometry(mesh);
  if (!source?.uvs || source.normals.length !== source.positions.length)
    throw new Error('Missing geometry for ' + mesh.name);
  const { positions, normals, uvs, indices } = source;
  const vertices = new Float32Array((positions.length / 3) * 8);
  const paint = new Uint32Array(vertices.buffer);
  const colors = new Uint32Array(pigments.buffer, pigments.byteOffset, pigments.byteLength / 4);
  for (let i = 0; i < positions.length / 3; i++) {
    const j = i * 8,
      k = i * 3;
    vertices[j] = positions[k];
    vertices[j + 1] = positions[k + 1];
    vertices[j + 2] = positions[k + 2];
    vertices[j + 3] = normals[k];
    vertices[j + 4] = normals[k + 1];
    vertices[j + 5] = normals[k + 2];
    const texel = Math.floor(uvs[i * 2] * size) + size * Math.floor(uvs[i * 2 + 1] * size);
    if (!colors[texel] || !Number.isFinite(positions[k] + positions[k + 1] + positions[k + 2]))
      throw new Error('Bad texel in ' + mesh.name);
    paint[j + 6] = colors[texel];
  }
  return { vertices, indices, joints: 1 };
}
function trs(node: SceneNode): M {
  const { position: p, rotationQuaternion: q, scaling: s } = node;
  const { x, y, z, w } = q;
  return [
    (1 - 2 * (y * y + z * z)) * s.x,
    2 * (x * y - z * w) * s.y,
    2 * (x * z + y * w) * s.z,
    p.x,
    2 * (x * y + z * w) * s.x,
    (1 - 2 * (x * x + z * z)) * s.y,
    2 * (y * z - x * w) * s.z,
    p.y,
    2 * (x * z - y * w) * s.x,
    2 * (y * z + x * w) * s.y,
    (1 - 2 * (x * x + y * y)) * s.z,
    p.z,
  ];
}

/** Let Lite parse, decode and evaluate the authored glTF clip. The custom
 * render task shares one mesh stream and one clock for every objective. */
export async function animatedStone(
  engine: EngineContext,
  c: ModelCatalog,
  data: ArrayBuffer,
  pigments: Uint8Array,
): Promise<AnimatedStone> {
  const { MeshoptDecoder } = await import('meshoptimizer/decoder');
  await MeshoptDecoder.ready;
  // Lite checks the existing module first. Keep its dynamic lookup local too.
  setMeshoptBaseUrl(directory);
  const shared = globalThis as typeof globalThis & { MeshoptDecoder?: typeof MeshoptDecoder };
  shared.MeshoptDecoder ??= MeshoptDecoder;
  const asset = await loadGltf(engine, data);
  const meshes = getContainerMeshes(asset);
  try {
    const drivers = new Map<string, SceneNode>();
    function visit(n: SceneNode) {
      drivers.set(n.name, n);
      n.children.forEach(visit);
    }
    for (const x of asset.entities) if ('children' in x) visit(x);
    const clip = asset.animationGroups?.find((g) => g.name === c.clip.name);
    if (!clip || clip.duration !== c.clip.duration) throw new Error('Unexpected Heartstone clip');
    const nodes: SceneNode[] = [],
      parts: Geometry[] = [];
    for (const source of relicParts) {
      const mesh = meshes.find((m) => m.name === source.name);
      const node = drivers.get('Driver ' + source.name);
      if (!mesh || !node) throw new Error('Missing Heartstone ' + source.name);
      nodes.push(node);
      parts.push(convert(mesh, pigments, c.swatches));
    }
    if (parts.reduce((n, p) => n + p.indices.length, 0) !== c.geometry.triangles * 3)
      throw new Error('Incomplete Heartstone');
    let sampleTime = -1;
    let transforms: M[] = [];
    function sample(seconds: number) {
      if (seconds !== sampleTime) {
        goToFrame(clip!, (seconds % relicDuration) * (clip!.frameRate ?? 60), engine);
        transforms = nodes.map(trs);
        sampleTime = seconds;
      }
      return transforms;
    }
    const a = sample(0)[0],
      b = sample(1)[0];
    if (Math.abs(a[0] - b[0]) < 0.02) throw new Error('Heartstone animation unavailable');
    return { parts, sample };
  } finally {
    // CPU data now belongs to the instancing renderer. The original PBR buffers
    // would otherwise retain an unnecessary second copy until scene disposal.
    for (const mesh of meshes) disposeMeshGpu(mesh);
  }
}
export async function fetchStone(engine: EngineContext, c: ModelCatalog) {
  const [model, colors] = await Promise.all([checkedFile(c.heartstone), checkedFile(c.colors)]);
  return animatedStone(engine, c, model, await decodeTexture(colors, c.swatches));
}
