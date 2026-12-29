/**
 * Original Relic Defenders art export. Run from the workspace with npm run assets.
 * Exports are deterministic for the pinned dependencies and Node release.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { Document, NodeIO, VertexLayout } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import {
  createDefaultContainer,
  write,
  KHR_DF_CHANNEL_RGBSDA_ALPHA,
  KHR_DF_CHANNEL_RGBSDA_RED,
  KHR_DF_CHANNEL_RGBSDA_GREEN,
  KHR_DF_CHANNEL_RGBSDA_BLUE,
  KHR_DF_MODEL_RGBSDA,
  KHR_DF_TRANSFER_LINEAR,
  KHR_SUPERCOMPRESSION_ZLIB,
  VK_FORMAT_R8G8B8A8_UNORM,
} from 'ktx-parse';
import { build, type Geometry, type V, cross, dot, sub, unit } from '../apps/client/render/core/sculpt';
import {
  relicParts,
  relicDuration,
  rotation,
  lift,
  type ModelCatalog,
  type FileRecord,
} from '../apps/client/render/world/reliquary';
import { brushPixels, TILE_SIZE } from '../apps/client/render/core/texture';

const sourceDir = 'apps/client/render',
  models = 'assets/models',
  delivery = 'apps/client/public/models';
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const fps = 20,
  swatches = 32;
const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n';
await Promise.all([mkdir(models, { recursive: true }), mkdir(delivery, { recursive: true })]);
const table = new Map<number, number>();
function prepare(g: Geometry) {
  const bits = new Uint32Array(g.vertices.buffer);
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const weld = new Map<string, number>();
  const get = (k: number): V => [g.vertices[k * 8], g.vertices[k * 8 + 1], g.vertices[k * 8 + 2]];
  function vertex(k: number) {
    const offset = k * 8;
    const p = get(k);
    const n = unit([g.vertices[offset + 3], g.vertices[offset + 4], g.vertices[offset + 5]]);
    if (dot(n, n) < 0.996 || [...p, ...n].some((x) => !Number.isFinite(x)))
      throw new Error('Invalid normal or position');
    const paint = bits[offset + 6];
    const key = [...p, ...n, paint].join(',');
    const cached = weld.get(key);
    if (cached !== undefined) return cached;
    const id = positions.length / 3;
    weld.set(key, id);
    const texel = table.get(paint) ?? table.size;
    if (texel >= swatches * swatches) throw new Error('Palette overflow');
    table.set(paint, texel);
    positions.push(...p);
    normals.push(...n);
    uvs.push(((texel % swatches) + 0.5) / swatches, (Math.floor(texel / swatches) + 0.5) / swatches);
    // Standard COLOR_0 retains the appearance in general purpose glTF viewers.
    for (let i = 0; i < 3; i++) colors.push((((paint >>> (8 * i)) & 255) / 255) ** 2.2);
    colors.push(1);
    return id;
  }
  for (let i = 0; i < g.indices.length; i += 3) {
    const a = g.indices[i],
      b = g.indices[i + 1],
      c = g.indices[i + 2];
    const normal = cross(sub(get(b), get(a)), sub(get(c), get(a)));
    if (dot(normal, normal) <= 1e-18) continue;
    indices.push(vertex(a), vertex(b), vertex(c));
  }
  return { positions, normals, colors, uvs, indices };
}
function packTexture(pixels: Uint8Array, size: number) {
  const k = createDefaultContainer();
  k.vkFormat = VK_FORMAT_R8G8B8A8_UNORM;
  k.pixelWidth = size;
  k.pixelHeight = size;
  k.levelCount = 1;
  k.supercompressionScheme = KHR_SUPERCOMPRESSION_ZLIB;
  k.levels = [
    {
      levelData: new Uint8Array(deflateSync(pixels, { level: 9 })),
      uncompressedByteLength: pixels.byteLength,
    },
  ];
  k.keyValue = { KTXorientation: 'rd' };
  const d = k.dataFormatDescriptor[0];
  d.colorModel = KHR_DF_MODEL_RGBSDA;
  d.transferFunction = KHR_DF_TRANSFER_LINEAR;
  d.bytesPlane[0] = 4;
  d.samples = [
    KHR_DF_CHANNEL_RGBSDA_RED,
    KHR_DF_CHANNEL_RGBSDA_GREEN,
    KHR_DF_CHANNEL_RGBSDA_BLUE,
    KHR_DF_CHANNEL_RGBSDA_ALPHA,
  ].map((channelType, i) => ({
    channelType,
    bitOffset: i * 8,
    bitLength: 7,
    samplePosition: [0, 0, 0, 0],
    sampleLower: 0,
    sampleUpper: 255,
  }));
  return write(k);
}
async function exportFile(name: string, ext: string, data: Uint8Array): Promise<FileRecord> {
  const sha256 = hash(data);
  const file = name + '.' + sha256.slice(0, 20) + '.' + ext;
  await writeFile(join(delivery, file), data);
  return { file, bytes: data.byteLength, sha256 };
}

const doc = new Document();
const scene = doc.createScene('Heartstone');
doc.getRoot().setDefaultScene(scene);
const buffer = doc.createBuffer('Heartstone');
const clip = doc.createAnimation('Ascendant');
const frames = relicDuration * fps + 1;
const times = Float32Array.from({ length: frames }, (_, i) => i / fps);
const input = doc.createAccessor('Seconds').setBuffer(buffer).setType('SCALAR').setArray(times);
const bob = doc
  .createAccessor('Rise')
  .setBuffer(buffer)
  .setType('VEC3')
  .setArray(
    Float32Array.from({ length: frames * 3 }, (_, i) => (i % 3 === 1 ? lift(times[Math.floor(i / 3)]) : 0)),
  );
const metal = doc
  .createMaterial('Gilded glass')
  .setMetallicFactor(0.26)
  .setRoughnessFactor(0.35)
  .setDoubleSided(true);
const veil = doc
  .createMaterial('Trailing light')
  .setAlphaMode('BLEND')
  .setBaseColorFactor([1, 1, 1, 0.304])
  .setMetallicFactor(0)
  .setRoughnessFactor(0.5)
  .setDoubleSided(true);
const totals = { parts: 0, triangles: 0, vertices: 0 };
for (const [i, p] of relicParts.entries()) {
  const { positions, normals, colors, uvs, indices } = prepare(build(p.build));
  const attribute = (name: string, type: 'VEC2' | 'VEC3' | 'VEC4', data: number[]) =>
    doc
      .createAccessor(p.name + ' ' + name)
      .setBuffer(buffer)
      .setType(type)
      .setArray(new Float32Array(data));
  const prim = doc
    .createPrimitive()
    .setIndices(
      doc
        .createAccessor(p.name + ' indices')
        .setType('SCALAR')
        .setArray(new Uint16Array(indices))
        .setBuffer(buffer),
    )
    .setAttribute('POSITION', attribute('position', 'VEC3', positions))
    .setAttribute('NORMAL', attribute('normal', 'VEC3', normals))
    .setAttribute('TEXCOORD_0', attribute('material texel', 'VEC2', uvs))
    .setAttribute('COLOR_0', attribute('pigment', 'VEC4', colors))
    .setMaterial(p.opacity < 1 ? veil : metal);
  const mesh = doc.createMesh(p.name).addPrimitive(prim);
  const node = doc
    .createNode('Driver ' + p.name)
    .setMesh(mesh)
    .setRotation(rotation(i, 0))
    .setScale([p.scale, p.scale, p.scale]);
  scene.addChild(node);
  const rotations: number[] = [];
  for (const t of times) rotations.push(...rotation(i, t));
  const quat = attribute('turn', 'VEC4', rotations);
  for (const [path, output] of [
    ['rotation', quat],
    ['translation', bob],
  ] as const) {
    const sampler = doc
      .createAnimationSampler(p.name + ' ' + path)
      .setInput(input)
      .setOutput(output)
      .setInterpolation('LINEAR');
    clip.addSampler(sampler);
    clip.addChannel(
      doc
        .createAnimationChannel(p.name + ' ' + path)
        .setTargetNode(node)
        .setTargetPath(path)
        .setSampler(sampler),
    );
  }
  totals.parts++;
  totals.triangles += indices.length / 3;
  totals.vertices += positions.length / 3;
}
scene.addChild(doc.createNode('FX_Core').setTranslation([0, 0.021, 0]));
scene.addChild(doc.createNode('FX_Warning').setTranslation([0, 1.123, 0]));
const io = new NodeIO().setVertexLayout(VertexLayout.SEPARATE);
const original = await io.writeBinary(doc);
await writeFile(join(models, 'Heartstone.reference.glb'), original);
await MeshoptEncoder.ready;
io.registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
doc
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const packed = await io.writeBinary(doc);
const palette = new Uint8Array(swatches * swatches * 4);
for (const [bits, i] of table) {
  for (let q = 0; q < 4; q++) palette[i * 4 + q] = (bits >>> (q * 8)) & 255;
}
const catalog: ModelCatalog = {
  version: 1,
  heartstone: await exportFile('heartstone', 'glb', packed),
  surface: await exportFile('surface', 'ktx2', packTexture(brushPixels(), TILE_SIZE)),
  colors: await exportFile('pigment', 'ktx2', packTexture(palette, swatches)),
  tiles: TILE_SIZE,
  swatches,
  clip: { name: clip.getName(), duration: relicDuration, framesPerSecond: fps },
  geometry: totals,
};
await writeFile(join(delivery, 'catalog.json'), json(catalog));
const sources = await Promise.all(
  (await readdir(sourceDir, { recursive: true }))
    .filter((name) => name.endsWith('.ts'))
    .sort()
    .map(async (name) => {
      const path = join(sourceDir, name);
      return { path, sha256: hash(await readFile(path)) };
    }),
);
const record = {
  creator: 'Relic Defenders project with OpenAI Codex',
  origin:
    'Original parametric geometry, hand-authored curves, procedural textures and animation in the listed TypeScript sources.',
  generation: 'npm run assets',
  dependencies:
    'glTF Transform, meshoptimizer and ktx-parse. Versions and licensing are recorded in the lockfile.',
  attribution: 'No external model, image or animation was incorporated in these exports.',
  modifications:
    'Local-space normal validation, degenerate face removal, vertex welding, Meshopt stream compression and RGBA8 ZLIB KTX2 packaging.',
  reference: { file: 'Heartstone.reference.glb', bytes: original.byteLength, sha256: hash(original) },
  catalog,
  sources,
};
await writeFile(join(models, 'provenance.json'), json(record));
console.log('Exported', totals, 'GLB', original.byteLength, '→', packed.byteLength, 'bytes');
