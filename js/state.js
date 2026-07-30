/**
 * js/state.js — stats, rules, ending resolution.
 *
 * PURE and DOM-FREE. `tools/playtest.mjs` imports this file and runs a night in
 * Node with no browser anywhere. Nothing here touches the DOM, a timer, or
 * `Math.random`.
 *
 * SPEC §2 (state shape), §3 (the three stats), §5 (endings) are implemented
 * here. Where a number below differs from SPEC.md it is because the balance
 * audit found the SPEC draft arithmetically unreachable or inert; every such
 * override carries a comment giving the old value and the reason. SPEC.md
 * itself is untouched and still needs the boss's amendment pass.
 *
 * ---------------------------------------------------------------------------
 * THE SHAPE OF A TURN (`applyChoice`), in order — the order is load-bearing:
 *
 *   1. stillness regen  (before choice deltas, per SPEC §3)
 *   2. choice deltas    (warmth gain carries the ember bonus)
 *   3. the gave-the-dream price
 *   4. clamp warmth + stillness
 *   5. coupling: warmth bleeds integrity, doubled if restless; vitrine tax
 *   6. clamp integrity
 *   7. history, seen, hour++
 *   8. endingFor(), or resolveDawn() when the night is over
 *
 * ---------------------------------------------------------------------------
 * HOUR CONVENTION: `hour` is 0 (prologue), 1..7 (the night), 8 (dawn).
 * `pickEncounter` deals nothing at hour 0 or hour 8 — no encounter declares
 * those hours. The run loop (`js/main.js`) shows the prologue at hour 0 and
 * enters the night by setting `hour` to 1; from there every `applyChoice`
 * advances it by one, and the seventh call lands on 8 and resolves dawn.
 * Do not call `applyChoice` while `hour` is 0 — that buys an eighth turn and
 * every number below is budgeted for seven.
 */

import { weightedIndex } from './rng.js';

// ---------------------------------------------------------------------------
// Tuning. Everything the balance audit moved lives here, with its old value.
// ---------------------------------------------------------------------------

/**
 * SPEC §2 line 70 says `{ warmth: 12, stillness: 88, integrity: 74 }`.
 *
 * warmth 12 -> 16: takes 4 points off a climb the player could not make.
 *   Below 20 the patina still reads as fully green, so the faun looks the same.
 * stillness 88 -> 80: 88 sits 48 points above the notice-floor, which made
 *   stirring free for most of the night. 80 puts spending it in play at hour 1.
 * integrity 74 -> 70: a clean bar; the warm line's ~56-point spend is 80% of it.
 */
export const START = Object.freeze({ warmth: 16, stillness: 80, integrity: 70 });

/**
 * Stillness regen, added at the top of a turn before choice deltas.
 * SPEC §3 line 98: `+4/hour`, unconditional -> `+2/hour`, conditional on the
 * previous turn's net stillness delta being >= 0. At +4 unconditional the stat
 * was a one-way ratchet: +28 of passive recovery over a night meant no
 * `stillness < X` predicate in the roster could ever fire. Now the ceiling on
 * passive recovery is +12 (six eligible turns), and you do not re-settle while
 * you are still moving.
 */
const STILLNESS_REGEN = 2;

/**
 * The coupling — SPEC §3 lines 104-106, "this is the whole game".
 * Was: `if (warmth >= 70) integrity -= ceil((warmth - 60) / 10)`.
 *
 * That version could not bite before hour 5 (from warmth 12 with a +14 cap the
 * earliest reachable warmth at hour 4 is 68, under its own threshold), giving
 * the thesis mechanic a 3-turn window and an 11-point lifetime ceiling — 15% of
 * the integrity bar. It was decoration. 65/55/8 bites from hour 4 and takes
 * 4/turn at warmth 85 (was 3) and 6/turn at 100 (was 4).
 */
const COUPLE_AT = 65; // was 70
const COUPLE_OFFSET = 55; // was 60
const COUPLE_DIVISOR = 8; // was 10

