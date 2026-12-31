import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { calls, type Call } from '../apps/client/play/surroundings';
import { loopSeconds } from '../apps/client/play/atmosphere';
import { margin } from '../apps/client/play/soundtrack';
import { decode, filter, loudness, mix, rate, run, sourceRoot, type Stereo } from './effectMixer';
import { bedRecipes, callRecipes, type Strand } from './placeRecipes';

/** Mix the loops and distant calls of every place, or check the published ones. See docs/Audio.md. */
const folder = 'apps/client/public/audio/places/';
const record = 'assets/places.json';
const blend = 2.5;
const loudnessGoal = -24;
interface Source {
  title: string;
  author: string;
  license: string;
  page: string;
  files?: Record<string, string>;
}
const sources = JSON.parse(readFileSync(record, 'utf8')) as Record<string, Source>;
const shared = JSON.parse(readFileSync('assets/effects.json', 'utf8')) as Record<string, Source>;

const power = (sides: Stereo) =>
  Math.sqrt(sides.reduce((sum, side) => sum + side.reduce((a, v) => a + v * v, 0) / side.length, 0) / 2);

function strand({ file, from, gain, speed = 1, low, high }: Strand): Stereo {
  const count = Math.round((loopSeconds + blend) * rate);
  const source = decode(sourceRoot + file, from, (loopSeconds + blend) * speed + 0.1);
  const sides = source.map((side) => {
    const part = new Float32Array(count);
    // A recording shorter than the loop repeats, with a crossfade over its own seam.
    const seam = Math.round(rate * speed),
      span = side.length - seam - 2;
    for (let i = 0; i < count; i++) {
      const x = i * speed,
        turn = Math.floor(x / span),
        within = x - turn * span,
        n = Math.floor(within);
      const read = (k: number) => side[k] + (side[k + 1] - side[k]) * (within - n);
      const fade = turn && within < seam ? within / seam : 1;
      part[i] = read(n) * Math.sin((fade * Math.PI) / 2);
      if (fade < 1) part[i] += read(n + span) * Math.cos((fade * Math.PI) / 2);
    }
    if (high) filter(part, high, 'high');
    if (low) filter(part, low, 'low');
    filter(part, 45, 'high');
    return part;
  }) as Stereo;
  const level = 10 ** (gain / 20) / power(sides);
  for (const side of sides) for (let i = 0; i < count; i++) side[i] *= level;
  return sides;
}

/** Overlap the end with the opening, then add a margin from the other side of the seam. */
function circle(strands: readonly Strand[]): Stereo {
  const parts = strands.map(strand);
  const frames = loopSeconds * rate,
    overlap = blend * rate,
    edge = Math.round(margin * rate);
  return [0, 1].map((c) => {
    const at = (i: number) => parts.reduce((sum, part) => sum + part[c][i], 0);
    const loop = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      const t = i / overlap;
      loop[i] =
        t < 1 ? at(i) * Math.sin((t * Math.PI) / 2) + at(frames + i) * Math.cos((t * Math.PI) / 2) : at(i);
    }
    return Float32Array.from({ length: frames + 2 * edge }, (_, i) => loop[(i - edge + frames) % frames]);
  }) as Stereo;
}

function encode(sides: readonly Float32Array[], path: string, bits: string, filters: string[] = []) {
  const both = new Float32Array(sides[0].length * 2);
  sides.forEach((side, c) => side.forEach((v, i) => (both[i * 2 + c] = v)));
  const raw = '.data/effects/place.f32';
  writeFileSync(raw, Buffer.from(both.buffer));
  run(
    ...['-y', '-f', 'f32le', '-ar', String(rate), '-ac', '2', '-i', raw, ...filters],
    ...['-codec:a', 'libmp3lame', '-b:a', bits, '-map_metadata', '-1', path],
  );
  rmSync(raw);
}
/** Integrated loudness in LUFS. */
function heard(path: string) {
  const { stderr } = spawnSync(ffmpeg.path, ['-nostats', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  return Number(/I:\s+(-[\d.]+) LUFS\s+Threshold/.exec(stderr)?.[1]);
}

if (process.argv.includes('--export')) {
  const only = process.argv.slice(process.argv.indexOf('--export') + 1);
  const wanted = (name: string) => !only.length || only.includes(name);
  mkdirSync(folder + 'calls', { recursive: true });
  const used = new Set<string>();
  for (const [name, strands] of Object.entries(bedRecipes)) {
    for (const { file } of strands) used.add(file);
    if (!wanted(name)) continue;
    const path = `${folder}${name}.mp3`;
    const sides = circle(strands);
    const quiet = 0.05 / power(sides);
    for (const side of sides) for (let i = 0; i < side.length; i++) side[i] *= quiet;
    encode(sides, path, '96k');
    const gain = 10 ** ((loudnessGoal - heard(path)) / 20);
    for (const side of sides) for (let i = 0; i < side.length; i++) side[i] = Math.tanh(side[i] * gain);
    encode(sides, path, '96k');
  }
  for (const [name, { like, make }] of Object.entries(callRecipes))
    for (let take = 0; take < calls[name as Call]; take++) {
      const clip = make(take);
      for (const { file } of clip.layers) used.add(file);
      if (wanted(name)) encode(mix(clip, 10 ** (like / 20)), `${folder}calls/${name}-${take}.mp3`, '64k');
    }
  const unlisted = [...used].filter((f) => !(f.split('/')[0] in { ...sources, ...shared }));
  if (unlisted.length) throw Error('No source record for ' + unlisted.join());
  for (const [id, source] of Object.entries(sources))
    source.files = Object.fromEntries(
      [...used]
        .filter((f) => f.startsWith(id + '/'))
        .sort()
        .map((f) => [
          f.slice(id.length + 1),
          createHash('sha256')
            .update(readFileSync(sourceRoot + f))
            .digest('hex'),
        ]),
    );
  writeFileSync(record, JSON.stringify(sources, undefined, 2) + '\n');
}

const expected = [
  ...Object.keys(bedRecipes),
  ...Object.entries(calls).flatMap(([name, takes]) =>
    Array.from({ length: takes }, (_, i) => `calls/${name}-${i}`),
  ),
];
const published = [
  ...readdirSync(folder),
  ...readdirSync(folder + 'calls').map((file) => 'calls/' + file),
].filter((file) => file.endsWith('.mp3'));
if (
  published.toSorted().join() !==
  expected
    .map((n) => n + '.mp3')
    .toSorted()
    .join()
)
  throw Error('Export the places again. Published and expected files differ.');
let bytes = 0;
for (const name of expected) {
  const path = `${folder}${name}.mp3`;
  bytes += statSync(path).size;
  const sides = decode(path);
  const peak = sides.reduce((max, side) => side.reduce((a, v) => Math.max(a, Math.abs(v)), max), 0);
  const loop = !name.includes('/');
  const level = loop ? heard(path) : 20 * Math.log10(loudness(sides));
  const goal = loop ? loudnessGoal : callRecipes[name.slice(6, name.lastIndexOf('-')) as Call].like;
  if (process.argv.includes('--verbose'))
    console.log(name, peak.toFixed(2), 'peak', level.toFixed(1), 'of', goal, statSync(path).size);
  if (peak > 1 || Math.abs(level - goal) > 2) throw Error('Check the level of ' + name);
  if (loop && Math.abs(sides[0].length / rate - loopSeconds - 2 * margin) > 0.1)
    throw Error('Check the length of ' + name);
}
console.log(`${expected.length} place recordings, ${(bytes / 1e6).toFixed(2)} MB`);
