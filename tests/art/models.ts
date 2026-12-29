import { makePipeline, DAY } from '../../apps/client/render/core/pipeline';
import { Director } from '../../apps/client/render/core/camera';
import { T, multiply } from '../../apps/client/render/core/sculpt';
import {
  animatedStone,
  readCatalog,
  checkedFile,
  decodeTexture,
  fetchStone,
} from '../../apps/client/render/core/model-bank';
import { generatedPose, relicParts } from '../../apps/client/render/world/reliquary';
import { pedestal } from '../../apps/client/render/world/shrines';

const canvas = document.querySelector('canvas')!;
const stage = await makePipeline(canvas);
const lens = new Director();
lens.eye = [0, 1.914, -5.359];
lens.forward = [0, 0, 1];
lens.fov = 0.682;
lens.shadowOrigin = [0, 1.2, 0];
lens.shadowExtent = 5;
const catalog = await readCatalog();
const source = await fetch(new URL('../../assets/models/Heartstone.reference.glb', import.meta.url));
const colors = await decodeTexture(await checkedFile(catalog.colors), catalog.swatches);
const reference = await animatedStone(stage.engine, catalog, await source.arrayBuffer(), colors);
const delivered = await fetchStone(stage.engine, catalog);
let greatest = 0;
for (const [i, p] of reference.parts.entries()) {
  const q = delivered.parts[i];
  if (!q || q.vertices.length !== p.vertices.length || q.indices.length !== p.indices.length)
    throw Error('Different topology');
  const bits = new Uint32Array(p.vertices.buffer),
    other = new Uint32Array(q.vertices.buffer);
  if (bits.some((v, i) => v !== other[i])) throw Error('Changed vertex data in ' + relicParts[i].name);
  for (let j = 0; j < p.indices.length; j += 3) {
    // Meshopt may rotate the three corners while preserving winding.
    const a = p.indices.slice(j, j + 3),
      b = q.indices.slice(j, j + 3);
    const k = b.indexOf(a[0]);
    if (k < 0 || b[(k + 1) % 3] !== a[1] || b[(k + 2) % 3] !== a[2]) throw Error('Changed winding');
  }
}
for (let t = 0; t <= 360; t++) {
  const now = t * 0.1;
  const a = reference.sample(now),
    b = delivered.sample(now);
  for (let i = 0; i < a.length; i++) {
    const expected = generatedPose(i, now);
    for (let k = 0; k < 12; k++) {
      greatest = Math.max(greatest, Math.abs(a[i][k] - expected[k]), Math.abs(a[i][k] - b[i][k]));
    }
  }
}
if (!Number.isFinite(greatest) || greatest > 0.0001) throw Error('Animation changed by ' + greatest);
let frame = 0;
function draw(t: number) {
  const time = t / 1000;
  lens.width = canvas.clientWidth;
  lens.height = canvas.clientHeight;
  stage.reset({ camera: lens, time, dt: 0.016, resolution: 1.284, mood: DAY, low: false });
  for (const [j, obj] of [reference, delivered].entries()) {
    const x = j === 0 ? -1.493 : 1.493;
    const transforms = obj.sample(time);
    stage.draw('display plinth', pedestal, T(x, 0.156, 0));
    for (const [i, p] of obj.parts.entries()) {
      const alpha = relicParts[i].opacity;
      stage.draw(
        'loaded-' + i + '-' + j,
        p,
        multiply(T(x, 1.911, 0), transforms[i]),
        0xffffff,
        alpha,
        alpha < 1 ? 'translucent' : 'opaque',
      );
    }
  }
  stage.submit();
  if (++frame === 30) console.log('READY', JSON.stringify({ maxPoseError: greatest, ...stage.stats() }));
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
