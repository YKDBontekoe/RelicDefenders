import { requireRule } from './loot';

/**
 * Capture the registry's own handlers once. Match the request against the registered names before
 * returning a function. Unknown actions throw RuleError before mutation or trade lookup.
 */
export function registerActions<T extends object>(handlers: T) {
  const entries: [string, unknown][] = Object.entries(handlers);
  return <K extends keyof T>(type: K): T[K] => {
    const entry = entries.find(([name]) => name === type);
    requireRule(entry && typeof entry[1] === 'function', 'Unknown action.');
    // Object.entries loses the connection between each name and its handler type.
    return entry[1] as T[K];
  };
}
