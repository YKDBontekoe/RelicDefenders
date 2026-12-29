import { requireRule } from './loot';

/**
 * Resolve a validated action to its registered handler before changing a profile or opening a trade.
 * Reject missing or inherited properties with RuleError even if an internal caller skips parsing.
 */
export function actionHandler<T extends object, K extends keyof T>(handlers: T, type: K): T[K] {
  requireRule(typeof type === 'string' && Object.hasOwn(handlers, type), 'Unknown action.');
  return handlers[type];
}
