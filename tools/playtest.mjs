#!/usr/bin/env node
/**
 * tools/playtest.mjs — the headless balance instrument. SPEC §10.
 *
 * Runs 20,000 seeded nights under a random policy, plus targeted policies that
 * greedily maximise (and minimise) each stat, and reports:
 *
 *   - reach counts and percentages for all six endings, per policy
 *   - stat distributions at dawn (min / p25 / median / p75 / max / mean)
 *   - the mean number of encounters seen in a night
 *   - the guaranteed legal-encounter count for every hour under both gate
 *     states, with its margin over the roster floor
 *   - content faults: missing hint, duplicate id, an unreachable flag, a
 *     choice whose `when` is never true, a `when` that is not a function
 *
 * It is an INSTRUMENT, not a style gate. It exits non-zero only on a hard
 * structural fault:
 *
 *   - an ending unreachable under the random policy
 *   - an ending taken by more than 55% of random runs
 *   - malformed content (missing hint, duplicate id, non-function predicate,
 *     an ending in the resolution table that ENDINGS does not carry)
 *   - A DEAD HOUR: a night in which `pickEncounter` deals nothing, or deals
 *     an encounter with no usable choice. The player silently loses that
 *     hour, and at hour 7 they lose the most consequential one they have.
 *   - AN HOUR WITH NO FLOOR: an hour whose guaranteed pool of legal
 *     encounters is not bigger than the number of turns that could already
 *     have consumed one. That is the same fault, caught statically, before
 *     the sweep has to be lucky enough to roll it.
 *   - a crash
 *
 * Everything else — a rare ending, an encounter that seldom fires, a choice
 * nobody takes — is printed and forgiven.
 *
 * Usage:  node tools/playtest.mjs [--runs 20000] [--quiet] [--json]
 */

import * as State from '../js/state.js';
import * as Content from '../js/content.js';

// The content module namespace is frozen and exotic; state.js wants a plain
// object carrying every export (this is exactly what js/main.js passes).
const content = { ...Content };

