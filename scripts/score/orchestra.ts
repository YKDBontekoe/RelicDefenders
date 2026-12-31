import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

/** Plays written notes with the CC0 recordings listed in assets/orchestra.json. */
export const rate = 48000;
export const library = '.data/audio/vsco-2-ce/';

interface Recording {
  left: Float32Array;
  right: Float32Array;
  rate: number;
  onset: number;
}
/** Digest of every recording that sounded, by path. */
export const played = new Map<string, string>();
const cache = new Map<string, Recording>();
function read(path: string): Recording {
  const known = cache.get(path);
  if (known) return known;
  const file = readFileSync(library + path);
  let channels = 0,
    speed = 0,
    bits = 0,
    at = 12;
  while (at + 8 <= file.length) {
    const id = file.toString('ascii', at, at + 4),
      size = file.readUInt32LE(at + 4),
      body = at + 8;
    if (id === 'fmt ') {
      channels = file.readUInt16LE(body + 2);
      speed = file.readUInt32LE(body + 4);
      bits = file.readUInt16LE(body + 14);
    } else if (id === 'data') {
      const width = bits / 8;
      const frames = Math.floor(Math.min(size, file.length - body) / width / channels);
      const sides = [new Float32Array(frames), new Float32Array(frames)];
      for (let i = 0; i < frames; i++)
        for (let c = 0; c < 2; c++) {
          const from = body + (i * channels + Math.min(c, channels - 1)) * width;
          sides[c][i] = file.readIntLE(from, width) / 2 ** (bits - 1);
        }
      const recording = level({ left: sides[0], right: sides[1], rate: speed, onset: 0 });
      cache.set(path, recording);
      played.set(path, createHash('sha256').update(file).digest('hex'));
      return recording;
    }
    at = body + size + (size % 2);
  }
  throw Error('No audio in ' + path);
}
/** The players were recorded at their natural levels, so bring every recording to the same loudness.
 * The written force then decides the balance and the recorded dynamic only its color. */
function level(r: Recording) {
  const window = Math.round(r.rate * 0.02);
  const power: number[] = [];
  for (let i = 0; i + window <= r.left.length; i += window) {
    let sum = 0;
    for (let j = i; j < i + window; j++) sum += r.left[j] ** 2 + r.right[j] ** 2;
    power.push(sum / window / 2);
  }
  const top = Math.max(...power);
  const first = power.findIndex((p) => p > top * 0.02);
  r.onset = Math.max(0, first - 1) * window;
  // Average the loudest half second, so a sharp attack does not make a sustained note quiet.
  const loud = power.toSorted((a, b) => b - a).slice(0, 20);
  const gain = 0.12 / Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length + 1e-12);
  for (const side of [r.left, r.right]) for (let i = 0; i < side.length; i++) side[i] *= gain;
  return r;
}