/** Below this stillness the coupling doubles: restless warmth costs double. */
const RESTLESS_AT = 40; // new — gives stillness a tooth on the ending axis

/**
 * The vitrine rule (new). Held at 19 degrees and 50% RH forever, perfectly
 * still, the plaster still gives. Max -7 over a night, never lethal on its own;
 * it exists so that holding absolutely still every turn is not a zero-cost line
 * in a game whose thesis is that stone is dead.
 */
const VITRINE_AT = 90;
const VITRINE_COST = 1;

/**
 * Ember (new; internal — no state-shape and no signature change). The count of
 * consecutive prior turns whose choice warmed you, capped at 4, added to any
 * positive warmth delta. Derived from `history`, never stored.
 *
 * This is what makes `waking` depend on the player rather than on the deal:
 * without it a flawless run could still fall ten points short because
 * `pickEncounter` happened to hand out three cold rooms. Cumulative maximum
 * over a perfect seven-turn night is +18 (0+1+2+3+4+4+4) — and because the
 * streak resets, two cold turns cost you the ending.
 */
const EMBER_CAP = 4;

/**
 * Handing the dream to the girl costs warmth (new). Giving it away is a
 * deliberate exit from the waking race — you spend the heat to hand it over —
 * and it is what keeps `dream-kept` from being the consolation prize for
 * failing at `waking`.
 */
const DREAM_COST = 12;

/**
 * Integrity price of a warm line (new; enforced here as a FLOOR, see
 * `warmPrice`). Without it, integrity is the one stat a player can ignore for
 * seven straight turns: the coupling alone cannot take enough, and every other
 * drain is a `warn: true` catastrophe that SPEC §4 requires the UI to label.
 * A clearly-marked button you can simply not press is not a danger.
 */
const WARM_PRICE_BIG = 6; // choices at warmth >= +14
const WARM_PRICE = 4; // choices at warmth >= +8
const WARM_PRICE_AT = 8;
const WARM_PRICE_BIG_AT = 14;

// Ending thresholds — SPEC §5.
const WAKING_WARMTH = 82; // was 85: unreachable on a cold draw; see ember note
const WAKING_INTEGRITY = 20; // unchanged — `integrity > 20`
const DREAM_MIN = 50; // was 45
const DREAM_MAX = 80; // was 84
// 81 is a deliberate two-point dead zone: with both flags in hand you must
// choose between the secret ending and the great one. You never drift into it.

// Flags the rules themselves know about. Content owns every other flag string.
const FLAG_STOLEN = 'stolen';
const FLAG_RESTORED = 'consented-to-completion';
const FLAG_CHILD = 'witnessed-by-child';
const FLAG_DREAM = 'gave-the-dream';

const NIGHT_START = 1;
const NIGHT_END = 7;
const DAWN = 8;

// ---------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------

/** Finite number or 0. Content typos should not produce NaN stats. */
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** The encounter roster, whether handed the module namespace or a bare array. */
function encountersOf(content) {
  if (!content) return [];
  if (Array.isArray(content)) return content;
  if (Array.isArray(content.ENCOUNTERS)) return content.ENCOUNTERS;
  return [];
}

function findEncounter(content, id) {
  const list = encountersOf(content);
  for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
  return null;
}

function findChoice(encounter, choiceId) {
  const cs = (encounter && encounter.choices) || [];
  for (let i = 0; i < cs.length; i++) if (cs[i] && cs[i].id === choiceId) return cs[i];
  return null;
}

/** Flags stay sorted, unique, append-only (SPEC §2). */
function addFlags(flags, extra) {
  if (!extra || extra.length === 0) return flags.slice();
  const out = flags.slice();
  for (const f of extra) {
    if (typeof f === 'string' && f && !out.includes(f)) out.push(f);
  }
  return out.sort();
}

/**
 * The integrity a warm line must cost, at minimum. Applied as a floor rather
 * than an addition so content may price its own choices harder (or spell the
 * same number out explicitly) without being charged twice.
 */
