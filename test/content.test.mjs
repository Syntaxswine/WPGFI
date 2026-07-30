/**
 * test/content.test.mjs — content integrity. SPEC §4, §5, §10.
 *
 * The prose is data, and data can be malformed in ways prose review will not
 * catch: a duplicated id, a hint someone meant to come back to, a predicate
 * written as a value. These are the checks that make the roster load-bearing.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import * as Content from '../js/content.js';
import { newState, resolveDawn, endingFor, applyChoice } from '../js/state.js';

const { ENCOUNTERS, ENDINGS, INTERSTITIALS } = Content;

/** Every ending id `resolveDawn` / `endingFor` can produce (SPEC §5 table). */
const RESOLUTION_TABLE = ['shatter', 'taken', 'restored', 'dream-kept', 'waking', 'museum'];
const CAST = ['guard', 'restorer', 'child', 'thief', 'cleaner', 'room', 'self'];
const PALETTES = ['warm', 'cold', 'broken', 'amber'];

const allChoices = () =>
  ENCOUNTERS.flatMap((e) => (e.choices || []).map((c) => [e, c]));

// ---------------------------------------------------------------------------
// the roster
// ---------------------------------------------------------------------------

test('ENCOUNTERS is an array of at least ten (SPEC §4)', () => {
  assert.ok(Array.isArray(ENCOUNTERS));
  assert.ok(ENCOUNTERS.length >= 10, `only ${ENCOUNTERS.length}`);
});

