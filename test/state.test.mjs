/**
 * test/state.test.mjs — the rules. SPEC §2, §3, §5, §10.
 *
 * These tests describe BEHAVIOUR, never the private constants, so a balance
 * pass can move a number without a test going red for the wrong reason. Where a
 * threshold is asserted it is asserted as a boundary pair (just under / just
 * over), which is the thing a player can actually feel.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  START, newState, clamp, has, pickEncounter, applyChoice, resolveDawn, endingFor,
} from '../js/state.js';

// ---------------------------------------------------------------------------
// fixtures
// ---------------------------------------------------------------------------

/** A one-choice encounter with exactly the effects asked for. */
function enc(effects, extra = {}) {
  return {
    id: 'fixture',
    cast: 'self',
    hours: [1, 2, 3, 4, 5, 6, 7],
    weight: 1,
    title: 'Fixture',
    text: 'x',
    choices: [{
      id: 'go', label: 'go', hint: 'a hint', warn: false,
      effects, result: 'r', ...extra,
    }],
  };
}

/** A state at exactly the stats given, mid-night, with nothing in its history. */
function at({ warmth = 0, stillness = 60, integrity = 60, hour = 3, flags = [] } = {}) {
  return { ...newState(1), warmth, stillness, integrity, hour, flags: flags.slice() };
}

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

// ---------------------------------------------------------------------------
// state shape
// ---------------------------------------------------------------------------

test('newState matches the canonical shape (SPEC §2)', () => {
  const s = newState(42);
  assert.deepEqual(Object.keys(s).sort(), [
    'ending', 'flags', 'history', 'hour', 'integrity', 'rngState', 'seed', 'seen', 'stillness', 'warmth',
  ]);
  assert.equal(s.seed, 42);
  assert.equal(s.rngState, 42);
  assert.equal(s.hour, 0, 'hour 0 is the prologue');
  assert.equal(s.ending, null);
  assert.deepEqual(s.flags, []);
  assert.deepEqual(s.seen, []);
  assert.deepEqual(s.history, []);
  assert.equal(s.warmth, START.warmth);
  assert.equal(s.stillness, START.stillness);
  assert.equal(s.integrity, START.integrity);
});

test('newState is JSON-serialisable (flags and seen are arrays, not Sets)', () => {
  const s = newState(7);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  assert.ok(Array.isArray(s.flags) && Array.isArray(s.seen));
});

test('newState defaults to seed 42 and coerces to uint32', () => {
  assert.equal(newState().seed, 42);
  assert.equal(newState(-1).seed, 4294967295);
});

test('START is frozen and inside 0..100', () => {
  assert.ok(Object.isFrozen(START));
  for (const k of ['warmth', 'stillness', 'integrity']) {
    assert.ok(START[k] >= 0 && START[k] <= 100, `${k} out of range`);
  }
});

test('has() is total', () => {
  assert.equal(has(at({ flags: ['stolen'] }), 'stolen'), true);
  assert.equal(has(at(), 'stolen'), false);
  assert.equal(has(null, 'stolen'), false);
  assert.equal(has({}, 'stolen'), false);
});

// ---------------------------------------------------------------------------
// clamp — SPEC §2 "stats are integers, always clamped to 0..100"
// ---------------------------------------------------------------------------

test('clamp holds the 0..100 rails', () => {
  assert.equal(clamp(-5), 0);
  assert.equal(clamp(0), 0);
  assert.equal(clamp(100), 100);
  assert.equal(clamp(1e9), 100);
});

test('clamp rounds to an integer', () => {
  assert.equal(clamp(3.4), 3);
  assert.equal(clamp(3.6), 4);
  assert.ok(Number.isInteger(clamp(12.5)));
});

test('clamp takes explicit bounds and survives rubbish', () => {
  assert.equal(clamp(50, 10, 40), 40);
  assert.equal(clamp(5, 10, 40), 10);
  assert.equal(clamp(NaN), 0);
  assert.equal(clamp(undefined, 3, 9), 3);
  assert.equal(clamp(Infinity, 3, 9), 3);
});

test('every stat a choice can produce is clamped', () => {
  const hot = applyChoice(at({ warmth: 95, stillness: 95, integrity: 95 }),
    enc({ warmth: +50, stillness: +50, integrity: +50 }), 'go');
  assert.equal(hot.state.warmth, 100);
  assert.equal(hot.state.stillness, 100);
  assert.ok(hot.state.integrity <= 100);

  const cold = applyChoice(at({ warmth: 5, stillness: 5, integrity: 5 }),
    enc({ warmth: -50, stillness: -50, integrity: -50 }), 'go');
  assert.equal(cold.state.warmth, 0);
  assert.equal(cold.state.stillness, 0);
  assert.equal(cold.state.integrity, 0);
});