function warmPrice(rawWarmth) {
  if (rawWarmth >= WARM_PRICE_BIG_AT) return WARM_PRICE_BIG;
  if (rawWarmth >= WARM_PRICE_AT) return WARM_PRICE;
  return 0;
}

/**
 * Did this past turn feed the ember?
 *
 * Reads the *raw* choice effect where content is available, so that a warm line
 * taken at warmth 100 — clamped to a net change of zero — still counts as a
 * warm turn. Falls back to the recorded net delta when it cannot look the
 * choice up. Handing the dream over deliberately breaks the streak.
 */
function wasWarmTurn(entry, content) {
  if (!entry) return false;
  const enc = findEncounter(content, entry.encounterId);
  const choice = enc && findChoice(enc, entry.choiceId);
  if (choice) {
    const fx = choice.effects || {};
    const gaveDream = Array.isArray(fx.flags) && fx.flags.includes(FLAG_DREAM);
    return num(fx.warmth) > 0 && !gaveDream;
  }
  return num(entry.deltas && entry.deltas.warmth) > 0;
}

/** Consecutive warm turns immediately before now, capped. Derived, not stored. */
function emberOf(state, content) {
  const h = state.history || [];
  let n = 0;
  for (let i = h.length - 1; i >= 0 && n < EMBER_CAP; i--) {
    if (!wasWarmTurn(h[i], content)) break;
    n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Exported API — SPEC §2
// ---------------------------------------------------------------------------

/**
 * Clamp to an integer in [lo, hi]. Stats are integers, always (SPEC §2), so the
 * rounding lives here rather than being repeated at every call site.
 *
 * @param {number} n
 * @param {number} [lo=0]
 * @param {number} [hi=100]
 * @returns {number}
 */
export function clamp(n, lo = 0, hi = 100) {
  const v = Number(n);
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

/**
 * A fresh night.
 * @param {number} [seed=42] uint32
 * @returns {object} state
 */
export function newState(seed = 42) {
  const s = seed >>> 0;
  return {
    seed: s,
    rngState: s,
    hour: 0, // prologue; the loop enters the night at 1
    warmth: START.warmth,
    stillness: START.stillness,
    integrity: START.integrity,
    flags: [],
    seen: [],
    history: [],
    ending: null,
  };
}

/**
 * @param {object} state
 * @param {string} flag
 * @returns {boolean}
 */
export function has(state, flag) {
  return !!state && Array.isArray(state.flags) && state.flags.includes(flag);
}

/**
 * Deal the hour's encounter: a weighted pick over everything legal right now.
 *
 * Legal means: this hour is in `hours`, it is unseen (unless `once === false`),
 * its `when` predicate passes, and its weight is positive.
 *
 * This is the ONE function in the module that writes to the state it is given:
 * it advances `state.rngState` in place, exactly as the state shape in SPEC §2
 * specifies ("advanced in place by the rng"). It touches nothing else, and it
 * only advances when there was actually a pool to draw from.
 *
 * @param {object} state
 * @param {object|Array} content the content module (or a bare encounter array)
 * @returns {object|null} the encounter, or null when nothing is legal
 */
export function pickEncounter(state, content) {
  if (!state || state.ending) return null;
  const hour = state.hour;
  if (hour < NIGHT_START || hour > NIGHT_END) return null; // prologue and dawn deal nothing

  const seen = state.seen || [];
  const pool = [];
  const weights = [];

  for (const enc of encountersOf(content)) {
    if (!enc || !enc.id) continue;
    const hours = Array.isArray(enc.hours) ? enc.hours : null;
    if (hours && !hours.includes(hour)) continue;
    const once = enc.once !== false; // default true (SPEC §4)
    if (once && seen.includes(enc.id)) continue;
    if (typeof enc.when === 'function' && !enc.when(state)) continue;
    const w = num(enc.weight === undefined ? 1 : enc.weight);
    if (w <= 0) continue;
    pool.push(enc);
    weights.push(w);
  }

  if (pool.length === 0) return null;

  const r = weightedIndex(state, weights);
  state.rngState = r.next; // the one in-place write
  return r.value >= 0 ? pool[r.value] : null;
}

/**
 * Play one choice. PURE: clones, never mutates the input state.
 *
 * `content` is optional and is used only to read the ember streak out of
 * `history`; without it the streak falls back to the recorded net deltas.
 *
 * Note that `when` on a choice is NOT re-checked here — the layer that offers
 * choices (`js/ui.js`, `tools/playtest.mjs`) is responsible for filtering, and
 * `applyChoice` stays total so a balance instrument can never be crashed by a
 * policy that picks blind.
 *
 * @param {object} state
 * @param {object} encounter
 * @param {string} choiceId
 * @param {object|Array} [content]
 * @returns {{state: object, result: string, deltas: {warmth:number,stillness:number,integrity:number}, ending: string|null, pulse: string|null}}
 */
export function applyChoice(state, encounter, choiceId, content) {
  const zero = { warmth: 0, stillness: 0, integrity: 0 };

  // The run is already over: hand back an untouched clone. A caller bug, but
  // not one worth crashing a 20,000-run sweep over.
  if (state && state.ending) {
    return { state: cloneState(state), result: '', deltas: { ...zero }, ending: state.ending, pulse: null };
  }

  const choice = findChoice(encounter, choiceId);
  if (!choice) {
    throw new Error(
      `applyChoice: no choice "${choiceId}" on encounter "${encounter && encounter.id}"`
    );
  }

  const next = cloneState(state);
  const fx = choice.effects || {};

  // 1. Stillness regen, before choice deltas (SPEC §3). Only if the previous
  //    turn did not move you: you do not re-settle while you are still moving.
  const prev = next.history.length ? next.history[next.history.length - 1] : null;
  if (prev && num(prev.deltas && prev.deltas.stillness) >= 0) {
    next.stillness += STILLNESS_REGEN;
  }

  // 2. Choice deltas. A warm line carries the ember; a cold one breaks it.
  const rawWarmth = num(fx.warmth);
  const ember = rawWarmth > 0 ? emberOf(state, content) : 0;
  next.warmth += rawWarmth + ember;
  next.stillness += num(fx.stillness);

  // Integrity: floor the cost of a warm line. Skipped when the choice *heals*
  // (integrity > 0) — that is the restorer, and SPEC §3 reserves it.
  const rawIntegrity = num(fx.integrity);
  next.integrity +=
    rawIntegrity > 0 ? rawIntegrity : Math.min(rawIntegrity, -warmPrice(rawWarmth));

  // 3. Flags, and the price of the dream. Charged here, from the flag, so the
  //    rule holds no matter how content spells the choice out.
  const gained = Array.isArray(fx.flags) ? fx.flags : [];
  const hadDream = has(state, FLAG_DREAM);
  next.flags = addFlags(next.flags, gained);
  if (!hadDream && next.flags.includes(FLAG_DREAM)) next.warmth -= DREAM_COST;

  // 4. Clamp the two the coupling reads, so it prices the warmth you actually
  //    have rather than an unclamped overshoot.
  next.warmth = clamp(next.warmth);
  next.stillness = clamp(next.stillness);

  // 5. The coupling. Living costs structure (SPEC §3).
  if (next.warmth >= COUPLE_AT) {
    let bleed = Math.ceil((next.warmth - COUPLE_OFFSET) / COUPLE_DIVISOR);
    if (next.stillness < RESTLESS_AT) bleed *= 2; // you cannot be warm and thrashing
    next.integrity -= bleed;
  }
  if (next.stillness >= VITRINE_AT) next.integrity -= VITRINE_COST; // the vitrine rule

  // 6.
  next.integrity = clamp(next.integrity);

  const deltas = {
    warmth: next.warmth - state.warmth,
    stillness: next.stillness - state.stillness,
    integrity: next.integrity - state.integrity,
  };

  // 7. The record, then the clock.
  const encId = (encounter && encounter.id) || null;
  next.history.push({ hour: state.hour, encounterId: encId, choiceId, deltas: { ...deltas } });
  if (encId && !next.seen.includes(encId)) next.seen.push(encId);
  next.hour = clamp(state.hour + 1, 0, DAWN);

  // 8. Early ending, or dawn.
  const ending = next.hour > NIGHT_END ? resolveDawn(next) : endingFor(next);
  next.ending = ending;

  return {
    state: next,
    result: typeof choice.result === 'string' ? choice.result : '',
    deltas,
    ending,
    pulse: pulseFor(choice, deltas, ending),
  };
}

/**
 * Mid-run endings — the three that stop the night where it stands.
 * `dream-kept`, `waking` and `museum` are dawn-only; you have to get there.
 *
 * @param {object} state
 * @returns {string|null}
 */
export function endingFor(state) {
  if (!state) return null;
  if (state.ending) return state.ending;
  if (state.integrity <= 0) return 'shatter'; // always warned first (SPEC §4)
  if (has(state, FLAG_STOLEN)) return 'taken';
  if (has(state, FLAG_RESTORED)) return 'restored';
  return null;
}

/**
 * Dawn. SPEC §5, top to bottom, first match wins.
 *
 * @param {object} state
 * @returns {string} ending id
 */
export function resolveDawn(state) {
  if (state.integrity <= 0) return 'shatter';
  if (has(state, FLAG_STOLEN)) return 'taken';
  if (has(state, FLAG_RESTORED)) return 'restored';

  // dream-kept sits ABOVE waking on purpose: giving the dream away is a choice
  // not to wake, and it has to beat waking on the tiebreak or the fiction
  // inverts. Window narrowed from 45-84 to 50-80 — 45-84 was 40 points wide and
  // centred exactly where an engaged player lands, which made it the
  // consolation prize for falling short of waking. The good ending should not
  // be what you get for failing at the great one.
  if (
    has(state, FLAG_CHILD) &&
    has(state, FLAG_DREAM) &&
    state.warmth >= DREAM_MIN &&
    state.warmth <= DREAM_MAX
  ) {
    return 'dream-kept';
  }

  // waking: 85 -> 82. From START 12 with a +14 cap, 85 needed a mean of +10.43
  // every turn for seven turns with zero cold turns — and the player does not
  // choose the encounter, `pickEncounter` deals it, so a flawless run could
  // lose to the draw. 82, against the new start of 16 and the ember, is
  // reachable on the worst possible draw and unreachable without committing
  // every single hour.
  if (state.warmth >= WAKING_WARMTH && state.integrity > WAKING_INTEGRITY) return 'waking';

  return 'museum';
}

// ---------------------------------------------------------------------------
// Private
// ---------------------------------------------------------------------------

/**
 * Clone. Arrays are copied; history entries are treated as immutable records
 * and shared by reference (nothing in this module ever writes to one).
 */
function cloneState(state) {
  return {
    seed: state.seed,
    rngState: state.rngState,
    hour: state.hour,
    warmth: state.warmth,
    stillness: state.stillness,
    integrity: state.integrity,
    flags: (state.flags || []).slice(),
    seen: (state.seen || []).slice(),
    history: (state.history || []).slice(),
    ending: state.ending,
  };
}

/**
 * `choice.pulse` wins; an explicit `null` means content wants nothing to move.
 * The fallback exists so a roster entry that forgets one still moves the faun:
 * what actually happened, in priority order.
 */
function pulseFor(choice, deltas, ending) {
  if (ending === 'shatter') return 'crack';
  if (typeof choice.pulse === 'string' && choice.pulse) return choice.pulse;
  if (choice.pulse === null) return null;
  if (deltas.integrity < 0) return 'crack';
  if (deltas.warmth > 0) return 'stir';
  if (deltas.stillness > 0) return 'settle';
  return null;
}
