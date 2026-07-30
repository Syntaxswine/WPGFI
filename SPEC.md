# RED UNDER GREEN — build contract

A short atmospheric browser game. One night in a dark gallery. You are a broken
Hellenistic sleeping-satyr fragment: red bole ground under a green-grey patina,
one leg gone below the knee, the body still half-buried in its unworked mass.

**The thesis, in one line: stone is safe and dead; flesh is alive and doomed.**

Everything below is a contract. Modules are written by different hands — the
signatures, the state shape, and the voice are fixed. Do not invent new
cross-module APIs; if you need something the contract doesn't give you, keep it
private to your own file.

---

## 0. Hard constraints

- **Zero external assets.** No fonts, no images, no audio files, no CDN. Every
  byte is authored here. Art is SVG built in code; music is Web Audio built from
  oscillators and noise buffers.
- **ES modules**, no build step required to run (`<script type="module">`).
  A bundler exists (`tools/build.mjs`) only to emit a single-file `dist/`.
- **No dependencies.** Node's built-ins only, and only in `tools/` + `test/`.
- Must run from `file://`-ish static serving and in a headless-ish check.
- Prefers-reduced-motion must be honoured. Audio must never autoplay — it starts
  on the first real user gesture and can be muted at any time.
- Everything in `js/` except `audio.js`, `faun.js`, `ui.js`, `main.js` must be
  **pure and DOM-free** so `tools/playtest.mjs` can import and simulate it in Node.

## 1. Files and owners

| File | Contents |
|---|---|
| `index.html` | shell, mount points, no game logic |
| `css/style.css` | the gallery: dark, cold, museum-label typography |
| `js/rng.js` | seeded PRNG (pure) |
| `js/state.js` | stats, rules, ending resolution (pure, DOM-free) |
| `js/content.js` | all prose: encounters, endings, interstitials (pure data) |
| `js/faun.js` | the SVG character; renders state |
| `js/audio.js` | the procedural score |
| `js/ui.js` | DOM rendering of text + choices + meters |
| `js/main.js` | wiring, input, the run loop |
| `tools/playtest.mjs` | headless balance instrument |
| `tools/build.mjs` | inline everything → `dist/index.html` |
| `test/*.test.mjs` | `node --test` unit + reachability tests |

## 2. State shape (canonical — `js/state.js`)

```js
{
  seed: 42,          // uint32
  rngState: 42,      // advanced in place by the rng
  hour: 0,           // 0 = prologue, 1..7 = the night, 8 = dawn
  warmth: 12,        // 0..100  how much red is showing
  stillness: 88,     // 0..100  how convincingly you are an object
  integrity: 74,     // 0..100  the fragment's structural soundness
  flags: [],         // string[] — sorted, unique, append-only
  seen: [],          // string[] — encounter ids already played
  history: [],       // {hour, encounterId, choiceId, deltas} — for the coda
  ending: null       // string|null — set once resolved
}
```

Stats are integers, always clamped to `0..100` by `clamp()`. `flags` and `seen`
are arrays (not Sets) so state is JSON-serialisable for save/replay.

### Exported API — `js/state.js`

```js
export const START = { warmth: 12, stillness: 88, integrity: 74 };

export function newState(seed = 42): State
export function clamp(n, lo = 0, hi = 100): number
export function has(state, flag): boolean
export function pickEncounter(state, content): Encounter | null
export function applyChoice(state, encounter, choiceId, content): {
  state: State,          // NEW object, never mutated in place
  result: string,        // the prose consequence of the choice
  deltas: {warmth, stillness, integrity},
  ending: string | null, // set if this choice ended the run
  pulse: string | null   // 'stir' | 'crack' | 'settle' | null — for faun/audio
}
export function resolveDawn(state): string   // ending id
export function endingFor(state): string | null  // mid-run early endings, or null
```

`applyChoice` is **pure**: it clones, applies deltas, appends flags, advances
`hour`, then asks `endingFor` for an early ending. When `hour` would exceed 7 it
calls `resolveDawn`.

## 3. The three stats — what they mean and how they move

