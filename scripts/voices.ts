/**
 * Validate the public dialogue with node --import tsx scripts/voices.ts.
 * The --export option also cuts the original dry Sound recordings in
 * .data/voices. Keep those recordings and their companion files private.
 */
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, statSync, unlinkSync, rmdirSync } from 'node:fs';
import { heroLines, recorded } from '../apps/client/play/lines';
import { npcs } from '../packages/content';
import { voices } from '../packages/progression/catalog';

type Take = {
  speaker: string;
  limitPeaks?: boolean;
  cues: { start: number; end: number; text: string; separate?: boolean }[];
};
const takes = JSON.parse(readFileSync('assets/voices.json', 'utf8')) as Record<string, Take>;
const speakers = [
  ...voices.map((voice, i) => ['hero' + i, voice]),
  ...npcs.map((npc, i) => ['resident' + i, npc.name]),
];
if (
  Object.keys(takes).length !== speakers.length ||
  speakers.some(([key, name]) => takes[key]?.speaker !== name)
)
  throw Error('Check the hero and resident cast in voices.json.');
const publish = process.argv.includes('--export');
const selected = process.argv.slice(2).filter((s) => !s.startsWith('--'));
const source = '.data/voices';
const out = 'apps/client/public/voices';
const ff = (...args: string[]) =>
  execFileSync(ffmpeg.path, ['-v', 'error', ...args], { maxBuffer: 10_000_000 });
function measure(file: string, ...trim: string[]) {
  const pcm = ff(...trim, '-i', file, '-ac', '1', '-ar', '48000', '-f', 's16le', '-');
  let power = 0,
    peak = 0;
  for (let n = 0; n < pcm.length; n += 2) {
    const sample = pcm.readInt16LE(n) / 32768;
    power += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  return { peak, rms: 10 * Math.log10((2 * power) / pcm.length), seconds: pcm.length / 96000 };
}
function duration(file: string) {
  const { peak, rms, seconds } = measure(file);
  if (!(peak > 0.05 && peak < 1 && rms > -30 && rms < -10))
    throw Error('Check voice level ' + file + ' peak ' + peak + ' RMS ' + rms);
  return seconds;
}
function build(input: string, start: number, duration: number, base: string, limitPeaks = false) {
  // Keep the first consonant and last breath. Clip boundaries are in the
  // pauses between lines, outside each actor's speech.
  // Some calls last less than the three-second window used for short-term
  // loudness. Match each complete line at -20 dB RMS with peak headroom.
  const trim = ['-ss', String(start), '-t', duration.toFixed(3)];
  const { peak, rms } = measure(input, ...trim);
  // Tame isolated plosives in high dynamic range dialogue without turning
  // the rest of the line down. Keep the existing mix for earlier recordings.
  const target = Math.pow(10, (-20 - rms) / 20);
  const gain = limitPeaks ? target : Math.min(0.74 / peak, target);
  const filter =
    'pan=mono|c0=0.5*c0+0.5*c1,volume=' +
    gain.toFixed(5) +
    (limitPeaks ? ',alimiter=limit=0.74:level=false:attack=1:release=50' : '') +
    ',afade=t=in:d=0.012,afade=t=out:st=' +
    (duration - 0.035).toFixed(3) +
    ':d=0.035';
  ff(
    '-n',
    ...trim,
    '-i',
    input,
    '-af',
    filter,
    '-ar',
    '48000',
    '-ac',
    '1',
    '-codec:a',
    'pcm_s16le',
    base + '.wav',
  );
  ff('-n', '-i', base + '.wav', '-codec:a', 'libmp3lame', '-q:a', '2', base + '.mp3');
}
if (publish) mkdirSync(out, { recursive: true });
const work = publish ? mkdtempSync(source + '/export-') : '';
const names: string[] = [];
let count = 0,
  total = 0,
  size = 0;
for (const [id, take] of Object.entries(takes)) {
  if (!/^(?:hero[0-3]|resident(?:[0-9]|1[0123]))$/.test(id)) throw Error('Unrecognized speaker ' + id);
  const npc = id.startsWith('resident') ? npcs[Number(id.slice(8))] : undefined;
  const lines = npc ? [...(npc.greetings ?? [npc.greeting]), ...npc.topics.map((t) => t.reply)] : heroLines;
  if (take.cues.length !== lines.length) throw Error('Missing spoken line for ' + id);
  let previous = 0;
  for (const [index, cue] of take.cues.entries()) {
    const name = id + '-' + index;
    names.push(name);
    if (cue.text !== lines[index] || cue.start < (cue.separate ? 0 : previous) || !(cue.end > cue.start))
      throw Error('Check script and timing for ' + name);
    if (!cue.separate) previous = cue.end;
    if (selected.length && !selected.includes(id)) continue;
    const dest = out + '/' + name + '.mp3';
    const base = work + '/' + name;
    const length = cue.end - cue.start;
    if (publish)
      build(source + '/' + (cue.separate ? name : id) + '.wav', cue.start, length, base, take.limitPeaks);
    const seconds = duration(publish ? base + '.mp3' : dest);
    if (Math.abs(length - seconds) > 0.04 || (publish && Math.abs(seconds - duration(base + '.wav')) > 0.04))
      throw Error('Check duration of ' + name);
    if (publish) {
      copyFileSync(base + '.mp3', dest);
      unlinkSync(base + '.mp3');
      unlinkSync(base + '.wav');
    }
    size += statSync(dest).size;
    count++;
    total += seconds;
  }
}
if (publish) rmdirSync(work);
if (!publish && (names.length !== recorded.length || names.some((name) => !recorded.includes(name))))
  throw Error('Update the recorded cues in lines.ts.');
if (!count) throw Error('No matching cues.');
console.log(count + ' cues, ' + total.toFixed(2) + ' seconds, ' + (size / 1024).toFixed(0) + ' KiB');
