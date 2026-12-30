/** Share one download between callers. A failed attempt is forgotten so the next call tries again. */
export function retryable<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () =>
    (pending ??= load().catch((cause: unknown) => {
      pending = undefined;
      throw Error('Part of the game did not load. Check your connection and try again.', { cause });
    }));
}