- **warmth** — the red coming up through the green. Rises when you are touched,
  remembered, warmed, or when you choose to feel something. Falls in the cold,
  and when you make yourself an object. **This is the ending axis.**
- **stillness** — your credibility as furniture. High stillness makes hostile
  encounters pass over you; low stillness makes them *notice*. Encounters gate
  on it. Stirring costs stillness; stillness regenerates slowly (+4/hour, in
  `applyChoice`, applied before choice deltas).
- **integrity** — 200-year-old plaster over a 2000-year-old core. Only ever goes
  down, except in one place (the restorer). Low integrity turns *warmth gains*
  dangerous, because a warm body has weight a fragment does not.

**Coupling rule (this is the whole game, do not soften it):** at the end of
`applyChoice`, if `warmth >= 70`, subtract `Math.ceil((warmth - 60) / 10)` from
integrity. Living costs structure. This is what makes the warm endings a race.

Typical choice deltas live in `-14..+14`. Nothing should move a stat by more
than 20 in one choice except a deliberate catastrophe.

## 4. Encounters — `js/content.js`

```js
export const ENCOUNTERS = [{
  id: 'guard-first-round',
  cast: 'guard',              // guard|restorer|child|thief|cleaner|room|self
  hours: [1,2,3],             // hours this may appear in
  weight: 3,                  // relative pick weight
  once: true,                 // default true
  when: (s) => s.stillness > 40,   // optional predicate, pure
  title: 'The Round',
  text: `...`,                // 60–140 words, the situation
  choices: [{
    id: 'hold',
    label: 'Hold absolutely still',
    hint: 'the safe thing, and the cold one',   // REQUIRED — see voice rules
    warn: false,               // true ⇒ UI marks it as a real risk
    when: (s) => true,         // optional
    effects: { warmth: -4, stillness: +8, integrity: 0, flags: ['...'] },
    pulse: 'settle',
    result: `...`             // 40–90 words, what happened
  }, ...]
}]
```

Rules for the roster:
- **10 encounters minimum**, so a 7-hour run never sees the same night twice.
- Every encounter needs **3 choices**, except two that get 2 and one that gets 4.
- Choice **`hint` is mandatory and load-bearing**: the player must be able to
  read the *flavour* of a consequence beside the link without being told the
  numbers. Vague outside, detail on entry.
- Any choice that can plausibly end the run badly sets `warn: true`. The UI
  gives it a visible tell. **Never spring an irreversible bad end unannounced.**
- Predicates must be pure and cheap; no randomness inside content.

### The cast

| id | who | what they want from you |
|---|---|---|
| `guard` | **Marisol**, night guard, 14 years on this floor, hums badly | nothing — she is company, and she is the reason stillness matters |
| `restorer` | **Dr. Haugen**, comes at 1am with a lamp and a scalpel | to complete you: a new leg, a filled break, a whole faun that is not you |
| `child` | a girl who did not leave with the school group | to be sure you are not real, and to be a little disappointed if you aren't |
| `thief` | quiet, professional, a foam-lined case | your weight in someone else's hands |
| `cleaner` | a mop, a radio, total indifference | nothing, and that is the danger: she would never look up |
| `room` | the HVAC, the label on the wall, the vitrine glass | to keep you at 19°C and 50% RH forever |
| `self` | the wine, the pipe, the hillside, the other fragment across the room | to be remembered, which is the only way warmth is made |

## 5. Endings — `js/content.js`

Six. Resolution order in `resolveDawn` is top to bottom; first match wins.

| id | title | condition |
|---|---|---|
| `shatter` | *The Sound It Makes* | `integrity <= 0` — early trigger, always warned first |
| `taken` | *Foam and a Long Drive* | flag `stolen` |
| `restored` | *Whole, and Not Yourself* | flag `consented-to-completion` |
| `dream-kept` | *What the Girl Took Home* | flags `witnessed-by-child` **and** `gave-the-dream`, and `warmth` 45–84 — the secret ending, the good one |
| `waking` | *Two Thousand Years Late* | `warmth >= 85` and `integrity > 20` |
| `museum` | *Accession 1904.211* | default |

