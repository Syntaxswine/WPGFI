/**
 * test/integration.test.mjs — the seams.
 *
 * state.js, content.js, ui.js and main.js were written in parallel against
 * SPEC.md. This file asserts the things the run loop in js/main.js actually
 * relies on, and runs the night headlessly end to end. It is the cheap version
 * of tools/playtest.mjs — a reachability floor that fails a commit rather than
 * a balance report that reads one.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import * as State from '../js/state.js';
import * as Content from '../js/content.js';

// Exactly what js/main.js hands to state.js: a plain object spread from the
// module namespace, carrying every export.
const content = { ...Content };

const ENDING_IDS = ['shatter', 'taken', 'restored', 'dream-kept', 'waking', 'museum'];

/** The mulberry32 stream tools/playtest.mjs uses for its POLICY. */
function policyRng(seed) {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One night, played exactly the way js/main.js plays it: hour 1 after the
 * prologue, pickEncounter, filter the choices by `when` (ui.js's job), apply,
 * resolve. Returns everything a caller might want to assert about.
 */
function night(seed, choose) {
  const rnd = policyRng(seed);
  let state = { ...State.newState(seed), hour: 1 };
  const trail = [];
  const interstitialsUsed = new Set([1]);

  let guard = 0;
  while (!state.ending && state.hour <= 7 && guard++ < 32) {
    const enc = State.pickEncounter(state, content);
    if (!enc) { state = { ...state, hour: state.hour + 1 }; continue; }

    const usable = (enc.choices || []).filter((c) => typeof c.when !== 'function' || c.when(state));
    assert.ok(usable.length, `${enc.id} offered nothing at hour ${state.hour}`);

    const choice = choose(usable, state, rnd);
    const res = State.applyChoice(state, enc, choice.id, content);
    trail.push({ enc: enc.id, choice: choice.id, res });
    state = res.state;

    // main.js: a non-null endingFor on a de-stamped clone means an early stop.
    const early = State.endingFor({ ...state, ending: null });
    if (!early && state.hour <= 7) interstitialsUsed.add(state.hour);
    if (!early && state.hour > 7) interstitialsUsed.add(8);
  }

  const ending = state.ending || State.resolveDawn(state);
  return { ending, state, trail, interstitialsUsed };
}

const randomPolicy = (cs, s, rnd) => cs[Math.floor(rnd() * cs.length) % cs.length];

// ---------------------------------------------------------------------------
// the seams main.js depends on
// ---------------------------------------------------------------------------

test('state.js accepts the module-namespace spread main.js passes as `content`', () => {
  const s = { ...State.newState(1), hour: 1 };
  const enc = State.pickEncounter(s, content);
  assert.ok(enc && enc.id, 'pickEncounter got nothing out of the content object');
  const res = State.applyChoice(s, enc, enc.choices[0].id, content);
  assert.ok(res.state);
});

test('the night is exactly seven turns from hour 1', () => {
  const r = night(4242, randomPolicy);
  if (!r.trail.some((t) => t.res.ending)) {
    assert.equal(r.trail.length, 7, 'an unbroken night must be seven choices');
    assert.equal(r.state.hour, 8);
  }
});

test('endingFor echoes a stamped ending, so main.js must de-stamp to tell dawn apart', () => {
  // main.js relies on this exact behaviour. If it ever changes, main still
  // works — but the dawn beat would be skipped, so it is worth pinning.
  const stamped = { ...State.newState(1), hour: 8, ending: 'museum' };
  assert.equal(State.endingFor(stamped), 'museum');
  assert.equal(State.endingFor({ ...stamped, ending: null }), null);
});

test('resolveDawn is safe to call twice — main.js calls it belt-and-braces', () => {
  const s = { ...State.newState(1), hour: 8, warmth: 90, integrity: 60 };
  const a = State.resolveDawn(s);
  const b = State.resolveDawn(s);
  assert.equal(a, b);
  assert.equal(State.resolveDawn({ ...s, ending: a }), a);
});

test('every ending a night can produce has a card and a palette ui.js knows', () => {
  const palettes = new Set(['warm', 'cold', 'broken', 'amber']);
  for (let seed = 1; seed <= 400; seed++) {
    const { ending } = night(seed, randomPolicy);
    const card = Content.ENDINGS[ending];
    assert.ok(card, `no ENDINGS card for "${ending}" (seed ${seed})`);
    assert.ok(palettes.has(card.palette), `${ending}: palette "${card.palette}" would render untinted`);
  }
});

test('every interstitial key a night reaches exists', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { interstitialsUsed } = night(seed, randomPolicy);
    for (const h of interstitialsUsed) {
      assert.ok(typeof Content.INTERSTITIALS[h] === 'string' && Content.INTERSTITIALS[h].trim(),
        `INTERSTITIALS[${h}] is missing and hour ${h} was reached`);
    }
  }
});

