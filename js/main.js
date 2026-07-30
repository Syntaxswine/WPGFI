/* ==========================================================================
   js/main.js — wiring, input, the run loop.

   Boot → title → prologue → seven hours (encounter · choice · result ·
   interstitial) → dawn → ending → another night.

   Everything this file knows about the other modules is in SPEC.md §2, §4,
   §5, §6, §7 and §8. Nothing else is assumed. state.js / content.js /
   faun.js / audio.js are loaded dynamically so that one missing or broken
   module degrades instead of blanking the page.
   ========================================================================== */

import { createUI } from './ui.js';

const LS_ENDINGS = 'rug.endings.v1';
const LS_MUTED   = 'rug.muted.v1';
const TOTAL_ENDINGS = 6;

/* -------------------------------------------------------------- prologue --
   content.js is not contracted to export a prologue (SPEC §5 lists
   ENCOUNTERS, ENDINGS, INTERSTITIALS only). If it ever exports PROLOGUE, or
   an INTERSTITIALS[0], that wins; otherwise this stands in. Local to this
   file — no new cross-module API. */
const FALLBACK_PROLOGUE = `
The last school group went out at four. The doors were locked at six. The
lights came down one bank at a time, and now the gallery holds nothing but the
low green of the exit signs and the standby glow along the vitrine.

You are Accession 1904.211. Sleeping satyr, fragment. Four hundred kilos of
nothing at all, reclining on your left hip with your arm thrown up behind your
head, the way a man sleeps who has been drinking on a hillside.

The air handler brings the room to nineteen degrees and holds it there. It has
held it there for a hundred and twenty years.

Under the green, at the shoulder, the red is showing again.`;

/* ------------------------------------------------------------- storage ---- */

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode, file:// */ }
}

function foundEndings() {
  const v = readStore(LS_ENDINGS, []);
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
}
function recordEnding(id) {
  if (!id) return foundEndings();
  const found = foundEndings();
  if (!found.includes(id)) { found.push(id); writeStore(LS_ENDINGS, found); }
  return found;
}

/* ---------------------------------------------------------------- seed ---- */

function randomSeed() {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return (a[0] >>> 0) || 1;
  } catch {
    return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
  }
}
function seedFromUrl() {
  try {
    const raw = new URLSearchParams(location.search).get('seed');
    if (raw == null) return null;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n)) return null;
    return (n >>> 0) || 1;
  } catch { return null; }
}
function putSeedInUrl(seed) {
  try {
    const url = new URL(location.href);
    url.searchParams.set('seed', String(seed));
    history.replaceState(null, '', url);
  } catch { /* file:// can refuse; the run is unaffected */ }
}

/* --------------------------------------------------------------- audio ---- */

const NULL_SCORE = {
  start: () => Promise.resolve(),
  stop() {}, setMood() {}, cue() {}, setMuted() {},
  get muted() { return true },
  get ready() { return false },
};

/* Every call to the score is wrapped: SPEC §7 says it never throws, but a
   half-written module in a parallel branch will. */
function guardScore(score) {
  if (!score || typeof score !== 'object') return NULL_SCORE;
  const safe = (name, fallback) => (...args) => {
    try {
      const fn = score[name];
      return typeof fn === 'function' ? fn.apply(score, args) : fallback;
    } catch (err) { console.warn(`[audio] ${name} failed`, err); return fallback; }
  };
  return {
    start: (...a) => { try { return Promise.resolve(score.start && score.start(...a)); }
                       catch (e) { console.warn('[audio] start failed', e); return Promise.resolve(); } },
    stop: safe('stop'),
    setMood: safe('setMood'),
    cue: safe('cue'),
    setMuted: safe('setMuted'),
    get muted() { try { return !!score.muted; } catch { return true; } },
    get ready() { try { return !!score.ready; } catch { return false; } },
  };
}

/* ----------------------------------------------------------------- boot --- */

const prefersReduced =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let ui, faun, score = NULL_SCORE, State, content;
let muted = readStore(LS_MUTED, false) === true;
let audioArmed = false;
let runToken = 0;
let resolveChoice = null;

function onChoice(choiceId) {
  const r = resolveChoice;
  resolveChoice = null;
  if (r) r(choiceId);
}
function waitForChoice() {
  return new Promise((resolve) => { resolveChoice = resolve; });
}
function abortRun() {
  runToken += 1;
  if (resolveChoice) { const r = resolveChoice; resolveChoice = null; r(undefined); }
  if (ui) ui.cancelPending();
}

/* SPEC §7: start() must come from a user gesture. Browsers do not always
   agree about which gesture counts, so we keep listening until the score
   actually reports ready rather than firing once and hoping. */