test('every encounter id is unique', () => {
  const ids = ENCOUNTERS.map((e) => e.id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(dupes, [], 'duplicate encounter ids');
  assert.equal(new Set(ids).size, ids.length);
});

test('every encounter carries the contracted fields', () => {
  for (const e of ENCOUNTERS) {
    assert.ok(e.id, 'an encounter with no id');
    assert.ok(CAST.includes(e.cast), `${e.id}: cast "${e.cast}" is not in SPEC §4's table`);
    assert.ok(Array.isArray(e.hours) && e.hours.length, `${e.id}: no hours`);
    for (const h of e.hours) assert.ok(h >= 1 && h <= 7, `${e.id}: hour ${h} outside the night`);
    assert.ok(Number(e.weight) > 0, `${e.id}: weight must be positive`);
    assert.equal(typeof e.title, 'string', `${e.id}: no title`);
    assert.ok(e.title.trim(), `${e.id}: empty title`);
    assert.equal(typeof e.text, 'string', `${e.id}: no text`);
    assert.ok(e.text.trim().length > 100, `${e.id}: text is too short to be the situation`);
  }
});

test('every `when` predicate is a function (SPEC §10)', () => {
  for (const e of ENCOUNTERS) {
    if ('when' in e) assert.equal(typeof e.when, 'function', `${e.id}: encounter when`);
  }
  for (const [e, c] of allChoices()) {
    if ('when' in c) assert.equal(typeof c.when, 'function', `${e.id}/${c.id}: choice when`);
  }
});

test('every `when` predicate is pure, cheap and total', () => {
  // A predicate must survive any legal state, including the extremes, without
  // throwing — pickEncounter and ui.js both call it unguarded on live states.
  const probes = [];
  for (const w of [0, 50, 100]) {
    for (const st of [0, 50, 100]) {
      for (const it of [0, 50, 100]) {
        for (const flags of [[], ['stolen', 'witnessed-by-child', 'gave-the-dream', 'consented-to-completion']]) {
          probes.push({ ...newState(1), warmth: w, stillness: st, integrity: it, hour: 4, flags });
        }
      }
    }
  }
  for (const e of ENCOUNTERS) {
    for (const s of probes) {
      if (typeof e.when === 'function') {
        const snapshot = JSON.stringify(s);
        assert.doesNotThrow(() => e.when(s), `${e.id}: when threw`);
        assert.equal(JSON.stringify(s), snapshot, `${e.id}: when mutated the state`);
      }
      for (const c of e.choices || []) {
        if (typeof c.when !== 'function') continue;
        const snapshot = JSON.stringify(s);
        assert.doesNotThrow(() => c.when(s), `${e.id}/${c.id}: when threw`);
        assert.equal(JSON.stringify(s), snapshot, `${e.id}/${c.id}: when mutated the state`);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// choices
// ---------------------------------------------------------------------------

test('every encounter has 3 choices, except two with 2 and one with 4 (SPEC §4)', () => {
  const hist = {};
  for (const e of ENCOUNTERS) hist[e.choices.length] = (hist[e.choices.length] || 0) + 1;
  assert.equal(hist[2] || 0, 2, `expected exactly two 2-choice encounters, got ${hist[2] || 0}`);
  assert.equal(hist[4] || 0, 1, `expected exactly one 4-choice encounter, got ${hist[4] || 0}`);
  assert.equal(hist[3] || 0, ENCOUNTERS.length - 3, 'everything else must have 3');
  assert.deepEqual(Object.keys(hist).map(Number).sort(), [2, 3, 4], 'no other choice counts');
});

test('choice ids are unique within their encounter', () => {
  for (const e of ENCOUNTERS) {
    const ids = (e.choices || []).map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, `${e.id}: duplicate choice ids ${ids.join(', ')}`);
    for (const id of ids) assert.ok(id, `${e.id}: a choice with no id`);
  }
});

test('every choice has a non-empty hint (SPEC §4: mandatory and load-bearing)', () => {
  for (const [e, c] of allChoices()) {
    assert.equal(typeof c.hint, 'string', `${e.id}/${c.id}: hint is not a string`);
    assert.ok(c.hint.trim().length >= 8, `${e.id}/${c.id}: hint "${c.hint}" is not a hint`);
  }
});

test('a hint names a flavour, never a stat or a number (SPEC §4, §9)', () => {
  // "point" on its own is ordinary English ("the reaching is the point"); what
  // must never appear is a stat name or an actual number.
  const forbidden = /(\bwarmth\b|\bstillness\b|\bintegrity\b|\bhit points\b|[+−-]\s?\d|\d+\s?%|\bstat\b)/i;
  for (const [e, c] of allChoices()) {
    assert.ok(!forbidden.test(c.hint), `${e.id}/${c.id}: the hint gives away the machine — "${c.hint}"`);
  }
});

test('every choice has a label and a finished result', () => {
  for (const [e, c] of allChoices()) {
    assert.ok(typeof c.label === 'string' && c.label.trim(), `${e.id}/${c.id}: no label`);
    assert.ok(typeof c.result === 'string' && c.result.trim().length > 80,
      `${e.id}/${c.id}: the result is a stub`);
    assert.ok(!/TODO|TKTK|\bXXX\b|lorem/i.test(c.result), `${e.id}/${c.id}: placeholder prose`);
  }
});

test('effects are numbers, and only a warned catastrophe passes ±20 (SPEC §3)', () => {
  for (const [e, c] of allChoices()) {
    const fx = c.effects || {};
    for (const k of ['warmth', 'stillness', 'integrity']) {
      if (!(k in fx)) continue;
      const v = fx[k];
      assert.ok(Number.isFinite(v), `${e.id}/${c.id}: ${k} is not a number`);
      assert.ok(Math.abs(v) <= 20, `${e.id}/${c.id}: ${k} ${v} exceeds the ±20 catastrophe line`);
      if (Math.abs(v) === 20) assert.equal(c.warn, true, `${e.id}/${c.id}: a catastrophe must be warned`);
    }
    if ('flags' in fx) {
      assert.ok(Array.isArray(fx.flags), `${e.id}/${c.id}: flags must be an array`);
      for (const f of fx.flags) assert.equal(typeof f, 'string', `${e.id}/${c.id}: a non-string flag`);
    }
    if ('pulse' in c && c.pulse !== null) {
      assert.ok(['stir', 'crack', 'settle'].includes(c.pulse), `${e.id}/${c.id}: pulse "${c.pulse}"`);
    }
  }
});

test('anything that can end the run badly is warned (SPEC §4)', () => {
  // "Never spring an irreversible bad end unannounced." The three flags that
  // stop the night where it stands, plus anything that could shatter you
  // outright from a plausible integrity.
  const stopsTheNight = ['stolen', 'consented-to-completion'];
  for (const [e, c] of allChoices()) {
    const flags = (c.effects && c.effects.flags) || [];
    if (flags.some((f) => stopsTheNight.includes(f))) {
      assert.equal(c.warn, true, `${e.id}/${c.id} ends the night and is not warned`);
    }
    const dInt = Number((c.effects || {}).integrity) || 0;
    if (dInt <= -12) assert.equal(c.warn, true, `${e.id}/${c.id} takes ${dInt} integrity unwarned`);
  }
});

// ---------------------------------------------------------------------------
// endings
// ---------------------------------------------------------------------------

test('every ending in the resolution table exists in ENDINGS (SPEC §10)', () => {
  for (const id of RESOLUTION_TABLE) {
    assert.ok(ENDINGS[id], `ENDINGS has no "${id}", and resolveDawn can return it`);
  }
});

test('ENDINGS carries nothing resolveDawn cannot reach', () => {
  for (const id of Object.keys(ENDINGS)) {
    assert.ok(RESOLUTION_TABLE.includes(id), `ENDINGS.${id} can never be produced`);
  }
  assert.equal(Object.keys(ENDINGS).length, 6, 'six endings, no more, no fewer');
});

test('every ending card is complete', () => {
  for (const [id, e] of Object.entries(ENDINGS)) {
    assert.ok(e.title && e.title.trim(), `${id}: no title`);
    assert.ok(typeof e.text === 'string', `${id}: no text`);
    const words = e.text.trim().split(/\s+/).length;
    assert.ok(words >= 100 && words <= 260, `${id}: ${words} words, SPEC §5 wants 120–220`);
    assert.ok(e.coda && e.coda.trim(), `${id}: no coda`);
    assert.ok(PALETTES.includes(e.palette), `${id}: palette "${e.palette}" is not one ui.js knows`);
    assert.ok(Number.isInteger(e.rank), `${id}: no rank`);
  }
});

test('ranks are 1..6 and unique — the tally depends on it', () => {
  const ranks = Object.values(ENDINGS).map((e) => e.rank).sort((a, b) => a - b);
  assert.deepEqual(ranks, [1, 2, 3, 4, 5, 6]);
});

test('every ending title in SPEC §5 is the one on the card', () => {
  assert.equal(ENDINGS.shatter.title, 'The Sound It Makes');
  assert.equal(ENDINGS.taken.title, 'Foam and a Long Drive');
  assert.equal(ENDINGS.restored.title, 'Whole, and Not Yourself');
  assert.equal(ENDINGS['dream-kept'].title, 'What the Girl Took Home');
  assert.equal(ENDINGS.waking.title, 'Two Thousand Years Late');
  assert.equal(ENDINGS.museum.title, 'Accession 1904.211');
});

// ---------------------------------------------------------------------------
// interstitials
// ---------------------------------------------------------------------------

test('INTERSTITIALS covers 1..8 (SPEC §5)', () => {
  for (let h = 1; h <= 8; h++) {
    assert.equal(typeof INTERSTITIALS[h], 'string', `INTERSTITIALS[${h}] is missing`);
    assert.ok(INTERSTITIALS[h].trim(), `INTERSTITIALS[${h}] is empty`);
    const words = INTERSTITIALS[h].trim().split(/\s+/).length;
    assert.ok(words <= 60, `INTERSTITIALS[${h}]: ${words} words — it is meant to be a beat`);
  }
});

// ---------------------------------------------------------------------------
// the flags the rules read
// ---------------------------------------------------------------------------

test('every flag state.js reads is settable by some choice', () => {
  const settable = new Set();
  for (const [, c] of allChoices()) for (const f of (c.effects && c.effects.flags) || []) settable.add(f);
  for (const f of ['stolen', 'consented-to-completion', 'witnessed-by-child', 'gave-the-dream']) {
    assert.ok(settable.has(f), `no choice anywhere sets "${f}", so its ending is unreachable`);
  }
});

test('no choice sets a flag nothing ever reads', () => {
  const read = new Set(['stolen', 'consented-to-completion', 'witnessed-by-child', 'gave-the-dream']);
  // A flag is also "read" if a predicate in the roster mentions it.
  const src = readFileSync(fileURLToPath(new URL('../js/content.js', import.meta.url)), 'utf8');
  for (const [e, c] of allChoices()) {
    for (const f of (c.effects && c.effects.flags) || []) {
      const mentions = (src.match(new RegExp(`'${f}'`, 'g')) || []).length;
      assert.ok(read.has(f) || mentions > 1, `${e.id}/${c.id}: flag "${f}" is written and never read`);
    }
  }
});

test('gave-the-dream is priced once, by state.js, not twice', () => {
  // The seam that parallel authorship produces: content.js spelling out the
  // −12 that state.js already charges from the flag.
  for (const [e, c] of allChoices()) {
    const flags = (c.effects && c.effects.flags) || [];
    if (!flags.includes('gave-the-dream')) continue;
    const w = Number((c.effects || {}).warmth) || 0;
    assert.ok(w >= 0, `${e.id}/${c.id}: writes warmth ${w} on top of the flag's own price`);
  }
});

// ---------------------------------------------------------------------------
// purity — SPEC §0: everything but audio/faun/ui/main must run in Node
// ---------------------------------------------------------------------------

test('content.js is pure data: no DOM, no clock, no randomness', () => {
  const src = readFileSync(fileURLToPath(new URL('../js/content.js', import.meta.url)), 'utf8');
  for (const bad of ['Math.random', 'document.', 'window.', 'Date.now', 'new Date', 'localStorage']) {
    assert.ok(!src.includes(bad), `content.js contains ${bad}`);
  }
  assert.ok(!/^\s*import\s/m.test(src), 'content.js must have no imports');
});

/** Source with comments removed — a doc comment naming `Math.random` is not a
 *  use of it, and these files are heavily commented on purpose. */
function code(relative) {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('state.js and rng.js are pure and DOM-free', () => {
  for (const f of ['../js/state.js', '../js/rng.js']) {
    const src = code(f);
    for (const bad of ['Math.random', 'document.', 'window.', 'Date.now', 'localStorage', 'setTimeout', 'performance.']) {
      assert.ok(!src.includes(bad), `${f} contains ${bad}`);
    }
  }
});

test('state.js imports nothing but rng.js', () => {
  const imports = [...code('../js/state.js').matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual(imports, ['./rng.js']);
});

// ---------------------------------------------------------------------------
// content against the rules
// ---------------------------------------------------------------------------

test('every choice in the roster runs through applyChoice without throwing', () => {
  for (const e of ENCOUNTERS) {
    for (const c of e.choices) {
      for (const probe of [
        { warmth: 0, stillness: 0, integrity: 1 },
        { warmth: 50, stillness: 50, integrity: 50 },
        { warmth: 100, stillness: 100, integrity: 100 },
      ]) {
        const s = { ...newState(1), hour: 3, ...probe };
        const res = applyChoice(s, e, c.id, Content);
        assert.ok(res.state.warmth >= 0 && res.state.warmth <= 100, `${e.id}/${c.id}`);
        assert.ok(res.state.stillness >= 0 && res.state.stillness <= 100, `${e.id}/${c.id}`);
        assert.ok(res.state.integrity >= 0 && res.state.integrity <= 100, `${e.id}/${c.id}`);
        if (res.ending) assert.ok(ENDINGS[res.ending], `${e.id}/${c.id} produced unknown ending ${res.ending}`);
      }
    }
  }
});

test('resolveDawn only ever names an ending that exists', () => {
  for (let i = 0; i < 3000; i++) {
    const s = {
      ...newState(i + 1),
      warmth: i % 101, stillness: (i * 7) % 101, integrity: (i * 13) % 101, hour: 8,
      flags: ['stolen', 'consented-to-completion', 'witnessed-by-child', 'gave-the-dream']
        .filter((_, k) => (i >> k) & 1),
    };
    const id = resolveDawn(s);
    assert.ok(ENDINGS[id], `resolveDawn produced "${id}" which ENDINGS does not carry`);
    const early = endingFor(s);
    if (early) assert.ok(ENDINGS[early], `endingFor produced "${early}"`);
  }
});

test('a PROLOGUE, if content offers one, is a finished paragraph', () => {
  if (Content.PROLOGUE === undefined) return;   // not contracted; main.js has a fallback
  assert.equal(typeof Content.PROLOGUE, 'string');
  assert.ok(Content.PROLOGUE.trim().split(/\s+/).length > 40);
});
