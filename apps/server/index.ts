import { log } from './log';
import { installShutdown } from './shutdown';

let close: (() => Promise<void>) | undefined;
const controller = new AbortController();
const stop = installShutdown(async () => {
  controller.abort();
  await close?.();
});

try {
  const { start } = await import('./startup');
  if (!controller.signal.aborted)
    await start((cleanup) => {
      close = cleanup;
    }, controller.signal);
} catch {
  if (!controller.signal.aborted) {
    log('startup_error');
    process.exitCode = 1;
    stop();
  }
}
