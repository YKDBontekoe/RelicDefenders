import { createHmac, randomBytes } from 'node:crypto';
import { Mission, type Config } from '../../packages/sim';

/** Create a live attempt. The key stays in this closure. Clients and staged
 * rewards receive only the individual samples needed to reproduce an item. */
export function liveMission(config: Config, readySeconds: number) {
  const secret = randomBytes(32);
  return new Mission(config, undefined, readySeconds, {
    draw: (event) => createHmac('sha256', secret).update(event).digest().readUInt32LE(),
  });
}
