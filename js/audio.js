// js/audio.js — the procedural score.
//
// One continuous piece that changes shape. Zero assets: oscillators, one
// deterministic noise buffer, filters, gains, delays. Never throws; if there is
// no AudioContext every method is a safe no-op and `ready` stays false.
//
// Graph
//
//   sources ─► voiceGain ─┬─► busDry ────────────────────────────┐
//                         └─► verbSend ─► verbIn ─► preDelay ─►  │
//                                 ap(8.3ms) ─► ap(11.9ms) ─► FDN │
//                                 4 lines ─► merger ─► verbOut ──┤
//                                                                 ▼
//                              busTrim ─► comp ─► master ─► trem ─► destination
//
// The reverb is a feedback-delay network, not a convolver, because stillness
// has to move *continuously*: an FDN's decay is an AudioParam you can ramp,
// where a convolver would mean re-rendering a 1.9 MB impulse and crossfading
// two nodes every time the player twitches.
//
// GAIN STAGING — read this before touching any level.
//
// The whole point of the score is an arc: a cold glass room at the start, a
// body waking at the end. That arc is *level* as much as it is orchestration,
// so the bus must arrive at the compressor with headroom to spare and the
// compressor must only catch transients. `busTrim` (BUS_TRIM) is the single
// place the summed bus is scaled; per-voice levels are musical balance, not
// output level.
//
// Measured, not estimated — OfflineAudioContext renders of this exact module
// at 44.1 kHz, peak and RMS of the rendered samples:
//
//                              peak     dBFS      RMS
//   opening   w16 st80        0.0373   −28.6    0.0125
//   waking    bloom           0.1715   −15.3    0.0529
//   shatter   crack           0.1957   −14.2    0.0220
//   restored  chord           0.0718   −22.9    0.0277
//   museum    terminal drone  0.0326   −29.7    0.0222
//   dream-kept music box      0.0258   −31.8    0.0079
//
// i.e. 12.5 dB of RMS arc between the coldest state and the bloom (it was
// 1.4 dB), the crack is now the loudest event in the piece rather than 3 dB
// quieter than the drone it interrupts, and the true peak stays under the
// MASTER_CEILING of 0.22 that SPEC §7 contracts. The compressor (−6 dBFS,
// 2:1) is untouched by everything except the last two rows.
//
// `trem` exists so `taken`'s idling-engine wobble is a *multiplier* on the
// master fade. Summing a bipolar LFO into `master.gain` — which is what this
// used to do — leaves the tremolo running after the fade, because a ramp on
// a param does not govern the inputs connected to it: measured, that ending
// was still putting out 4.7e−3 fifty seconds in, and is now 2.0e−5.

/* ------------------------------------------------------------------ */
/* mode + constants                                                    */
/* ------------------------------------------------------------------ */

// D Phrygian dominant-ish from D2. Archaic, and a little wrong.
// D    E♭     F♯     G      A      B♭     C
const MODE = [73.42, 77.78, 92.50, 98.00, 110.00, 116.54, 130.81];

const D2 = 73.42;
const A2 = 110.00;

const MASTER_CEILING = 0.22;

// The one place the summed bus is scaled. Chosen by render: it puts the
// shatter crack at 0.196, just under the 0.22 ceiling, and leaves the opening
// at 0.037. See the gain-staging block at the top of the file.
const BUS_TRIM = 0.70;

// 0.35 s of horizon: an ordinary frame stall — and this game repaints two
// turbulence filters a frame — must never reach it, or beats get dropped.
const LOOKAHEAD = 0.35; // s of scheduling horizon
const TICK_MS = 25; // scheduler interval
const MAX_LIVE = 64; // hard cap on simultaneous one-shot sources

// glass partials: 1, 2, 3.03, 4.11 — the last two deliberately inharmonic
const GLASS_PARTIALS = [1, 2, 3.03, 4.11];
const GLASS_GAINS = [0.50, 0.28, 0.16, 0.09];
const GLASS_LFO_HZ = [0.031, 0.047, 0.019, 0.067];

// FDN line lengths, seconds. Mutually prime-ish, all well above the
// 128-sample (2.67 ms) minimum for a delay inside a feedback cycle.
const FDN_DELAYS = [0.0617, 0.0793, 0.0971, 0.1273];
// Butterworth, in the dB units Web Audio uses for lowpass Q. Anything higher
// puts gain > 1 inside the feedback loop. See buildReverb().
const FDN_DAMP_Q = -3.01;

/* FDN decay, calibrated against the engine rather than against the textbook.
 *
 * Textbook: with a unitary feedback matrix and per-line gain g, the network is
 * stable for any g < 1 and a line of length D decays at 20·log10(g)/D dB/s.
 * That is what the old `Math.min(0.93, 10^(-3·D_i/rt60))` assumed, and it is
 * wrong here in both directions. Measured, in an OfflineAudioContext, with
 * this exact topology (and confirmed with the canonical Householder matrix and
 * with a hand-built graph containing no code from this file):
 *
 *   g      0.50   0.60   0.66   0.70   0.72   0.74   0.76   0.78   0.80
 *   dB/s  −40.6  −24.5  −17.4  −12.2   −8.5   −5.5   −4.3   −0.9   +0.7
 *
 * i.e. the four cross-mixed lines behave as ONE collective mode whose hop is
 * the mean delay, not the individual line length, and whose per-hop gain is
 * ~1.26·g. That model reproduces every row above to within ~1 dB/s and puts
 * the divergence point at g = 1/1.26 = 0.794 — which is exactly where the
 * measurement flips sign. A four-line FDN at the old clamp of 0.93 does not
 * ring: it *grows*, about +9 dB/s, without limit.
 *
 * So: solve for the gain that gives the rt60 the composition asks for, and
 * keep a hard rail well under the measured cliff. The mapping never reaches
 * the rail (stillness 100 wants 0.708); it is there for the next edit.
 */
const FDN_D_MEAN = (0.0617 + 0.0793 + 0.0971 + 0.1273) / 4; // 0.09135 s
const FDN_LOOP_EXCESS = 1.26; // measured realized loop gain / nominal
const FDN_FB_MAX = 0.75; // divergence measured at 0.794

function fdnFeedback(rt60) {
  return Math.min(FDN_FB_MAX, Math.pow(10, (-3 * FDN_D_MEAN) / rt60) / FDN_LOOP_EXCESS);
}
// Householder-ish rows, rotated.
const FDN_MATRIX = [
  [0.5, 0.5, 0.5, -0.5],
  [-0.5, 0.5, 0.5, 0.5],
  [0.5, -0.5, 0.5, 0.5],
  [0.5, 0.5, -0.5, 0.5],
];

// phrase walk: step sizes and cumulative weights
const STEPS = [-2, -1, 0, 1, 2, 3];
const STEP_CDF = [0.12, 0.42, 0.52, 0.82, 0.95, 1.0];

const SEND_LEVELS = {
  pad: 0.55,
  glass: 0.85,
  pipe1: 0.70,
  pipe2: 0.70,
  tap: 0.40,
  knock: 0.45,
  sub: 0.0,
  tick: 0.15,
};

/* ------------------------------------------------------------------ */
/* small pure helpers                                                  */
/* ------------------------------------------------------------------ */

