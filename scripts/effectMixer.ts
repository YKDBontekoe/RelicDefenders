import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { execFileSync } from 'node:child_process';

/** Offline layering for recorded effects. Times are seconds and frequencies are Hz. */
export const rate = 48000;
export const sourceRoot = '.data/effects/';

export interface Layer {
  /** Pack folder and file, relative to the source folder. */
  file: string;
  gain: number;
  /** Where the wanted event sits in the recording. A sharp onset nearby is found automatically. */
  from?: number;
  /** Start in the finished effect. */
  at?: number;
  seconds?: number;
  /** Playback speed. Lower values are deeper and longer. */
  speed?: number;
  low?: number;
  high?: number;
  drive?: number;
  pan?: number;
  fadeIn?: number;
  /** Start exactly at `from`, for whooshes and beds that have no onset. */
  loose?: boolean;
  reverse?: boolean;
}
export interface Weight {
  first: number;
  last: number;
  seconds: number;
  gain: number;
  at?: number;
}
export interface Clip {
  layers: Layer[];
  weight?: Weight;
  seconds: number;
  stereo?: boolean;
}
export type Stereo = [Float32Array, Float32Array];

export const run = (...args: string[]) =>
  execFileSync(ffmpeg.path, ['-v', 'error', ...args], { maxBuffer: 200_000_000 });
const cache = new Map<string, Stereo>();
export function decode(path: string, start = 0, seconds = 600): Stereo {
  const key = [path, start, seconds].join('|');
  const known = cache.get(key);
  if (known) return known;
  const raw = run(
    ...['-ss', String(start), '-t', String(seconds), '-i', path],
    ...['-ar', String(rate), '-ac', '2', '-f', 'f32le', '-'],
  );
  const both = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const sides: Stereo = [new Float32Array(both.length / 2), new Float32Array(both.length / 2)];
  for (let i = 0; i < both.length; i++) sides[i % 2][i >> 1] = both[i];
  cache.set(key, sides);
  return sides;
}

/** Second-order filter from the usual audio cookbook, applied in place. */
export function filter(data: Float32Array, frequency: number, kind: 'low' | 'high') {
  const w = (2 * Math.PI * frequency) / rate,
    cos = Math.cos(w),
    alpha = Math.sin(w) / Math.SQRT2,
    norm = 1 + alpha;
  const middle = (kind === 'low' ? 1 - cos : -1 - cos) / norm,
    edge = Math.abs(middle) / 2;
  const a1 = (-2 * cos) / norm,
    a2 = (1 - alpha) / norm;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = edge * x + middle * x1 + edge * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    data[i] = y;
  }
}

const peakOf = (sides: Float32Array[]) => {
  let peak = 0;
  for (const side of sides) for (const v of side) peak = Math.max(peak, Math.abs(v));
  return peak;
};

/** Sample just before the attack nearest to the requested time. */
function onset([left, right]: Stereo, near: number) {
  const a = Math.max(0, Math.round((near - 0.03) * rate)),
    b = Math.min(left.length, Math.round((near + 0.07) * rate));
  let peak = 0;
  for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  for (let i = a; i < b; i++)
    if (Math.max(Math.abs(left[i]), Math.abs(right[i])) > peak * 0.14) return Math.max(0, i - 40);
  return a;
}

function addLayer(out: Stereo, layer: Layer) {
  const { file, gain, from = 0, at = 0, speed = 1, pan = 0, fadeIn = 0.0004 } = layer;
  const lead = Math.min(from, 0.1);
  const source = decode(sourceRoot + file, from - lead, (layer.seconds ?? 6) * speed + lead + 0.2);
  const begin = layer.loose || layer.reverse ? Math.round(lead * rate) : onset(source, lead);
  const available = (source[0].length - begin - 2) / speed;
  const count = Math.floor(Math.min(available, (layer.seconds ?? 6) * rate));
  if (count < rate * 0.01) throw Error('Nothing to use in ' + file + ' at ' + from);
  const sides = source.map((side) => {
    const cut = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = begin + (layer.reverse ? count - 1 - i : i) * speed,
        n = Math.floor(x);
      cut[i] = side[n] + (side[n + 1] - side[n]) * (x - n);
    }
    if (layer.high) filter(cut, layer.high, 'high');
    if (layer.low) filter(cut, layer.low, 'low');
    return cut;
  });
  const level = 1 / (peakOf(sides) || 1);
  const start = Math.round(at * rate);
  const attack = Math.max(1, fadeIn * rate),
    release = count * 0.45;
  sides.forEach((side, channel) => {
    const balance = Math.min(1, 1 + (channel ? pan : -pan));
    for (let i = 0; i < count && start + i < out[0].length; i++) {
      let v = side[i] * level;
      if (layer.drive) v = Math.tanh(v * layer.drive) / Math.tanh(layer.drive);
      const fade = Math.min(1, i / attack) * Math.min(1, (count - i) / release) ** 2;
      out[channel][start + i] += v * gain * fade * balance;
    }
  });
}

/** A falling low note under a hit, for the push that small speakers and room microphones lose. */
function addWeight(out: Stereo, { first, last, seconds, gain, at = 0 }: Weight) {
  const start = Math.round(at * rate),
    count = Math.round(seconds * rate);
  let phase = 0;
  for (let i = 0; i < count && start + i < out[0].length; i++) {
    const t = i / count;
    phase += (2 * Math.PI * first * (last / first) ** Math.min(1, t * 2)) / rate;
    const v = Math.sin(phase) * gain * Math.min(1, i / 190) * (1 - t) ** 3;
    out[0][start + i] += v;
    out[1][start + i] += v;
  }
}

/** Loudest 100 ms after removing rumble that small speakers do not play. */
export function loudness(sides: Float32Array[], sampleRate = rate) {
  const window = Math.round(sampleRate * 0.1);
  let best = 0;
  const heard = sides.map((side) => {
    const copy = side.slice();
    filter(copy, (130 * rate) / sampleRate, 'high');
    return copy;
  });
  const length = heard[0].length;
  let sum = 0;
  for (let i = 0; i < length; i++) {
    for (const side of heard) {
      sum += side[i] ** 2;
      if (i >= window) sum -= side[i - window] ** 2;
    }
    best = Math.max(best, sum);
  }
  return Math.sqrt(best / window / sides.length);
}

const ceiling = 0.7;
const soften = (v: number) => {
  const size = Math.abs(v);
  return size <= ceiling
    ? v
    : Math.sign(v) * (ceiling + (0.93 - ceiling) * Math.tanh((size - ceiling) / (0.93 - ceiling)));
};

/** Mix a clip and match it to the level that the combat mix already expects for its role. */
export function mix(clip: Clip, target: number): Float32Array[] {
  const count = Math.round(clip.seconds * rate);
  const out: Stereo = [new Float32Array(count), new Float32Array(count)];
  for (const layer of clip.layers) addLayer(out, layer);
  if (clip.weight) addWeight(out, clip.weight);
  const sides = clip.stereo ? out : [out[0].map((v, i) => (v + out[1][i]) / 2)];
  for (const side of sides) filter(side, 42, 'high');
  // Rounding peaks lowers the level a little, so settle on the target in a few passes.
  let gain = target / loudness(sides);
  for (let pass = 0; pass < 4; pass++)
    gain *= Math.min(1.5, target / loudness(sides.map((side) => side.map((v) => soften(v * gain)))));
  gain = Math.min(gain, 4.5 / peakOf(sides));
  const fade = Math.round(rate * 0.02);
  return sides.map((side) => side.map((v, i) => soften(v * gain) * Math.min(1, (count - 1 - i) / fade)));
}