let armAttempts = 0;
let arming = false;
function armAudio() {
  if (audioArmed || arming || score === NULL_SCORE) return;
  arming = true;
  armAttempts += 1;
  score.setMuted(muted);
  Promise.resolve(score.start()).catch(() => {}).then(() => {
    arming = false;
    if (score.ready || armAttempts >= 8) {
      audioArmed = true;
      removeArmListeners();
    }
    if (ui) ui.setAudioState(!muted, score.ready);
  });
}

const ARM_EVENTS = ['pointerdown', 'keydown', 'touchstart'];
function addArmListeners() {
  for (const e of ARM_EVENTS) document.addEventListener(e, armAudio, { passive: true });
}
function removeArmListeners() {
  for (const e of ARM_EVENTS) document.removeEventListener(e, armAudio, { passive: true });
}
function onToggleAudio() {
  muted = !muted;
  writeStore(LS_MUTED, muted);
  armAudio();                    // the toggle is itself a gesture
  score.setMuted(muted);
  if (ui) ui.setAudioState(!muted, score.ready);
}

function mood(state, phase) {
  if (!state) return;
  score.setMood({
    warmth: state.warmth, stillness: state.stillness, integrity: state.integrity,
    hour: state.hour, phase,
  });
}

function endingObject(id) {
  const table = (content && content.ENDINGS) || {};
  const e = table[id];
  if (e && typeof e === 'object') return e;
  return {
    title: 'The night ends',
    text: 'The lights come up in stages. Somewhere a door is unlocked.',
    coda: '',
    palette: 'cold',
    rank: 99,
  };
}

function prologueText() {
  if (content && typeof content.PROLOGUE === 'string' && content.PROLOGUE.trim()) return content.PROLOGUE;
  const inter = (content && content.INTERSTITIALS) || {};
  if (typeof inter[0] === 'string' && inter[0].trim()) return inter[0];
  return FALLBACK_PROLOGUE;
}
function interstitialText(hour) {
  const inter = (content && content.INTERSTITIALS) || {};
  const t = inter[hour] != null ? inter[hour] : inter[String(hour)];
  return (typeof t === 'string' && t.trim()) ? t : 'The gallery holds its temperature. Nothing else happens.';
}

/* ------------------------------------------------------------- the loop --- */

async function run(seed) {
  const token = ++runToken;
  const alive = () => token === runToken;

  putSeedInUrl(seed);
  ui.setPalette(null);
  if (faun) faun.setPalette(null);

  let state = State.newState(seed);
  if (faun) faun.render(state);
  ui.meters(state);
  mood(state, 'prologue');

  await ui.showPrologue(prologueText());
  if (!alive()) return;

  // hour 0 is the prologue; the night begins at 1
  if (!(state.hour >= 1)) state = { ...state, hour: 1 };
  if (faun) faun.render(state);
  ui.meters(state);

  /* INTERSTITIALS is keyed 1..8. The loop shows the key of the hour about to
     begin, so [1] is the beat between the prologue and the first hour and
     [8] is dawn. Every key gets used. */
  mood(state, 'interstitial');
  await ui.showInterstitial(interstitialText(1), 1);
  if (!alive()) return;

  let guard = 0;
  while (!state.ending && guard++ < 64) {
    let enc = null;
    try { enc = State.pickEncounter(state, content); }
    catch (err) { console.error('[content] pickEncounter threw', err); enc = null; }

    /* Safety valve. SPEC §4 guarantees ten encounters, so this should never
       fire; if the roster is thin, the hour still passes. */
    if (!enc) {
      if (state.hour >= 7) { state = { ...state, ending: State.resolveDawn(state) }; break; }
      state = { ...state, hour: state.hour + 1 };
      ui.meters(state);
      mood(state, 'interstitial');
      await ui.showInterstitial(interstitialText(state.hour), state.hour);
      if (!alive()) return;
      continue;
    }

    mood(state, 'encounter');
    score.cue('bell');
    ui.showEncounter(enc, state);
    const choiceId = await waitForChoice();
    if (!alive()) return;

    if (choiceId == null) {           // malformed encounter: no usable choice
      state = { ...state, hour: state.hour + 1 };
      if (state.hour > 7) { state = { ...state, ending: State.resolveDawn(state) }; break; }
      ui.meters(state);
      await ui.showInterstitial(interstitialText(state.hour), state.hour);
      if (!alive()) return;
      continue;
    }

    score.cue('choice');

    let res;
    try {
      res = State.applyChoice(state, enc, choiceId, content);
    } catch (err) {
      console.error('[state] applyChoice threw', err);
      ui.showError('The night will not resolve',
        `applyChoice failed on encounter ${enc.id} / choice ${choiceId}. ${err && err.message}`);
      return;
    }

    state = res.state;
    if (faun) faun.render(state);
    ui.meters(state);

    if (res.pulse) {
      if (faun) faun.pulse(res.pulse);
      if (res.pulse === 'stir' || res.pulse === 'crack') score.cue(res.pulse);
    }
    mood(state, 'result');

    await ui.showResult(res.result, res.deltas);
    if (!alive()) return;

    /* SPEC §5: endingFor reports the mid-run early endings only. A non-null
       answer means the night stopped; a null answer past hour 7 means it
       simply got light, and only that earns the dawn beat.
       The `ending: null` copy matters: once applyChoice has stamped an ending
       onto the state, endingFor short-circuits and echoes it back, which would
       make every dawn look like an early stop. */
    let early = null;
    try { early = State.endingFor({ ...state, ending: null }) || null; }
    catch (err) { console.error('[state] endingFor threw', err); }

    let ending = res.ending || early || null;
    if (!ending && state.hour > 7) {
      try { ending = State.resolveDawn(state); } catch (err) { console.error('[state] resolveDawn threw', err); }
    }
    if (ending) {
      state = { ...state, ending };
      if (!early && state.hour > 7) {
        mood(state, 'interstitial');
        await ui.showInterstitial(interstitialText(8), 8);
        if (!alive()) return;
      }
      break;
    }

    mood(state, 'interstitial');
    await ui.showInterstitial(interstitialText(state.hour), state.hour);
    if (!alive()) return;
  }

  if (!state.ending) state = { ...state, ending: 'museum' };
  await finish(state, token);
}

