import { createHmac, randomBytes } from 'node:crypto';
import { Mission, type Config } from '../../packages/sim';

/** Create a live attempt. The key stays in this closure. Clients and staged
 * rewards receive only the individual samples needed to reproduce an item. */
export function liveMission(config: Config, readySeconds: number) {
  return new Mission(config, undefined, readySeconds, liveRewards());
}

/** Issue independent, private reward draws for a live simulation. */
export function liveRewards() {
  const secret = randomBytes(32);
  return {
    draw: (event: string) => createHmac('sha256', secret).update(event).digest().readUInt32LE(),
  };
}
