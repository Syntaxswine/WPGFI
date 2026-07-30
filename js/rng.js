/**
 * js/rng.js — the seeded PRNG.
 *
 * mulberry32: one 32-bit word of state, one multiply-xorshift step, no
 * dependencies, identical output in a browser and in Node. The whole game is
 * reproducible from `state.seed` alone, which is what `tools/playtest.mjs`
 * needs to run 20,000 nights and get the same 20,000 nights tomorrow.
 *
 * PURE and DOM-FREE. Nothing here reads a clock, a global, or `Math.random`.
 *
 * The canonical form is the *step function*: `rng(s) -> {value, next}`.
 * It never writes to anything. Callers own the state word and decide where to
 * put the successor — `js/state.js` puts it back on `state.rngState`, which is
 * the one place in the game that word lives.
 */

/** mulberry32's odd increment. Do not tune; it is the generator. */
const MUL = 0x6d2b79f5;

/** 2^32, as a divisor — turns the uint32 output into a float in [0, 1). */
const TWO32 = 4294967296;

/**
 * One mulberry32 step from a raw uint32 word.
 * @param {number} a0 previous state word
 * @returns {{value: number, next: number}} value in [0,1), next state word
 */
function stepFrom(a0) {
  const a = (a0 + MUL) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / TWO32, next: a >>> 0 };
}

/**
 * Draw one number. Accepts either a game state (reads `.rngState`) or a bare
 * uint32, so tests can drive the generator without building a state.
 *
 * Does NOT mutate. The caller is responsible for storing `next`:
 *
 *   const r = rng(state);
 *   state.rngState = r.next;   // advance
 *
 * @param {{rngState: number}|number} state
 * @returns {{value: number, next: number}} value in [0,1)
 */
export function rng(state) {
  const a = typeof state === 'number' ? state : state && state.rngState;
  return stepFrom((a >>> 0) || 0);
}

/**
 * Integer in [lo, hi], inclusive both ends.
 * @param {{rngState: number}|number} state
 * @param {number} lo
 * @param {number} hi
 * @returns {{value: number, next: number}}
 */
export function randInt(state, lo, hi) {
  const r = rng(state);
  const a = Math.min(lo, hi);
  const b = Math.max(lo, hi);
  return { value: a + Math.floor(r.value * (b - a + 1)), next: r.next };
}

/**
 * Weighted index over an array of non-negative weights. Returns `-1` if the
 * pool is empty or every weight is zero — and in that case does not pretend to
 * have drawn anything (`next` still advances, so callers stay in step).
 *
 * @param {{rngState: number}|number} state
 * @param {number[]} weights
 * @returns {{value: number, next: number}} value is an index into `weights`
 */
export function weightedIndex(state, weights) {
  const r = rng(state);
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    const w = Number(weights[i]);
    if (Number.isFinite(w) && w > 0) total += w;
  }
  if (total <= 0) return { value: -1, next: r.next };

  let roll = r.value * total;
  for (let i = 0; i < weights.length; i++) {
    const w = Number(weights[i]);
    if (!Number.isFinite(w) || w <= 0) continue;
    roll -= w;
    if (roll < 0) return { value: i, next: r.next };
  }
  // Float dust only: hand back the last positive-weight slot.
  for (let i = weights.length - 1; i >= 0; i--) {
    const w = Number(weights[i]);
    if (Number.isFinite(w) && w > 0) return { value: i, next: r.next };
  }
  return { value: -1, next: r.next };
}

/**
 * Classic closure form: `const next = mulberry32(42); next(); next();`
 * Same sequence as repeated `rng()` from the same seed. Convenient where
 * nobody wants to carry the word around (tools, one-off shuffles).
 *
 * @param {number} seed
 * @returns {() => number} float in [0,1)
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    const r = stepFrom(a);
    a = r.next;
    return r.value;
  };
}

/**
 * Small stateful helper for scripts that want convenience over purity.
 * `.state` is readable and writable, so a run can be checkpointed.
 *
 * @param {number} [seed=42]
 */
export function makeRng(seed = 42) {
  let a = seed >>> 0;
  return {
    get state() {
      return a;
    },
    set state(v) {
      a = v >>> 0;
    },
    /** @returns {number} float in [0,1) */
    next() {
      const r = stepFrom(a);
      a = r.next;
      return r.value;
    },
    /** @returns {number} integer in [lo, hi] inclusive */
    int(lo, hi) {
      const r = randInt(a, lo, hi);
      a = r.next;
      return r.value;
    },
    /** @returns {*} a uniformly chosen element, or undefined */
    pick(arr) {
      if (!arr || arr.length === 0) return undefined;
      return arr[this.int(0, arr.length - 1)];
    },
    /** @returns {number} index chosen proportionally to `weights`, or -1 */
    weighted(weights) {
      const r = weightedIndex(a, weights);
      a = r.next;
      return r.value;
    },
  };
}
