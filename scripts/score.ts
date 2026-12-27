import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
const score = JSON.parse(readFileSync('assets/score.json', 'utf8')) as Record<
  string,
  { source: string; seconds?: number; ambience?: boolean }
>;
for (const [name, { source, seconds = 40, ambience = false }] of Object.entries(score)) {
  const input = '.data/audio/' + source;
  const dest = 'apps/client/public/audio/' + name + '.mp3';
  const ff = (...args: string[]) =>
    execFileSync(ffmpeg.path, ['-v', 'error', ...args], { maxBuffer: 10_000_000 });
  // Short edge fades suppress discontinuities. Match layer levels across regions.
  ff(
    '-y',
    '-i',
    input,
    '-af',
    `loudnorm=I=${ambience ? -24 : -18}:TP=-2:LRA=10,afade=t=in:d=0.035,afade=t=out:st=${seconds - 0.065}:d=0.065`,
    '-ar',
    '48000',
    '-codec:a',
    'libmp3lame',
    '-q:a',
    '2',
    dest,
  );
  const pcm = ff('-i', dest, '-ar', '24000', '-ac', '1', '-f', 's16le', '-');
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
    statSync(dest).size,
    duration.toFixed(2) + 's',
    peak.toFixed(3),
    'peak',
    rms.toFixed(1) + 'dB RMS',
    (silence / 24000).toFixed(2) + 's quiet',
  );
  if (Math.abs(duration - seconds) > 0.08 || rms < -40 || silence > 24000) throw Error('Check ' + name);
}
