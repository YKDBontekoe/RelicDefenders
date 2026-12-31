/** Safe player-facing rejection. Never wrap database or provider errors here. */
export class RuleError extends Error {
  constructor(
    message: string,
    readonly statusCode = 400,
    readonly code = 'RULE',
  ) {
    super(message);
  }
}
/** Throws RuleError on a falsy condition. Supply only text safe to show to the player. */
export function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message);
}