// ---------------------------------------------------------------------------
// applyChoice — purity. SPEC §2: "NEW object, never mutated in place".
// ---------------------------------------------------------------------------

test('applyChoice does not mutate the state it is given', () => {
  const before = at({ warmth: 40, stillness: 50, integrity: 50 });
  const snapshot = JSON.stringify(before);
  const res = applyChoice(before, enc({ warmth: +8, stillness: -4, integrity: -2, flags: ['x'] }), 'go');
  assert.equal(JSON.stringify(before), snapshot, 'the input state changed');
  assert.notEqual(res.state, before, 'a new object must come back');
});

test('applyChoice runs against a deep-frozen input', () => {
  const before = deepFreeze(at({ warmth: 40 }));
  const res = applyChoice(before, enc({ warmth: +6, flags: ['a', 'b'] }), 'go');
  assert.equal(before.flags.length, 0);
  assert.deepEqual(res.state.flags, ['a', 'b']);
});

test('applyChoice copies the arrays rather than sharing them', () => {
  const before = at();
  const res = applyChoice(before, enc({ warmth: +1 }), 'go');
  assert.notEqual(res.state.flags, before.flags);
  assert.notEqual(res.state.seen, before.seen);
  assert.notEqual(res.state.history, before.history);
});

test('applyChoice returns the whole contracted envelope', () => {
  const res = applyChoice(at(), enc({ warmth: +4 }, { pulse: 'stir' }), 'go');
  assert.deepEqual(Object.keys(res).sort(), ['deltas', 'ending', 'pulse', 'result', 'state']);
  assert.deepEqual(Object.keys(res.deltas).sort(), ['integrity', 'stillness', 'warmth']);
  assert.equal(res.result, 'r');
  assert.equal(res.pulse, 'stir');
  assert.equal(typeof res.ending === 'string' || res.ending === null, true);
});

test('applyChoice throws on an unknown choice id', () => {
  assert.throws(() => applyChoice(at(), enc({ warmth: 0 }), 'nope'), /no choice/);
});

test('applyChoice on a finished run is a no-op clone', () => {
  const done = { ...at(), ending: 'museum' };
  const res = applyChoice(done, enc({ warmth: +40 }), 'go');
  assert.equal(res.ending, 'museum');
  assert.deepEqual(res.deltas, { warmth: 0, stillness: 0, integrity: 0 });
  assert.equal(res.state.warmth, done.warmth);
});

// ---------------------------------------------------------------------------
// the clock
// ---------------------------------------------------------------------------

test('applyChoice advances the hour by exactly one, and records the turn', () => {
  const res = applyChoice(at({ hour: 3 }), enc({ warmth: +2 }), 'go');
  assert.equal(res.state.hour, 4);
  assert.equal(res.state.history.length, 1);
  assert.deepEqual(res.state.history[0].hour, 3, 'the record is stamped with the hour played');
  assert.equal(res.state.history[0].encounterId, 'fixture');
  assert.equal(res.state.history[0].choiceId, 'go');
  assert.deepEqual(res.state.seen, ['fixture']);
});

test('seven choices from hour 1 land on dawn and resolve', () => {
  let s = { ...newState(3), hour: 1 };
  for (let i = 0; i < 7; i++) {
    assert.equal(s.ending, null, `run ended early at hour ${s.hour}`);
    s = applyChoice(s, enc({ warmth: 0, stillness: 0, integrity: 0 }, { id: 'go' }), 'go').state;
  }
  assert.equal(s.hour, 8);
  assert.ok(s.ending, 'the seventh choice must resolve the night');
});

// ---------------------------------------------------------------------------
// the coupling — SPEC §3, "this is the whole game, do not soften it"
// ---------------------------------------------------------------------------

test('warmth above the coupling threshold bleeds integrity; below it does not', () => {
  // The same choice, the same integrity cost, at two warmths. The difference is
  // the coupling and nothing else.
  const cool = applyChoice(at({ warmth: 40, stillness: 60, integrity: 80 }), enc({ warmth: +10 }), 'go');
  const hot = applyChoice(at({ warmth: 60, stillness: 60, integrity: 80 }), enc({ warmth: +10 }), 'go');
  assert.ok(hot.deltas.integrity < cool.deltas.integrity,
    `hot ${hot.deltas.integrity} should cost more than cool ${cool.deltas.integrity}`);
});