async function finish(state, token) {
  if (token !== runToken) return;
  const id = state.ending;
  const ending = endingObject(id);

  const isNew = !foundEndings().includes(id);
  const found = recordEnding(id);

  if (faun) { faun.render(state); faun.setPalette(ending.palette); }
  mood(state, 'ending');
  score.cue('end:' + id);

  ui.showEnding(ending, state);
  ui.setEndingsFound(found, (content && content.ENDINGS) || null, TOTAL_ENDINGS, isNew ? id : null);
  ui.renderCredit(state.seed);
}

function onRestart() {
  abortRun();
  const seed = randomSeed();
  ui.setPalette(null);
  run(seed).catch(fatal);
}

function fatal(err) {
  console.error(err);
  if (ui) ui.showError('Condition report',
    `Something in the object failed. ${err && err.message ? err.message : err}`);
}

/* ------------------------------------------------------------------ boot -- */

async function loadModules() {
  const problems = [];

  let stateMod = null, contentMod = null;
  try { stateMod = await import('./state.js'); }
  catch (err) { problems.push(['js/state.js', err]); }
  try { contentMod = await import('./content.js'); }
  catch (err) { problems.push(['js/content.js', err]); }

  if (problems.length) {
    const list = problems.map(([f, e]) => `${f} — ${e && e.message ? e.message : e}`).join('  ');
    ui.showError('The object cannot be displayed',
      `The rules and the prose are load-bearing. This did not load:\n\n${list}`);
    return false;
  }

  State = stateMod;
  /* SPEC §2: pickEncounter(state, content) / applyChoice(state, enc, id, content).
     `content` is passed as a plain object carrying every content export. */
  content = { ...contentMod };

  /* The faun is the health bar, but a missing one must not eat the night. */
  try {
    const faunMod = await import('./faun.js');
    const mount = document.getElementById('faun-mount');
    faun = faunMod.createFaun(mount, { reducedMotion: prefersReduced });
    if (faun && faun.el && mount && !mount.contains(faun.el)) mount.appendChild(faun.el);
  } catch (err) {
    console.warn('[faun] unavailable', err);
    faun = null;
    const mount = document.getElementById('faun-mount');
    if (mount) mount.style.display = 'none';
  }

  /* Audio: optional by contract and by taste. */
  try {
    const audioMod = await import('./audio.js');
    score = guardScore(audioMod.createScore());
  } catch (err) {
    console.warn('[audio] unavailable', err);
    score = NULL_SCORE;
  }
  score.setMuted(muted);
  ui.setAudioState(!muted, score.ready);
  return true;
}

async function boot() {
  ui = createUI(document.getElementById('app'), { onChoice, onRestart, onToggleAudio });
  ui.setAudioState(!muted, false);

  const ok = await loadModules();
  if (!ok) return;

  // Audio never autoplays: it waits for a real gesture, anywhere on the page.
  if (score !== NULL_SCORE) addArmListeners();

  // ?seed=… makes a night shareable; otherwise the night is picked here and
  // written into the address bar so it can be shared afterwards.
  const urlSeed = seedFromUrl();
  const seed = urlSeed != null ? urlSeed : randomSeed();
  putSeedInUrl(seed);

  await ui.showTitle({
    seed,
    found: foundEndings(),
    endings: content.ENDINGS || null,
    total: TOTAL_ENDINGS,
  });

  await run(seed);
}

boot().catch(fatal);