test('a pulse is always one faun.js understands', () => {
  const ok = new Set(['stir', 'crack', 'settle', null]);
  for (let seed = 1; seed <= 300; seed++) {
    for (const t of night(seed, randomPolicy).trail) {
      assert.ok(ok.has(t.res.pulse), `pulse "${t.res.pulse}" is not in SPEC §6`);
    }
  }
});

test('the deltas main.js flashes always have all three keys', () => {
  for (const t of night(77, randomPolicy).trail) {
    assert.deepEqual(Object.keys(t.res.deltas).sort(), ['integrity', 'stillness', 'warmth']);
    for (const v of Object.values(t.res.deltas)) assert.ok(Number.isInteger(v));
  }
});

test('a result line always comes back, so the UI is never handed a blank screen', () => {
  for (let seed = 1; seed <= 120; seed++) {
    for (const t of night(seed, randomPolicy).trail) {
      assert.ok(typeof t.res.result === 'string' && t.res.result.trim().length > 40,
        `${t.enc}/${t.choice}: empty result`);
    }
  }
});

// ---------------------------------------------------------------------------
// reachability — the floor tools/playtest.mjs measures properly
// ---------------------------------------------------------------------------

test('all six endings are reachable under random play', () => {
  const counts = Object.fromEntries(ENDING_IDS.map((id) => [id, 0]));
  const N = 6000;
  for (let seed = 1; seed <= N; seed++) counts[night(seed, randomPolicy).ending]++;
  for (const id of ENDING_IDS) {
    assert.ok(counts[id] > 0, `"${id}" is unreachable in ${N} random nights`);
  }
  for (const id of ENDING_IDS) {
    const p = counts[id] / N;
    assert.ok(p <= 0.55, `"${id}" takes ${(p * 100).toFixed(1)}% of random nights — over the 55% ceiling`);
  }
});

test('a night is reproducible from its seed alone', () => {
  for (const seed of [1, 99, 12345, 4294967295]) {
    const a = night(seed, randomPolicy);
    const b = night(seed, randomPolicy);
    assert.equal(a.ending, b.ending);
    assert.deepEqual(a.state, b.state);
    assert.deepEqual(a.trail.map((t) => t.enc + '/' + t.choice), b.trail.map((t) => t.enc + '/' + t.choice));
  }
});

test('a committed warm line reaches waking, and pays for it', () => {
  const greedy = (cs, s, rnd) => cs.reduce((best, c) =>
    ((c.effects || {}).warmth || 0) > ((best.effects || {}).warmth || 0) ? c : best, cs[0]);
  let woke = 0;
  const N = 300;
  for (let seed = 1; seed <= N; seed++) if (night(seed, greedy).ending === 'waking') woke++;
  assert.ok(woke / N > 0.3, `a committed warm line woke only ${woke}/${N} times`);
});

test('a night spent being furniture ends in the museum, and is not free', () => {
  const cold = (cs) => cs.reduce((best, c) =>
    ((c.effects || {}).warmth || 0) < ((best.effects || {}).warmth || 0) ? c : best, cs[0]);
  for (let seed = 1; seed <= 60; seed++) {
    const r = night(seed, cold);
    assert.ok(['museum', 'taken'].includes(r.ending), `cold play produced "${r.ending}"`);
    assert.ok(r.state.integrity < State.START.integrity,
      'holding still all night must still cost structure (SPEC thesis)');
  }
});

test('no night ever leaves a stat outside 0..100 or the clock past dawn', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const { state } = night(seed, randomPolicy);
    for (const k of ['warmth', 'stillness', 'integrity']) {
      assert.ok(Number.isInteger(state[k]) && state[k] >= 0 && state[k] <= 100,
        `seed ${seed}: ${k} = ${state[k]}`);
    }
    assert.ok(state.hour >= 1 && state.hour <= 8, `seed ${seed}: hour ${state.hour}`);
    assert.equal(new Set(state.seen).size, state.seen.length, `seed ${seed}: repeated encounter`);
    assert.deepEqual(state.flags, state.flags.slice().sort(), 'flags must stay sorted');
  }
});
