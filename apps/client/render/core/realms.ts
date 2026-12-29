/** Stable local preference order, shared by input, presentation and ambience. */
export const realms = [
  'The Kingdom',
  'The Ember Citadel',
  'The Frozen North',
  'The Enchanted Grove',
  'The Shattered Void',
  'The Last Stand',
] as const;

export function neighbor(index: number, step: number) {
  return (index + Math.sign(step) + realms.length) % realms.length;
}

export interface RealmView {
  index: number;
  /** Signed progress to the adjacent world, positive when dragging left. */
  slide: number;
  /** Pointer offset in the range −1 to 1. */
  x: number;
  y: number;
  seed: number;
  reaction?: { age: number; target: number };
}

export interface RealmTarget {
  x: number;
  y: number;
  radius: number;
}
