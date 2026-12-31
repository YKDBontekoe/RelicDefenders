/** Written music. Times and lengths are quarter notes from the start of the loop, pitches are MIDI. */
export interface Note {
  at: number;
  pitch: number;
  length: number;
  /** 0 to 1. Selects the recorded dynamic layer as well as the level. */
  force: number;
}
const steps: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const shift = (mark = '') => (mark === '#' ? 1 : mark === 'b' ? -1 : 0);

/** Middle C is C4. */
export function pitch(name: string) {
  const parts = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!parts) throw Error('Unknown pitch ' + name);
  return 12 * (Number(parts[3]) + 1) + steps[parts[1]] + shift(parts[2]);
}

/** `D4 1.5 E4 .5 | r 4`. Every bar must fill the meter, which catches most copying mistakes. */
export function line(text: string, beats = 4, force = 0.7): Note[] {
  const notes: Note[] = [];
  for (const [bar, content] of text.split('|').entries()) {
    const words = content.trim().split(/\s+/);
    let at = 0;
    for (let i = 0; i < words.length; i += 2) {
      const length = Number(words[i + 1]);
      if (words[i] === '-') notes[notes.length - 1].length += length;
      else if (words[i] !== 'r') notes.push({ at: bar * beats + at, pitch: pitch(words[i]), length, force });
      at += length;
    }
    if (Math.abs(at - beats) > 1e-6) throw Error(`Bar ${bar + 1} holds ${at} beats: ${content}`);
  }
  return notes;
}

export interface Chord {
  bass: number;
  tones: number[];
}
const kinds: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  '5': [0, 7, 12],
};
export function chord(name: string): Chord {
  const parts = /^([A-G])([#b]?)([a-z0-9]*)(?:\/([A-G])([#b]?))?$/.exec(name);
  const tones = parts && kinds[parts[3]];
  if (!parts || !tones) throw Error('Unknown chord ' + name);
  const root = (steps[parts[1]] + shift(parts[2]) + 12) % 12;
  const bass = parts[4] ? (steps[parts[4]] + shift(parts[5]) + 12) % 12 : root;
  return { bass, tones: tones.map((t) => root + t) };
}
/** One chord a bar, or several separated by commas that share the bar equally. */
export interface Span extends Chord {
  at: number;
  length: number;
}
export function harmony(text: string, beats = 4): Span[] {
  return text
    .trim()
    .split(/\s+/)
    .flatMap((bar, i) => {
      const names = bar.split(',');
      const length = beats / names.length;
      return names.map((name, j) => ({ ...chord(name), at: i * beats + j * length, length }));
    });
}
const near = (pc: number, center: number) => pc + 12 * Math.round((center - pc) / 12);

/** Sustained chords. Each voice moves to the closest free tone, like players sharing a part. */
export function pad(spans: Span[], centers: number[], force = 0.45): Note[] {
  let voices = centers;
  return spans.flatMap((span) => {
    const taken = new Set<number>();
    const used = new Map<number, number>();
    voices = voices.map((previous, i) => {
      // A small pull back to the written register stops a long progression from drifting.
      const target = previous * 0.7 + centers[i] * 0.3;
      const best = span.tones
        .flatMap((pc) => [-12, 0, 12].map((o) => near(pc % 12, target) + o))
        .filter((p) => !taken.has(p))
        .sort((a, b) => score(a) - score(b))[0];
      function score(p: number) {
        return Math.abs(p - target) + 3.5 * (used.get(p % 12) ?? 0);
      }
      taken.add(best);
      used.set(best % 12, (used.get(best % 12) ?? 0) + 1);
      return best;
    });
    return voices.map((p) => ({ at: span.at, pitch: p, length: span.length, force }));
  });
}

/** A repeating figure over the harmony. A digit climbs the chord from its lowest tone at or above
 * `low`, `b` is the bass note, `.` rests and `-` holds. Patterns fill a bar and rotate. */
export function figure(
  spans: Span[],
  patterns: string[],
  low: number,
  { beats = 4, force = 0.6, accent = 0.22, hold = 0.9 } = {},
): Note[] {
  const notes: Note[] = [];
  const end = Math.max(...spans.map((s) => s.at + s.length));
  for (let bar = 0; bar * beats < end - 1e-6; bar++) {
    const cells = patterns[bar % patterns.length].replaceAll(' ', '');
    const step = beats / cells.length;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (cell === '.' || cell === '-') continue;
      const at = bar * beats + i * step;
      const span = spans.find((s) => at >= s.at - 1e-6 && at < s.at + s.length - 1e-6)!;
      const classes = [...new Set(span.tones.map((t) => t % 12))];
      const ladder = classes.map((pc) => low + ((pc - low + 144) % 12)).sort((a, b) => a - b);
      const index = parseInt(cell, 10);
      const p =
        cell === 'b'
          ? low + ((span.bass - low + 144) % 12)
          : ladder[index % ladder.length] + 12 * Math.floor(index / ladder.length);
      let length = step;
      while (cells[i + length / step] === '-') length += step;
      const strong = Math.abs(at - Math.round(at)) < 1e-6;
      notes.push({ at, pitch: p, length: length * hold, force: force + (strong ? accent : 0) });
    }
  }
  return notes;
}

/** Unpitched hits. `X` accent, `x` normal, `o` ghost. Patterns fill a bar and rotate. */
export function beat(patterns: string[], bars: number, beats = 4, force = 0.75): Note[] {
  const weight: Record<string, number> = { X: 1, x: 0.72, o: 0.38 };
  return Array.from({ length: bars }, (_, bar) => {
    const cells = patterns[bar % patterns.length].replaceAll(' ', '');
    return [...cells].flatMap((cell, i) =>
      weight[cell]
        ? [{ at: (bar + i / cells.length) * beats, pitch: 60, length: 1, force: force * weight[cell] }]
        : [],
    );
  }).flat();
}

export const move = (notes: Note[], semitones: number) =>
  notes.map((n) => ({ ...n, pitch: n.pitch + semitones }));
export const later = (notes: Note[], beats: number) => notes.map((n) => ({ ...n, at: n.at + beats }));
export const within = (notes: Note[], from: number, to: number) =>
  notes.filter((n) => n.at >= from - 1e-6 && n.at < to - 1e-6);
/** Follow a shape of dynamics, given as evenly spaced multipliers across the passage. */
export function swell(notes: Note[], shape: number[], length: number): Note[] {
  return notes.map((n) => {
    const x = Math.min(0.9999, Math.max(0, n.at / length)) * (shape.length - 1);
    const i = Math.floor(x);
    const factor = shape[i] + (shape[i + 1] - shape[i]) * (x - i);
    return { ...n, force: Math.min(1, n.force * factor) };
  });
}

/** A slow second voice on chord tones. It avoids the note the melody is playing and moves by small steps. */
export function descant(spans: Span[], tune: Note[], center: number, step: number, force = 0.55): Note[] {
  const notes: Note[] = [];
  let previous = center;
  for (const span of spans)
    for (let at = span.at; at < span.at + span.length - 1e-6; at += step) {
      const sung = tune.findLast((n) => n.at <= at + 1e-6)?.pitch ?? -1;
      const target = previous * 0.6 + center * 0.4;
      const choice = span.tones.map((pc) => near(pc % 12, target)).sort((a, b) => cost(a) - cost(b))[0];
      function cost(p: number) {
        return Math.abs(p - target) + (p % 12 === sung % 12 ? 6 : 0) + (p === previous ? 2.5 : 0);
      }
      notes.push({ at, pitch: choice, length: Math.min(step, span.at + span.length - at), force });
      previous = choice;
    }
  return notes;
}
