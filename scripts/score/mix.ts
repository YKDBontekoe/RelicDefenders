import { chance, rate, silence, type Stereo } from './orchestra';

function transform(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1,
      turn = ((inverse ? 2 : -2) * Math.PI) / size;
    const cos = new Float64Array(half),
      sin = new Float64Array(half);
    for (let k = 0; k < half; k++) {
      cos[k] = Math.cos(turn * k);
      sin[k] = Math.sin(turn * k);
    }
    for (let i = 0; i < n; i += size)
      for (let k = 0; k < half; k++) {
        const a = i + k,
          b = a + half;
        const x = re[b] * cos[k] - im[b] * sin[k],
          y = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}

const halls = new Map<number, Stereo>();
/** A concert hall: distinct early reflections, then a dense tail that darkens as it decays. */
function hall(seconds: number): Stereo {
  let room = halls.get(seconds);
  if (room) return room;
  const frames = Math.round(rate * seconds * 1.25);
  room = silence(frames);
  for (const [c, side] of room.entries()) {
    const random = chance(811 + c * 97);
    for (let i = 0; i < 14; i++) {
      const at = Math.round(rate * (0.011 + 0.075 * ((i + random()) / 14)));
      side[at] += (random() < 0.5 ? -1 : 1) * 0.5 * (1 - i / 18);
    }
    let low = 0,
      deep = 0;
    for (let i = Math.round(rate * 0.028); i < frames; i++) {
      const t = i / rate;
      const cutoff = 900 + 8200 * Math.exp(-t * 2.4);
      const a = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
      low += a * (random() * 2 - 1 - low);
      deep += 0.022 * (low - deep);
      const rise = Math.min(1, (t - 0.028) / 0.045);
      side[i] +=
        (low - deep * 0.8) * rise * Math.exp((-6.9 * t) / seconds) * 0.34 * Math.sqrt(9000 / cutoff) * 0.5;
    }
    let power = 0;
    for (const v of side) power += v * v;
    for (let i = 0; i < frames; i++) side[i] /= Math.sqrt(power);
  }
  halls.set(seconds, room);
  return room;
}
/** Convolve around the loop, so the tail of the last bar is already in the first. */
export function reverb(dry: Stereo, seconds: number): Stereo {
  const frames = dry[0].length,
    room = hall(seconds);
  const size = 2 ** Math.ceil(Math.log2(frames + room[0].length));
  const wet = silence(frames);
  for (let c = 0; c < 2; c++) {
    const re = new Float64Array(size),
      im = new Float64Array(size),
      hre = new Float64Array(size),
      him = new Float64Array(size);
    re.set(dry[c]);
    hre.set(room[c]);
    transform(re, im);
    transform(hre, him);
    for (let i = 0; i < size; i++) {
      const x = re[i] * hre[i] - im[i] * him[i];
      im[i] = re[i] * him[i] + im[i] * hre[i];
      re[i] = x;
    }
    transform(re, im, true);
    for (let i = 0; i < frames + room[c].length; i++) wet[c][i % frames] += re[i];
  }
  return wet;
}

export type Filter = ['low' | 'high' | 'bell' | 'shelf', number, number?];
/** Second-order filters. The pass starts with the end of the loop to settle before the first sample. */
export function filter(audio: Stereo, bands: Filter[]) {
  for (const [kind, frequency, decibels = 0] of bands) {
    const w = (2 * Math.PI * frequency) / rate,
      cos = Math.cos(w),
      A = 10 ** (decibels / 40),
      alpha = Math.sin(w) / (kind === 'bell' ? 1.8 : Math.SQRT2);
    let b: number[], a: number[];
    if (kind === 'high')
      [b, a] = [
        [(1 + cos) / 2, -1 - cos, (1 + cos) / 2],
        [1 + alpha, -2 * cos, 1 - alpha],
      ];
    else if (kind === 'low')
      [b, a] = [
        [(1 - cos) / 2, 1 - cos, (1 - cos) / 2],
        [1 + alpha, -2 * cos, 1 - alpha],
      ];
    else if (kind === 'bell')
      [b, a] = [
        [1 + alpha * A, -2 * cos, 1 - alpha * A],
        [1 + alpha / A, -2 * cos, 1 - alpha / A],
      ];
    else {
      const root = 2 * Math.sqrt(A) * alpha;
      b = [
        A * (A + 1 + (A - 1) * cos + root),
        -2 * A * (A - 1 + (A + 1) * cos),
        A * (A + 1 + (A - 1) * cos - root),
      ];
      a = [A + 1 - (A - 1) * cos + root, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - root];
    }
    const [b0, b1, b2, a1, a2] = [b[0], b[1], b[2], a[1], a[2]].map((v) => v / a[0]);
    for (const side of audio) {
      let x1 = 0,
        x2 = 0,
        y1 = 0,
        y2 = 0;
      const n = side.length;
      for (let i = -Math.min(n, rate / 2); i < n; i++) {
        const x = i < 0 ? side[n + i] : side[i];
        const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        if (i >= 0) side[i] = y;
      }
    }
  }
  return audio;
}
export function add(into: Stereo, from: Stereo, gain = 1, pan = 0) {
  const sides = [gain * Math.min(1, 1 - pan), gain * Math.min(1, 1 + pan)];
  for (let c = 0; c < 2; c++) for (let i = 0; i < into[c].length; i++) into[c][i] += from[c][i] * sides[c];
}
/** Even out the bus slowly, then round off the peaks. The envelope also runs around the loop. */
export function glue(audio: Stereo, threshold = 0.16, ratio = 2.2, ceiling = 0.84) {
  const n = audio[0].length,
    up = 1 - Math.exp(-1 / (rate * 0.025)),
    down = 1 - Math.exp(-1 / (rate * 0.25));
  let power = 0;
  for (let i = -rate; i < n; i++) {
    const at = (i + n) % n;
    const now = (audio[0][at] ** 2 + audio[1][at] ** 2) / 2;
    power += (now - power) * (now > power ? up : down);
    if (i < 0) continue;
    const rms = Math.sqrt(power);
    const gain = rms > threshold ? (rms / threshold) ** (1 / ratio - 1) : 1;
    for (const side of audio) {
      const x = side[i] * gain,
        knee = ceiling * 0.6,
        over = Math.abs(x) - knee;
      side[i] = over > 0 ? Math.sign(x) * (knee + (ceiling - knee) * Math.tanh(over / (ceiling - knee))) : x;
    }
  }
  return audio;
}