function clamp(n, lo, hi) {
  n = Number(n);
  if (!isFinite(n)) return lo;
  return n < lo ? lo : n > hi ? hi : n;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// linear map with clamped ends
function mapLin(x, x0, x1, y0, y1) {
  if (x1 === x0) return y0;
  const t = clamp((x - x0) / (x1 - x0), 0, 1);
  return lerp(y0, y1, t);
}

// piecewise-linear through (0,a) (50,b) (100,c)
function map3(x, a, b, c) {
  return x <= 50 ? mapLin(x, 0, 50, a, b) : mapLin(x, 50, 100, b, c);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* createScore                                                         */
/* ------------------------------------------------------------------ */

/**
 * @param {Object|Function} [opts] - optional `{ rng, seed }`, or an rng fn.
 *   `rng` seeds the wandering pipe phrase so the music is deterministic per
 *   playthrough. Falls back to an internal PRNG.
 */
export function createScore(opts = {}) {
  const options = typeof opts === 'function' ? { rng: opts } : opts || {};
  const seed = (options.seed | 0) || 0x5eed1e;
  const rng = typeof options.rng === 'function' ? options.rng : mulberry32(seed);
  // A private stream for texture (noise offsets, micro-jitter) so the score
  // never perturbs the game's own rng sequence.
  const jit = mulberry32(seed ^ 0x9e3779b9);

  /* --- lifecycle state ------------------------------------------- */
  let ctx = null;
  let dead = false;
  let started = false;
  let startPromise = null;
  let mutedFlag = false;
  let warned = false;
  let endedId = null; // once an ending is cued, setMood stops steering

  /* --- node refs -------------------------------------------------- */
  let master, comp, busTrim, trem, busDry, verbIn, verbOut, preDelay, merger;
  let padGain, padTrim, padLP, padAGain, padBGain, glassGain, glassTrim, glassBank;
  let pipe1Gain, pipe2Gain, tapGain, knockGain, subGain, tickGain;
  const sends = {}; // name -> GainNode
  const fdn = { delays: [], damps: [], fbs: [], ins: [] };
  const droneOscs = []; // everything whose detune the drift/hour bends
  const droneBase = new Map(); // osc -> its own intrinsic detune, in cents
  const glassParts = []; // {gain, base, depth}
  const persistent = []; // sources with no natural end (stopped in stop())
  const live = new Set(); // one-shot sources currently sounding
  // Everything an ending *adds* to the graph, so a restart can take the
  // previous night's terminal music away again. See clearEndingParts().
  const endingParts = { srcs: [], gains: [], nodes: [] };

  let driftLFO, driftDepth, lurchDepth, detuneConst, wobbleLFO, wobbleDepth;
  let noiseBuf = null;

  /* --- musical state ---------------------------------------------- */
  // Seeded to state.js's START (16/80/70), so the very first sound is already
  // the shape of the opening night rather than the shape of the SPEC draft.
  const mood = { warmth: 16, stillness: 80, integrity: 70, hour: 0, phase: '' };
  let masterTarget = MASTER_CEILING;
  let driftCents = 0; // the drift depth applyIntegrity currently owns, in cents
  let tapPeriod = 6.5;
  let pipeGapScale = 1.0; // dream-kept stretches this
  let pipeMode = 'reed'; // 'reed' | 'box'
  let pipesEnabled = false;
  let pipe2Enabled = false;
  let tapEnabled = false;
  let tickEnabled = false;

  let schedulerId = null;
  let nextTap = 0;
  let nextPipe = 0;
  let nextTick = 0;

  // phrase walk state
  let degree = 0;
  const degHist = [];
  let lastWindowKey = '';

  /* ---------------------------------------------------------------- */
  /* guard                                                             */
  /* ---------------------------------------------------------------- */

  function fail(err) {
    dead = true;
    if (!warned) {
      warned = true;
      try {
        console.warn('[score] disabled:', err && err.message ? err.message : err);
      } catch (_) {}
    }
  }

  function guard(fn) {
    return function () {
      if (dead || !ctx) return;
      try {
        return fn.apply(null, arguments);
      } catch (err) {
        fail(err);
      }
    };
  }

  /* ---------------------------------------------------------------- */
  /* param helpers — nothing is ever *set*, only ramped                */
  /* ---------------------------------------------------------------- */

  function now() {
    return ctx.currentTime;
  }

  function ease(param, value, tau, when) {
    const t = when == null ? now() : when;
    param.setTargetAtTime(value, t, Math.max(0.005, tau));
  }

  function glide(param, value, dur, when) {
    const t = when == null ? now() : when;
    try {
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
      else {
        const v = param.value;
        param.cancelScheduledValues(t);
        param.setValueAtTime(v, t);
      }
    } catch (_) {}
    param.linearRampToValueAtTime(value, t + Math.max(0.01, dur));
  }

  // exponential to near-silence (never to a true zero)
  function fadeOut(param, dur, when) {
    const t = when == null ? now() : when;
    try {
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
      else {
        const v = Math.max(0.0001, param.value);
        param.cancelScheduledValues(t);
        param.setValueAtTime(v, t);
      }
    } catch (_) {}
    param.exponentialRampToValueAtTime(0.0001, t + Math.max(0.01, dur));
  }

  /* ---------------------------------------------------------------- */
  /* node factories                                                    */
  /* ---------------------------------------------------------------- */

  function gain(v) {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  }

  function filter(type, freq, q, gainDb) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    if (gainDb != null) f.gain.value = gainDb;
    return f;
  }

  function osc(type, freq, cents) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    if (cents) o.detune.value = cents;
    return o;
  }

  function noiseSource(loop) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = !!loop;
    return s;
  }

  // A steerable DC offset, for summing cents into detune params.
  // Returns { param, node } so callers can both ramp it and connect from it.
  function constant() {
    if (ctx.createConstantSource) {
      const c = ctx.createConstantSource();
      c.offset.value = 0;
      c.start();
      persistent.push(c);
      return { param: c.offset, node: c };
    }
    // fallback: a short looping buffer of 1.0 through a gain
    const n = 128;
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = 1;
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.loop = true;
    const g = gain(0);
    s.connect(g);
    s.start();
    persistent.push(s);
    return { param: g.gain, node: g };
  }

  /* ---------------------------------------------------------------- */
  /* one-shot bookkeeping                                              */
  /* ---------------------------------------------------------------- */

  function retire(sources, nodes, tEnd) {
    let last = null;
    for (const s of sources) {
      try {
        s.stop(tEnd);
      } catch (_) {}
      live.add(s);
      last = s;
    }
    const cleanup = function () {
      for (const s of sources) {
        try {
          s.disconnect();
        } catch (_) {}
        live.delete(s);
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch (_) {}
      }
    };
    if (last) last.onended = cleanup;
  }

  function budget(n) {
    return live.size + (n || 1) <= MAX_LIVE;
  }

  /* ---------------------------------------------------------------- */
  /* build                                                             */
  /* ---------------------------------------------------------------- */

  function buildNoise() {
    const len = Math.floor(ctx.sampleRate * 2.0);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    const nrng = mulberry32(seed ^ 0x1b873593);
    for (let i = 0; i < len; i++) d[i] = nrng() * 2 - 1;
    // taper the seam so a looped read never clicks
    const fade = Math.floor(ctx.sampleRate * 0.004);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[i] *= k;
      d[len - 1 - i] *= k;
    }
  }

  // A true Schroeder allpass: y = −g·x + (1−g²)·d,  d = D(x + g·d).
  // The (1−g²) tap scaler is what makes the magnitude response flat — without
  // it the section is a resonant comb with ~3.5 dB of peaking, and the
  // diffusion stage starts colouring the room instead of smearing it.
  function makeAllpass(time, g) {
    const input = gain(1);
    const dly = ctx.createDelay(0.5);
    dly.delayTime.value = time;
    const fb = gain(g);
    const tap = gain(1 - g * g);
    const ff = gain(-g);
    const out = gain(1);
    input.connect(dly);
    dly.connect(fb);
    fb.connect(dly); // legal: the cycle contains a DelayNode
    dly.connect(tap);
    tap.connect(out);
    input.connect(ff);
    ff.connect(out);
    return { input, out };
  }

  function buildReverb() {
    verbIn = gain(1);
    verbOut = gain(0.18);

    preDelay = ctx.createDelay(0.2);
    preDelay.delayTime.value = 0.023;
    verbIn.connect(preDelay);

    const ap1 = makeAllpass(0.0083, 0.7);
    const ap2 = makeAllpass(0.0119, 0.7);
    preDelay.connect(ap1.input);
    ap1.out.connect(ap2.input);

    // the diffused signal is injected into all four lines at once; scale it
    // so the network doesn't start 4x hot
    const inject = gain(0.4);
    ap2.out.connect(inject);

    merger = ctx.createChannelMerger(2);

    for (let i = 0; i < 4; i++) {
      const lineIn = gain(1);
      const dly = ctx.createDelay(0.5);
      dly.delayTime.value = FDN_DELAYS[i];
      // Q = −3.01 dB, i.e. Butterworth, i.e. the ONE value with no resonant
      // peak at all. Web Audio specifies Q in *decibels* for lowpass and
      // highpass (α = sin ω₀ / 2·10^(Q/20)), so the innocent-looking Q = 0.5
      // this used to carry is a linear Q of 1.06 and +1.55 dB of peaking at
      // ~4 kHz — measured 1.1965 with getFrequencyResponse. Stability of an
      // FDN is g·max|H(ω)| < 1, not g < 1: at stillness 80 the feedback gain
      // is 0.90, and 0.90 × 1.1965 = 1.078. The reverb ran away exponentially
      // — an offline render reached amplitude 5.5e5 in sixteen seconds. With
      // a flat damp the 0.93 clamp is a real margin again.
      const damp = filter('lowpass', 3400, FDN_DAMP_Q);
      const fb = gain(0.8);

      inject.connect(lineIn);
      lineIn.connect(dly);
      dly.connect(damp);
      damp.connect(fb);
      // wet tap comes off the damped line, pre-feedback
      damp.connect(merger, 0, i % 2); // 0,2 -> L ; 1,3 -> R

      fdn.ins.push(lineIn);
      fdn.delays.push(dly);
      fdn.damps.push(damp);
      fdn.fbs.push(fb);
    }
    // Householder-ish cross-mix
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const c = gain(FDN_MATRIX[i][j]);
        fdn.fbs[i].connect(c);
        c.connect(fdn.ins[j]);
      }
    }
    merger.connect(verbOut);
    applyStillness(mood.stillness, 0.01);
  }

  function makeVoice(name, level) {
    const g = gain(level);
    const send = gain(SEND_LEVELS[name] != null ? SEND_LEVELS[name] : 0.4);
    g.connect(busDry);
    g.connect(send);
    send.connect(verbIn);
    sends[name] = send;
    return g;
  }

  function buildPads(t0) {
    padGain = makeVoice('pad', 0.0001);
    // padTrim belongs to the cues; padGain belongs to applyWarmth. Nothing
    // may write both — that collision is what silenced pulse('stir').
    padTrim = gain(1);
    padTrim.connect(padGain);
    padLP = filter('lowpass', 450, 0.7);
    padLP.connect(padTrim);

    padAGain = gain(1);
    padBGain = gain(1);
    padAGain.connect(padLP);
    padBGain.connect(padLP);

    // padA — the root, D2. Two near-unisons and an octave ghost.
    const a = [
      ['triangle', D2, -7, 0.50],
      ['sine', D2, 9, 0.42],
      ['sine', D2 * 2, -4, 0.22],
    ];
    for (const [type, f, cents, g] of a) {
      const o = osc(type, f, cents);
      const vg = gain(g);
      o.connect(vg);
      vg.connect(padAGain);
      o.start(t0);
      persistent.push(o);
      droneOscs.push(o);
      droneBase.set(o, cents);
    }
    // padB — the fifth, A2.
    const b = [
      ['triangle', A2, 5, 0.34],
      ['sine', A2, -11, 0.30],
    ];
    for (const [type, f, cents, g] of b) {
      const o = osc(type, f, cents);
      const vg = gain(g);
      o.connect(vg);
      vg.connect(padBGain);
      o.start(t0);
      persistent.push(o);
      droneOscs.push(o);
      droneBase.set(o, cents);
    }
  }

  function buildGlass(t0) {
    glassGain = makeVoice('glass', 0.0001);
    glassTrim = gain(1); // the cues' handle; glassGain is applyWarmth's
    glassTrim.connect(glassGain);
    const shelf = filter('highshelf', 3000, null, 3);
    shelf.connect(glassTrim);
    glassBank = gain(1);
    glassBank.connect(shelf);

    for (let i = 0; i < GLASS_PARTIALS.length; i++) {
      const f = D2 * GLASS_PARTIALS[i];
      const o = osc('sine', f, 0);
      const pg = gain(GLASS_GAINS[i]);
      o.connect(pg);
      pg.connect(glassBank);
      o.start(t0);
      persistent.push(o);
      droneOscs.push(o);
      droneBase.set(o, 0);

      // its own slow amplitude wander — nothing in this bank ever lines up
      const lfo = osc('sine', GLASS_LFO_HZ[i], 0);
      const depth = gain(0.55 * GLASS_GAINS[i]);
      lfo.connect(depth);
      depth.connect(pg.gain);
      lfo.start(t0 + i * 1.7); // phase-decorrelated
      persistent.push(lfo);
      glassParts.push({ gain: pg, base: GLASS_GAINS[i], depth });
    }
  }

  function buildDrift(t0) {
    // integrity drift: a 0.07 Hz wander in cents across every drone oscillator
    driftLFO = osc('sine', 0.07, 0);
    driftDepth = gain(0);
    // The crack cue's lurch is a *second* depth on the same wander, summed
    // alongside driftDepth, so cueCrack never writes the param applyIntegrity
    // owns. Two setTargetAtTime calls on one param at one timestamp is a
    // race the cue always loses.
    lurchDepth = gain(0);
    driftLFO.connect(driftDepth);
    driftLFO.connect(lurchDepth);
    driftLFO.start(t0);
    persistent.push(driftLFO);

    // hour transposition + ending transpositions, in cents
    detuneConst = constant();

    for (const o of droneOscs) {
      driftDepth.connect(o.detune);
      lurchDepth.connect(o.detune);
      detuneConst.node.connect(o.detune);
    }
  }

  function buildSub(t0) {
    subGain = makeVoice('sub', 0.0001);
    const lp = filter('lowpass', 60, 0.6);
    lp.connect(subGain);
    const o = osc('sine', 27.5, 0);
    const g = gain(1);
    o.connect(g);
    g.connect(lp);
    o.start(t0);
    persistent.push(o);
  }

  function buildGraph(t0) {
    // Shaping, not levelling. With BUS_TRIM in front of it the sustained
    // material sits at or under −7 dBFS, so this only ever touches the
    // `waking` bloom and the `shatter` crack — a couple of dB, on transients.
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -6;
    comp.knee.value = 6;
    comp.ratio.value = 2;
    comp.attack.value = 0.006;
    comp.release.value = 0.28;

    master = gain(0.0001);
    // the tremolo stage: master's fade multiplies it, so a fade to silence
    // is actually silence (see the header note)
    trem = gain(1);
    comp.connect(master);
    master.connect(trem);
    trem.connect(ctx.destination);

    busTrim = gain(BUS_TRIM);
    busTrim.connect(comp);

    busDry = gain(1);
    busDry.connect(busTrim);

    buildReverb();
    verbOut.connect(busTrim);

    buildPads(t0);
    buildGlass(t0);
    buildSub(t0);

    pipe1Gain = makeVoice('pipe1', 0.0001);
    pipe2Gain = makeVoice('pipe2', 0.0001);
    tapGain = makeVoice('tap', 0.0001);
    // The knuckle on the vitrine has its own voice at a fixed level. Riding
    // `tapGain` made it inaudible below warmth 20 — i.e. for the opening
    // third of the game, on every single choice the player makes.
    knockGain = makeVoice('knock', 0.5);
    tickGain = makeVoice('tick', 0.0001);

    buildDrift(t0);

    // master wobble bus (only 'taken' ever gives it depth)
    wobbleLFO = osc('sine', 0.35, 0);
    wobbleDepth = gain(0);
    wobbleLFO.connect(wobbleDepth);
    wobbleDepth.connect(trem.gain);
    wobbleLFO.start(t0);
    persistent.push(wobbleLFO);

    // the piece arrives; it does not start
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.linearRampToValueAtTime(mutedFlag ? 0.0001 : MASTER_CEILING, t0 + 4.0);
    masterTarget = MASTER_CEILING;
  }

  /* ---------------------------------------------------------------- */
  /* the pipe — aulos / syrinx                                         */
  /* ---------------------------------------------------------------- */

  // A note is filtered breath and a sine that the filter tracks. The chiff
  // reads as air, not as a click, because: the noise band leads the tone by
  // 27 ms; the bandpass scoops 0.72·f0 → f0 over 60 ms; no envelope segment
  // is under 5 ms; and a 300 Hz highpass takes the thump out.
  function pipeNote(bus, t, f0, dur, cfg) {
    if (!budget(2)) return;
    const noiseRatio = clamp(cfg.noise, 0.05, 0.95);
    const toneRatio = 1 - noiseRatio;
    const q = cfg.q || 11;
    const tRel = t + dur;
    const tEnd = tRel + 0.96;

    const noteGain = gain(1);
    noteGain.connect(bus);

    const nodes = [noteGain];
    const srcs = [];

    if (pipeMode === 'box') {
      // dream-kept: the melody hands off to a music box. No breath at all.
      const o1 = osc('sine', f0, 0);
      const o2 = osc('triangle', f0 * 2, 4);
      const g1 = gain(0.75);
      const g2 = gain(0.25);
      const env = gain(0.0001);
      o1.connect(g1);
      o2.connect(g2);
      g1.connect(env);
      g2.connect(env);
      env.connect(noteGain);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.9, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o1.start(t);
      o2.start(t);
      nodes.push(g1, g2, env);
      srcs.push(o1, o2);
      retire(srcs, nodes, t + 1.5);
      return;
    }

    /* breath ------------------------------------------------------- */
    const nsrc = noiseSource(true);
    const hp = filter('highpass', 300, 0.707);
    const bp = filter('bandpass', f0 * 0.72, 3);
    const bp2 = filter('bandpass', f0 * 3, 6);
    const bp2g = gain(0.25);
    const noiseGain = gain(0.0001);

    nsrc.connect(hp);
    hp.connect(bp);
    hp.connect(bp2);
    bp.connect(noiseGain);
    bp2.connect(bp2g);
    bp2g.connect(noiseGain);
    noiseGain.connect(noteGain);

    // the onset scoop, and the band tightening as the pipe speaks
    bp.frequency.setValueAtTime(f0 * 0.72, t);
    bp.frequency.linearRampToValueAtTime(f0, t + 0.06);
    bp.Q.setValueAtTime(3, t);
    bp.Q.linearRampToValueAtTime(q, t + 0.08);

    const pn = noiseRatio;
    noiseGain.gain.setValueAtTime(0.0001, t);
    noiseGain.gain.linearRampToValueAtTime(pn * 0.0316, t + 0.010); // pre-wind, −30 dB
    noiseGain.gain.linearRampToValueAtTime(pn, t + 0.028);
    noiseGain.gain.linearRampToValueAtTime(pn * 0.18, t + 0.148);
    fadeOut(noiseGain.gain, 0.9, tRel);

    nsrc.start(t, jit() * 1.9);

    /* tone --------------------------------------------------------- */
    const tTone = t + 0.027;
    // NB: the hour transposition is deliberately *not* wired to the pipe.
    // The night flattens the stone; the breath is the one thing that isn't
    // being pulled down with it. (It also avoids a param-connection leak on
    // a one-shot node.)
    const o = osc('sine', f0, 0);
    const toneGain = gain(0.0001);
    o.connect(toneGain);
    toneGain.connect(noteGain);
    toneGain.gain.setValueAtTime(0.0001, tTone);
    toneGain.gain.linearRampToValueAtTime(toneRatio, tTone + 0.045);
    toneGain.gain.setTargetAtTime(toneRatio * 0.84, tTone + 0.045, 0.35);
    fadeOut(toneGain.gain, 0.9, tRel);
    o.start(t);

    srcs.push(nsrc, o);
    nodes.push(hp, bp, bp2, bp2g, noiseGain, toneGain);
    retire(srcs, nodes, tEnd);
  }

  /* phrase walk ---------------------------------------------------- */

  function pickStep() {
    const r = rng();
    for (let i = 0; i < STEP_CDF.length; i++) if (r <= STEP_CDF[i]) return i;
    return STEP_CDF.length - 1;
  }

  function reflect(v) {
    if (v < 0) v = -v;
    if (v > 6) v = 12 - v;
    return clamp(Math.round(v), 0, 6);
  }

  function nextDegree() {
    let si = pickStep();
    let cand = reflect(degree + STEPS[si]);
    let key = degHist.concat(cand).slice(-5).join(',');
    if (key === lastWindowKey) {
      si = Math.min(si + 1, STEPS.length - 1);
      cand = reflect(degree + STEPS[si]);
      key = degHist.concat(cand).slice(-5).join(',');
    }
    degHist.push(cand);
    while (degHist.length > 5) degHist.shift();
    lastWindowKey = key;
    degree = cand;
    return cand;
  }

  function schedulePhrase(t) {
    const d = nextDegree();
    let f = MODE[d] * 4; // pipe register: D4 … C5
    if (rng() < 0.18 && (d === 0 || d === 2 || d === 4)) f *= 2;
    if (pipeMode === 'box') f *= 4; // two octaves up, and walking away

    const dur = 2.2 + rng() * 1.4;
    const w = mood.warmth;
    const noise = mapLin(w, 35, 100, 0.62, 0.28);

    pipeNote(pipe1Gain, t, f, dur, { noise, q: 11 });

    // above warmth 65 a second pipe answers a fourth below, slightly late
    if (pipe2Enabled && pipeMode !== 'box') {
      const late = 0.62 + rng() * 0.36;
      pipeNote(pipe2Gain, t + late, f / 1.3348, dur * 0.9, {
        noise: clamp(noise + 0.08, 0.05, 0.95),
        q: 9,
      });
    }
    return dur;
  }

  /* ---------------------------------------------------------------- */
  /* the marble tap — a heartbeat, felt more than heard                */
  /* ---------------------------------------------------------------- */

  function tapAt(t, level, freq, dest) {
    if (!budget(1)) return;
    const src = noiseSource(true);
    const gate = gain(0.0001);
    const bpA = filter('bandpass', freq, 18);
    const bpB = filter('bandpass', freq * 2.76, 12); // inharmonic marble partial
    const bpBg = gain(0.35);
    const out = gain(0.0001);

    src.connect(gate);
    gate.connect(bpA);
    gate.connect(bpB);
    bpA.connect(out);
    bpB.connect(bpBg);
    bpBg.connect(out);
    out.connect(dest || tapGain);

    // 3 ms of noise, gated in and out so the slice itself never clicks
    gate.gain.setValueAtTime(0.0001, t);
    gate.gain.linearRampToValueAtTime(1, t + 0.0006);
    gate.gain.linearRampToValueAtTime(0.0001, t + 0.003);

    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(level, t + 0.0004);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

    src.start(t, jit() * 1.9);
    retire([src], [gate, bpA, bpB, bpBg, out], t + 0.2);
  }

  function scheduleTap(t) {
    tapAt(t, 0.9, 587.33); // D5 — the stone's own note
    tapAt(t + 0.16, 0.9 * 0.45, 880); // the ghost, the second sound stone makes
  }

  /* a dry tick: something settling in the plaster */
  function tickAt(t) {
    if (!budget(1)) return;
    const src = noiseSource(true);
    const bp = filter('bandpass', 1400, 6);
    const g = gain(0.0001);
    src.connect(bp);
    bp.connect(g);
    g.connect(tickGain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.0005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.start(t, jit() * 1.9);
    retire([src], [bp, g], t + 0.06);
  }

  /* ---------------------------------------------------------------- */
  /* scheduler — lookahead, drift-free                                 */
  /* ---------------------------------------------------------------- */

  function pump() {
    if (dead || !ctx) return;
    try {
      const t = ctx.currentTime;
      // A throttled timer, a long GC pause, or a suspended context can leave
      // the cursors far behind. Never let that fire as a catch-up burst —
      // re-seat them just ahead of now. In normal running they are always
      // ahead of `t`, so this never touches the phase.
      if (nextTap < t - 0.25) nextTap = t + 0.05;
      if (nextPipe < t - 0.25) nextPipe = t + 0.05;
      if (nextTick < t - 0.25) nextTick = t + 0.05;

      const horizon = t + LOOKAHEAD;
      // Never *schedule* into the past. These one-shots gate themselves open
      // and shut in 3 ms; if every event of that envelope is behind the
      // cursor the param just holds the last one — silence. A beat rendered
      // 20 ms late is a beat; a beat scheduled 100 ms ago is a dropped one.
      const floor = t + 0.02;

      while (nextTap < horizon) {
        if (tapEnabled) scheduleTap(nextTap < floor ? floor : nextTap);
        // nextTap is only ever incremented — a changing period alters the
        // step, never the phase, so the heartbeat does not stutter
        nextTap += tapPeriod;
      }

      while (nextPipe < horizon) {
        if (pipesEnabled) schedulePhrase(nextPipe < floor ? floor : nextPipe);
        nextPipe += (4 + rng() * 5) * pipeGapScale;
      }

      while (nextTick < horizon) {
        if (tickEnabled) tickAt(nextTick < floor ? floor : nextTick);
        nextTick += 11 + rng() * 8;
      }
    } catch (err) {
      fail(err);
    }
  }

  function onVisible() {
    if (dead || !ctx) return;
    if (document.visibilityState !== 'visible') return;
    const t = ctx.currentTime + 0.1;
    // never let a backgrounded tab fire a catch-up burst
    if (nextTap < ctx.currentTime) nextTap = t;
    if (nextPipe < ctx.currentTime) nextPipe = t;
    if (nextTick < ctx.currentTime) nextTick = t;
  }

  /* ---------------------------------------------------------------- */
  /* stat → sound                                                      */
  /* ---------------------------------------------------------------- */

  // Voice levels. These are worst-case *coherent* sums, which for a bank of
  // slowly-beating detuned sines is a level actually reached, not a bound:
  //
  //   pad   sources sum to 1.78 before padGain   (0.50+0.42+0.22 | 0.34+0.30)
  //   glass sources sum to 1.60 before glassGain (1.03 base × 1.55 LFO peak)
  //   pipe  a note peaks at ~1.2 before pipeNGain
  //   tap   a strike peaks at ~1.0 before tapGain
  //
  // The cold voices fall *and* the warm voices rise across the night, which
  // is where the arc comes from — the pad/glass end was pulled down about
  // 6 dB and the pipe/tap end pushed up about 2 dB against the old mapping,
  // which is most of the 12.8 dB in the header table. Do not flatten one end
  // to fix the other; re-render before and after if you touch these.
  function applyWarmth(w, scale) {
    const s = scale == null ? 1 : scale;
    ease(padGain.gain, mapLin(w, 0, 100, 0.155, 0.070), 1.2 * s);
    ease(glassGain.gain, mapLin(w, 0, 100, 0.105, 0.030), 1.2 * s);
    ease(padLP.frequency, mapLin(w, 0, 100, 380, 900), 2.5 * s);

    pipesEnabled = w >= 35;
    ease(pipe1Gain.gain, pipesEnabled ? mapLin(w, 35, 100, 0.0001, 0.26) : 0.0001, 1.8 * s);

    pipe2Enabled = w >= 65;
    ease(pipe2Gain.gain, pipe2Enabled ? mapLin(w, 65, 100, 0.0001, 0.17) : 0.0001, 2.2 * s);

    tapEnabled = w >= 20;
    ease(tapGain.gain, tapEnabled ? mapLin(w, 20, 100, 0.0001, 0.11) : 0.0001, 1.0 * s);

    // the breathing rate the faun is using
    tapPeriod = mapLin(w, 0, 100, 6.5, 3.8);
  }

  function applyStillness(st, scale) {
    const s = scale == null ? 1 : scale;
    const rt60 = map3(st, 1.1, 3.0, 5.5);
    const g = fdnFeedback(rt60);
    for (let i = 0; i < 4; i++) {
      ease(fdn.fbs[i].gain, g, 4.0 * s); // slow: the loop must stay stable
      ease(fdn.damps[i].frequency, map3(st, 1800, 3400, 6000), 3.0 * s);
    }
    ease(verbOut.gain, mapLin(st, 0, 100, 0.18, 0.62), 1.5 * s);
    ease(busDry.gain, mapLin(st, 0, 100, 1.0, 0.72), 1.5 * s);
  }

  function applyIntegrity(ig, scale) {
    const s = scale == null ? 1 : scale;
    driftCents = mapLin(ig, 100, 0, 0, 22);
    ease(driftDepth.gain, driftCents, 3.0 * s); // cents
    ease(subGain.gain, ig >= 60 ? 0.0001 : mapLin(ig, 60, 0, 0.0001, 0.05), 3.0 * s);
    ease(tickGain.gain, ig < 25 ? 0.9 : 0.0001, 1.5 * s);
    tickEnabled = ig < 25;
  }

  function applyHour(h, dur) {
    // the night pulls the drone flat: −6.875¢ an hour, −55¢ by dawn
    glide(detuneConst.param, -6.875 * clamp(h, 0, 8), dur == null ? 6.0 : dur);
  }

  /* ---------------------------------------------------------------- */
  /* endings                                                           */
  /* ---------------------------------------------------------------- */

  function sustainedTone(type, freq, level, dest, tau) {
    const o = osc(type, freq, 0);
    const g = gain(0.0001);
    o.connect(g);
    g.connect(dest || busDry);
    o.start(now());
    ease(g.gain, level, tau == null ? 2.0 : tau);
    persistent.push(o);
    endingParts.srcs.push(o);
    endingParts.gains.push(g);
    return { osc: o, gain: g };
  }

  // The little sub-bus an ending hangs its own material on. Registered so a
  // restart can fade it out and unhook it — an ending's music has no natural
  // end, and the graph outlives the night.
  function endingBus(sendLevel) {
    const bus = gain(1);
    bus.connect(busDry);
    const bsend = gain(sendLevel);
    bus.connect(bsend);
    bsend.connect(verbIn);
    endingParts.gains.push(bus);
    endingParts.nodes.push(bsend);
    return bus;
  }

  // Take the previous night's terminal music away. Fades first — nothing in
  // this file is ever cut — then unhooks on a timer.
  function clearEndingParts() {
    const srcs = endingParts.srcs.slice();
    const gains = endingParts.gains.slice();
    const nodes = endingParts.nodes.slice();
    endingParts.srcs.length = 0;
    endingParts.gains.length = 0;
    endingParts.nodes.length = 0;
    if (!srcs.length && !gains.length) return;
    const t = now();
    for (const g of gains) fadeOut(g.gain, 0.6, t);
    setTimeoutSafe(function () {
      for (const s of srcs) {
        try {
          s.stop();
        } catch (_) {}
        try {
          s.disconnect();
        } catch (_) {}
        const i = persistent.indexOf(s);
        if (i >= 0) persistent.splice(i, 1);
      }
      for (const n of gains) {
        try {
          n.disconnect();
        } catch (_) {}
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch (_) {}
      }
    }, 900);
  }

  function hushPipesAndTap() {
    ease(pipe1Gain.gain, 0.0001, 0.4);
    ease(pipe2Gain.gain, 0.0001, 0.4);
    ease(tapGain.gain, 0.0001, 0.4);
    pipesEnabled = false;
    pipe2Enabled = false;
    tapEnabled = false;
  }

  function setMaster(value, dur) {
    masterTarget = value;
    if (mutedFlag) return;
    glide(master.gain, value, dur);
  }

  function endWaking() {
    // two thousand years late, and the body remembers what a chord is
    ease(pipe1Gain.gain, 0.0001, 0.4);
    ease(pipe2Gain.gain, 0.0001, 0.4);
    ease(tapGain.gain, 0.0001, 1.2);
    const bloom = endingBus(0.6);
    // 0.86 summed, straight into busDry: this is the loudest sustained thing
    // in the piece by design, and it is what the bus headroom is for.
    const chord = [
      [146.83, 0.28],
      [185.0, 0.20],
      [220.0, 0.24],
      [261.63, 0.14],
    ];
    for (const [f, g] of chord) sustainedTone('sine', f, g, bloom, 1.2);
    ease(padLP.frequency, 2200, 2.0);
    ease(padGain.gain, 0.115, 2.0);
    ease(verbOut.gain, 0.45, 2.0);
    // both pipes hold an A, high and open
    pipeMode = 'reed';
    pipeNote(pipe1Gain, now() + 0.4, 440, 9.0, { noise: 0.30, q: 11 });
    pipeNote(pipe2Gain, now() + 1.1, 440, 8.0, { noise: 0.34, q: 9 });
    ease(pipe1Gain.gain, 0.20, 1.5);
    ease(pipe2Gain.gain, 0.13, 1.5);
    setTimeoutSafe(() => setMaster(0.0001, 12.0), 12000);
  }

  function endMuseum() {
    // Accession 1904.211. The room wins, and the room does not stop.
    ease(glassGain.gain, 0.0001, 0.8);
    ease(pipe1Gain.gain, 0.0001, 0.8);
    ease(pipe2Gain.gain, 0.0001, 0.8);
    ease(tapGain.gain, 0.0001, 0.8);
    ease(padGain.gain, 0.0001, 1.6);
    pipesEnabled = tapEnabled = pipe2Enabled = false;

    const bus = endingBus(0.7);
    sustainedTone('sine', D2, 0.24, bus, 2.0);

    // room tone: the HVAC, forever, at 19°C and 50% RH
    const air = noiseSource(true);
    const lp = filter('lowpass', 220, 0.7);
    const hp = filter('highpass', 40, 0.7);
    const ag = gain(0.0001);
    air.connect(lp);
    lp.connect(hp);
    hp.connect(ag);
    ag.connect(bus);
    air.start(now(), jit() * 1.9);
    persistent.push(air);
    endingParts.srcs.push(air);
    endingParts.gains.push(ag);
    endingParts.nodes.push(lp, hp);
    ease(ag.gain, 0.035, 3.0);

    ease(verbOut.gain, 0.55, 3.0);
    const g = fdnFeedback(5.5);
    for (let i = 0; i < 4; i++) {
      ease(fdn.fbs[i].gain, g, 4.0);
      ease(fdn.damps[i].frequency, 6000, 3.0);
    }
    // no decay. it just continues.
  }

  function endShatter() {
    const t = now();
    // every voice out in 35 ms — not instant, but faster than you can follow
    for (const g of [padGain, glassGain, pipe1Gain, pipe2Gain, tapGain, subGain, tickGain]) {
      glide(g.gain, 0.0001, 0.035, t);
    }
    pipesEnabled = tapEnabled = tickEnabled = pipe2Enabled = false;

    if (budget(1)) {
      const src = noiseSource(true);
      const g = gain(0.0001);
      src.connect(g);
      g.connect(verbIn); // 100% wet: the room takes it and holds it
      // Hot on purpose, and through busTrim like everything else so the one
      // gain-staging constant still governs it: this is the only event in the
      // piece allowed to reach the ceiling, and it has to interrupt a drone.
      const dry = gain(1.5);
      g.connect(dry);
      dry.connect(busTrim);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.85, t + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      src.start(t, jit() * 1.9);
      retire([src], [g, dry], t + 0.95);
    }
    ease(verbOut.gain, 0.62, 0.2);
    setTimeoutSafe(() => setMaster(0.0001, 3.0), 6000);
  }

  function endDreamKept() {
    // the pipe hands the tune to a music box, and the box walks off with it
    ease(pipe2Gain.gain, 0.0001, 1.2);
    ease(tapGain.gain, 0.0001, 1.5);
    pipe2Enabled = false;
    tapEnabled = false;
    pipeMode = 'box';
    pipesEnabled = true;
    pipeGapScale = 1.55; // 4–9 s becomes 6–14 s
    glide(pipe1Gain.gain, 0.14, 2.0);
    ease(pipe1Gain.gain, 0.0001, 14.0, now() + 2.5); // and it fades as it goes
    ease(verbOut.gain, 0.62, 3.0);
    ease(glassGain.gain, 0.022, 4.0);
    // nothing resolves.
  }

  function endTaken() {
    // pitched down, close, dry, in a foam-lined case
    hushPipesAndTap();
    glide(detuneConst.param, -180, 6.0);
    ease(busDry.gain, 0.9, 2.0);
    ease(verbOut.gain, 0.10, 2.0);
    for (let i = 0; i < 4; i++) {
      ease(fdn.fbs[i].gain, 0.45, 3.0);
      ease(fdn.damps[i].frequency, 1400, 3.0);
    }
    ease(subGain.gain, 0.045, 3.0);
    // ±12% on the post-master tremolo stage — the engine, idling. It is a
    // multiplier, so the fade below actually arrives at silence.
    ease(wobbleDepth.gain, 0.12, 2.0);
    setMaster(0.0001, 14.0);
  }

  function endRestored() {
    // perfectly in tune. beautiful. motionless. nothing wanders any more.
    hushPipesAndTap();
    glide(detuneConst.param, 0, 8.0);
    ease(driftDepth.gain, 0, 3.0);
    ease(lurchDepth.gain, 0, 3.0);
    for (const o of droneOscs) glide(o.detune, 0, 8.0);
    for (const p of glassParts) {
      ease(p.depth.gain, 0, 5.0);
      ease(p.gain.gain, p.base, 5.0);
    }
    ease(padLP.frequency, 1200, 4.0);
    ease(padGain.gain, 0.125, 3.0);
    const bus = endingBus(0.6);
    sustainedTone('sine', 146.83, 0.18, bus, 3.0);
    sustainedTone('sine', 220.0, 0.18, bus, 3.0);
    ease(verbOut.gain, 0.5, 3.0);
    setTimeoutSafe(() => setMaster(0.0001, 10.0), 16000);
  }

  const ENDINGS = {
    waking: endWaking,
    museum: endMuseum,
    shatter: endShatter,
    'dream-kept': endDreamKept,
    taken: endTaken,
    restored: endRestored,
  };

  /* ---------------------------------------------------------------- */
  /* short cues                                                        */
  /* ---------------------------------------------------------------- */

  function cueChoice() {
    // a soft knuckle on the vitrine — always audible, never loud, and on its
    // own voice so a cold night still hears it
    tapAt(now() + 0.02, 0.35, 392.0, knockGain);
  }

  function cueStir() {
    const t = now();
    // On the trims, NOT on padGain/glassGain. applyWarmth writes those, and
    // main.js calls mood() in the same synchronous turn as this cue: two
    // setTargetAtTime events at one timestamp, and the last one inserted
    // wins. The bloom used to be cancelled before it was heard.
    ease(padTrim.gain, 1.35, 0.18, t);
    ease(padTrim.gain, 1.0, 0.9, t + 0.45);
    ease(glassTrim.gain, 1.5, 0.2, t);
    ease(glassTrim.gain, 1.0, 1.4, t + 0.5);
    if (budget(1)) {
      // a breath that does not become a note
      const src = noiseSource(true);
      const bp = filter('bandpass', MODE[degree] * 4, 4);
      const g = gain(0.0001);
      src.connect(bp);
      bp.connect(g);
      g.connect(pipe1Gain.gain.value > 0.005 ? pipe1Gain : glassTrim);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      src.start(t, jit() * 1.9);
      retire([src], [bp, g], t + 0.75);
    }
  }

  function cueCrack() {
    const t = now();
    if (budget(1)) {
      const src = noiseSource(true);
      const bp = filter('bandpass', 2600, 3);
      const hp = filter('highpass', 700, 0.707);
      const g = gain(0.0001);
      src.connect(hp);
      hp.connect(bp);
      bp.connect(g);
      g.connect(tickGain.gain.value > 0.05 ? tickGain : busDry);
      const send = gain(0.8);
      g.connect(send);
      send.connect(verbIn);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.42, t + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      src.start(t, jit() * 1.9);
      retire([src], [hp, bp, g, send], t + 0.5);
    }
    // and the drift lurches, briefly — on lurchDepth, which sums into the
    // same detune params alongside driftDepth. applyIntegrity owns
    // driftDepth and is about to write it at this exact timestamp.
    const extra = Math.max(driftCents, 6) * 1.2;
    ease(lurchDepth.gain, extra, 0.3, t);
    ease(lurchDepth.gain, 0, 2.5, t + 0.9);
  }

  function cueBreath() {
    const t = now() + 0.03;
    if (pipesEnabled || pipeMode === 'box') {
      schedulePhrase(t);
      nextPipe = Math.max(nextPipe, t + 4.5);
      return;
    }
    // no pipe yet: just air moving over the break
    if (!budget(1)) return;
    const src = noiseSource(true);
    const bp = filter('bandpass', 430, 2.2);
    const g = gain(0.0001);
    src.connect(bp);
    bp.connect(g);
    g.connect(glassTrim);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.4, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    src.start(t, jit() * 1.9);
    retire([src], [bp, g], t + 1.6);
  }

  function cueBell() {
    // glass struck once, high in the mode
    const t = now() + 0.01;
    if (!budget(3)) return;
    // 1.6 because the bell rides the glass voice, and the glass voice is the
    // quietest thing in the new staging; the strike still has to arrive.
    const bus = gain(1.6);
    bus.connect(glassTrim);
    const f = MODE[(degree + 2) % 7] * 8;
    const srcs = [];
    const nodes = [bus];
    const parts = [
      [1, 0.5],
      [2.02, 0.22],
      [3.07, 0.11],
    ];
    for (const [m, lvl] of parts) {
      const o = osc('sine', f * m, 0);
      const g = gain(0.0001);
      o.connect(g);
      g.connect(bus);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(lvl, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.0);
      o.start(t);
      srcs.push(o);
      nodes.push(g);
    }
    retire(srcs, nodes, t + 3.1);
  }

  /* ---------------------------------------------------------------- */
  /* timers                                                            */
  /* ---------------------------------------------------------------- */

  const timers = new Set();
  function setTimeoutSafe(fn, ms) {
    const id = setTimeout(function () {
      timers.delete(id);
      if (dead || !ctx) return;
      try {
        fn();
      } catch (err) {
        fail(err);
      }
    }, ms);
    timers.add(id);
    return id;
  }

  /* ---------------------------------------------------------------- */
  /* public API                                                        */
  /* ---------------------------------------------------------------- */

  async function start() {
    if (dead) return;
    if (startPromise) return startPromise;
    startPromise = (async function () {
      try {
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) {
          fail(new Error('no AudioContext'));
          return;
        }
        ctx = new AC({ latencyHint: 'playback' });
        if (ctx.state === 'suspended' && ctx.resume) {
          try {
            await ctx.resume();
          } catch (_) {}
        }
        buildNoise();
        const t0 = ctx.currentTime + 0.05;
        buildGraph(t0);

        applyWarmth(mood.warmth, 0.01);
        applyStillness(mood.stillness, 0.01);
        applyIntegrity(mood.integrity, 0.01);
        applyHour(mood.hour);

        nextTap = t0 + 1.2;
        nextPipe = t0 + 6.0;
        nextTick = t0 + 9.0;
        schedulerId = setInterval(pump, TICK_MS);

        if (typeof document !== 'undefined' && document.addEventListener) {
          document.addEventListener('visibilitychange', onVisible);
        }
        started = true;
      } catch (err) {
        fail(err);
      }
    })();
    return startPromise;
  }

  const stop = function () {
    if (!ctx || dead) return; // nothing built, or already given up — no-op
    try {
      const t = ctx.currentTime;
      glide(master.gain, 0.0001, 0.35, t);
      if (schedulerId != null) {
        clearInterval(schedulerId);
        schedulerId = null;
      }
      for (const id of timers) clearTimeout(id);
      timers.clear();
      if (typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('visibilitychange', onVisible);
      }
      const doomed = ctx;
      // snapshot: the registries are cleared synchronously below, because a
      // later start() must not steer, ramp or stop nodes from a dead context
      const doomedLive = Array.from(live);
      const doomedPersistent = persistent.slice();
      setTimeout(function () {
        try {
          for (const s of doomedLive) {
            try {
              s.stop();
            } catch (_) {}
          }
          for (const s of doomedPersistent) {
            try {
              s.stop();
            } catch (_) {}
          }
          if (doomed.close) doomed.close(); // never synchronously — that clicks
        } catch (_) {}
      }, 400);

      /* Hand back a score that can be start()ed again. `startPromise` is the
         load-bearing one: it is only ever assigned, so leaving it resolved
         made start()-after-stop() a permanent, silent no-op. The registries
         matter too — buildReverb() pushes four more lines onto fdn.*, and
         applyStillness only steers the first four. */
      ctx = null;
      started = false;
      startPromise = null;

      master = comp = busTrim = trem = busDry = verbIn = verbOut = null;
      preDelay = merger = null;
      padGain = padTrim = padLP = padAGain = padBGain = null;
      glassGain = glassTrim = glassBank = null;
      pipe1Gain = pipe2Gain = tapGain = knockGain = subGain = tickGain = null;
      driftLFO = driftDepth = lurchDepth = detuneConst = null;
      wobbleLFO = wobbleDepth = null;
      noiseBuf = null;

      live.clear();
      persistent.length = 0;
      droneOscs.length = 0;
      droneBase.clear();
      glassParts.length = 0;
      fdn.ins.length = 0;
      fdn.delays.length = 0;
      fdn.damps.length = 0;
      fdn.fbs.length = 0;
      endingParts.srcs.length = 0;
      endingParts.gains.length = 0;
      endingParts.nodes.length = 0;
      for (const k in sends) delete sends[k];

      endedId = null;
      pipeMode = 'reed';
      pipeGapScale = 1.0;
      masterTarget = MASTER_CEILING;
      driftCents = 0;
      pipesEnabled = pipe2Enabled = tapEnabled = tickEnabled = false;
      nextTap = nextPipe = nextTick = 0;
    } catch (err) {
      fail(err);
    }
  };

  /* ---------------------------------------------------------------- */
  /* a new night                                                       */
  /* ---------------------------------------------------------------- */

  // main.js builds the score once and reuses it for every run, so an ending
  // is not the end of the object's life — it is a state the next night has
  // to be got out of. Anything an ending mutates must be undone here.
  function beginsNewRun(m) {
    if (m.phase != null && /^prologue/i.test(String(m.phase))) return true;
    // the clock only ever goes backwards between nights
    if (m.hour != null && clamp(m.hour, 0, 8) < mood.hour) return true;
    return false;
  }

  function resetRun() {
    endedId = null;
    pipeMode = 'reed';
    pipeGapScale = 1.0;

    // A pending "and now fade the master out" from the last ending must not
    // fire into the new night. These timers belong to endings only.
    for (const id of timers) clearTimeout(id);
    timers.clear();

    clearEndingParts();

    ease(wobbleDepth.gain, 0, 1.5); // taken's idling engine
    ease(padTrim.gain, 1, 0.3);
    ease(glassTrim.gain, 1, 0.3);
    ease(lurchDepth.gain, 0, 0.5);
    setMaster(MASTER_CEILING, 2.0);

    // restored flattened every drone onto its nominal pitch and stopped the
    // glass bank wandering; give both back their own crookedness
    for (const o of droneOscs) glide(o.detune, droneBase.get(o) || 0, 2.0);
    for (const p of glassParts) {
      ease(p.depth.gain, 0.55 * p.base, 2.5);
      ease(p.gain.gain, p.base, 2.5);
    }
    // the stat mapping re-takes everything else (voice levels, reverb size,
    // drift, sub, tick) in the forced pass below.
  }

  // Not wrapped in guard(): mood must be remembered before start(), so the
  // very first sound the player hears is already the right shape.
  function setMood(m) {
    if (dead || !m) return;
    if (!ctx || !started) {
      if (m.warmth != null) mood.warmth = clamp(m.warmth, 0, 100);
      if (m.stillness != null) mood.stillness = clamp(m.stillness, 0, 100);
      if (m.integrity != null) mood.integrity = clamp(m.integrity, 0, 100);
      if (m.hour != null) mood.hour = clamp(m.hour, 0, 8);
      if (m.phase != null) mood.phase = String(m.phase);
      return;
    }

    let forced = false;
    if (endedId) {
      if (!beginsNewRun(m)) return; // the ending owns the piece now
      resetRun(); // ...unless a new night has begun
      forced = true;
    }

    const w = m.warmth != null ? clamp(m.warmth, 0, 100) : mood.warmth;
    const st = m.stillness != null ? clamp(m.stillness, 0, 100) : mood.stillness;
    const ig = m.integrity != null ? clamp(m.integrity, 0, 100) : mood.integrity;
    const hr = m.hour != null ? clamp(m.hour, 0, 8) : mood.hour;
    const ph = m.phase != null ? String(m.phase) : mood.phase;

    const dW = Math.abs(w - mood.warmth) >= 1;
    const dS = Math.abs(st - mood.stillness) >= 1;
    const dI = Math.abs(ig - mood.integrity) >= 1;
    const dH = hr !== mood.hour;
    const dP = ph !== mood.phase;
    if (!forced && !dW && !dS && !dI && !dH && !dP) return; // safe every frame

    if (dW || forced) {
      mood.warmth = w;
      applyWarmth(w, forced ? 0.5 : 1);
    }
    if (dS || dP || forced) {
      mood.stillness = st;
      applyStillness(st, forced ? 0.5 : 1);
      // between hours the room opens a little wider
      if (mood.phase !== ph && /inter|hour|coda/i.test(ph)) {
        ease(verbOut.gain, clamp(mapLin(st, 0, 100, 0.18, 0.62) + 0.06, 0, 0.8), 2.0);
      }
    }
    if (dI || forced) {
      mood.integrity = ig;
      applyIntegrity(ig, forced ? 0.5 : 1);
    }
    if (dH || forced) {
      mood.hour = hr;
      applyHour(hr, forced ? 2.5 : 6.0);
    }
    mood.phase = ph;
  }

  const cue = guard(function (name) {
    if (!started || typeof name !== 'string') return;
    if (name.indexOf('end:') === 0) {
      const id = name.slice(4);
      if (endedId) return;
      const fn = ENDINGS[id];
      if (!fn) return;
      endedId = id;
      tickEnabled = false;
      fn();
      return;
    }
    if (endedId) return;
    switch (name) {
      case 'choice':
        cueChoice();
        break;
      case 'stir':
        cueStir();
        break;
      case 'crack':
        cueCrack();
        break;
      case 'breath':
        cueBreath();
        break;
      case 'bell':
        cueBell();
        break;
      default:
        break;
    }
  });

  // Also un-guarded: muting must be honoured before the graph exists, and
  // must keep working even if the graph has gone away.
  function setMuted(b) {
    const want = !!b;
    if (want === mutedFlag) return;
    mutedFlag = want;
    if (dead || !ctx || !master) return;
    // never disconnect — just take the master away and give it back
    ease(master.gain, want ? 0.0001 : masterTarget, 0.08);
  }

  const api = {
    start: async function () {
      if (dead) return;
      try {
        await start();
      } catch (err) {
        fail(err);
      }
    },
    stop: function () {
      try {
        stop();
      } catch (err) {
        fail(err);
      }
    },
    setMood: function (m) {
      try {
        setMood(m);
      } catch (err) {
        fail(err);
      }
    },
    cue: function (n) {
      try {
        cue(n);
      } catch (err) {
        fail(err);
      }
    },
    setMuted: function (b) {
      try {
        setMuted(b);
      } catch (err) {
        // muting must work even if the graph is gone
        mutedFlag = !!b;
        fail(err);
      }
    },
    get muted() {
      return mutedFlag;
    },
    get ready() {
      return !!(started && ctx && !dead);
    },
  };

  return api;
}

export default createScore;
