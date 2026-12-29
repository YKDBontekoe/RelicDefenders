import { Pool, type PoolClient } from 'pg';
import { metrics } from './metrics';

type Checkout = Parameters<Pool['connect']>[0];

/** Measure pool acquisition (queue plus connection setup), including timeouts. pg uses callbacks for pool.query and promises for explicit transactions. */
export class GamePool extends Pool {
  override connect(): Promise<PoolClient>;
  override connect(callback: Checkout): void;
  override connect(callback?: Checkout) {
    const start = performance.now();
    const record = () => metrics.checkout(performance.now() - start);
    if (!callback) return super.connect().finally(record);
    super.connect((...args) => {
      record();
      callback(...args);
    });
  }
}
