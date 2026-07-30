/**
 * test/rng.test.mjs — the generator. SPEC §0: the whole game must be
 * reproducible from `state.seed` alone, in Node and in a browser.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { rng, randInt, weightedIndex, mulberry32, makeRng } from '../js/rng.js';

test('rng is a pure step: same word in, same value out', () => {
  const a = rng(42);
  const b = rng(42);
  assert.equal(a.value, b.value);
  assert.equal(a.next, b.next);
});

test('rng does not mutate the state object it is handed', () => {
  const s = { rngState: 42 };
  const r = rng(s);
  assert.equal(s.rngState, 42, 'the caller owns the successor');
  assert.notEqual(r.next, 42);
});

test('rng values are in [0, 1)', () => {
  let w = 1;
  for (let i = 0; i < 20000; i++) {
    const r = rng(w);
    assert.ok(r.value >= 0 && r.value < 1, `value ${r.value} out of range at step ${i}`);
    w = r.next;
  }
});

test('the sequence from a seed is stable across runs', () => {
  const seq = (seed, n) => {
    let w = seed;
    const out = [];
    for (let i = 0; i < n; i++) { const r = rng(w); out.push(r.value); w = r.next; }
    return out;
  };
  assert.deepEqual(seq(42, 8), seq(42, 8));
  assert.notDeepEqual(seq(42, 8), seq(43, 8));
});

test('mulberry32 closure walks the same sequence as repeated rng()', () => {
  const next = mulberry32(1234);
  let w = 1234;
  for (let i = 0; i < 64; i++) {
    const r = rng(w);
    assert.equal(next(), r.value, `divergence at step ${i}`);
    w = r.next;
  }
});

test('randInt is inclusive at both ends and never leaves them', () => {
  const seen = new Set();
  let w = 7;
  for (let i = 0; i < 5000; i++) {
    const r = randInt(w, 3, 6);
    assert.ok(Number.isInteger(r.value), 'randInt must be an integer');
    assert.ok(r.value >= 3 && r.value <= 6, `${r.value} outside [3,6]`);
    seen.add(r.value);
    w = r.next;
  }
  assert.deepEqual([...seen].sort(), [3, 4, 5, 6], 'both ends must actually occur');
});

test('randInt tolerates a reversed range', () => {
  const r = randInt(9, 6, 3);
  assert.ok(r.value >= 3 && r.value <= 6);
});

test('weightedIndex respects the weights', () => {
  const weights = [1, 3, 0, 6];
  const hits = [0, 0, 0, 0];
  let w = 99;
  const N = 40000;
  for (let i = 0; i < N; i++) {
    const r = weightedIndex(w, weights);
    hits[r.value]++;
    w = r.next;
  }
  assert.equal(hits[2], 0, 'a zero weight must never be drawn');
  const share = (i) => hits[i] / N;
  assert.ok(Math.abs(share(0) - 0.1) < 0.02, `slot 0 ${share(0)}`);
  assert.ok(Math.abs(share(1) - 0.3) < 0.02, `slot 1 ${share(1)}`);
  assert.ok(Math.abs(share(3) - 0.6) < 0.02, `slot 3 ${share(3)}`);
});

test('weightedIndex returns -1 on an empty or dead pool, and still advances', () => {
  const a = weightedIndex(5, []);
  assert.equal(a.value, -1);
  assert.notEqual(a.next, 5);
  assert.equal(weightedIndex(5, [0, 0, 0]).value, -1);
  assert.equal(weightedIndex(5, [NaN, -3]).value, -1);
});

test('makeRng carries its own word and can be checkpointed', () => {
  const r = makeRng(2024);
  r.next(); r.next();
  const mark = r.state;
  const a = [r.next(), r.next(), r.next()];
  r.state = mark;
  const b = [r.next(), r.next(), r.next()];
  assert.deepEqual(a, b);
  assert.equal(makeRng(5).pick([]), undefined);
});
