/* ==========================================================================
   js/ui.js — DOM rendering of text, choices and meters.
   Contract: SPEC.md §8.

     export function createUI(root, { onChoice, onRestart, onToggleAudio }): {
       showPrologue(text), showEncounter(enc, state), showResult(text, deltas),
       showInterstitial(text, hour), showEnding(ending, state),
       meters(state), setPalette(name), flashDelta(deltas), setAudioState(on, ready)
     }

   Owner-private extensions (ui.js and main.js are written by the same hand;
   nothing outside these two files may rely on them):
     - showPrologue / showResult / showInterstitial return a Promise that
       resolves when the player advances. The contracted signatures are
       unchanged; only the return value is used.
     - showTitle(opts), setEndingsFound(found, endings), showError(msg),
       cancelPending().
   ========================================================================== */

const CLOCK = ['', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00'];
const METERS = [
  { key: 'warmth',    label: 'Warmth' },
  { key: 'stillness', label: 'Stillness' },
  { key: 'integrity', label: 'Integrity' },
];
const PALETTES = new Set(['warm', 'cold', 'broken', 'amber']);

/* The two warning tells. They say different things on purpose.

   The authored one (content.js `warn: true`) is about the ACT: this is a
   dangerous thing to do, whoever is doing it. The dynamic one is about YOU:
   the act is ordinary, and you are the one who cannot take it. As the night
   wears on and the plaster goes, more and more of the world starts carrying
   the second mark — which is the fiction as well as the safety rule. */
const WARN_TELL  = 'This one can break something';
const FRAIL_TELL = 'There is not enough of you left';

function reducedMotion() {
  return typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* Template literals in content.js arrive indented. Split on blank lines,
   collapse the rest. */
function paragraphs(text) {
  return String(text == null ? '' : text)
    .replace(/\r\n/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

/* ==========================================================================
   The dynamic warning tell — SPEC §4, "Never spring an irreversible bad end
   unannounced."

   `choice.warn` is authored, static content. Lethality is not: the same
   passive-sounding choice is free at integrity 60 and fatal at integrity 7,
   because a turn costs more than the choice's own `effects.integrity`. The
   stillness regen, the ember on a warm line, the warmth→integrity coupling
   (DOUBLED while restless), and the vitrine tax all land inside the same
   `applyChoice` call, and content cannot see any of them.

   So do not restate that arithmetic here. A copy of a formula owned by
   another file is a copy that drifts, and this one is a safety rule. Ask
   state.js instead: `applyChoice` is contracted pure (SPEC §2 — it clones,
   it never mutates the input, and it does not touch `rngState`), so running
   it against the very state we are about to offer is an exact, free dry run
   of the turn. The pricing is always state.js's own, whatever it becomes.

   The module is pulled in lazily and defensively rather than with a static
   import: js/main.js boots the UI *first* and then degrades gracefully when
   state.js or content.js will not load (it shows a condition-report card).
   A static import here would kill that card by taking ui.js down with them.
   The promise resolves in a microtask once main.js has the modules cached —
   long before any encounter is rendered, and always before a click can be
   dispatched — and if it never resolves, the authored `warn` flags render
   exactly as they did before.
   ========================================================================== */

let pricing = null;         // the js/state.js namespace, once it is here
let pricingContent;         // plain object of content.js exports, if it loads
let pricingReady = null;    // the in-flight load, or null

function loadPricing() {
  if (pricingReady) return pricingReady;
  pricingReady = Promise.all([
    import('./state.js').catch(() => null),
    import('./content.js').catch(() => null),
  ]).then(([s, c]) => {
    if (s && typeof s.applyChoice === 'function') pricing = s;
    // main.js passes `{ ...contentMod }`; match it exactly so the dry run and
    // the real turn read the same ember streak out of `history`.
    if (c) pricingContent = { ...c };
    return pricing;
  }).catch(() => null);
  return pricingReady;
}

/** Would taking this choice, from this state, right now, end the run at 0? */
function endsInPieces(choice, enc, state) {
  if (!pricing || !choice || !state || state.ending) return false;
  try {
    const out = pricing.applyChoice(state, enc, choice.id, pricingContent);
    if (!out) return false;
    // shatter *is* integrity <= 0 in both resolution paths; check the number
    // as well, so a future ending id cannot quietly turn the tell off.
    return out.ending === 'shatter' || Number(out.state && out.state.integrity) <= 0;
  } catch {
    return false;   // never let a content bug cost the player the render
  }
}

export function createUI(root, { onChoice, onRestart, onToggleAudio } = {}) {
  const doc = (root && root.ownerDocument) || document;
  const scope = root || doc.body;

  /* ---- mount points (from index.html; created if a host omits them) ---- */
  const pick = (id, cls, parent) => {
    let node = doc.getElementById(id);
    if (!node) {
      node = el('div', cls);
      node.id = id;
      (parent || scope).appendChild(node);
    }
    return node;
  };

  const stage    = pick('stage', 'stage');
  const head     = pick('scene-head', 'scene-head', stage);
  const prose    = pick('prose', 'prose', stage);
  const choices  = pick('choices', 'choices-wrap', stage);
  const meterBox = pick('meters', 'meters');
  const audioBtn = doc.getElementById('audio-toggle');

  if (!prose.hasAttribute('aria-live')) prose.setAttribute('aria-live', 'polite');
  if (!stage.hasAttribute('tabindex')) stage.setAttribute('tabindex', '-1');

  /* ---- state private to the UI ---- */
  let pendingAdvance = null;   // resolve fn for showResult/showInterstitial/...
  let advanceBtn = null;
  let choiceLocked = false;
  let lastState = null;
  const deltaNodes = {};
  const fillNodes = {};

  /* ---------------------------------------------------------------- meters */

  const meterFoot = el('div', 'meters__foot');
  function buildMeters() {
    meterBox.textContent = '';
    for (const m of METERS) {
      const wrap = el('div', `meter meter--${m.key}`);
      const top = el('div', 'meter__top');
      top.appendChild(el('span', 'meter__label', m.label));
      const delta = el('span', 'meter__delta');
      delta.setAttribute('aria-hidden', 'true');
      top.appendChild(delta);
      const rail = el('div', 'meter__rail');
      const fill = el('div', 'meter__fill');
      rail.appendChild(fill);
      wrap.appendChild(top);
      wrap.appendChild(rail);
      meterBox.appendChild(wrap);
      deltaNodes[m.key] = delta;
      fillNodes[m.key] = fill;
    }
    meterBox.appendChild(meterFoot);
  }
  buildMeters();

  function meters(state) {
    if (!state) return;
    lastState = state;
    for (const m of METERS) {
      const v = Math.max(0, Math.min(100, Number(state[m.key]) || 0));
      const fill = fillNodes[m.key];
      if (fill) fill.style.width = v + '%';
    }
    meterBox.dataset.frail = (Number(state.integrity) || 0) < 25 ? '1' : '0';
    const hour = Number(state.hour) || 0;
    meterFoot.textContent = hour >= 1 && hour <= 7
      ? `${CLOCK[hour]} · hour ${hour} of seven`
      : (hour >= 8 ? 'dawn' : 'before the hour');
  }

  const deltaTimers = {};
  function flashDelta(deltas) {
    if (!deltas) return;
    for (const m of METERS) {
      const node = deltaNodes[m.key];
      if (!node) continue;
      const d = Number(deltas[m.key]) || 0;
      clearTimeout(deltaTimers[m.key]);
      if (!d) { node.classList.remove('is-on', 'is-up', 'is-down'); node.textContent = ''; continue; }
      node.textContent = d > 0 ? '+' : '−';   // no numbers. ever.
      node.classList.toggle('is-up', d > 0);
      node.classList.toggle('is-down', d < 0);
      node.classList.add('is-on');
      deltaTimers[m.key] = setTimeout(() => node.classList.remove('is-on'), 2200);
    }
  }

  /* --------------------------------------------------------------- palette */

  function setPalette(name) {
    const rootEl = doc.documentElement;
    if (name && PALETTES.has(name)) rootEl.setAttribute('data-palette', name);
    else rootEl.removeAttribute('data-palette');
  }

  /* ----------------------------------------------------------------- prose */

  function reveal(node) {
    node.classList.remove('is-in');
    if (!reducedMotion()) void node.offsetWidth;   // restart the transition
    // rAF makes the class flip a real transition rather than a same-frame
    // no-op; the timer is the safety net, because rAF does not run in a tab
    // that is not compositing and the text must never be left at opacity 0.
    const go = () => node.classList.add('is-in');
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
    setTimeout(go, 60);
  }

  let codaBox = null;
  function writeProse(text, extraClass) {
    if (codaBox) { codaBox.remove(); codaBox = null; }
    prose.className = 'prose' + (extraClass ? ' ' + extraClass : '');
    prose.textContent = '';
    const parts = paragraphs(text);
    if (!parts.length) parts.push('');
    for (const p of parts) prose.appendChild(el('p', null, p));
    reveal(prose);
  }

  function writeHead({ eyebrow, title, titleClass }) {
    head.textContent = '';
    if (eyebrow && eyebrow.length) {
      const row = el('p', 'eyebrow');
      eyebrow.filter(Boolean).forEach((bit, i) => {
        if (i) row.appendChild(el('span', 'eyebrow__sep', '·'));
        row.appendChild(el('span', null, bit));
      });
      head.appendChild(row);
    }
    if (title) {
      const h = el('h1', 'scene-title' + (titleClass ? ' ' + titleClass : ''), title);
      head.appendChild(h);
    }
  }

  function clearChoices() {
    choices.textContent = '';
    advanceBtn = null;
    choiceLocked = false;
  }

  function focusStage() {
    try { stage.focus({ preventScroll: true }); } catch { /* older engines */ }
  }

  /* --------------------------------------------------------------- advance */

  function advanceRow(label, hintKey, primary) {
    const row = el('div', 'advance-row');
    const b = el('button', 'btn' + (primary ? ' btn--primary' : ''), label);
    b.type = 'button';
    row.appendChild(b);
    if (hintKey) {
      const k = el('span', 'btn__key', hintKey);
      k.setAttribute('aria-hidden', 'true');
      row.appendChild(k);
    }
    return { row, b };
  }

  function waitAdvance(label, hintKey) {
    return new Promise((resolve) => {
      clearChoices();
      const { row, b } = advanceRow(label, hintKey || 'Enter', true);
      b.addEventListener('click', () => {
        if (!pendingAdvance) return;
        const done = pendingAdvance;
        pendingAdvance = null;
        advanceBtn = null;
        done();
      });
      choices.appendChild(row);
      advanceBtn = b;
      pendingAdvance = resolve;
      if (!reducedMotion()) setTimeout(() => { try { b.focus({ preventScroll: true }); } catch {} }, 420);
      else { try { b.focus({ preventScroll: true }); } catch {} }
    });
  }

  function cancelPending() {
    if (pendingAdvance) { const d = pendingAdvance; pendingAdvance = null; d(); }
    advanceBtn = null;
  }

  /* -------------------------------------------------------------- keyboard */

  function activeIsControl() {
    const a = doc.activeElement;
    return !!a && (a.tagName === 'BUTTON' || a.tagName === 'A' || a.tagName === 'INPUT');
  }

  function onKeydown(ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;

    if (/^[1-9]$/.test(ev.key)) {
      const btn = choices.querySelector(`.choice[data-index="${ev.key}"]:not([disabled])`);
      if (btn) { ev.preventDefault(); btn.click(); }
      return;
    }
    if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
      if (activeIsControl()) return;         // let the button handle itself
      if (advanceBtn) { ev.preventDefault(); advanceBtn.click(); return; }
      const first = choices.querySelector('.choice:not([disabled])');
      if (first && ev.key === 'Enter') { ev.preventDefault(); first.focus(); }
    }
  }
  doc.addEventListener('keydown', onKeydown);

  /* ----------------------------------------------------------- audio state */

  if (audioBtn && typeof onToggleAudio === 'function') {
    audioBtn.addEventListener('click', () => onToggleAudio());
  }
  function setAudioState(on, ready) {
    if (!audioBtn) return;
    audioBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    const text = audioBtn.querySelector('.audio-toggle__text');
    const word = on ? 'Sound on' : 'Sound off';
    if (text) text.textContent = word; else audioBtn.textContent = word;
    audioBtn.classList.toggle('is-unavailable', ready === false && on);
    audioBtn.setAttribute('aria-label',
      ready === false ? word + ' (the score has not started)' : word);
    audioBtn.title = ready === false
      ? 'The score starts on your first click or keypress.'
      : 'Mute or unmute the score.';
  }
  setAudioState(false, false);

  /* Warm the pricing module now, while the player is still on the title card,
     so the dynamic warning tell is decided synchronously at every encounter.
     Best-effort: it swallows its own failure and the authored flags stand. */
  loadPricing();

  /* --------------------------------------------------------------- screens */

  function showTitle({ seed, found = [], endings = null, total = 6 } = {}) {
    setPalette(null);
    writeHead({
      eyebrow: ['Gallery 4', 'closed to the public'],
      title: 'Red Under Green',
      titleClass: 'scene-title--label',
    });
    writeProse(
      `Sleeping satyr, fragment. Marble core, plaster, red bole ground, green-grey patina.\n\n` +
      `Hellenistic, 2nd century BCE. Left leg wanting below the knee; right forearm sheared. ` +
      `Accession 1904.211.\n\n` +
      `Seven hours of gallery night. One choice an hour. Read the note beside each choice — ` +
      `it is the only warning you get.`,
      'prose--label'
    );
    const p = waitAdvance('Begin the night', 'Enter');
    renderTally(found, endings, total, null);
    if (seed != null) renderCredit(seed);
    return p;
  }

  function showPrologue(text) {
    setPalette(null);
    writeHead({ eyebrow: ['Before the hour'], title: null });
    writeProse(text, 'prose--prologue');
    return waitAdvance('Listen', 'Enter');
  }

  function showEncounter(enc, state) {
    const hour = Number((state && state.hour) || 0);
    writeHead({
      eyebrow: [CLOCK[hour] || '', hour ? `Hour ${hour} of seven` : '', enc && enc.cast ? enc.cast : ''],
      title: (enc && enc.title) || '',
    });
    writeProse((enc && enc.text) || '', 'prose--encounter');
    renderChoices(enc, state);
  }

  function renderChoices(enc, state) {
    clearChoices();
    const list = el('ol', 'choices');
    const all = (enc && Array.isArray(enc.choices)) ? enc.choices : [];
    const usable = all.filter((c) => {
      if (!c) return false;
      if (typeof c.when !== 'function') return true;
      try { return !!c.when(state); } catch { return false; }
    });

    const rows = [];

    /* One place that writes the tell, so the authored and the dynamic marks
       can never disagree about the class, the text and the accessible name.
       `kind` is null (no tell), 'warn' (authored) or 'frail' (this state).
       'frail' outranks 'warn': when both are true, the specific one is the
       one worth reading. */
    function setTell(row, kind) {
      const { btn, body, choice, hintText, i } = row;
      if (row.tellNode) { row.tellNode.remove(); row.tellNode = null; }
      btn.classList.toggle('choice--warn', !!kind);
      btn.classList.toggle('choice--warn-frail', kind === 'frail');
      if (kind === 'frail') btn.dataset.frail = '1'; else delete btn.dataset.frail;

      const words = kind === 'frail' ? FRAIL_TELL : (kind === 'warn' ? WARN_TELL : '');
      if (words) {
        row.tellNode = el('span', 'choice__warn' + (kind === 'frail' ? ' choice__warn--frail' : ''), words);
        body.appendChild(row.tellNode);
      }
      // The hint and the warning are part of the accessible name, so a screen
      // reader gets exactly what a sighted reader gets: the flavour, no numbers.
      btn.setAttribute('aria-label',
        `${i + 1}. ${choice.label || choice.id}. ${hintText}` +
        (words ? `. Warning: ${words.charAt(0).toLowerCase()}${words.slice(1)}.` : ''));
    }

    usable.forEach((choice, i) => {
      const li = doc.createElement('li');
      const btn = el('button', 'choice');
      btn.type = 'button';
      btn.dataset.index = String(i + 1);
      btn.dataset.choiceId = String(choice.id);
      if (!reducedMotion()) btn.style.animationDelay = (180 + i * 130) + 'ms';

      btn.appendChild(el('span', 'choice__num', String(i + 1)));

      const body = el('span', 'choice__body');
      body.appendChild(el('span', 'choice__label', choice.label || String(choice.id)));

      const hintText = choice.hint == null ? '' : String(choice.hint);
      const hint = el('span', 'choice__hint', hintText);
      hint.id = `hint-${enc && enc.id ? enc.id : 'x'}-${choice.id}`;
      body.appendChild(hint);
      btn.appendChild(body);

      const row = { btn, body, choice, hintText, i, tellNode: null };
      rows.push(row);
      setTell(row, choice.warn ? 'warn' : null);

      btn.addEventListener('click', () => {
        if (choiceLocked) return;
        choiceLocked = true;
        for (const b of list.querySelectorAll('.choice')) {
          b.disabled = true;
          if (b !== btn) b.classList.add('is-spent');
        }
        btn.classList.add('is-chosen');
        btn.disabled = true;
        if (typeof onChoice === 'function') onChoice(choice.id, choice, enc);
      });

      li.appendChild(btn);
      list.appendChild(li);
    });

    choices.appendChild(list);

    /* Now ask state.js what this state can actually survive. Synchronous once
       the module is in hand; otherwise a microtask, which still lands before
       the frame paints and long before a click can be dispatched. */
    const markFrail = () => {
      if (!pricing || !state) return;
      for (const row of rows) {
        if (row.btn.disabled) continue;            // already spent
        if (endsInPieces(row.choice, enc, state)) setTell(row, 'frail');
      }
    };
    if (pricing) markFrail();
    else loadPricing().then(markFrail, () => {});

    if (!usable.length) {
      // Content bug rather than a dead end: let the night go on.
      choices.textContent = '';
      const { row, b } = advanceRow('Nothing to do but lie there', 'Enter', false);
      b.addEventListener('click', () => { if (typeof onChoice === 'function') onChoice(null, null, enc); });
      choices.appendChild(row);
      advanceBtn = b;
    }
  }

  function showResult(text, deltas) {
    writeProse(text, 'prose--result');
    flashDelta(deltas);
    return waitAdvance('Go on', 'Enter');
  }

  function showInterstitial(text, hour) {
    const h = Number(hour) || 0;
    writeHead({ eyebrow: [CLOCK[h] || '', h >= 8 ? 'dawn' : 'the gallery, between'], title: null });
    writeProse(text, 'prose--interstitial');
    return waitAdvance(h >= 8 ? 'Let it be morning' : 'The next hour', 'Enter');
  }

  function showEnding(ending, state) {
    const e = ending || {};
    setPalette(e.palette);
    writeHead({ eyebrow: ['Ending', e.palette || ''], title: e.title || 'The night ends' });
    writeProse(e.text || '', 'prose--ending');
    if (e.coda) {
      const coda = el('div', 'prose prose--coda');
      for (const p of paragraphs(e.coda)) coda.appendChild(el('p', null, p));
      prose.after(coda);
      codaBox = coda;
      setTimeout(() => coda.classList.add('is-in'), 700);   // the last taste, late
    }
    clearChoices();
    const { row, b } = advanceRow('Another night', 'Enter', true);
    b.addEventListener('click', () => { if (typeof onRestart === 'function') onRestart(); });
    choices.appendChild(row);
    advanceBtn = b;
    if (state) meters(state);
    setTimeout(() => { try { b.focus({ preventScroll: true }); } catch {} }, 900);
  }

  /* ------------------------------------------------------ tally and credit */

  let tallyBox = null;
  function renderTally(found, endings, total, justFound) {
    if (tallyBox) tallyBox.remove();
    const ids = endings ? Object.keys(endings) : [];
    ids.sort((a, b) => ((endings[a] && endings[a].rank) || 99) - ((endings[b] && endings[b].rank) || 99));
    const count = total || ids.length || 6;
    const foundSet = new Set(found || []);

    tallyBox = el('div', 'tally');
    tallyBox.appendChild(el('div', 'tally__caption',
      `Endings found — ${foundSet.size} of ${count}`));
    const row = el('ul', 'tally__row');
    for (let i = 0; i < count; i++) {
      const id = ids[i];
      const isFound = id ? foundSet.has(id) : (i < foundSet.size);
      const mark = el('li', 'tally__mark' + (isFound ? ' is-found' : '') +
        (justFound && id === justFound ? ' is-new' : ''));
      // no spoilers: unfound marks say nothing at all
      mark.setAttribute('aria-label', isFound && id && endings && endings[id]
        ? `Found: ${endings[id].title}` : 'Not yet found');
      row.appendChild(mark);
    }
    tallyBox.appendChild(row);
    choices.appendChild(tallyBox);
  }

  function setEndingsFound(found, endings, total, justFound) {
    renderTally(found, endings, total, justFound);
  }

  let creditBox = null;
  function renderCredit(seed) {
    if (creditBox) creditBox.remove();
    creditBox = el('div', 'credit');
    creditBox.appendChild(el('span', null, `Seed ${seed}`));
    const a = doc.createElement('a');
    a.href = `?seed=${encodeURIComponent(seed)}`;
    a.textContent = 'Link to this night';
    a.rel = 'noopener';
    creditBox.appendChild(a);
    choices.appendChild(creditBox);
  }

  function showError(title, detail) {
    clearChoices();
    writeHead({ eyebrow: ['Condition report'], title: title || 'The object cannot be displayed' });
    const card = el('div', 'error-card');
    for (const p of paragraphs(detail)) card.appendChild(el('p', null, p));
    prose.className = 'prose is-in';
    prose.textContent = '';
    prose.appendChild(card);
  }

  function destroy() { doc.removeEventListener('keydown', onKeydown); }

  return {
    /* contract (SPEC §8) */
    showPrologue, showEncounter, showResult, showInterstitial, showEnding,
    meters, setPalette, flashDelta, setAudioState,
    /* owner-private, main.js only */
    showTitle, setEndingsFound, renderCredit, showError, cancelPending,
    focusStage, destroy,
    get lastState() { return lastState; },
  };
}
