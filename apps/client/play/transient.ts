/** Offline mono waveforms for short, non-musical effects. The browser only
 * schedules a buffer, gain and panner during play, even for a layered blast.
 * Frequencies are Hz, times are seconds, and all layers begin on sample edges. */
export const sampleRate = 32000;
const tau = (2 * Math.PI) / sampleRate;
const sample = (seconds: number) => Math.round(seconds * sampleRate);

function band(frequency: number, width: number) {
  const high = 1 - Math.exp(-tau * frequency * width);
  const low = 1 - Math.exp((-tau * frequency) / width);
  // RMS compensation for the difference between two one-pole filters
  // driven by the same noise source. Bass transients retain their weight.
  const energy = high / (2 - high) + low / (2 - low) - (2 * high * low) / (high + low - high * low);
  return { high, low, gain: 0.72 / Math.sqrt(energy) };
}

export class Transient {
  private wave = new Float32Array(sampleRate * 2);
  private length = 0;
  constructor(private seed: number) {}
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 0) / 4294967296;
  }

  /** Filtered bursts for air displacement, grit, scraping and impact. */
  noise(first: number, last: number, duration: number, level: number, lag = 0, rise = 0.00045, width = 2.2) {
    const start = sample(lag),
      count = sample(duration),
      attack = Math.max(1, sample(rise));
    const a = band(first, width),
      b = band(last, width);
    let hi = 0,
      lo = 0;
    const wave = this.wave;
    for (let i = 0; i < count; i++) {
      const n = this.random() * 2 - 1;
      const tail = 1 - i / count;
      const slide = tail * tail;
      hi += (n - hi) * (b.high + (a.high - b.high) * slide);
      lo += (n - lo) * (b.low + (a.low - b.low) * slide);
      const envelope = i < attack ? i / attack : (count - i) / (count - attack);
      const gain = i < attack ? envelope : envelope * envelope * envelope;
      wave[start + i] += (hi - lo) * (b.gain + (a.gain - b.gain) * slide) * gain * level;
    }
    this.length = Math.max(this.length, start + count);
  }

  /** Feed turbulent air through a moving, narrow resonance. Unlike a
   * pitched oscillator this keeps the grain of whistling air, a flexing
   * bowstring, or the unstable core of a spell. Width is in Hz. */
  sweep(first: number, last: number, width: number, duration: number, level: number, lag = 0, rise = 0.004) {
    const start = sample(lag),
      count = sample(duration),
      attack = Math.max(1, sample(rise));
    const radius = Math.exp((-tau * width) / 2);
    const drive = Math.sqrt(2 * (1 - radius * radius)) * level;
    let one = 0,
      two = 0;
    for (let i = 0; i < count; i++) {
      const tail = 1 - i / count;
      const angle = tau * (last + (first - last) * tail * tail);
      const value =
        2 * radius * Math.cos(angle) * one -
        radius * radius * two +
        (this.random() * 2 - 1) * Math.sin(angle) * drive;
      const fade = (count - i) / (count - attack);
      this.wave[start + i] += value * (i < attack ? i / attack : fade * fade);
      two = one;
      one = value;
    }
    this.length = Math.max(this.length, start + count);
  }

  /** A damped physical resonance. Most pitch change occurs during the
   * attack, as pressure falls, leaving the material's slower vibration. */
  mode(first: number, last: number, duration: number, level: number, lag = 0, rise = 0.00065, rough = 0) {
    const start = sample(lag),
      count = sample(duration),
      attack = Math.max(1, sample(rise));
    let phase = 0;
    const wave = this.wave;
    for (let i = 0; i < count; i++) {
      const tail = 1 - i / count,
        q = tail * tail;
      phase += tau * (last + (first - last) * q * q * q);
      const envelope = i < attack ? i / attack : (count - i) / (count - attack);
      const gain = i < attack ? envelope : envelope * envelope * envelope;
      wave[start + i] += Math.sin(phase + (rough ? rough * q * Math.sin(phase * 2.83) : 0)) * level * gain;
    }
    this.length = Math.max(this.length, start + count);
  }

  /** Inharmonic mode spacing from a short bar, with a noisy contact. */
  clang(at: number, frequency: number, life: number, gain: number) {
    this.noise(4300, 970, 0.038, gain * 0.69, at);
    for (const [ratio, amp, t] of [
      [1, 1, 1],
      [1.637, 0.71, 0.63],
      [2.811, 0.42, 0.54],
      [4.156, 0.37, 0.24],
    ]) {
      const f = frequency * ratio;
      this.mode(f * 1.03, f, t * life, amp * gain, at + 0.001, 0.00065, 0.31);
    }
  }

  /** A moving mechanism strikes two stops with a small spring under tension. */
  latch(at: number, gain: number, size = 1) {
    this.noise(5100 / size, 2200 / size, 0.029, gain, at);
    this.noise(1670 / size, 612 / size, 0.046, gain * 0.84, at + 0.004);
    this.mode(628 / size, 293 / size, 0.034, gain * 0.7, at + 0.001, 0.0004, 1.1);
    this.clang(at + 0.014 * size, 1333 / size, 0.088 * size, gain * 0.28);
  }

  /** Scatter small bright fragments at different arrival times. */
  debris(at: number, count: number, spread: number, gain: number, material = 1) {
    for (let i = 0; i < count; i++) {
      const f = (1400 + 2450 * this.random()) * material;
      const level = gain * (0.5 + this.random() * 0.5);
      const time = at + this.random() * spread;
      this.noise(f, f * 0.5, 0.012 + this.random() * 0.025, level, time);
      this.mode(f, f * (0.69 + this.random() * 0.29), 0.024 + this.random() * 0.08, level * 0.46, time);
    }
  }

  /** Early wall returns are embedded in loud sources. The final room send
   * is separate, so the same weapon can move between indoors and outdoors. */
  reflect(gain: number) {
    const end = this.length;
    for (const [seconds, level] of [
      [0.021, 1],
      [0.039, 0.78],
      [0.063, 0.49],
      [0.108, 0.28],
    ]) {
      const offset = sample(seconds);
      let filtered = 0;
      for (let i = 0; i < end; i++) {
        filtered += (this.wave[i] - filtered) * 0.42;
        this.wave[i + offset] += filtered * level * gain;
      }
    }
    this.length += sample(0.108);
  }

  finish() {
    if (this.length > this.wave.length || this.length === 0) throw Error('Effect outside sound buffer');
    const data = this.wave.slice(0, this.length);
    let dc = 0;
    const fade = sample(0.009);
    for (let i = 0; i < data.length; i++) {
      // Mild saturation keeps a pressure transient audible on small speakers
      // without clipping the firing pin or the first samples of a nearby hit.
      const x = Math.tanh(data[i] * 1.17);
      dc += (x - dc) * 0.0039;
      data[i] = (x - dc) * 0.86 * Math.min(1, (data.length - i - 1) / fade);
    }
    return data;
  }
}
export type Recipe = (wave: Transient) => void;
