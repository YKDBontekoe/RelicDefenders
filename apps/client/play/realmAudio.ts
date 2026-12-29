import { transition } from './soundtrack';
import { beds, rate, soundscape } from './realmSounds';

export class RealmAmbience {
  private requested?: number;
  private pending?: Worker;
  private active?: { index: number; level: GainNode; source: AudioBufferSourceNode };
  constructor(
    private readonly context: BaseAudioContext,
    private readonly into: AudioNode,
    private readonly start = () =>
      new Worker(new URL('./realmSounds.worker.ts', import.meta.url), {
        type: 'module',
        name: 'Landscape ambience',
      }),
  ) {}

  listen(index?: number) {
    if (index === this.requested) return;
    this.requested = index;
    this.pending?.terminate();
    this.pending = undefined;
    if (index === undefined) return this.fade();
    if (index === this.active?.index) return;
    // Keep the previous sound running until the new loop is ready. A
    // cancelled request must never replace a newer scene or resume on mute.
    try {
      const job = this.start();
      this.pending = job;
      const finish = (samples?: Float32Array<ArrayBuffer>) => {
        if (this.pending !== job) return;
        job.terminate();
        this.pending = undefined;
        this.enter(index, samples ?? soundscape(index));
      };
      job.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => finish(data);
      job.onerror = job.onmessageerror = () => finish();
      job.postMessage(index);
    } catch {
      this.pending?.terminate();
      this.pending = undefined;
      this.enter(index, soundscape(index));
    }
  }

  private fade() {
    const now = this.context.currentTime;
    if (this.active) {
      transition(this.active.level.gain, 0, now, 0.72);
      this.active.source.stop(now + 0.92);
      this.active = undefined;
    }
  }

  private enter(index: number, samples: Float32Array<ArrayBuffer>) {
    this.fade();
    const now = this.context.currentTime;
    const sound = this.context.createBuffer(1, samples.length, rate);
    sound.copyToChannel(samples, 0);
    const source = this.context.createBufferSource(),
      level = this.context.createGain();
    source.buffer = sound;
    source.loop = true;
    level.gain.value = 0;
    source.connect(level).connect(this.into);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
    };
    this.active = { index, source, level };
    transition(level.gain, 0.87, now, 0.74);
    source.start(now, Math.random() * sound.duration);
  }

  get secret() {
    return this.requested === undefined ? undefined : beds[this.requested].secret;
  }
}
