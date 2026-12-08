/**
 * Small deterministic PRNG (mulberry32). The state is a plain number so it can
 * be stored inside the game state and serialized, which keeps combat results
 * reproducible for tests and for the future offline simulation.
 */
export interface Rng {
  /** Returns a float in [0, 1). */
  next(): number;
  /** Current internal state, for persistence. */
  getState(): number;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    getState(): number {
      return state;
    },
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}
