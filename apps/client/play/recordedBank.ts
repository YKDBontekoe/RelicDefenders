import { effectTakes } from './effectTakes';
import { soundFile } from './soundFile';

/** Real attacks peak higher than the generated effects, so the files carry 3 dB less. */
export const recordedGain = 1.41;
const parallel = 6;
/** Casts and defenses decode when first used, because one battle only ever has a few of them. */
const waits = (name: string) => name.startsWith('ability') || name.startsWith('defense');

/** Layered recordings for weapons, contacts, casts, defenses and general cues. The generated
 * effects still cover a sound whose file has not arrived. */
export class RecordedBank {
  private readonly ready = new Map<string, AudioBuffer[]>();
  private readonly packed = new Map<string, ArrayBuffer[]>();
  private readonly unpacking = new Map<string, Promise<void>>();
  private readonly turn = new Map<string, number>();
  private failed = false;

  constructor(
    private readonly context: BaseAudioContext,
    incomplete: () => void,
  ) {
    const files = Object.entries(effectTakes)
      .toSorted(([a], [b]) => Number(waits(a)) - Number(waits(b)))
      .flatMap(([name, takes]) => Array.from({ length: takes }, (_, take) => ({ name, take })));
    const next = async (): Promise<void> => {
      const file = files.shift();
      if (!file) return;
      await this.load(file.name, file.take).catch(() => {
        this.failed = true;
      });
      return next();
    };
    void Promise.all(Array.from({ length: parallel }, next)).then(() => {
      if (this.failed) incomplete();
    });
  }

  private async load(name: string, take: number) {
    const response = await fetch(soundFile(`audio/effects/${name}-${take}.mp3`), {
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error('Effect unavailable');
    const bytes = await response.arrayBuffer();
    if (waits(name)) this.packed.set(name, [...(this.packed.get(name) ?? []), bytes]);
    else this.add(name, await this.context.decodeAudioData(bytes));
  }
  private add(name: string, buffer: AudioBuffer) {
    const list = this.ready.get(name);
    if (list) list.push(buffer);
    else this.ready.set(name, [buffer]);
  }

  /** The next take of a sound, so that repeated fire never plays one file twice in a row. */
  take(name: string): AudioBuffer | undefined {
    const list = this.ready.get(name);
    if (!list) return;
    const turn = this.turn.get(name) ?? 0;
    this.turn.set(name, turn + 1);
    return list[turn % list.length];
  }
  /** Unpack every take of a sound on its first use. This takes a few milliseconds and never repeats. */
  async unpack(name: string): Promise<AudioBuffer | undefined> {
    const packed = this.packed.get(name);
    if (packed) {
      this.packed.delete(name);
      const decoded = Promise.all(packed.map((bytes) => this.context.decodeAudioData(bytes)))
        .then((takes) => takes.forEach((take) => this.add(name, take)))
        .finally(() => this.unpacking.delete(name));
      this.unpacking.set(name, decoded);
    }
    await this.unpacking.get(name);
    return this.take(name);
  }
  /** Whether a sound still has takes to unpack. */
  holds(name: string) {
    return this.packed.has(name) || this.unpacking.has(name);
  }
}

/** Open air around the player: a few early returns from walls, then a dark tail that differs in each ear. */
export function openAir(context: BaseAudioContext) {
  const rate = context.sampleRate;
  const impulse = context.createBuffer(2, Math.floor(rate * 1.4), rate);
  for (let side = 0; side < 2; side++) {
    const data = impulse.getChannelData(side);
    let dull = 0;
    for (let i = Math.floor(0.03 * rate); i < data.length; i++) {
      const t = i / rate;
      const open = 0.55 * Math.exp(-t * 2.6) + 0.03;
      dull += (Math.random() * 2 - 1 - dull) * open;
      data[i] = dull * Math.exp(-t * 3.9) * 0.9 * Math.min(1, (data.length - i) / (0.1 * rate));
    }
    for (const [seconds, level] of [
      [0.023, 0.5],
      [0.041, 0.4],
      [0.067, 0.33],
      [0.113, 0.26],
      [0.19, 0.16],
    ]) {
      const at = Math.floor((seconds + side * 0.0037 * (1 + seconds * 20)) * rate);
      const width = Math.round(rate * 0.0019);
      for (let i = 0; i < width; i++) data[at + i] += (Math.random() * 2 - 1) * level * (1 - i / width);
    }
  }
  return impulse;
}