const ENDING_IDS = ['shatter', 'taken', 'restored', 'dream-kept', 'waking', 'museum'];
const RULE_FLAGS = ['stolen', 'consented-to-completion', 'witnessed-by-child', 'gave-the-dream'];
const NIGHT_END = 7;
const DOMINANCE = 0.55;

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
function argNum(name, dflt) {
  const i = argv.indexOf(name);
  if (i < 0) return dflt;
  const n = Number(argv[i + 1]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : dflt;
}
const RUNS = argNum('--runs', 20000);
const GREEDY_RUNS = argNum('--greedy-runs', Math.max(500, Math.min(4000, Math.floor(RUNS / 5))));
const QUIET = argv.includes('--quiet');
const AS_JSON = argv.includes('--json');

// ---------------------------------------------------------------------------
// a tiny independent PRNG for the policies
//
// The night's own rng (state.rngState) deals the encounters. The POLICY needs
// its own stream, or a "random" policy would be a deterministic function of the
// deal and 20,000 runs would explore one line each. Same mulberry32, seeded off
// the run seed with a different constant.
// ---------------------------------------------------------------------------

function policyRng(seed) {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// policies
//
// Each is (choices, state, rnd) -> choice. `choices` is already filtered by
// `when`, exactly as js/ui.js filters before it offers anything.
// ---------------------------------------------------------------------------

const fx = (c, k) => {
  const v = Number((c.effects || {})[k]);
  return Number.isFinite(v) ? v : 0;
};

function best(choices, score, rnd) {
  let top = -Infinity;
  let pool = [];
  for (const c of choices) {
    const s = score(c);
    if (s > top) { top = s; pool = [c]; }
    else if (s === top) pool.push(c);
  }
  return pool[Math.floor(rnd() * pool.length) % pool.length];
}

const POLICIES = {
  random: (choices, state, rnd) => choices[Math.floor(rnd() * choices.length) % choices.length],

  'greedy-warmth': (choices, s, rnd) => best(choices, (c) => fx(c, 'warmth'), rnd),
  'greedy-stillness': (choices, s, rnd) => best(choices, (c) => fx(c, 'stillness'), rnd),
  'greedy-integrity': (choices, s, rnd) => best(choices, (c) => fx(c, 'integrity'), rnd),

  // The mirrors. A policy that only ever maximises tells you where the ceiling
  // is; one that only ever minimises tells you whether the floor is reachable.
  'cold-max': (choices, s, rnd) => best(choices, (c) => -fx(c, 'warmth'), rnd),
  'fragile-max': (choices, s, rnd) => best(choices, (c) => -fx(c, 'integrity'), rnd),

  // Plays the fiction: warm where it is cheap, and takes the girl's line.
  'the-dream': (choices, s, rnd) => {
    const give = choices.find((c) => (c.effects && c.effects.flags || []).includes('gave-the-dream'));
    if (give) return give;
    const child = choices.find((c) => (c.effects && c.effects.flags || []).includes('witnessed-by-child'));
    if (child) return child;
    const safe = choices.filter((c) => !(c.effects && c.effects.flags || []).some(
      (f) => f === 'stolen' || f === 'consented-to-completion'));
    return best(safe.length ? safe : choices, (c) => fx(c, 'warmth'), rnd);
  },
};

// ---------------------------------------------------------------------------
// one night
// ---------------------------------------------------------------------------

/** Records what content was actually exercised, across every run. */
const offered = new Set();   // "encId/choiceId" a policy was allowed to pick
const taken = new Set();     // "encId/choiceId" a policy actually picked
const encSeen = new Set();   // encounter ids dealt at least once
const flagsSet = new Set();  // flags that actually landed on a state

/**
 * Dead hours. An hour in which the player is dealt nothing — or is dealt an
 * encounter with no usable choice — costs them a turn they never get back,
 * and the run loop in js/main.js has a safety valve that turns it into a
 * silently six-hour night. It has to be a fault, not a shrug: this is the
 * one failure mode with no symptom anywhere else in the instruments.
 *
 * Keyed `policy@hour` -> { kind, n, seed } so the report can say WHICH hour
 * and WHICH policy, and hand back a seed that reproduces it.
 */
const deadHours = new Map();
function noteDead(kind, policy, hour, seed) {
  const key = `${policy}@${hour}@${kind}`;
  const rec = deadHours.get(key) || { kind, policy, hour, n: 0, seed };
  rec.n++;
  deadHours.set(key, rec);
}

function playNight(seed, policy, policyName = '?') {
  const rnd = policyRng(seed);
  let state = State.newState(seed);
  state = { ...state, hour: 1 };          // main.js enters the night at 1

  let guard = 0;
  while (!state.ending && state.hour <= NIGHT_END && guard++ < 64) {
    const enc = State.pickEncounter(state, content);
    if (!enc) {
      noteDead('no encounter', policyName, state.hour, seed);
      state = { ...state, hour: state.hour + 1 };
      continue;
    }
    encSeen.add(enc.id);

    const usable = (enc.choices || []).filter((c) => {
      if (!c) return false;
      if (typeof c.when !== 'function') return true;
      return !!c.when(state);
    });
    for (const c of usable) offered.add(enc.id + '/' + c.id);

    if (!usable.length) {
      noteDead('no usable choice in ' + enc.id, policyName, state.hour, seed);
      state = { ...state, hour: state.hour + 1 };
      continue;
    }

    const choice = policy(usable, state, rnd);
    taken.add(enc.id + '/' + choice.id);

    const res = State.applyChoice(state, enc, choice.id, content);
    state = res.state;
    for (const f of state.flags) flagsSet.add(f);
  }

  const ending = state.ending || State.resolveDawn(state);
  return { ending, state };
}

// ---------------------------------------------------------------------------
// statistics
// ---------------------------------------------------------------------------

function quantiles(xs) {
  if (!xs.length) return { min: 0, p25: 0, med: 0, p75: 0, max: 0, mean: 0 };
  const a = xs.slice().sort((x, y) => x - y);
  const at = (q) => a[Math.min(a.length - 1, Math.max(0, Math.floor(q * (a.length - 1))))];
  return {
    min: a[0], p25: at(0.25), med: at(0.5), p75: at(0.75), max: a[a.length - 1],
    mean: xs.reduce((s, x) => s + x, 0) / xs.length,
  };
}

function sweep(name, policy, runs, seedBase) {
  const counts = Object.fromEntries(ENDING_IDS.map((id) => [id, 0]));
  const other = {};
  const warmth = [], stillness = [], integrity = [], seenCount = [], hours = [];

  for (let i = 0; i < runs; i++) {
    const { ending, state } = playNight((seedBase + i) >>> 0 || 1, policy, name);
    if (ending in counts) counts[ending]++;
    else other[ending] = (other[ending] || 0) + 1;
    warmth.push(state.warmth);
    stillness.push(state.stillness);
    integrity.push(state.integrity);
    seenCount.push(state.seen.length);
    hours.push(state.hour);
  }

  return {
    name, runs, counts, other,
    warmth: quantiles(warmth),
    stillness: quantiles(stillness),
    integrity: quantiles(integrity),
    seen: quantiles(seenCount),
    hours: quantiles(hours),
  };
}

// ---------------------------------------------------------------------------
// content audit
// ---------------------------------------------------------------------------

function auditContent() {
  const faults = [];
  const notes = [];
  const encounters = Content.ENCOUNTERS;

  if (!Array.isArray(encounters)) {
    faults.push('ENCOUNTERS is not an array');
    return { faults, notes };
  }
  if (encounters.length < 10) faults.push(`only ${encounters.length} encounters; SPEC §4 requires 10 minimum`);

  const ids = new Set();
  const castCount = {};
  const choiceHistogram = {};

  for (const enc of encounters) {
    if (!enc || typeof enc !== 'object') { faults.push('a non-object in ENCOUNTERS'); continue; }
    if (!enc.id) { faults.push('an encounter with no id'); continue; }
    if (ids.has(enc.id)) faults.push(`duplicate encounter id "${enc.id}"`);
    ids.add(enc.id);

    if (!Array.isArray(enc.hours) || !enc.hours.length) faults.push(`${enc.id}: no hours[]`);
    else for (const h of enc.hours) if (!(h >= 1 && h <= 7)) faults.push(`${enc.id}: hour ${h} outside 1..7`);
    if (typeof enc.title !== 'string' || !enc.title.trim()) faults.push(`${enc.id}: no title`);
    if (typeof enc.text !== 'string' || !enc.text.trim()) faults.push(`${enc.id}: no text`);
    if ('when' in enc && typeof enc.when !== 'function') faults.push(`${enc.id}: when is not a function`);
    if ('weight' in enc && !(Number(enc.weight) > 0)) faults.push(`${enc.id}: weight is not positive`);
    castCount[enc.cast || '?'] = (castCount[enc.cast || '?'] || 0) + 1;

    const cs = enc.choices;
    if (!Array.isArray(cs) || cs.length < 2) { faults.push(`${enc.id}: fewer than 2 choices`); continue; }
    choiceHistogram[cs.length] = (choiceHistogram[cs.length] || 0) + 1;

    const cids = new Set();
    for (const c of cs) {
      if (!c || typeof c !== 'object') { faults.push(`${enc.id}: a non-object choice`); continue; }
      if (!c.id) { faults.push(`${enc.id}: a choice with no id`); continue; }
      if (cids.has(c.id)) faults.push(`${enc.id}: duplicate choice id "${c.id}"`);
      cids.add(c.id);
      if (typeof c.label !== 'string' || !c.label.trim()) faults.push(`${enc.id}/${c.id}: no label`);
      // SPEC §4: the hint is mandatory and load-bearing.
      if (typeof c.hint !== 'string' || !c.hint.trim()) faults.push(`${enc.id}/${c.id}: no hint`);
      if (typeof c.result !== 'string' || !c.result.trim()) faults.push(`${enc.id}/${c.id}: no result`);
      if ('when' in c && typeof c.when !== 'function') faults.push(`${enc.id}/${c.id}: when is not a function`);
      const e = c.effects || {};
      for (const k of ['warmth', 'stillness', 'integrity']) {
        if (k in e && !Number.isFinite(Number(e[k]))) faults.push(`${enc.id}/${c.id}: ${k} is not a number`);
        const v = Number(e[k]) || 0;
        if (Math.abs(v) > 20) notes.push(`${enc.id}/${c.id}: ${k} ${v > 0 ? '+' : ''}${v} — over the ±20 catastrophe line`);
      }
      if ('flags' in e && !Array.isArray(e.flags)) faults.push(`${enc.id}/${c.id}: flags is not an array`);
    }
  }

  // Every id the resolution table can produce must exist in ENDINGS.
  const endings = Content.ENDINGS || {};
  for (const id of ENDING_IDS) {
    if (!endings[id]) faults.push(`ENDINGS has no "${id}" — resolveDawn can return it`);
    else {
      const e = endings[id];
      if (!e.title) faults.push(`ENDINGS.${id}: no title`);
      if (!e.text) faults.push(`ENDINGS.${id}: no text`);
      if (!e.coda) notes.push(`ENDINGS.${id}: no coda`);
      if (!(e.rank >= 1)) notes.push(`ENDINGS.${id}: no rank`);
    }
  }
  for (const id of Object.keys(endings)) {
    if (!ENDING_IDS.includes(id)) notes.push(`ENDINGS.${id} is never produced by resolveDawn`);
  }

  const inter = Content.INTERSTITIALS || {};
  for (let h = 1; h <= 8; h++) {
    if (typeof inter[h] !== 'string' || !inter[h].trim()) faults.push(`INTERSTITIALS[${h}] missing`);
  }

  return { faults, notes, castCount, choiceHistogram, ids };
}

/** Faults that only a full sweep can find. */
function auditReach(ids) {
  const faults = [];
  const notes = [];

  for (const enc of Content.ENCOUNTERS) {
    if (!enc || !enc.id) continue;
    if (!encSeen.has(enc.id)) faults.push(`encounter "${enc.id}" is never dealt in any policy — dead content`);
    for (const c of enc.choices || []) {
      if (!c || !c.id) continue;
      const key = enc.id + '/' + c.id;
      if (!offered.has(key)) {
        // A choice whose `when` is never true is a structural fault (SPEC §10).
        if (typeof c.when === 'function') faults.push(`choice "${key}" — its \`when\` is never true`);
        else if (encSeen.has(enc.id)) faults.push(`choice "${key}" is never offered`);
      } else if (!taken.has(key)) {
        notes.push(`choice "${key}" is offered but no policy ever takes it`);
      }
    }
  }

  for (const f of RULE_FLAGS) {
    if (!flagsSet.has(f)) faults.push(`flag "${f}" is read by state.js but never set by any run`);
  }
  return { faults, notes };
}

// ---------------------------------------------------------------------------
// the hour floor — a STATIC guard, so this fault cannot hide behind the dice
//
// A night is seven hours and each hour deals one encounter, so by hour h the
// player may already have burned h-1 of the encounters that are legal at h
// (every encounter is `once` unless it says otherwise). If the pool legal at
// hour h is no bigger than that, the roster admits a night that deals nothing
// at hour h — and hour 7 is the hour the whole ending table turns on.
//
// The sweep below counts dead hours empirically, but empirically means "if the
// dice happened to walk into it". This counts the pool directly.
//
// Two gate states, because half the roster is routed on them (content.js: the
// guard/cleaner/thief run their hostile variants once `stillness < 55 ||
// integrity < 45`) and each state can only draw from its own half:
//
//   settled — stillness >= 55 AND integrity >= 45
//   hostile — the complement
//
// An encounter counts toward an hour's floor only if its `when` holds at EVERY
// probe in the band, with no flags in hand. That makes the number a GUARANTEE
// rather than an average: whatever the player's exact stats inside the band,
// at least this many encounters are legal for them at that hour.
// ---------------------------------------------------------------------------

const GATES = [
  // [stillness, integrity] corners of each band.
  { name: 'settled', corners: [[55, 45], [70, 60], [80, 70], [100, 100]] },
  { name: 'hostile', corners: [[54, 70], [80, 44], [54, 44], [10, 5], [0, 100], [100, 0]] },
];
const PROBE_WARMTHS = [0, 50, 100];   // no predicate reads warmth today; prove it

function probesFor(gate, hour) {
  const out = [];
  for (const [stillness, integrity] of gate.corners) {
    for (const warmth of PROBE_WARMTHS) {
      out.push({ ...State.newState(1), hour, warmth, stillness, integrity });
    }
  }
  return out;
}

/** pickEncounter's legality test, minus the `seen` filter (that is the margin). */
function legalHere(enc, hour, s, faults) {
  const hours = Array.isArray(enc.hours) ? enc.hours : null;
  if (hours && !hours.includes(hour)) return false;
  if (!(Number(enc.weight === undefined ? 1 : enc.weight) > 0)) return false;
  if (typeof enc.when === 'function') {
    try { return !!enc.when(s); }
    catch (err) {
      faults.push(`${enc.id}: its \`when\` threw on a probe state — ${err && err.message}`);
      return false;
    }
  }
  return true;
}

function auditHourFloor() {
  const faults = [];
  const rows = [];
  const encounters = Array.isArray(Content.ENCOUNTERS) ? Content.ENCOUNTERS : [];

  for (let hour = 1; hour <= NIGHT_END; hour++) {
    const spent = hour - 1;           // turns that could already have taken one
    const row = { hour, spent, gates: {} };
    for (const gate of GATES) {
      const probes = probesFor(gate, hour);
      const legal = [];
      let renewable = 0;              // `once: false` — can never be used up
      for (const enc of encounters) {
        if (!enc || !enc.id) continue;
        if (!probes.every((s) => legalHere(enc, hour, s, faults))) continue;
        legal.push(enc.id);
        if (enc.once === false) renewable++;
      }
      const margin = legal.length - spent;
      row.gates[gate.name] = { legal: legal.length, renewable, margin, ids: legal };
      // Safe when something renewable is legal (it cannot be consumed), or when
      // the pool outnumbers everything that could have eaten it.
      if (!renewable && margin < 1) {
        faults.push(
          `DEAD HOUR ${hour} (${gate.name}): only ${legal.length} encounter(s) are ` +
          `guaranteed legal, and ${spent} turn(s) could already have used one — ` +
          `a run can arrive at hour ${hour} and be dealt nothing. ` +
          `Legal there: ${legal.length ? legal.join(', ') : '(none)'}`
        );
      }
    }
    rows.push(row);
  }
  return { faults, rows };
}

function printHourFloor(rows) {
  console.log('\n  legal encounters per hour  (guaranteed, no flags; margin over the roster floor)');
  console.log('  ' + '-'.repeat(74));
  console.log(`  ${pad('hour', 6)}${pad('spent', 7)}${pad('settled', 22)}${pad('hostile', 22)}`);
  for (const r of rows) {
    const cell = (g) => `${padL(g.legal, 3)} legal  margin ${g.margin > 0 ? '+' : ''}${g.margin}` +
      (g.renewable ? `  (${g.renewable} renewable)` : '');
    console.log(`  ${pad(r.hour, 6)}${pad(r.spent, 7)}${pad(cell(r.gates.settled), 22)}${pad(cell(r.gates.hostile), 22)}`);
  }
}

// ---------------------------------------------------------------------------
// report
// ---------------------------------------------------------------------------

const pct = (n, d) => (d ? (100 * n / d) : 0);
const pad = (s, n) => String(s).padEnd(n);
const padL = (s, n) => String(s).padStart(n);

function printSweep(r) {
  const bar = (p) => '█'.repeat(Math.round(p / 2.5)) + '·'.repeat(Math.max(0, 40 - Math.round(p / 2.5)));
  console.log(`\n  ${r.name}  (${r.runs} nights)`);
  console.log('  ' + '-'.repeat(74));
  for (const id of ENDING_IDS) {
    const n = r.counts[id];
    const p = pct(n, r.runs);
    console.log(`  ${pad(id, 12)} ${padL(n, 6)}  ${padL(p.toFixed(2) + '%', 8)}  ${bar(p)}`);
  }
  for (const [id, n] of Object.entries(r.other)) {
    console.log(`  ${pad('?' + id, 12)} ${padL(n, 6)}  ${padL(pct(n, r.runs).toFixed(2) + '%', 8)}  <- NOT IN THE TABLE`);
  }
  const line = (k, q) =>
    `  ${pad(k, 12)} min ${padL(q.min, 3)}  p25 ${padL(q.p25, 3)}  med ${padL(q.med, 3)}  p75 ${padL(q.p75, 3)}  max ${padL(q.max, 3)}  mean ${q.mean.toFixed(1)}`;
  console.log('  ' + '-'.repeat(74));
  console.log(line('warmth', r.warmth));
  console.log(line('stillness', r.stillness));
  console.log(line('integrity', r.integrity));
  console.log(`  ${pad('encounters', 12)} mean ${r.seen.mean.toFixed(2)} seen   (min ${r.seen.min}, max ${r.seen.max})`);
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

function main() {
  const t0 = Date.now();
  const audit = auditContent();

  const results = [];
  results.push(sweep('random', POLICIES.random, RUNS, 1));
  for (const name of ['greedy-warmth', 'greedy-stillness', 'greedy-integrity', 'cold-max', 'fragile-max', 'the-dream']) {
    results.push(sweep(name, POLICIES[name], GREEDY_RUNS, 1_000_000));
  }

  const reach = auditReach(audit.ids);
  const floorAudit = auditHourFloor();

  // Empirical dead hours. The static floor above should make this unreachable;
  // it is here because "should" is not an instrument.
  const deadFaults = [...deadHours.values()]
    .sort((a, b) => a.hour - b.hour || (a.policy < b.policy ? -1 : 1))
    .map((d) => `DEAD HOUR ${d.hour} (policy ${d.policy}): ${d.n} night(s) got ` +
      `${d.kind} — the hour passed and the player never chose. First seed ${d.seed}`);

  const faults = [...audit.faults, ...floorAudit.faults, ...deadFaults, ...reach.faults];
  const notes = [...(audit.notes || []), ...reach.notes];

  const rand = results[0];
  for (const id of ENDING_IDS) {
    const n = rand.counts[id];
    if (n === 0) faults.push(`ending "${id}" is UNREACHABLE under the random policy (${rand.runs} nights)`);
    else if (pct(n, rand.runs) > DOMINANCE * 100) {
      faults.push(`ending "${id}" takes ${pct(n, rand.runs).toFixed(2)}% of random nights — over the ${(DOMINANCE * 100).toFixed(0)}% ceiling`);
    }
  }

  if (AS_JSON) {
    console.log(JSON.stringify({ results, hourFloor: floorAudit.rows, faults, notes }, null, 2));
  } else if (!QUIET) {
    console.log('RED UNDER GREEN — playtest');
    console.log('='.repeat(76));
    console.log(`  ${Content.ENCOUNTERS.length} encounters · ` +
      `${Content.ENCOUNTERS.reduce((a, e) => a + (e.choices || []).length, 0)} choices · ` +
      `${Object.keys(Content.ENDINGS).length} endings`);
    console.log('  choices per encounter: ' + Object.entries(audit.choiceHistogram)
      .sort().map(([k, v]) => `${v}×${k}`).join(' · '));
    console.log('  cast: ' + Object.entries(audit.castCount).sort()
      .map(([k, v]) => `${k} ${v}`).join(' · '));
    for (const r of results) printSweep(r);
    printHourFloor(floorAudit.rows);

    console.log('\n' + '='.repeat(76));
    if (notes.length) {
      console.log('NOTES (not faults)');
      for (const n of notes) console.log('  · ' + n);
      console.log('');
    }
    if (faults.length) {
      console.log('STRUCTURAL FAULTS');
      for (const f of faults) console.log('  ✗ ' + f);
    } else {
      console.log('No structural faults. All six endings reachable, none over 55%.');
    }
    console.log(`\n  ${(Date.now() - t0) / 1000}s`);
  }

  return faults.length ? 1 : 0;
}

let code = 1;
try {
  code = main();
} catch (err) {
  console.error('\nPLAYTEST CRASHED — that is itself a structural fault:\n');
  console.error(err);
  code = 1;
}
process.exit(code);
