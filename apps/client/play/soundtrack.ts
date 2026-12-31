import type { Snapshot } from '../../../packages/sim/types';
import { bar, seconds, type Piece } from './scoreClock';
import { soundFile } from './soundFile';
export type Layer = Piece | 'breeze' | 'fire';
type Mix = Partial<Record<Layer, number>>;

/** How hard the fight is, from 0 for a skirmish to 3 for a crowd at a core that is falling. */
export function battleHeat(s: Snapshot) {
  const crowd = s.enemies.length > 35 ? 2 : s.enemies.length > 13 ? 1 : 0;
  const danger = s.objectives.some((o) => o.hit > 0 || o.hp < o.maxHp * 0.35);
  return crowd + (danger ? 1 : 0);
}
/** Follow a rising fight at once and a calmer one slowly, so the band does not leave between two packs. */
export class Momentum {
  private heat = 0;
  private busy = -Infinity;
  /** `now` is in seconds. */
  follow(heat: number, now: number) {
    if (heat >= this.heat) this.busy = now;
    if (heat > this.heat) this.heat = heat;
    else if (now - this.busy > 7) {
      this.heat = Math.max(0, this.heat - 1);
      this.busy = now;
    }
    return this.heat;
  }
  rest() {
    this.heat = 0;
  }
}
const drive = [0.65, 0.82, 0.92, 1],
  brass = [0, 0, 0.62, 0.92];

/** Only the layers of one theme share a clock. The environmental recordings have
 * their own natural cycle to keep them from repeating together. */
export function soundtrack(s?: Snapshot, home = 0, heat = s ? battleHeat(s) : 0): Mix {
  if (!s || s.phase === 'fortress') {
    const theme: Layer = home > 0 && home <= 10 ? `region${home - 1}` : 'hearth';
    return {
      [theme]: 0.85,
      breeze: s?.phase === 'fortress' ? 0.53 : 0.23,
      fire: s?.phase === 'fortress' ? 0.16 : 0.68,
    };
  }
  if (s.phase === 'victory' || s.phase === 'postmatch') return { victory: 0.85, hearth: 0.77, breeze: 0.21 };
  if (s.phase === 'defeat') return { defeat: 0.85, hearth: 0.77, breeze: 0.21 };
  const base: Layer = `region${s.map}`;
  if (s.phase === 'prep') return { [base]: 0.95, breeze: 0.35 };
  const boss = s.enemies.find((e) => e.boss >= 0);
  if (boss || s.bossIntro > 0) {
    const phase = s.bossIntro > 0 || !boss ? 0 : Math.min(3, boss.phase);
    return { boss: 0.86 + 0.03 * phase, 'boss-fury': [0, 0.45, 0.7, 0.9][phase], breeze: 0.12 };
  }
  return {
    [base]: 0.86,
    [`${base}-battle`]: drive[heat],
    [`${base}-peak`]: brass[heat],
    breeze: 0.12,
  };
}
/** Files to download while there is still time, so the drums are ready when the gates open. */
export function upcoming(s?: Snapshot): Layer[] {
  if (s?.phase === 'prep') return [`region${s.map}-battle`];
  return s?.phase === 'combat' ? [`region${s.map}-peak`, 'boss'] : [];
}
const isAtmosphere = (layer: Layer) => layer === 'breeze' || layer === 'fire';
const isEnding = (layer: Layer) => layer === 'victory' || layer === 'defeat';
export const period = (layer: Layer) => (layer === 'breeze' || layer === 'fire' ? 25 : seconds(layer));
/** Music files repeat a moment of the loop on both sides, so the seam survives any decoder's padding. */
export const margin = 0.1;
/** Layers of one theme start together and stay together. */
const theme = (layer: Layer) => layer.split('-')[0];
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
  private readonly origins = new Map<string, number>();
  private readonly warmed = new Set<Layer>();
  /** Endings that already played in the current plan. */
  private readonly finished = new Set<Layer>();
  private desired: Mix = {};
  constructor(
    private readonly context: AudioContext,
    private readonly music: GainNode,
    private readonly ambience: GainNode,
  ) {}
  /** Fetch into the browser cache without decoding, which would hold the memory of a playing layer. */
  warm(layers: Layer[]) {
    for (const key of layers) {
      if (this.warmed.has(key) || this.active.has(key)) continue;
      this.warmed.add(key);
      fetch(soundFile(`audio/${key}.mp3`), { signal: AbortSignal.timeout(20000) })
        .then((r) => r.arrayBuffer())
        .catch(() => this.warmed.delete(key));
    }
  }
  update(plan: Mix) {
    this.desired = plan;
    const planned = Object.keys(plan) as Layer[];
    // An empty plan only means muted or hidden. Do not repeat the fanfare on return.
    if (planned.length) for (const key of this.finished) if (!plan[key]) this.finished.delete(key);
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
      // A layer joins or leaves its theme on the beat. A change of theme does not wait.
      const stays = planned.some((k) => plan[k] && theme(k) === theme(key));
      const at = stays ? this.nextBeat(key, now) : now;
      transition(track.level.gain, amount, at, 1.05);
      if (!amount) {
        this.active.delete(key);
        if (isEnding(key)) this.finished.add(key);
        track.source.stop(at + 1.6);
      }
    }
    for (const key of planned) {
      if (
        !plan[key] ||
        this.finished.has(key) ||
        this.active.has(key) ||
        this.waiting.has(key) ||
        this.retries.has(key)
      )
        continue;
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
    source.connect(level).connect(isAtmosphere(key) ? this.ambience : this.music);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      if (this.active.get(key)?.source !== source) return;
      this.active.delete(key);
      this.finished.add(key);
    };
    const now = c.currentTime + 0.035;
    if (isEnding(key)) {
      source.start(now, margin);
      level.gain.setValueAtTime(amount, now);
      this.active.set(key, { source, level, amount });
      return;
    }
    const edge = isAtmosphere(key) ? 0 : margin,
      length = period(key);
    source.loop = true;
    source.loopStart = edge;
    source.loopEnd = Math.min(buffer.duration, edge + length);
    // The camp theme waits for the last chord of a victory or defeat.
    const ending = (Object.keys(this.desired) as Layer[]).find((k) => isEnding(k) && !this.finished.has(k));
    const start = ending && !isAtmosphere(key) ? now + period(ending) - 4 : now;
    // Late arrivals join the clock of their theme. The first layer starts it from the top.
    if (!this.continues(key)) this.origins.set(theme(key), start);
    const passed = Math.max(0, start - this.origins.get(theme(key))!);
    source.start(start, edge + (passed % length));
    transition(level.gain, amount, passed ? this.nextBeat(key, start) : start, 1.25);
    this.active.set(key, { source, level, amount });
  }
  private continues(key: Layer) {
    return [...this.active].some(([k, track]) => track.amount > 0 && theme(k) === theme(key));
  }
  /** The next half bar of the theme. */
  private nextBeat(key: Layer, now: number) {
    if (isAtmosphere(key) || isEnding(key)) return now;
    const half = bar(key) / 2,
      passed = now - (this.origins.get(theme(key)) ?? now);
    return passed < 0 ? now : now + half - (passed % half);
  }
}
