// Available in both runtimes. Shared code cannot rely on Node or browser globals.
declare function structuredClone<T>(value: T): T;
