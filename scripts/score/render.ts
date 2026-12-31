import { add, filter, glue, reverb } from './mix';
import { perform, rate, silence, type Stereo } from './orchestra';
import { seats, type Seat } from './seats';
import { loudness, type Theme } from './theme';

/** Speed that moves a drum to the closest home note or fifth. Lower is better than higher. */
function tuned(from: number, key: number) {
  const steps = Array.from({ length: 7 }, (_, i) => 2 - i);
  const target = steps
    .map((step) => Math.round(from) + step)
    .filter((p) => [key, (key + 7) % 12].includes(p % 12))
    .sort((a, b) => Math.abs(a - from + 1.5) - Math.abs(b - from + 1.5))[0];
  return 2 ** ((target - from) / 12);
}

/** Level of the loudest tenth, so a part that rests most of the time is not turned up. */
function strength([left, right]: Stereo) {
  const block = rate * 0.4,
    power: number[] = [];
  for (let i = 0; i + block <= left.length; i += block) {
    let sum = 0;
    for (let j = i; j < i + block; j++) sum += left[j] ** 2 + right[j] ** 2;
    power.push(sum / block / 2);
  }
  const loud = power.sort((a, b) => b - a).slice(0, Math.ceil(power.length / 10));
  return Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length);
}

/** Play one stem. A loop comes back with its tails wrapped around, a one-off with silence after it. */
export function render(theme: Theme, name: string): Stereo {
  const stem = theme.stems[name],
    beat = 60 / theme.tempo;
  const frames = Math.round(stem.beats * beat * rate);
  const dry = silence(frames),
    sends = silence(frames);
  for (const [i, part] of stem.parts.entries()) {
    const seat: Seat = seats[part.seat];
    const audio = silence(frames);
    const notes = part.notes.map((n) => ({ ...n, at: n.at * beat, length: n.length * beat }));
    perform(
      audio,
      { ...seat, speed: seat.rings ? tuned(seat.rings, theme.key) : seat.speed },
      notes,
      7919 * (i + 1) + name.length,
    );
    // Only drums and basses keep their lowest octave, which would otherwise pile up in the hall.
    const deep = /bass|tuba|taiko|Drum|timpani|pedals|gong|toms/i.test(part.seat);
    filter(audio, [['high', deep ? 32 : 85], ...(seat.tone ?? [])]);
    const natural = part.role ? 10 ** (loudness[part.role] / 20) / strength(audio) : seat.gain;
    const gain = natural * (part.level ?? 1);
    add(dry, audio, gain, seat.pan);
    add(sends, audio, gain * seat.hall, seat.pan * 0.5);
  }
  filter(sends, [['high', 160]]);
  add(dry, reverb(sends, 2.3), 0.9);
  // The library is close and dark. Open the top a little, as a mastering engineer would.
  return glue(
    filter(dry, [
      ['shelf', 5200, 4.5],
      ['bell', 320, -1.5],
    ]),
  );
}
