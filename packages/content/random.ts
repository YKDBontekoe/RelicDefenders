/** Mulberry32. Game seed only, never for identities or authorization. */
export function random(seed: number): () => number {
  return sequence(seed);
}

/** Recover a simulation stream at a checkpoint without replaying every draw. */
export function sequence(seed: number) {
  let state = seed | 0;
  const draw = () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(draw, { state: () => state });
}
