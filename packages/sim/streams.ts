import { random } from '../content/random';

/** Map a domain-separated reward event to an unsigned 32-bit sample. Never part of Config. */
type RewardDraw = (event: string) => number;

/** Authority-only inputs. Live rooms inject a fresh keyed function for each mission. */
export interface RewardInputs {
  draw?: RewardDraw;
  copies?: 0 | 1 | 5;
  /** Optional offline counter after excluding summons and training. */
  onKill?: (wave: number, boss: number, elite: boolean) => void;
}

// Standalone balance and replay harnesses have no server or private key.
function replayDraw(seed: number, run: string): RewardDraw {
  return (event) => {
    let n = seed;
    for (const c of run + '/' + event) n = Math.imul(n ^ c.charCodeAt(0), 0x01000193);
    return Math.floor(random(n)() * 2 ** 32);
  };
}

/** Keep all battlefield randomness separate from reward events. Each purpose and
 * recipient has its own key space. Formations can be recomputed in preparation. */
export function missionStreams(seed: number, run: string, draw = replayDraw(seed, run)) {
  const keyed =
    (stream: string) =>
    (purpose: string, player: string, event: number, index = 0) =>
      draw(JSON.stringify([stream, purpose, player, event, index]));
  return {
    combat: random(seed),
    spawning: random(seed ^ 0x7d37e3ab),
    forecast: (wave: number, map: number) => random((seed + 583 * wave + 61 * map) >>> 0),
    /** One seed for the whole run, so a forecast can be rebuilt without advancing a stream. */
    bosses: () => random(seed ^ 0x2b9d41),
    route: (stage: number) => random(seed ^ ((stage + 1) * 283)),
    journey: (stage: number) => random(seed ^ ((stage + 1) * 0x51f3a7)),
    equipment: keyed('equipment'),
    secondary: keyed('secondary'),
    carrier: keyed('carrier'),
    boon: keyed('boon'),
    stop: keyed('stop'),
    core: keyed('core'),
  };
}
