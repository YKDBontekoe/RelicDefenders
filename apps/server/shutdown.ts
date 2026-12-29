import { log } from './log';

/** Close the outbox and rooms before settlements and storage. Always attempt the remaining stages after an earlier failure. */
export async function closeInOrder(stages: (() => Promise<unknown>)[]) {
  let failed = false;
  for (const close of stages) {
    try {
      await close();
    } catch {
      failed = true;
    }
  }
  if (failed) throw Error('Shutdown incomplete.');
}

/** Handle process failures once, omit the exception and signal an unsuccessful exit. Bound cleanup to less than the container grace period. */
export function installShutdown(close: () => Promise<void>) {
  let stopping = false;
  const stop = (fatal?: 'uncaught_exception' | 'unhandled_rejection', error?: unknown) => {
    if (fatal) {
      process.exitCode = 1;
      log(fatal, { error });
    }
    if (stopping) return;
    stopping = true;
    setTimeout(() => {
      log('shutdown_timeout');
      process.exit(1);
    }, 110000).unref();
    void close().catch(() => {
      log('shutdown_error');
      process.exitCode = 1;
    });
  };
  process.once('SIGINT', () => stop());
  process.once('SIGTERM', () => stop());
  process.on('uncaughtException', (error) => stop('uncaught_exception', error));
  process.on('unhandledRejection', (error) => stop('unhandled_rejection', error));
  return stop;
}
