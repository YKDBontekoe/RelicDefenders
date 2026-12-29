import type { Cue } from './audioEffects';

type Soundscape = {
  wind: number;
  rumble: number;
  hiss: number;
  resonance: number;
  calls: number;
  event: 'swallow' | 'vent' | 'ice' | 'cricket' | 'rift' | 'siege';
  secret: Cue;
};
export const beds: readonly Soundscape[] = [
  { wind: 0.097, rumble: 0.054, hiss: 0.007, resonance: 0, calls: 9, event: 'swallow', secret: 'bell' },
  { wind: 0.05, rumble: 0.34, hiss: 0.004, resonance: 0, calls: 20, event: 'vent', secret: 'fissure' },
  { wind: 0.14, rumble: 0.04, hiss: 0.004, resonance: 632, calls: 4, event: 'ice', secret: 'shatter' },
  { wind: 0.056, rumble: 0.018, hiss: 0.004, resonance: 0, calls: 14, event: 'cricket', secret: 'restore' },
  { wind: 0.029, rumble: 0.25, hiss: 0.001, resonance: 157, calls: 5, event: 'rift', secret: 'magic' },
  { wind: 0.069, rumble: 0.17, hiss: 0.004, resonance: 0, calls: 11, event: 'siege', secret: 'heavy' },
];
export const rate = 16000;
const tau = Math.PI * 2;
const { sin, exp } = Math;

// Isolated, irregular environmental calls. Resonant tails and glissandi
// keep bird, ice and artillery transients distinct on the same wind bed.
function call(kind: Soundscape['event'], t: number, color: number, noise: number) {
  switch (kind) {
    case 'swallow':
      return 0.024 * exp(-12 * t) * sin(tau * t * (1760 + 530 * color + 3700 * t + 105 * sin(t * 34)));
    case 'vent':
      return (0.15 * noise + 0.036 * sin(tau * t * (123 + 96 * color - 75 * t))) * exp(-9 * t);
    case 'ice':
      return (
        (0.019 * sin(tau * t * (1640 + 750 * color)) + 0.006 * sin(tau * t * (3065 + 1200 * color))) *
        exp(-4 * t)
      );
    case 'cricket':
      return 0.013 * sin(tau * t * (2820 + 630 * color)) * (0.5 + 0.5 * sin(124 * t)) ** 3 * exp(-4.3 * t);
    case 'rift':
      return 0.014 * sin(tau * t * (231 - 78 * t + 74 * color)) * sin(Math.PI * t) ** 2;
    case 'siege':
      return color > 0.6
        ? 0.021 * (sin(6951 * t) + sin(10230 * t)) * exp(-12 * t)
        : 0.092 * (sin(tau * t * (92 - 41 * t)) + noise * 1.35) * exp(-5 * t);
  }
}

/** Original non-musical menu ambience. Render once per entry instead of
 * scheduling recurring sounds from the animation loop or a background timer. */
export function soundscape(index: number, noise = Math.random) {
  const bed = beds[index];
  const samples = new Float32Array(rate * 19);
  let air = 0,
    bass = 0,
    phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate,
      white = 2 * noise() - 1;
    air += 0.19 * (white - air);
    bass += 0.019 * (air - bass);
    const gust = 0.61 + 0.23 * sin(1.37 * t + 2.44) + 0.124 * sin(2.84 * t) + 0.055 * sin(7.5 * t);
    phase += (tau * bed.resonance * (1 + 0.063 * sin(1.68 * t + 0.1) + 0.026 * sin(2.959 * t))) / rate;
    const wind = (air - bass) * bed.wind + bass * bed.rumble + white * bed.hiss;
    samples[i] = gust * wind + 0.011 * gust * gust * sin(phase);
  }
  for (let j = 0; j < bed.calls; j++) {
    const start = Math.floor(noise() * (samples.length - rate)),
      color = noise();
    let rumble = 0;
    for (let i = 0; i < rate; i++) {
      rumble += 0.089 * (2 * noise() - 1 - rumble);
      samples[start + i] +=
        call(bed.event, i / rate, color, rumble) * Math.min(1, i / 96, (rate - 1 - i) / 512);
    }
  }
  // Fade through silence at the sample seam to avoid a loop click.
  for (let i = 0; i < 800; i++) {
    samples[i] *= i / 800;
    samples[samples.length - 1 - i] *= i / 800;
  }
  return samples;
}