test('the coupling gets steeper the warmer you are', () => {
  const bleedAt = (w) => {
    const before = at({ warmth: w, stillness: 60, integrity: 90 });
    return applyChoice(before, enc({ warmth: 0, stillness: 0, integrity: 0 }), 'go').deltas.integrity;
  };
  assert.equal(bleedAt(40), 0, 'a cold fragment pays nothing');
  const mid = bleedAt(70);
  const top = bleedAt(100);
  assert.ok(mid < 0, 'warmth 70 must cost something');
  assert.ok(top < mid, `warmth 100 (${top}) must cost more than warmth 70 (${mid})`);
});

test('the coupling reads the clamped warmth, not the overshoot', () => {
  // The same choice (so the same warm-line price) taken from two different
  // warmths that both land on 100. The coupling must price the 100 it can see,
  // not the 109 it was handed.
  const a = applyChoice(at({ warmth: 90, stillness: 60, integrity: 90 }), enc({ warmth: +10 }), 'go');
  const b = applyChoice(at({ warmth: 99, stillness: 60, integrity: 90 }), enc({ warmth: +10 }), 'go');
  assert.equal(a.state.warmth, 100);
  assert.equal(b.state.warmth, 100);
  assert.equal(a.state.integrity, b.state.integrity,
    'two routes to warmth 100 must be charged the same');
});

test('restlessness doubles the price of being warm', () => {
  const settled = applyChoice(at({ warmth: 90, stillness: 60, integrity: 90 }), enc({ warmth: 0 }), 'go');
  const thrashing = applyChoice(at({ warmth: 90, stillness: 10, integrity: 90 }), enc({ warmth: 0 }), 'go');
  assert.ok(thrashing.deltas.integrity < settled.deltas.integrity,
    'warm and restless must cost more than warm and settled');
});

test('integrity only ever falls, except where a choice heals it', () => {
  const heal = applyChoice(at({ warmth: 20, integrity: 40 }), enc({ warmth: +3, integrity: +8 }), 'go');
  assert.ok(heal.deltas.integrity > 0, 'the restorer is the one healing spot (SPEC §3)');

  const warm = applyChoice(at({ warmth: 20, integrity: 40 }), enc({ warmth: +11, integrity: 0 }), 'go');
  assert.ok(warm.deltas.integrity < 0, 'a warm line must cost structure even at low warmth');
});

test('a healing choice is exempt from the warm-line price', () => {
  const r = applyChoice(at({ warmth: 10, stillness: 60, integrity: 40 }),
    enc({ warmth: +14, integrity: +8 }), 'go');
  assert.equal(r.deltas.integrity, +8, 'the floor must not eat the restorer');
});

// ---------------------------------------------------------------------------
// stillness
// ---------------------------------------------------------------------------

test('stillness regenerates between turns, but only after a settled one', () => {
  const settled = { ...at({ stillness: 50 }), history: [{ hour: 2, encounterId: 'a', choiceId: 'b', deltas: { warmth: 0, stillness: +4, integrity: 0 } }] };
  const moving = { ...at({ stillness: 50 }), history: [{ hour: 2, encounterId: 'a', choiceId: 'b', deltas: { warmth: 0, stillness: -6, integrity: 0 } }] };
  const a = applyChoice(settled, enc({ stillness: 0 }), 'go');
  const b = applyChoice(moving, enc({ stillness: 0 }), 'go');
  assert.ok(a.deltas.stillness > 0, 'a settled turn should let you settle further');
  assert.equal(b.deltas.stillness, 0, 'you do not re-settle while you are still moving');
});

test('being perfectly still is not free', () => {
  const r = applyChoice(at({ warmth: 0, stillness: 95, integrity: 90 }), enc({ stillness: +2 }), 'go');
  assert.ok(r.deltas.integrity < 0, 'the vitrine still takes something (SPEC thesis: stone is dead)');
});

// ---------------------------------------------------------------------------
// flags
// ---------------------------------------------------------------------------

test('flags are appended, sorted and unique', () => {
  let s = at();
  s = applyChoice(s, enc({ flags: ['zebra', 'alpha'] }), 'go').state;
  assert.deepEqual(s.flags, ['alpha', 'zebra']);
  s = applyChoice(s, enc({ flags: ['alpha', 'mid'] }), 'go').state;
  assert.deepEqual(s.flags, ['alpha', 'mid', 'zebra']);
});

test('giving the dream away costs warmth, once, charged from the flag', () => {
  const give = applyChoice(at({ warmth: 70, stillness: 60, integrity: 90 }),
    enc({ warmth: 0, flags: ['gave-the-dream'] }), 'go');
  assert.ok(give.deltas.warmth < 0, 'handing it over must cool you');

  // Already given: the price is not charged a second time.
  const again = applyChoice({ ...at({ warmth: 70, stillness: 60, integrity: 90 }), flags: ['gave-the-dream'] },
    enc({ warmth: 0, flags: ['gave-the-dream'] }), 'go');
  assert.equal(again.deltas.warmth, 0);
});