```js
export const ENDINGS = {
  waking: {
    title: 'Two Thousand Years Late',
    text: `...`,     // 120–220 words
    coda: `...`,     // one line, italic, the last taste
    palette: 'warm', // warm|cold|broken|amber — the UI tints to this
    rank: 4          // 1..6, for the "endings found" gallery
  }, ...
}
```

Also export `export const INTERSTITIALS = { 1: '...', 2: '...', ... 8: '...' }` —
one or two sentences of gallery-time between hours. Cold, ambient, no plot.

## 6. `js/faun.js` — the character

```js
export function createFaun(mountEl, { reducedMotion = false } = {}): {
  render(state): void,      // idempotent; called on every state change
  pulse(kind): void,        // 'stir' | 'crack' | 'settle'
  setPalette(name): void,   // ending tints
  el: SVGElement
}
```

**The art is the health bar. This is the single most important visual idea in
the game — the photograph's material *is* the mechanic.**

Layer order, bottom to top, each its own `<g id>`:

1. `#mass` — the rough unworked plaster the body still sits in. Pale grey-buff
   `#c9c2b2` → `#8e8879`, chipped silhouette, granular. Never changes.
2. `#flesh` — the whole figure in **red bole**, `#a8402f` core, `#c25a42`
   highlight, `#6d2a20` in the deep folds. Always fully painted underneath.
3. `#patina` — the same silhouette in **green-grey**, `#8a9384` → `#5f6b5c`,
   mottled. Its `opacity` and its clip-path *retreat with warmth*: at
   `warmth 0` it covers everything; by `warmth 100` only the ankles, the
   shoulder crest, and the hollow of the throat keep any green. Retreat is not
   uniform — it burns off the chest and belly first (where a hand would rest),
   the face last.
4. `#breaks` — the truncated left leg below the knee, the sheared right forearm,
   the raw broken plane at the hip. Shows the pale unpainted core `#e6e0d2`.
5. `#cracks` — hairline paths, `stroke-dasharray` driven, revealed as
   `integrity` falls. At `integrity < 25` a real fissure opens across the ribs.
6. `#face` — closed eyes, open mouth, the beard, the two small horns, the
   pointed ears. **The face is the last thing to warm.** At `warmth >= 85` one
   eyelid is not quite closed.

Pose, from the photograph: reclining on the left hip, torso rotated up and back,
head fallen to the right and back, **left arm thrown up and over behind the
head** (the Barberini sleep-signal), right arm down and forward across the
missing leg. The whole figure reads as a diagonal from lower-left to upper-right.

Motion (all suppressed under `reducedMotion`, which must still render a correct
still frame):
- Breathing: a slow `scaleY` on the ribcage group, period `6.5s` at
  `warmth 0` easing to `3.8s` at `warmth 100`, amplitude scaling `0 → 1.6%`.
  **At warmth 0 there is no breath at all.** The first breath must be a moment.
- `pulse('stir')` — a brief warm bloom and a 1-frame shoulder shift.
- `pulse('crack')` — a white flash along one crack path, then it stays.
- `pulse('settle')` — everything greys 6% for ~800ms and returns.

Build the SVG with real paths — hand-authored `d` strings, layered and
overlapping to suggest volume. Do not use a photo trace and do not use emoji or
text glyphs. ~700×460 viewBox. It should read, at a glance, as *a broken
red-and-green faun asleep on a rock*.

## 7. `js/audio.js` — the score

```js
export function createScore(): {
  start(): Promise<void>,   // MUST be called from a user gesture
  stop(): void,
  setMood({warmth, stillness, integrity, hour, phase}): void,
  cue(name): void,          // 'choice'|'stir'|'crack'|'breath'|'bell'|'end:<id>'
  setMuted(b): void,
  get muted(): boolean,
  get ready(): boolean
}
```

Never throws. If `AudioContext` is missing, every method is a safe no-op and
`ready` stays `false`.

The score is **one continuous piece that changes shape**, not a playlist.

- **Mode:** D Phrygian dominant-ish — D, E♭, F♯, G, A, B♭, C. It should sound
  archaic and slightly wrong, not "video game Greek". Drone on D (73.42 Hz) and
  its fifth A, always present.
