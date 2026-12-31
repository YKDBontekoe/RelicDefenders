import type { Snapshot } from '../../../packages/sim/types';
import { soundFile } from './soundFile';
export type Layer = 'hearth' | 'breeze' | 'fire' | 'siege' | 'omen' | `region${number}`;
type Mix = Partial<Record<Layer, number>>;

/** Only the musical layers share the forty-second clock. The environmental
 * recordings have their own natural cycle to keep the two from repeating together. */
export function soundtrack(s?: Snapshot, home = 0): Mix {
  if (!s || s.phase === 'fortress') {
    const theme: Layer = home > 0 && home <= 10 ? (('region' + (home - 1)) as Layer) : 'hearth';
    return {
      [theme]: 0.85,
      breeze: s?.phase === 'fortress' ? 0.53 : 0.23,
      fire: s?.phase === 'fortress' ? 0.16 : 0.68,
    };
  }
  const base: Layer = `region${s.map}`;
  if (s.phase === 'victory' || s.phase === 'defeat' || s.phase === 'postmatch')
    return { hearth: 0.77, breeze: 0.21 };
  if (s.phase === 'prep') return { [base]: 0.92, breeze: 0.35 };
  const boss = s.enemies.find((e) => e.boss >= 0);
  const phase = boss ? Math.min(3, boss.phase) : -1;
  const pressure = s.enemies.length > 19 || s.objectives.some((o) => o.hit > 0);
  const omen = s.bossIntro > 0 ? 0.83 : phase < 0 ? 0 : 0.46 + 0.11 * phase;
  return {
    [base]: 0.86 - omen * 0.66,
    siege: Math.min(0.76, (pressure ? 0.63 : 0.45) + Math.max(0, phase) * 0.046),
    omen,
    breeze: 0.12,
  };
}
const isAtmosphere = (layer: Layer) => layer === 'breeze' || layer === 'fire';
export const period = (layer: Layer) => (isAtmosphere(layer) ? 25 : 40);
export function transition(param: AudioParam, target: number, now: number, fade = 0.06) {
  // setTargetAtTime continues from the value at the cancellation timestamp.
  param.cancelScheduledValues(now);
  param.setTargetAtTime(target, now, Math.max(fade / 4, 0.003));
}
interface Active {
  source: AudioBufferSourceNode;
  level: GainNode;
  amount: number;
}
export class Ensemble {
  private readonly active = new Map<Layer, Active>();
  private readonly waiting = new Set<Layer>();
  private readonly retries = new Map<Layer, number>();
  private desired: Mix = {};
  private origin: number;
  constructor(
    private readonly context: AudioContext,
    private readonly music: GainNode,
    private readonly ambience: GainNode,
  ) {
    this.origin = context.currentTime;
  }
  update(plan: Mix) {
    this.desired = plan;
    for (const [key, handle] of this.retries) {
      if (plan[key]) continue;
      window.clearTimeout(handle);
      this.retries.delete(key);
    }
    const now = this.context.currentTime;
    for (const [key, track] of this.active) {
      const amount = plan[key] ?? 0;
      if (amount === track.amount) continue;
      track.amount = amount;
      transition(track.level.gain, amount, now, 1.05);
      if (!amount) {
        this.active.delete(key);
        track.source.stop(now + 1.6);
      }
    }
    for (const key of Object.keys(plan) as Layer[]) {
      if (!plan[key] || this.active.has(key) || this.waiting.has(key) || this.retries.has(key)) continue;
      this.waiting.add(key);
      void this.begin(key)
        .catch(() => {
          if (!this.desired[key]) return;
          const retry = window.setTimeout(() => {
            this.retries.delete(key);
            this.update(this.desired);
          }, 30000);
          this.retries.set(key, retry);
        })
        .finally(() => this.waiting.delete(key));
    }
  }
  private async begin(key: Layer) {
    const c = this.context;
    const response = await fetch(soundFile(`audio/${key}.mp3`), { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw Error('Missing audio');
    const data = await response.arrayBuffer();
    if (!this.desired[key]) return;
    const buffer = await c.decodeAudioData(data);
    const amount = this.desired[key];
    if (!amount) return;
    const source = c.createBufferSource(),
      level = c.createGain();
    level.gain.value = 0;
    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = Math.min(buffer.duration, period(key));
    source.connect(level).connect(isAtmosphere(key) ? this.ambience : this.music);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
    };
    // Asynchronous arrivals seek to the common clock, even after a boss
    // introduction or a region change during a party vote.
    const start = c.currentTime + 0.035;
    source.start(start, (start - this.origin) % source.loopEnd);
    transition(level.gain, amount, start, 1.25);
    this.active.set(key, { source, level, amount });
  }
}