// ---------------------------------------------------------------------------
// endings — SPEC §5, resolution order is top to bottom, first match wins
// ---------------------------------------------------------------------------

test('resolveDawn: shatter outranks everything', () => {
  const s = at({ warmth: 90, integrity: 0, flags: ['stolen', 'consented-to-completion', 'witnessed-by-child', 'gave-the-dream'] });
  assert.equal(resolveDawn(s), 'shatter');
});

test('resolveDawn: taken outranks restored', () => {
  assert.equal(resolveDawn(at({ integrity: 50, flags: ['stolen', 'consented-to-completion'] })), 'taken');
});

test('resolveDawn: restored outranks dream-kept and waking', () => {
  const s = at({ warmth: 70, integrity: 50, flags: ['consented-to-completion', 'witnessed-by-child', 'gave-the-dream'] });
  assert.equal(resolveDawn(s), 'restored');
  assert.equal(resolveDawn(at({ warmth: 95, integrity: 50, flags: ['consented-to-completion'] })), 'restored');
});

test('resolveDawn: dream-kept outranks waking, and needs both flags plus the window', () => {
  const both = ['witnessed-by-child', 'gave-the-dream'];
  const inWindow = at({ warmth: 70, integrity: 50, flags: both });
  assert.equal(resolveDawn(inWindow), 'dream-kept');

  // dream-kept sits above waking in the table: raise warmth until waking's own
  // condition is met and dream-kept must still be the answer while the window
  // holds. (The two windows do not overlap by design; this asserts the ORDER.)
  assert.equal(resolveDawn(at({ warmth: 70, integrity: 90, flags: both })), 'dream-kept');

  assert.equal(resolveDawn(at({ warmth: 70, integrity: 50, flags: ['witnessed-by-child'] })), 'museum',
    'one flag is not enough');
  assert.equal(resolveDawn(at({ warmth: 70, integrity: 50, flags: ['gave-the-dream'] })), 'museum',
    'one flag is not enough');
  assert.equal(resolveDawn(at({ warmth: 10, integrity: 50, flags: both })), 'museum',
    'too cold for the window');
  assert.equal(resolveDawn(at({ warmth: 100, integrity: 50, flags: both })), 'waking',
    'above the window it is the other ending');
});

test('resolveDawn: waking wants heat AND something left to hold it', () => {
  const hotSound = at({ warmth: 100, integrity: 60 });
  assert.equal(resolveDawn(hotSound), 'waking');
  assert.equal(resolveDawn(at({ warmth: 100, integrity: 1 })), 'museum',
    'a fragment too far gone does not wake, it just persists');
  assert.equal(resolveDawn(at({ warmth: 0, integrity: 60 })), 'museum');
});

test('resolveDawn: waking has a floor, and it is a boundary not a slope', () => {
  const wake = (w) => resolveDawn(at({ warmth: w, integrity: 60 }));
  let edge = -1;
  for (let w = 0; w <= 100; w++) if (wake(w) === 'waking') { edge = w; break; }
  assert.ok(edge > 0 && edge <= 100, 'waking must be reachable at some warmth');
  assert.equal(wake(edge - 1), 'museum');
  for (let w = edge; w <= 100; w++) assert.equal(wake(w), 'waking', `warmth ${w} fell out of waking`);
});

test('resolveDawn: museum is the default', () => {
  assert.equal(resolveDawn(at({ warmth: 30, stillness: 50, integrity: 50 })), 'museum');
});

test('endingFor reports only the three that stop the night', () => {
  assert.equal(endingFor(at({ integrity: 0 })), 'shatter');
  assert.equal(endingFor(at({ flags: ['stolen'] })), 'taken');
  assert.equal(endingFor(at({ flags: ['consented-to-completion'] })), 'restored');
  assert.equal(endingFor(at({ warmth: 100, integrity: 90 })), null, 'waking is dawn-only');
  assert.equal(endingFor(at({ warmth: 70, flags: ['witnessed-by-child', 'gave-the-dream'] })), null,
    'dream-kept is dawn-only');
  assert.equal(endingFor(at({ warmth: 30 })), null);
  assert.equal(endingFor(null), null);
});