- **Cold voice (dominates at low warmth):** two detuned sine/triangle pads
  through a lowpass at ~450 Hz, plus a bowed-glass tone (a sine bank at
  partials 1, 2, 3.03, 4.11 with slow independent amplitude LFOs). Vitrine
  glass. Very slow, no rhythm.
- **Warm voice (fades in above `warmth 35`):** an aulos/panpipe — filtered
  noise burst into a narrow bandpass that tracks a sine, with a breath envelope
  (fast attack, ~40 ms, long decay). It plays a slow, wandering 5-note phrase
  from the mode, one note every 4–9 s, never looping identically. Above
  `warmth 65` a second pipe answers a fourth below, slightly late.
- **Pulse:** a marble tap — a very short filtered noise click with a tuned
  resonator — whose rate follows the breathing period from `faun.js`. Present
  only above `warmth 20`. It is a heartbeat and it must be felt more than heard.
- **Integrity:** as integrity falls, add a slow detune drift and a faint
  sub-audio rumble; below 25, a periodic dry tick like something settling.
- **stillness** maps to reverb-ish wetness (a small feedback-delay network or a
  generated impulse convolver): high stillness = a large cold room; low
  stillness = closer, drier, more present.
- **Hour** transposes the drone down a quarter-tone-ish over the night.
- `cue('end:<id>')` resolves the piece: `waking` blooms to a full warm chord;
  `museum` strips to a single cold sine and a room tone; `shatter` is one hard
  broadband crack into a long silence; `dream-kept` hands the pipe melody to a
  music-box-ish high register and lets it walk away.

All parameter changes must use ramps (`linearRampToValueAtTime` /
`setTargetAtTime`), never instant sets — no clicks, ever. Master gain peaks at
`0.22`. A `DynamicsCompressorNode` on the bus.

## 8. `js/ui.js`

```js
export function createUI(root, { onChoice, onRestart, onToggleAudio }): {
  showPrologue(text), showEncounter(enc, state), showResult(text, deltas),
  showInterstitial(text, hour), showEnding(ending, state),
  meters(state), setPalette(name), flashDelta(deltas), setAudioState(on, ready)
}
```

Meters are three thin horizontal rules under museum-label captions —
`WARMTH / STILLNESS / INTEGRITY` in small caps letter-spaced type. They show as
a filled proportion of a hairline, with **no numbers**. Deltas flash briefly as
a `+` or `−` tick beside the label. The player should feel the stats, not read
them.

## 9. Voice

Second person, present tense. Lean. Short sentences that stop where they stop.
Tactile. The room's sensations are cold and modern and precise; the faun's own
are warm, old, and blurred. No jokes. No winking at the museum. Nothing "epic".
Never call the player "hero". Never use the word "quest". The faun does not
speak; he remembers, and the remembering is the warmth.

Calibration sample — match this register exactly:

> The gallery cools by degrees. Somewhere below you a compressor turns over and
> settles. You are four hundred kilos of nothing at all, and the red is showing
> at your shoulder again, the way a bruise comes up through a week.

And a result line:

> She goes past without turning her head. Good. The cold gets another degree of
> you, and in the deep part where the plaster meets whatever you actually are,
> something lets go a little further.

## 10. Verification (required, not optional)

`tools/playtest.mjs` must:
- run **20,000** seeded runs with a random policy, plus targeted policies that
  greedily maximise each stat,
- report **reach counts for all six endings** — every ending must be reachable
  by the random policy, and none may exceed **55%** of random runs,
- report stat distributions at dawn and the mean number of encounters seen,
- exit non-zero **only** on a hard structural fault (unreachable ending,
  malformed content, a choice with no `hint`, a crash) — it is a balance
  instrument, not a style police.

`test/*.test.mjs` under `node --test`: purity of `applyChoice` (input state not
mutated), clamping, the warmth→integrity coupling, ending precedence order,
every `when` predicate is a function, every encounter id unique, every choice
has a non-empty `hint`, every ending in the table is present in `ENDINGS`.
