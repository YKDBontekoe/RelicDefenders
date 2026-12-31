import { soundFile } from './soundFile';
import { transition } from './soundtrack';
import { calls as takes, type Bed, type Call, type Surroundings } from './surroundings';

/** Every published loop starts and ends with a little of its neighbouring sound, so an MP3
 * decoder that keeps its padding still repeats inside the recording. */
export const margin = 0.1;
export const loopSeconds = 30;
const nothing: Surroundings = { beds: {}, calls: [], every: 0 };

interface Voice {
  level: GainNode;
  amount: number;
  source?: AudioBufferSourceNode;
  retry?: number;
}

/** Plays the loops around the listener and, now and then, something further away. Only the current
 * place is downloaded and decoded. */
export class Atmosphere {
  private plan = nothing;
  private key = '';
  private readonly voices = new Map<Bed, Voice>();
  private clips = new Map<string, Promise<AudioBuffer | undefined>>();
  private timer?: number;
  private last = '';

  constructor(
    private readonly context: BaseAudioContext,
    private readonly into: AudioNode,
  ) {}

  update(plan: Surroundings = nothing) {
    const key = JSON.stringify(plan);
    if (key === this.key) return;
    this.key = key;
    const roster = String(plan.calls);
    const moved = roster !== String(this.plan.calls);
    this.plan = plan;
    for (const [bed, voice] of this.voices) {
      const amount = plan.beds[bed];
      if (!amount) this.leave(bed, voice);
      else if (amount !== voice.amount) {
        voice.amount = amount;
        if (voice.source) transition(voice.level.gain, amount, this.context.currentTime, 1.6);
      }
    }
    for (const [bed, amount] of Object.entries(plan.beds) as [Bed, number][])
      if (amount && !this.voices.has(bed)) this.enter(bed, amount);
    if (!moved) return;
    window.clearTimeout(this.timer);
    this.timer = undefined;
    if (plan.calls.length) this.wait();
    else if (!Object.keys(plan.beds).length) this.clips.clear();
  }

  private async load(path: string) {
    const response = await fetch(soundFile(`audio/places/${path}.mp3`), {
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error('Missing audio');
    return this.context.decodeAudioData(await response.arrayBuffer());
  }

  private enter(bed: Bed, amount: number) {
    const level = this.context.createGain();
    level.gain.value = 0;
    level.connect(this.into);
    const voice: Voice = { level, amount };
    this.voices.set(bed, voice);
    this.begin(bed, voice);
  }

  private begin(bed: Bed, voice: Voice) {
    voice.retry = undefined;
    this.load(bed).then(
      (sound) => {
        // The listener may have moved on, or muted the game, during the download.
        if (this.voices.get(bed) !== voice) return;
        const source = this.context.createBufferSource();
        source.buffer = sound;
        source.loop = true;
        source.loopStart = margin;
        source.loopEnd = margin + loopSeconds;
        source.connect(voice.level);
        source.onended = () => {
          source.disconnect();
          voice.level.disconnect();
        };
        voice.source = source;
        const now = this.context.currentTime;
        source.start(now, margin + Math.random() * loopSeconds);
        transition(voice.level.gain, voice.amount, now, 2.2);
      },
      () => {
        if (this.voices.get(bed) === voice)
          voice.retry = window.setTimeout(() => this.begin(bed, voice), 30000);
      },
    );
  }

  private leave(bed: Bed, { source, level, retry }: Voice) {
    this.voices.delete(bed);
    window.clearTimeout(retry);
    if (!source) return level.disconnect();
    const now = this.context.currentTime;
    transition(level.gain, 0, now, 1.8);
    source.stop(now + 2.8);
  }

  private wait() {
    this.timer = window.setTimeout(
      () => {
        this.wait();
        void this.call();
      },
      this.plan.every * (0.5 + Math.random()) * 1000,
    );
  }

  private async call() {
    const { calls } = this.plan;
    const name: Call = calls[Math.floor(Math.random() * calls.length)];
    let take = Math.floor(Math.random() * takes[name]);
    if (name + take === this.last) take = (take + 1) % takes[name];
    this.last = name + take;
    // Forget the calls of the place before this one.
    for (const id of this.clips.keys())
      if (!calls.includes(id.slice(0, id.lastIndexOf('-')) as Call)) this.clips.delete(id);
    const id = `${name}-${take}`;
    let clip = this.clips.get(id);
    if (!clip) {
      clip = this.load('calls/' + id).catch(() => {
        this.clips.delete(id);
        return undefined;
      });
      this.clips.set(id, clip);
    }
    const sound = await clip;
    if (!sound || !this.plan.calls.includes(name)) return;
    const c = this.context;
    const source = c.createBufferSource(),
      level = c.createGain(),
      side = c.createStereoPanner();
    source.buffer = sound;
    source.playbackRate.value = 0.94 + Math.random() * 0.12;
    level.gain.value = 0.45 + Math.random() * 0.55;
    side.pan.value = Math.random() * 1.7 - 0.85;
    source.connect(level).connect(side).connect(this.into);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      side.disconnect();
    };
    source.start();
  }
}
