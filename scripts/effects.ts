import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { renderSample, type SampleName } from '../apps/client/play/weaponBank';
import { sampleRate } from '../apps/client/play/transient';
import { decode, loudness, mix, rate, run, sourceRoot, type Clip } from './effectMixer';
import { abilityRecipes, contactRecipes, weaponRecipes, type Recipe } from './effectRecipes';
import { cueRecipes, defenseRecipes } from './sceneRecipes';
import { menuRecipes } from './menuRecipes';

/** Layer the recorded effects, or check the published ones. See docs/Audio.md for the sources. */
/** Real attacks peak higher than the generated ones. The mixer adds 3 dB back. A stereo file also
 * skips the 3 dB that the panner takes off a centred mono one. */
const headroom = (stereo?: boolean) => (stereo ? 6 : 3);
const folder = 'apps/client/public/audio/effects/';
const list = 'apps/client/play/effectTakes.ts';
const record = 'assets/effects.json';
const recipes: Record<string, Recipe> = {
  ...weaponRecipes,
  ...contactRecipes,
  ...Object.fromEntries(Object.entries(abilityRecipes).map(([id, r]) => ['ability' + id, r])),
  ...Object.fromEntries(Object.entries(defenseRecipes).map(([id, r]) => ['defense' + id, r])),
  ...Object.fromEntries(
    Object.entries({ ...cueRecipes, ...menuRecipes }).map(([cue, r]) => ['cue-' + cue, r]),
  ),
};
/** Level before any lift, as a plain amplitude. */
const reference = (like: string | number) =>
  typeof like === 'number'
    ? 10 ** (like / 20)
    : loudness([renderSample(like as SampleName, 0).data], sampleRate);
interface Pack {
  title: string;
  author: string;
  license: string;
  page: string;
  files?: Record<string, string>;
}
const packs = JSON.parse(readFileSync(record, 'utf8')) as Record<string, Pack>;

function save(name: string, take: number, clip: Clip, target: number) {
  const sides = mix(clip, target);
  const both = new Float32Array(sides[0].length * sides.length);
  sides.forEach((side, c) => side.forEach((v, i) => (both[i * sides.length + c] = v)));
  const raw = `.data/effects/${name}-${take}.f32`;
  writeFileSync(raw, Buffer.from(both.buffer));
  run(
    ...['-y', '-f', 'f32le', '-ar', String(rate), '-ac', String(sides.length), '-i', raw],
    ...['-codec:a', 'libmp3lame', '-b:a', clip.stereo ? '128k' : '80k', '-map_metadata', '-1'],
    `${folder}${name}-${take}.mp3`,
  );
  rmSync(raw);
}

if (process.argv.includes('--export')) {
  const only = process.argv.slice(process.argv.indexOf('--export') + 1);
  mkdirSync(folder, { recursive: true });
  const used = new Set<string>();
  for (const [name, { takes, like, lift = 0, make }] of Object.entries(recipes)) {
    const level = reference(like);
    for (let take = 0; take < takes; take++) {
      const clip = make(take);
      const target = level * 10 ** ((lift - headroom(clip.stereo)) / 20);
      for (const { file } of clip.layers) used.add(file);
      if (!only.length || only.includes(name)) save(name, take, clip, target);
    }
  }
  for (const [id, pack] of Object.entries(packs)) {
    const known = pack.files ?? {};
    pack.files = {};
    for (const file of [...used].filter((f) => f.startsWith(id + '/')).sort()) {
      const name = file.slice(id.length + 1);
      // Exporting a few sounds only needs the packs they use. The others keep their recorded digest.
      pack.files[name] =
        only.length && known[name] && !existsSync(sourceRoot + file)
          ? known[name]
          : createHash('sha256')
              .update(readFileSync(sourceRoot + file))
              .digest('hex');
    }
  }
  const unlisted = [...used].filter((f) => !(f.split('/')[0] in packs));
  if (unlisted.length) throw Error('No source record for ' + unlisted.join());
  writeFileSync(record, JSON.stringify(packs, undefined, 2) + '\n');
  const lines = Object.entries(recipes).map(([name, { takes }]) => {
    const key = /^[a-z]\w*$/i.test(name) ? name : `'${name}'`;
    return `  ${key}: ${takes},\n`;
  });
  writeFileSync(
    list,
    '/** Published takes of every recorded effect. Written by scripts/effects.ts. */\nexport const effectTakes: Readonly<Record<string, number>> = {\n' +
      lines.join('') +
      '};\n',
  );
}

const expected = Object.entries(recipes).flatMap(([name, { takes }]) =>
  Array.from({ length: takes }, (_, i) => `${name}-${i}.mp3`),
);
const published = readdirSync(folder);
const difference = [
  ...expected.filter((file) => !published.includes(file)),
  ...published.filter((file) => !expected.includes(file)),
];
if (difference.length) throw Error('Export or remove ' + difference.join());
let bytes = 0,
  memory = 0;
for (const file of expected) {
  const path = folder + file;
  const { like, lift = 0, make } = recipes[file.slice(0, file.lastIndexOf('-'))];
  const { stereo } = make(0);
  // FFmpeg spreads a mono file over two sides at 3 dB less.
  const sides = decode(path).map((side) => (stereo ? side : side.map((v) => v * Math.SQRT2)));
  let peak = 0;
  const sizes = sides[0].map((v, i) => Math.max(Math.abs(v), Math.abs(sides[1][i])));
  for (const size of sizes) peak = Math.max(peak, size);
  const lead = sizes.findIndex((size) => size > peak * 0.06) / rate;
  const level = 20 * Math.log10(loudness(sides));
  const goal = 20 * Math.log10(reference(like)) + lift - headroom(stereo);
  bytes += statSync(path).size;
  memory += sides[0].length * 4 * (stereo ? 2 : 1);
  if (process.argv.includes('--verbose') || Math.abs(level - goal) > 3 || peak > 1.15 || lead > 0.12)
    console.log(
      file,
      peak.toFixed(2),
      'peak',
      level.toFixed(1),
      'of',
      goal.toFixed(1),
      'dB',
      lead.toFixed(3) + 's lead',
    );
  if (peak < 0.002 || peak > 1.25 || lead < 0 || lead > 0.2) throw Error('Check ' + file);
}
console.log(
  `${expected.length} effects, ${(bytes / 1e6).toFixed(2)} MB to download, ${(memory / 1e6).toFixed(1)} MB decoded`,
);
