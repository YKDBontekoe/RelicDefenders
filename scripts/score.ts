import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { margin } from '../apps/client/play/soundtrack';
import { played, rate, type Stereo } from './score/orchestra';
import { render } from './score/render';
import { themes } from './score/themes';

const folder = 'apps/client/public/audio/',
  recordFile = 'assets/orchestra.json';
interface Library {
  name: string;
  author: string;
  page: string;
  license: string;
  folder: string;
  /** Digest of every recording that sounds in the published music. */
  files: Record<string, string>;
}
const options = process.argv.slice(2);
const chosen = options.filter((v) => !v.startsWith('--'));
for (const name of chosen) if (!themes[name]) throw Error('Unknown theme ' + name);
const names = chosen.length ? chosen : Object.keys(themes);
const ff = (args: string[], input?: Buffer) =>
  execFileSync(ffmpeg.path, ['-v', 'error', ...args], { input, maxBuffer: 200_000_000 });
const raw = ['-f', 'f32le', '-ar', String(rate), '-ac', '2', '-i', '-'];

/** Repeat the edges of a loop outside it. An ending gets silence in front and a faded tail instead. */
function interleave(audio: Stereo, gain: number, once = false) {
  const frames = audio[0].length,
    edge = Math.round(margin * rate);
  const samples = new Float32Array((frames + 2 * edge) * 2);
  for (let i = -edge; i < frames + edge; i++)
    for (let c = 0; c < 2; c++) {
      const outside = i < 0 || i >= frames;
      const fade = once ? (outside ? 0 : Math.min(1, (frames - i) / rate)) : 1;
      samples[(i + edge) * 2 + c] = audio[c][(i + frames) % frames] * gain * fade;
    }
  return Buffer.from(samples.buffer);
}
function loudness(pcm: Buffer) {
  const report = spawnSync(ffmpeg.path, [...raw, '-af', 'ebur128', '-f', 'null', '-'], {
    input: pcm,
    maxBuffer: 50_000_000,
  }).stderr.toString();
  return Number(/Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(report)![1]);
}

if (options.includes('--export')) {
  const library = JSON.parse(readFileSync(recordFile, 'utf8')) as Library;
  for (const name of names) {
    const theme = themes[name]();
    for (const [key, stem] of Object.entries(theme.stems)) {
      const audio = render(theme, key);
      const peak = audio.reduce((top, side) => side.reduce((m, v) => Math.max(m, Math.abs(v)), top), 0);
      const wanted = 10 ** ((stem.loudness - loudness(interleave(audio, 1, stem.once))) / 20);
      const pcm = interleave(audio, Math.min(wanted, 0.94 / peak), stem.once);
      ff(['-y', ...raw, '-codec:a', 'libmp3lame', '-q:a', '5', folder + key + '.mp3'], pcm);
    }
  }
  // Themes may be exported side by side. Each run adds the recordings it used.
  const known = JSON.parse(readFileSync(recordFile, 'utf8')) as Library;
  const files = { ...(chosen.length ? known.files : {}), ...Object.fromEntries(played) };
  library.files = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(recordFile, JSON.stringify(library, null, 2) + '\n');
}

function check(name: string, seconds: number, resting = false) {
  const path = folder + name + '.mp3';
  if (!existsSync(path)) throw Error('Missing ' + path);
  const pcm = ff(['-i', path, '-ar', '24000', '-ac', '1', '-f', 's16le', '-']);
  const duration = pcm.length / 48000;
  let peak = 0,
    power = 0,
    silence = 0,
    quiet = 0;
  for (let i = 0; i < pcm.length; i += 2) {
    const value = Math.abs(pcm.readInt16LE(i) / 32768);
    peak = Math.max(peak, value);
    power += value * value;
    if (value < 1e-4) quiet++;
    else quiet = 0;
    silence = Math.max(silence, quiet);
  }
  const rms = 10 * Math.log10((power * 2) / pcm.length);
  console.log(
    name,
    statSync(path).size,
    duration.toFixed(2) + 's',
    peak.toFixed(3),
    'peak',
    rms.toFixed(1) + 'dB RMS',
    (silence / 24000).toFixed(2) + 's quiet',
  );
  if (Math.abs(duration - seconds) > 0.01 || rms < -40 || peak >= 1 || (!resting && silence > 24000))
    throw Error('Check ' + name);
}
for (const name of names) {
  const theme = themes[name]();
  for (const [key, stem] of Object.entries(theme.stems))
    check(key, (stem.beats * 60) / theme.tempo + 2 * margin, stem.once);
}
// Fire and breeze are finished recordings with their own record in assets/score.json.
if (!chosen.length) for (const name of ['fire', 'breeze']) check(name, 25);
