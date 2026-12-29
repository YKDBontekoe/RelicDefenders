import { requireRule } from './loot';

/**
 * Capture the registry's own handlers once, keeping the request key out of object property access.
 * The returned lookup throws RuleError for unregistered actions before any mutation or trade lookup.
 */
export function registerActions<T extends object>(handlers: T) {
  const registered = new Map<keyof T, T[keyof T]>();
  for (const name in handlers) {
    if (Object.hasOwn(handlers, name)) registered.set(name, handlers[name]);
  }
  return <K extends keyof T>(type: K): T[K] => {
    const handler = registered.get(type);
    requireRule(typeof handler === 'function', 'Unknown action.');
    // Each entry was copied from the same key. Map.get loses that key-to-handler relationship.
    return handler as T[K];
  };
}