interface Zone {
  path: string;
  pitch: number;
  dynamic: number;
}
const classes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const marks = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];
const folders = new Map<string, Zone[]>();
/** Most of the library writes middle C as C3. `octave` corrects the folders that use C4. */
function zones(folder: string, octave: number, only?: RegExp, tuning?: Instrument['tuning']): Zone[] {
  const key = folder + octave + String(only);
  let list = folders.get(key);
  if (!list) {
    list = readdirSync(library + folder)
      .filter((f) => f.endsWith('.wav') && (!only || only.test(f)))
      .sort()
      .flatMap((f) => {
        const name = /_([A-G]#?)(\d)(?=[_.])/.exec(f);
        const number = tuning && Number(only?.exec(f)?.[1]);
        if (!name && !only) return [];
        const layer = /_v(\d)/.exec(f);
        const mark = /_(ppp|pp|p|mp|mf|f|ff|fff)(?=[_.])/.exec(f);
        return {
          path: folder + '/' + f,
          pitch: number
            ? (tuning[number] ?? tuning[0] + number)
            : name
              ? classes.indexOf(name[1]) + 12 * (Number(name[2]) + octave)
              : 60,
          dynamic: layer ? Number(layer[1]) : mark ? marks.indexOf(mark[1]) : 1,
        };
      });
    if (!list.length) throw Error('No recordings in ' + folder);
    folders.set(key, list);
  }
  return list;
}

export interface Instrument {
  folder: string;
  /** Limit the folder to matching file names. Without a pitch in the name, notes are unpitched. */
  only?: RegExp;
  octave?: number;
  /** Pitches for recordings numbered by the first group of `only`. A single entry is an offset. */
  tuning?: number[];
  /** Seconds. */
  attack?: number;
  release?: number;
  /** Seconds a slow bow or breath needs to speak. Notes start that much earlier. */
  lead?: number;
  /** Players per note. Extra players borrow the neighboring recordings, so they never sound cloned. */
  players?: number;
  /** Let struck and plucked notes ring past their written length. */
  ring?: boolean;
  /** Change the speed of unpitched recordings. */
  speed?: number;
}

/** A small generator with a fixed seed, so an export always gives the same performance. */
export function chance(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Stereo = [Float32Array, Float32Array];
export const silence = (frames: number): Stereo => [new Float32Array(frames), new Float32Array(frames)];

export interface Strike {
  /** Seconds. */
  at: number;
  length: number;
  pitch: number;
  force: number;
}
function curve(side: Float32Array, k: number, x: number) {
  const a = k ? side[k - 1] : 0,
    b = side[k],
    d = side[k + 1],
    e = side[k + 2];
  const c1 = 0.5 * (d - a),
    c2 = a - 2.5 * b + 2 * d - 0.5 * e,
    c3 = 0.5 * (e - a) + 1.5 * (b - d);
  return ((c3 * x + c2) * x + c1) * x + b;
}
/** Add notes to a circular buffer. Tails that pass the end continue at the start of the loop. */
export function perform(out: Stereo, instrument: Instrument, notes: Strike[], seed: number) {
  const { folder, only, octave = 2, attack = 0.004, release = 0.18, lead = 0, ring, speed = 1 } = instrument;
  const all = zones(folder, octave, only, instrument.tuning);
  const layers = [...new Set(all.map((z) => z.dynamic))].sort((a, b) => a - b);
  const random = chance(seed);
  const turns = new Map<string, number>();
  const frames = out[0].length;
  for (const note of notes) {
    for (let player = 0; player < (instrument.players ?? 1); player++) {
      const layer = layers[Math.min(layers.length - 1, Math.floor(note.force * layers.length))];
      const wanted = note.pitch + [0, 2, -2, 4][player];
      // Prefer the right pitch over the right dynamic, then rotate through the repeats.
      const cost = (z: Zone) => Math.abs(z.pitch - wanted) + Math.abs(z.dynamic - layer) * 1.2;
      const least = Math.min(...all.map(cost));
      const fits = all.filter((z) => cost(z) < least + 0.01);
      const key = wanted + '/' + layer;
      const turn = turns.get(key) ?? Math.floor(random() * fits.length);
      turns.set(key, turn + 1);
      const zone = fits[turn % fits.length];
      const source = read(zone.path);
      const cents = (random() - 0.5) * (player ? 14 : 5);
      const ratio = (speed * 2 ** ((note.pitch - zone.pitch + cents / 100) / 12) * source.rate) / rate;
      const late = lead - (random() - 0.35) * 0.014 - player * 0.011;
      const start = Math.round((note.at - late) * rate);
      const body = ring ? Infinity : (note.length + lead) * rate;
      const room = (source.left.length - source.onset - 2) / ratio;
      const tail = release * rate;
      const total = Math.floor(Math.min(room, body + tail * 5));
      const fade = Math.min(total / 3, rate * 0.08);
      const gain = (0.25 + 0.75 * note.force) * note.force * (0.94 + random() * 0.12);
      const pan = player ? (player % 2 ? 0.25 : -0.25) : 0;
      const sides = [gain * (1 - Math.max(0, pan)), gain * (1 + Math.min(0, pan))];
      const { left, right, onset } = source;
      let to = ((start % frames) + frames) % frames;
      for (let i = 0; i < total; i++) {
        const from = onset + i * ratio;
        const k = Math.floor(from),
          x = from - k;
        let level = i < attack * rate ? i / (attack * rate) : 1;
        if (i > body) level *= Math.exp(-(i - body) / tail);
        if (total - i < fade) level *= (total - i) / fade;
        out[0][to] += curve(left, k, x) * level * sides[0];
        out[1][to] += curve(right, k, x) * level * sides[1];
        if (++to === frames) to = 0;
      }
    }
  }
}
