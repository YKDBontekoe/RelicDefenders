import { type SampleName, type Wave, renderSample, variations } from './weaponBank';
import { type RecordedBank, recordedGain } from './recordedBank';
import { sampleRate } from './transient';

export interface SoundEvent {
  sample: SampleName;
  /** Recording to prefer over the one named after the sample. */
  recording?: string;
  gain: number;
  pan: number;
  rate: number;
  /** 0 distant, 1 texture, 2 confirmed contact, 3 trigger. */
  priority: 0 | 1 | 2 | 3;
  delay?: number;
  windup?: boolean;
}
/** A cast or defense that is still unpacking after this many seconds is dropped instead of arriving late. */
const patience = 0.12;
const capacity = [7, 14, 20, 24] as const;

export class WeaponAudio {
  private buffers = new Map<SampleName, AudioBuffer[]>();
  private index = new Map<SampleName, number>();
  private active = new Set<AudioBufferSourceNode>();
  private nextPulse = 0;
  private windup?: { source: AudioBufferSourceNode; gain: GainNode };

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bus: AudioNode,
    private readonly room: AudioNode,
    private readonly recorded: RecordedBank,
  ) {}

  /** Prepare the generated effects ahead of use when some recordings could not be downloaded. */
  generate() {
    try {
      const worker = new Worker(new URL('./weaponBank.worker.ts', import.meta.url), {
        type: 'module',
        name: 'Weapon effects',
      });
      worker.onmessage = ({ data }: MessageEvent<Wave | null>) => {
        if (!data) worker.terminate();
        else this.cache(data);
      };
      worker.onerror = worker.onmessageerror = () => worker.terminate();
    } catch {
      // The exact same waveform is available synchronously on first use.
    }
  }

  private cache({ name, variant, data }: Wave) {
    const list = this.buffers.get(name) ?? [];
    if (!list[variant]) {
      const buffer = this.ctx.createBuffer(1, data.length, sampleRate);
      buffer.copyToChannel(data, 0);
      list[variant] = buffer;
      this.buffers.set(name, list);
    }
    return list[variant];
  }

  release() {
    const draw = this.windup;
    if (!draw) return;
    const t = this.ctx.currentTime;
    draw.gain.gain.setTargetAtTime(0, t, 0.004);
    draw.source.stop(t + 0.024);
    this.windup = undefined;
  }
  clear() {
    this.nextPulse = 0;
    this.windup = undefined;
    for (const node of this.active) node.stop();
    this.active.clear();
  }

  /** Leave voices available for personal feedback in a crowded lane. A
   * distant turret can never prevent the player's own discharge. */
  emit(event: SoundEvent) {
    const { sample, recording = sample, gain, priority } = event;
    const { ctx, recorded } = this;
    if (ctx.state === 'closed' || gain < 0.015 || this.active.size >= capacity[priority]) return;
    if (event.windup) this.release();
    if (recorded.holds(recording)) {
      const asked = ctx.currentTime;
      void recorded.unpack(recording).then(
        (clip) => {
          if (clip && ctx.currentTime - asked < patience) this.play(event, clip, recordedGain);
        },
        () => this.play(event, this.generated(sample), 1),
      );
      return;
    }
    const clip = recorded.take(recording) ?? recorded.take(sample);
    if (clip) this.play(event, clip, recordedGain);
    else this.play(event, this.generated(sample), 1);
  }

  private generated(sample: SampleName) {
    const variant = this.index.get(sample) ?? 0;
    this.index.set(sample, (variant + 1) % variations);
    const list = this.buffers.get(sample);
    return list?.[variant] ?? list?.[0] ?? this.cache(renderSample(sample, 0));
  }

  private play(event: SoundEvent, clip: AudioBuffer, makeup: number) {
    const { gain, pan, rate, priority, delay = 0 } = event;
    const ctx = this.ctx;
    const source = ctx.createBufferSource(),
      level = ctx.createGain(),
      stereo = ctx.createStereoPanner();
    source.buffer = clip;
    source.playbackRate.value = rate * (0.952 + Math.random() * 0.096);
    level.gain.value = gain * makeup;
    stereo.pan.value = pan;
    source.connect(level).connect(stereo);
    stereo.connect(this.bus);
    stereo.connect(this.room);
    if (event.windup) this.windup = { source, gain: level };
    this.active.add(source);
    source.onended = () => {
      if (this.windup?.source === source) this.windup = undefined;
      this.active.delete(source);
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
    };
    // A slow frame can submit up to three input ticks at once. Keep the
    // first transient immediate and separate any catch-up shots in audio
    // time instead of adding multiple muzzle cracks on a single sample.
    const now = ctx.currentTime;
    let at = now + delay;
    if (priority === 3 && !event.windup && event.delay == null) {
      at = Math.max(now, Math.min(now + 0.042, this.nextPulse));
      this.nextPulse = at + 0.021;
    }
    source.start(at);
  }
}