test('endingFor and resolveDawn agree on the order of the three early ones', () => {
  for (const s of [
    at({ integrity: 0, flags: ['stolen'] }),
    at({ flags: ['stolen', 'consented-to-completion'] }),
    at({ integrity: 0, flags: ['consented-to-completion'] }),
  ]) {
    assert.equal(endingFor(s), resolveDawn(s));
  }
});

test('a shattering choice ends the run there and then, with a crack', () => {
  const res = applyChoice(at({ warmth: 20, integrity: 4, hour: 2 }), enc({ integrity: -20 }, { warn: true }), 'go');
  assert.equal(res.state.integrity, 0);
  assert.equal(res.ending, 'shatter');
  assert.equal(res.pulse, 'crack');
  assert.equal(res.state.hour, 3, 'the hour still ticks over');
});

// ---------------------------------------------------------------------------
// pickEncounter — the one function that writes to state (SPEC §2)
// ---------------------------------------------------------------------------

const roster = [
  { id: 'a', hours: [1, 2], weight: 1, title: 'A', text: 't', choices: [] },
  { id: 'b', hours: [2, 3], weight: 1, title: 'B', text: 't', choices: [] },
  { id: 'c', hours: [2], weight: 1, when: (s) => s.warmth > 50, title: 'C', text: 't', choices: [] },
];

test('pickEncounter deals nothing at the prologue or at dawn', () => {
  assert.equal(pickEncounter({ ...newState(1), hour: 0 }, roster), null);
  assert.equal(pickEncounter({ ...newState(1), hour: 8 }, roster), null);
});

test('pickEncounter only deals encounters legal for this hour', () => {
  for (let seed = 1; seed < 80; seed++) {
    const s = { ...newState(seed), hour: 1 };
    const e = pickEncounter(s, roster);
    assert.equal(e && e.id, 'a', 'only "a" runs at hour 1');
  }
});

test('pickEncounter honours a `when` predicate', () => {
  const cold = { ...newState(5), hour: 2, warmth: 10 };
  const seenCold = new Set();
  for (let i = 0; i < 60; i++) seenCold.add(pickEncounter({ ...cold, rngState: i }, roster).id);
  assert.ok(!seenCold.has('c'), 'c must not appear below its predicate');
});

test('pickEncounter never repeats a `once` encounter', () => {
  // 'a' and 'b' are spent; only 'c' is left, and it needs warmth.
  const spent = { ...newState(9), hour: 2, seen: ['a', 'b'], warmth: 90 };
  assert.equal(pickEncounter(spent, roster).id, 'c');
  const s2 = { ...newState(9), hour: 2, seen: ['a', 'b', 'c'], warmth: 90 };
  assert.equal(pickEncounter(s2, roster), null, 'an exhausted pool deals nothing');
});

test('a night never sees the same encounter twice', () => {
  for (let seed = 1; seed <= 40; seed++) {
    let s = { ...newState(seed), hour: 1, warmth: 90 };
    const dealt = [];
    for (let h = 1; h <= 7 && s.hour <= 7; h++) {
      const e = pickEncounter(s, roster);
      if (e) dealt.push(e.id);
      // applyChoice is what appends to `seen` in a real night; stand in for it.
      s = { ...s, hour: s.hour + 1, seen: e ? s.seen.concat(e.id) : s.seen };
    }
    assert.equal(new Set(dealt).size, dealt.length, `seed ${seed} repeated an encounter`);
  }
});

test('pickEncounter advances rngState in place, and touches nothing else', () => {
  const s = { ...newState(11), hour: 2 };
  const before = { ...s, flags: s.flags.slice() };
  const e = pickEncounter(s, roster);
  assert.ok(e);
  assert.notEqual(s.rngState, before.rngState, 'the word must advance (SPEC §2)');
  for (const k of ['seed', 'hour', 'warmth', 'stillness', 'integrity', 'ending']) {
    assert.equal(s[k], before[k], `pickEncounter wrote to ${k}`);
  }
  assert.deepEqual(s.seen, before.seen);
  assert.deepEqual(s.flags, before.flags);
});

test('pickEncounter does not burn the word when there is nothing to draw', () => {
  const s = { ...newState(11), hour: 0 };
  const w = s.rngState;
  pickEncounter(s, roster);
  assert.equal(s.rngState, w);
});

test('pickEncounter is deterministic for a given word', () => {
  const a = pickEncounter({ ...newState(1234), hour: 2 }, roster);
  const b = pickEncounter({ ...newState(1234), hour: 2 }, roster);
  assert.equal(a.id, b.id);
});

test('pickEncounter accepts a module-shaped content object', () => {
  const s = { ...newState(1), hour: 1 };
  assert.equal(pickEncounter(s, { ENCOUNTERS: roster }).id, 'a');
});
