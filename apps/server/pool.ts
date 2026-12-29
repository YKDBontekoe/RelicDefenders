import { Pool, type PoolClient, type PoolConfig } from 'pg';
import { metrics } from './metrics';
import { measure } from './observability/measurements';
import { queryTimer } from './observability/tracing';

type Checkout = Parameters<Pool['connect']>[0];

function instrument(client: PoolClient) {
  // pg.Pool.query uses callback-style client.query, while Drizzle transactions
  // await promises. Install once per connection and preserve both overloads.
  client.query = new Proxy(client.query, {
    apply(target, receiver, args) {
      const finish = queryTimer();
      const last = args.length - 1;
      const callback = args[last];
      if (typeof callback === 'function') {
        args[last] = function (this: unknown, ...results: unknown[]) {
          finish(!!results[0]);
          return Reflect.apply(callback, this, results);
        };
      }
      try {
        const result = Reflect.apply(target, receiver, args);
        if (result instanceof Promise) {
          return result.then(
            (rows) => {
              finish(false);
              return rows;
            },
            (error) => {
              finish(true);
              throw error;
            },
          );
        }
        return result;
      } catch (error) {
        finish(true);
        throw error;
      }
    },
  });
}

/** Measure pool acquisition (queue plus connection setup), including timeouts. pg uses callbacks for pool.query and promises for explicit transactions. */
export class GamePool extends Pool {
  constructor(config?: PoolConfig) {
    super(config);
    this.on('connect', instrument);
  }

  override connect(): Promise<PoolClient>;
  override connect(callback: Checkout): void;
  override connect(callback?: Checkout) {
    const start = performance.now();
    const record = (error?: unknown) => {
      metrics.checkout(performance.now() - start);
      if (error) measure.dbFailure.record(1, { stage: 'connect' });
    };
    if (!callback)
      return super.connect().then(
        (client) => {
          record();
          return client;
        },
        (error) => {
          record(error);
          throw error;
        },
      );
    super.connect((...args) => {
      record(args[0]);
      callback(...args);
    });
  }
}
