# RED UNDER GREEN — adversarial review findings

Three reviewers (correctness/playability, audio+visual engineering, prose editing) against the post-integration tree.
Counts: {"blockers":2,"majors":15,"total":30}

## Reviewer verdicts

> It works, and it works well. I ran `node --test` (97/97, ~190 ms) and `node tools/playtest.mjs` (exit 0) myself, then re-derived the balance numbers with an independent simulator using a different PRNG and three different seed bases: museum 51.56 / 51.89 / 51.57% across 100,000 nights, all six endings reachable, zero dead hours, zero empty choice pools — the integrator's headline claims hold up under a hostile re-measurement. I drove all six endings live in the browser by replaying computed choice-id paths (museum, taken, restored, waking, shatter, dream-kept), plus a restart, the audio toggle with the score actually running, a 375 px viewport, and the single-file `dist/` build (which rebuilds byte-identical and loads with `performance.getEntriesByType('resource').length === 0` and the same seven-encounter sequence as the source tree). Zero console messages of any kind on every path. I traced the boot sequence and the hour loop against the real module signatures: every property main.js reads exists, the seed path is reproducible end to end (`?seed=12345` gave the identical seven-encounter sequence across two loads), the player gets exactly seven encounters, interstitials 1–8 are each used exactly once, dawn fires once, every localStorage access is inside a try/catch, and `applyChoice` survived a deep-frozen input with the output's arrays mutated afterwards — no aliasing leak. I found no runtime crash on any reachable path and no unreachable ending. What I did find is one real seam the integrator's own fixes opened and nobody closed: `state.js` moved the `waking` threshold from 85 to 82 but `faun.js` still gates the eyelid at 85, so roughly a third of the players who earn the best ending are told in prose that an eye has opened while the art keeps it shut. Below that, `shatter` can still arrive from an unwarned choice at low integrity, and — the thing I would fix first for the health of the project — the dead-hour-7 fix has no regression guard at all: I reverted it in a scratch copy and both instruments stayed green.

> Both layers are unusually well-built for hand-authored procedural work, and most of the traps the brief lists are already avoided — I want to be explicit about that because it changes where the real problems are. Audio: there is not a single instant `.value` set on a running param (every `.value =` is on a freshly created node before it is connected or started); every one-shot is retired through `onended` with its full node list disconnected, so a 10-minute session accumulates nothing; every envelope's final ramp lands 20–60 ms before its source's `stop()`, so no source clicks off; the FDN matrix is genuinely orthogonal (all six row dot-products are exactly 0) and the feedback gain is clamped at 0.93 with a DelayNode in every cycle, so the reverb cannot run away; `nextTap += tapPeriod` is phase-accumulating, so there is no scheduling drift; and the no-AudioContext path really is a safe no-op on all six methods, not just the constructor. Visual: no malformed path data (every subpath closes and every `Z` returns to its `M`), nothing outside the 700×460 viewBox except a deliberate ~8-unit bleed on the mass, every filter primitive's `in`/`in2` resolves to a defined `result`, `render()` creates zero DOM nodes, reduced motion is honoured completely (no rAF is ever armed), and — the thing I most expected to be a silent no-op — the patina retreat is enormous: at warmth 0 the mask is uniform white, and at warmth 100 the twelve burn ellipses present ~35,400 user-units² of fully-transparent core against a silhouette of roughly 60,000, with the belly zone alone growing from rx 11 at warmth 12 to rx 100 at warmth 45 (9× linear, 82× area). The health-bar-as-art idea works. What is broken is smaller in code and much larger in consequence: the score dies permanently after the first ending because `endedId` is never cleared and `main.js` reuses the score object across restarts — four of the six endings leave every subsequent night in literal silence, which is a ship-stopper; the two `pulse` cues write the same params `setMood` writes at the same timestamp and lose the race, so the stir bloom and crack lurch never actually sound; the bus runs ~20 dB hot into a −18/4:1 compressor, which holds 12–18 dB of reduction at all times and squashes the cold-night-to-waking-chord arc from 6.7 dB down to 1.7 dB while capping the true peak at 0.054 rather than the contracted 0.22; and on the visual side the breath is 0.65–1.7 pixels at the actual ~420 px render width while being driven from inside two turbulence-filtered subtrees, so the player pays a full filter re-rasterisation every frame and sees mottle shimmer instead of a chest. Fix the `endedId` reset first — everything else is audible polish on a score that currently plays exactly once.

> This is good. The prose is the best thing in the repo and it mostly holds the §9 register — second person, present tense, short sentences that stop where they stop, and research that is load-bearing rather than decorative (Paraloid B-72 in white ink between two reversible coats; the Detex-style watchclock on a leather harness; raking light, "leave legible", "minimum intervention", the dowel schedule; plaster-of-Paris-and-shellac 1904 fill; the aulos with its phorbeia and the correct refusal to name it; the equine-Greek-satyr vs caprine-Roman-faun distinction actually doing argumentative work). Five of the six endings are genuinely distinct and earned; `museum` is a real ending and not a failure state ("The nothing was extremely well maintained"), `shatter` lands hard ("one dry report, like a dropped plate two rooms off"), and `dream-kept` is the best writing in the file and correctly the best ending — the paired codas about walking round to the right are the strongest thing the game does. But there is one blocker: `warn` is a static per-choice boolean while lethality is dynamic, so at low integrity the restless-doubled coupling in state.js turns unwarned choices lethal — 22.2% of shatters over 200k runs come from a choice with `warn: false`, including a hint that literally reads "restful". That breaks the standing no-ambush rule. Beyond that the main editorial problems are self-plagiarism (the museum ending paraphrases the interstitial shown one screen earlier; `dream-kept` recycles museum's clipboard line verbatim; the shatter ending re-uses an encounter's iron sentence), one hint that is a flat lie, the tail reveal being burned early in a subordinate clause, a clock that runs backwards, and two jokes that wink at the museum in a game whose contract says no jokes.

---

## Findings

### [BLOCKER] js/audio.js:1280

**`endedId` is set on the first ending and never cleared, so the score is permanently dead for every night after the first — silent for 4 of the 6 endings, frozen for the other 2.**

*Evidence:* `main.js` creates the score once (loadModules:403) and reuses it across restarts; it never calls `stop()`. Run 1 ends → `finish()` calls `score.cue('end:museum')` → `cue` sets `endedId='museum'` (audio.js:1326). Player presses Restart → `onRestart` → `run()` → `mood(state,'prologue')` → `setMood` hits `if (endedId) return;` at line 1280 and returns before touching a single param; every `cue('bell'|'choice'|'stir'|'crack')` hits `if (endedId) return;` at line 1330. For `waking`/`shatter`/`taken`/`restored` the ending also ran `setMaster(0.0001, …)`, which sets `masterTarget = 0.0001` — so master.gain is pinned at 0.0001 and even `setMuted(false)` restores it to 0.0001. Result: night 2 onward is literally silence, and `ready` still reports `true` so `main.js` never re-arms. For `museum`/`dream-kept` you instead get the previous night's terminal drone, unreactive to warmth/stillness/integrity/hour, forever.

*Proposed fix:* Add a reset path. Cheapest: in `setMood`, clear the ending when a new run begins — `if (endedId) { if (m.phase === 'prologue') { endedId = null; pipeMode='reed'; pipeGapScale=1; setMaster(MASTER_CEILING, 2.0); } else return; }`. Cleaner: export a `reset()` (or have `main.js` build a fresh `createScore()` per run) that clears `endedId`, restores `pipeMode`/`pipeGapScale`/`masterTarget`, and re-runs `applyWarmth/Stillness/Integrity/Hour`.

### [BLOCKER] js/content.js:669

**Unwarned choices can and do end the run in `shatter`. `warn` is a static per-choice flag but lethality is dynamic — state.js's restless-doubled coupling makes ordinary choices fatal at low integrity, so the player is ambushed by an irreversible bad end. 22.2% of all shatters come from a `warn:false` choice.**

*Evidence:* Instrumented 200,000 random-policy runs against the real js/state.js: offers=1,138,701 shatters=419 unwarnedShatters=93 (22.2%). Worst cases, all `warn: false`:

1. `the-mop-catches` (line 644) has only TWO choices. `take-it` is warn:true. `get-out-of-the-way` — hint: "she is two metres off and facing you" — is the only unwarned option and it KILLS: state w=87 s=35 i=16 → deltas {warmth:12, stillness:-12, integrity:-16} → shatter. The player who correctly reads the warning and avoids the warned option dies on the other one. There were 31 encounter-offers where EVERY unwarned option shatters, and `the-mop-catches` is the recurring case because it has no third door.

2. `the-other-fragment/let-be` (hint line 450) — hint: "restful; the room prefers it" — at w=78 s=32 i=8 deals integrity -8 → shatter. The hint promises rest and delivers death.

3. `she-comes-back/let-her-go` (hint line 534) — hint: "clean; she will decide she imagined it" — at w=92 s=35 i=14 deals integrity -14 → shatter. The kindest, gentlest option in the encounter.

4. `the-well-at-midas/stay-dry` (hint line 406) — hint: "you keep your edges, and the cold that comes with them" — at w=74 s=46 i=7 deals integrity -7 → shatter. The *cold* option kills a warm faun.

Cause: state.js lines 384-388 — `if (next.stillness < RESTLESS_AT) bleed *= 2` — a warm, restless, structurally-spent faun bleeds up to -12 integrity from coupling alone, on top of the choice's own cost, and content's static `warn` cannot see it.

*Proposed fix:* `warn` must become dynamic. Either (a) change the contract so `warn` may be `true | false | (state) => boolean` and give every choice with `effects.integrity <= -3` a predicate like `(s) => s.integrity + projectedBleed(s, this) <= 0`; or (b) simpler and safer — have js/ui.js compute the projected integrity outcome by dry-running `applyChoice` on a clone for each offered choice and force the warn tell on any choice that returns `ending === 'shatter'`, regardless of the content flag. Option (b) needs no content edits and closes all 93 cases. Additionally, give `the-mop-catches` a third choice so a two-option encounter can never present a lethal-only unwarned door.

### [MAJOR] js/faun.js:1144

**The `waking` ending's prose promises an open eyelid that the art refuses to render for 82–84 warmth, because faun.js still gates the eyelid at the old SPEC threshold of 85 while state.js moved the ending threshold to 82.**

*Evidence:* Live, at http://localhost:8746/?seed=10 driving the choice ids [the-guess, drink, the-radio, play, breathe, the-hum, give-the-dream]: the run ends in `waking` ("Two Thousand Years Late", palette warm) at warmth 84 / integrity 21. The ending text on screen reads "...the light comes up the wells and finds one eyelid not quite closed", and `document.getElementById('eye-open').getAttribute('opacity')` is `"0"` — the lid has no transform and the eye is fully shut. Cause: `js/state.js:124` sets `WAKING_WARMTH = 82` ("was 85"), but `js/faun.js:1144` still reads `const wake = warmth >= 85 ? ... : 0`. Frequency over my own 200,000-night sweep: 469 of 1290 `waking` endings under random play land at warmth 82–84 (36.4%); under a play-warm-then-protect-integrity policy it is 6144 of 26412 (23.3%). Under the pure greedy-warmth policy it is 0%, which is why the existing playtest never surfaced it. SPEC §6 calls the art the health bar and the eyelid is the single visual payoff of the best ending; a third of the players who earn it get a closed-eyed still frame while the prose tells them otherwise.

*Proposed fix:* Drive the eyelid off the same constant as the ending rather than a hard-coded 85. Export the waking threshold from state.js (or pass it in) and start the `wake` ramp there: `const wake = warmth >= WAKING_WARMTH ? 0.4 + 0.6 * cl((warmth - WAKING_WARMTH) / (100 - WAKING_WARMTH), 0, 1) : 0`. The same drift is worth auditing across faun.js and audio.js generally — SPEC.md was never amended after state.js re-tuned START and the ending thresholds, so any other module still keyed to a SPEC draft number is silently wrong.

### [MAJOR] js/audio.js:1067

**`cue('stir')` and `cue('crack')` write the same AudioParams that the immediately-following `setMood()` writes at the identical timestamp, so the bloom and the drift lurch are cancelled before they are heard.**

*Evidence:* `main.js:292-296` calls `score.cue(res.pulse)` and *then* `mood(state,'result')`, in the same synchronous turn, so `ctx.currentTime` is identical for both. `cueStir` schedules `setTargetAtTime(base_old*1.35, T, 0.18)` and `setTargetAtTime(base_old, T+0.45, 0.9)` on `padGain.gain` (and the same shape on `glassGain.gain`). `setMood` then calls `applyWarmth(w_new)` → `setTargetAtTime(base_new, T, 1.2)` on the same param. Two setTargetAtTime events at the same time T: per the automation-event ordering rule the later-inserted one governs, so the ×1.35 boost is erased at T. Concrete case: a stir choice moving warmth 30→44 — intended pad envelope 0.24 → 0.324 → 0.216; actual envelope goes straight to 0.216 with no lift at all, then at T+0.45 the leftover cueStir event pulls it back to 0.24 (the *pre-choice* level) and parks it there until the next stat change. The 2.6 dB pad lift and 3.5 dB glass lift that are the entire audible content of `pulse('stir')` never occur. Identical failure for `cueCrack` (audio.js:1108-1110): it captures `d = driftDepth.gain.value`, boosts at T, restores `d` at T+0.9, while `applyIntegrity` writes the new drift depth at T — the lurch is cancelled and driftDepth is left at the old integrity's value.

*Proposed fix:* Never let a cue write a param the mood mapping owns. Give the stir bloom its own series gain node (`padGain → stirTrim → busDry`, trim eased 1.0→1.35→1.0) and give the crack lurch its own summing depth node into `o.detune`, so cues and `applyWarmth`/`applyIntegrity` touch disjoint params. Reordering `main.js` to call `mood()` before `score.cue()` masks the symptom but leaves the collision one line-order edit away from returning.

### [MAJOR] js/audio.js:525

**Voice levels run ~20 dB hot into a −18 dBFS / 4:1 compressor, so the bus is in 12–18 dB of gain reduction at all times: peak output is 0.054, not the contracted 0.22, and the entire dynamic arc of the score collapses to 1.7 dB.**

*Evidence:* Worst-case summed gain, computed: `padGain`'s input is 0.50+0.42+0.22 (padA) + 0.34+0.30 (padB) = 1.78 peak, and D2/A2 sit two decades below the 380–900 Hz lowpass so nothing attenuates it; ×0.30 max = 0.534 from the pad alone. Glass bank is 1.03 base × 1.55 LFO peak = 1.60 ×0.26 = 0.415. At the opening state (warmth 12, stillness 88) the dry bus is ≈0.50 and the FDN wet return (inject 0.4, fb 0.917 → amplitude gain ≈2.5, verbOut 0.567) is ≈0.35 → **0.85 into the compressor = −1.4 dBFS**. At the `waking` bloom (pad 0.22, chord 0.28+0.20+0.24+0.14 = 0.86 straight into busDry, both pipes, verbOut 0.45) the bus is **≈1.84 = +5.3 dBFS**. With threshold −18, knee 6, ratio 4 both points are far above the knee, so gain reduction is 12.5 dB and 17.5 dB respectively and the outputs are 0.203 and 0.245 → after master 0.22, **actual peak samples 0.045 and 0.054 (−25 dBFS)**. So (a) the piece never reaches the 0.22 ceiling SPEC §7 contracts, it tops out 12 dB under it, and (b) the 6.7 dB the composition builds between the cold night and the full warm chord is divided by 4 and arrives as **1.7 dB** — below the ~3 dB just-noticeable step. Same mechanism kills `endShatter`: its "one hard broadband crack" peaks at 0.85×0.5 = 0.425 dry, but the compressor is already holding ~13 dB of reduction from the drone and its 6 ms attack / 280 ms release means the crack lands at ≈−33 dBFS — quieter than the drone it is supposed to interrupt.

*Proposed fix:* Trim the whole bus about 20 dB before the compressor so it only catches transients: scale every `makeVoice` target in `applyWarmth`/`applyIntegrity` (and the ending overrides) by ≈0.15, or insert a fixed `gain(0.14)` between busDry/verbOut and `comp`. Then relax the compressor to `threshold = -6`, `ratio = 2` so it shapes rather than levels. Verify with an OfflineAudioContext render that the RMS delta between the opening state and the `waking` bloom is ≥6 dB and the peak sample is ≤0.22.

### [MAJOR] js/faun.js:386

**Crack `ck7` is authored entirely off the figure — it draws a pale 3.4-unit spall streak floating in empty background to the lower right of the chin.**

*Evidence:* `ck7` is `M 566 200 C 582 210 596 218 612 224`, x 566→612, y 200→224. Nothing occupies that region. `arm-up` at x=600 spans only y 102–152 and `elbow-ball` only y 96–162, so the arm is 40+ units above it. The head and beard are moved by `HEAD_SHIFT = translate(-16 20)`, which puts the shifted head's right edge at x≈578 and the shifted beard's at x≈548 — so the segment from x≈578 to 612 has no body under it at all, and the point (586,182) in unshifted head space falls outside the profile (the profile edge is at x≈578–582 there). The `#mass` block top edge near x=580 is at y=398, 170 units below. `ck7` is revealed at integrity ≤ 18 and fully drawn at ≤ 6, at which point `render()` sets its spall to opacity 0.5 — a `#d8cfbc` stroke 3.4 units wide and ~52 units long, i.e. a pale bone-coloured line hanging in the dark gallery air. Reachable on any run that gets near the `shatter` ending, which SPEC §5 makes an intended outcome.

*Proposed fix:* Re-anchor `ck7` onto real geometry. The nearest unused body region at that integrity band is the raised upper arm between the axilla and the elbow: e.g. `M 520 214 C 546 200 574 184 600 166` sits inside the `arm-up` silhouette for its whole length. Re-measure `len` (or leave it over-long, which is safe) after the change, and spot-check every crack against the body paths — a quick harness that samples N points along each `d` and tests `isPointInFill` against the `#flesh` union would catch this class automatically.

### [MAJOR] js/faun.js:1024

**The breath is 0.65–1.7 rendered pixels, and it is applied *inside* two turbulence-filtered subtrees, so the browser re-rasterises both filter chains every frame to produce sub-pixel motion — the visible result is texture crawl, not a chest rising.**

*Evidence:* At the real render size the faun's SVG is ~420 px wide (`.app` max-width 78rem, left grid column `minmax(17rem, 40%)`), so 0.6 px per user unit. `breath.amp = 0.016 * (0.30 + 0.70*w)`: at the game's starting warmth 12 that is 0.0061, and the topmost ribcage path sits at y≈158 against `RIB_PIVOT_Y = 310`, giving peak displacement (310−158)×0.0061 + ribLift 0.16 = 1.09 units = **0.65 px**; at warmth 100 it is 2.85 units = **1.7 px**. On a 1× display the opening breath is below one device pixel. Meanwhile `applyRibTransform()` writes a new `transform` on `fleshRibs` — a descendant of `gFlesh`, which carries `filter: url(#fx-bole)` (3-octave `feTurbulence` + `feComposite` + `feBlend multiply`) — and on `patinaRibs`, a descendant of `gPatina`, which carries `filter: url(#fx-patina)` (4-octave turbulence → `feDisplacementMap` → 3-octave turbulence → composite → multiply) *and* `mask: url(#fx-patina-mask)`. Any mutation inside a filtered subtree invalidates that filter's cached raster, so every one of the ~36,000 rAF frames in a 10-minute session forces a full re-paint of ~40 bezier fills plus two multi-primitive per-pixel filter passes plus a luminance-mask composite over ~420×276 CSS px (×dpr²), for under two pixels of movement. Because the geometry moves *under* static noise, what actually reads on screen is the mottle shimmering, which is the opposite of the intended effect. Knock-on: the resulting frame stalls are exactly what pushes `pump()`'s cursors into the past window (audio.js:784) and silences taps — see the tap finding.

*Proposed fix:* Two independent changes. (1) Move the transform off the filtered subtree: give `fleshRibs`/`patinaRibs` their own `filter` attribute so they *are* the filtered elements — a transform on a filtered element moves its cached result instead of re-running the primitives. (2) The 1.6% amplitude in SPEC §6 was sized for a much larger canvas; at ~420 px it needs roughly 4× (or a pivot at the pelvis, y≈370, which triples the lever arm at the shoulder) before a viewer registers it as breathing. Also drop `numOctaves` to 1–2 on the breathing layers; at 0.6 px/unit octaves 3–4 are entirely below the sampling grid.

### [MAJOR] js/audio.js:1189

**`start()` after `stop()` is a permanent no-op — `startPromise` is never cleared — and `stop()` leaves the dead context's nodes in `fdn`/`droneOscs`/`glassParts`, so a second build would steer corpses.**

*Evidence:* `start()` opens with `if (startPromise) return startPromise;` (line 1189) and `startPromise` is only ever assigned, never reset. `stop()` (line 1228) sets `ctx = null`, `started = false`, and nulls `master/comp/busDry/verbIn/verbOut`, but leaves `dead === false` and `startPromise` resolved. Concrete case for any consumer of the SPEC §7 API: `score.stop(); await score.start();` returns the already-resolved promise without building anything, `ready` is `false` forever, and every subsequent `cue`/`setMood` no-ops through the `!ctx` guards — permanent silence with no error. Second-order: were `startPromise` simply cleared, `buildReverb()` would `push` four more entries onto `fdn.ins/delays/damps/fbs` while `applyStillness` only iterates `i < 4`, so the new reverb would be unsteerable and the old (closed-context) nodes would be the ones ramped; `droneOscs` and `glassParts` would likewise accumulate stale nodes that `endRestored` then calls `glide(o.detune, …)` on. `main.js` never calls `stop()` today, so this is latent rather than live — but `stop()` is in the published contract.

*Proposed fix:* In `stop()`, reset the lifecycle: `startPromise = null; started = false;` and clear the node registries — `fdn.delays.length = fdn.damps.length = fdn.fbs.length = fdn.ins.length = 0; droneOscs.length = 0; glassParts.length = 0; sends = {}; live.clear();` — plus `endedId = null`, `pipeMode = 'reed'`, `pipeGapScale = 1`, `masterTarget = MASTER_CEILING`, and `noiseBuf = null` so the buffer is rebuilt against the new context's sample rate.

### [MAJOR] js/content.js:588

**`the-hillside/doubt-it` hint is a flat lie about its own effects — it promises no cost and charges both warmth and integrity.**

*Evidence:* hint: `'nothing to lose if there was nothing there'`
effects: `{ warmth: -4, stillness: +5, integrity: -4 }`
result: `You put it down. It is easier to be a copy. Copies do not have to have been anywhere.`

There is plenty to lose: it is one of the larger cold-line integrity charges in the roster and it costs 4 warmth. The hint tells the player the choice is free. Compare the honest sibling in the same encounter, `give-the-dream` — "you will not be able to find your way back to it" — which does exactly what a hint should.

*Proposed fix:* Rewrite to price the choice sensorily without naming a stat. Something like `'you put it down, and putting a thing down leaves a place where it was'` — which matches the actual result's own image and admits the loss.

### [MAJOR] js/content.js:735

**The `museum` ending's first sentence paraphrases INTERSTITIAL 8, which js/main.js displays on the immediately preceding screen. The player reads the same image twice in a row.**

*Evidence:* INTERSTITIALS[8] (line 842): `Grey comes into the light-wells without any moment where it begins.`

museum.text opening (line 735): `The sky over the light-wells goes from nothing to grey without any moment in between where it starts.`

js/main.js line 319 shows `interstitialText(8)` and then breaks straight to `finish()` → `ui.showEnding()`. Every dawn-reached ending is preceded by that line. `waking` adds a third variant on line 789 — `At six the light comes up the wells and finds one eyelid not quite closed.` — so three of the four dawn endings restate the light-well dawn the interstitial just gave.

*Proposed fix:* Cut the light-wells sentence from `museum` and open on the plant stepping up (`At six the plant steps up for occupancy.`) — colder, and it starts the ending on the machine rather than the weather. Keep the image in the interstitial, where it is doing the transition work.

### [MAJOR] js/content.js:817

**`dream-kept` recycles the `museum` ending's clipboard sentence near-verbatim, making the secret/best ending read as museum-with-an-epilogue rather than a distinct outcome.**

*Evidence:* museum (line 735): `At seven a man with a clipboard reads the hygrometer in the corner and writes 19.1 and 50, and that is the truest sentence anyone will produce about you this year.`

dream-kept (line 817): `Dawn comes. Nineteen degrees. The green settles back over your belly the way water finds its level, and by ten you photograph exactly as you did in 1911, and the man with the clipboard writes 19.1 and 50 and goes to another floor.`

`19.1 and 50` appears exactly twice in the file and both are endings. The definite article — "THE man with the clipboard" — reads as a callback the player cannot have, since the two endings are mutually exclusive in a single run.

*Proposed fix:* Strip the clipboard/19.1 clause from `dream-kept` entirely. That paragraph's job is only to establish that nothing visibly changed here, and it already does it in six words ("Dawn comes. Nineteen degrees."). Let the girl's paragraph carry the ending; it is the strongest prose in the file and it is currently sharing a screen with recycled museum copy.

### [MAJOR] js/content.js:177

**Encounter 3 burns the tail — the game's best image and the payoff of BOTH the `museum` and `dream-kept` codas — in a throwaway subordinate clause, and the choice's own hint points at the horns instead.**

*Evidence:* `the-accession-number/the-guess` hint (line 173): `'the horns are the tell, and the label has them wrong'`
result (line 177): `But a Greek satyr is a horse — horse ears, horse tail — and yours is small and set to the left, tucked in the shadow the raised arm makes. The horns are not Greek at all.`

That clause spends the reveal. Encounter 5 then has to deliver it again as the entire point of a choice — `the-girl-who-stayed/the-tail` (line 284): `The tail. Small. Set to the left. Tucked where only somebody willing to walk behind the plinth would find it. It is the only thing on you that settles what you are` — and the two codas depend on it landing there: museum (line 744) `The label does not mention the tail. Nobody has walked round to the right in ninety years.` and dream-kept (line 824) `She walks round to the right, every time, in every museum, for the rest of her life.`

Secondary problem: the hint says the horns are the tell, but the sentence structure makes "yours" attach to "horse tail", so the paragraph's actual tell is the tail and the horns arrive as a non sequitur.

*Proposed fix:* Cut the tail clause from line 177 and let encounter 3 argue the horns only — that is what the hint promises and it is the genuinely correct art-historical distinction (caprine horns = Faunus, not a Greek satyr). e.g. `But a Greek satyr is a horse — horse ears, horse tail. The horns are not Greek at all.` The tail then belongs solely to encounter 5 and the codas keep their charge.

### [MAJOR] js/content.js:767

**Voice break in the `restored` ending: the only first-person plural in the game, and it is a wink. §9 fixes second person.**

*Evidence:* `a stainless dowel, because we know better than iron now, and we do; a fill at the hip in a mortar that can be reversed`

"we know better than iron now, and we do" is a conservator's aside in the first-person plural, delivered with an ironic double-take. Nothing else in 843 lines uses "we". §9: "Second person, present tense... No jokes. No winking at the museum." The ending is otherwise excellent and does not need the nudge — the tool-marks paragraph already makes the argument without commentary.

*Proposed fix:* `a stainless dowel, because iron was what they had; a fill at the hip in a mortar that can be reversed`. Keeps the fact, drops the wink and the pronoun.

### [MAJOR] js/content.js:142

**Two jokes that wink at the museum, which §9 forbids outright.**

*Evidence:* 1. `hvac-deadband/count` result (line 142): `That is the intended effect. The equipment was specified by a committee and it works.` — a punchline about committees, with the rhythm of one. The prologue already lands this register correctly and coldly ("after the people who specified it are dead"), which is why the joke version reads as a lapse rather than a house style.

2. `the-other-fragment/let-be` result (line 453): `It is the arrangement. Whole careers have been made describing it.` — an art-history in-joke, aimed over the faun's head at the player. This is precisely "winking at the museum".

*Proposed fix:* (1) `That is the intended effect. The equipment does what it was specified to do.` (2) Cut "Whole careers have been made describing it." and stop at "It is the arrangement." — the flat noun is colder and the sentence does not need a second beat.

### [MAJOR] js/content.js:801

**The `shatter` ending re-uses an encounter result's iron sentence near-verbatim, so the game's most dramatic ending reads as a paste of something the player may have read an hour earlier.**

*Evidence:* `haugen-with-the-lamp/the-pins` result (line 230): `Iron. 1904 iron, in a hole drilled by somebody's grandfather, taking on damp and getting bigger than itself.`

shatter (line 801): `The pins went first — 1904 iron, driven into you by a man doing his best with what he had, taking on a century of damp and getting steadily bigger than itself`

And a third instance, `guard-first-round/shift` (line 88): `Rust is bigger than the iron it came from.` Three uses of one image, two of them sharing the clause "getting (steadily) bigger than itself".

*Proposed fix:* The ending should pay the image off, not restate it. Replace the shatter clause with the consequence rather than the mechanism: `The pins went first — 1904 iron, driven in by a man doing his best with what he had, and a century of damp made them too big for the hole.` Or cut the explanation entirely; the ending's real strength is the sound and the dust, not the etiology.

### [MAJOR] js/content.js:57

**Stated clock times contradict each other because encounters are legal across wide, overlapping hour ranges. In a game this precise about 19.1 and 50, the night runs backwards.**

*Evidence:* Stated time vs legal `hours` array:
  hours[1,2,3]       "at five past"            guard-first-round
  hours[2,3,4,5]     "at one"                  haugen-with-the-lamp
  hours[2,3,4,5,6]   "at twelve past"          foam-and-a-case
  hours[2..7]        "Two-forty"               the-cleaner-and-the-radio
  hours[3..7]        "at ten past"             the-other-fragment
  hours[2..7]        "at three in the morning" guard-stops-walking
  hours[3..7]        "at four"                 the-case-opens

So a run can play "Two-forty" at hour 2 and "at one" at hour 5 — time going backwards by 100 minutes. INTERSTITIALS[5] (line 839) pins `Two in the morning is when the deadband widens` after hour 5, while `the-case-opens` says "at four" and is legal from hour 3. The shatter ending says `Marisol finds you at ten to five.`

*Proposed fix:* Two options. Cheap: strip the absolute clock times from encounter text and keep only relative ones ("her second round", "late", "after the radio started"), leaving the interstitials as the sole clock. Correct: narrow the `hours` arrays so stated times are monotonic — e.g. haugen-with-the-lamp to [2,3], foam-and-a-case to [2,3], the-cleaner-and-the-radio to [4,5], guard-stops-walking to [5,6], the-case-opens to [6,7]. Check the playtest reach counts after, since narrowing hours will move the ending distribution.

### [MAJOR] js/content.js:70

**Two sentence rhythms are used so often they become the house tic: the "the way X does Y" simile (11 instances) and the flat-verdict closer (10 instances).**

*Evidence:* "the way" similes, 11 in 843 lines: `the way she has for fourteen years` (57) · `the way a bruise comes up through a week` (61) · `the way it holds the Cycladic head` (124) · `the way a butcher reads a joint` (300) · `the way a hand takes a bird` (320) · `the way heat comes off a wall at night` (435) · `the way you settle into everything` (497) · `the way a stair light steps itself down` (537) · `the way rock gives anything back` (572) · `the way a hand fits a glove made by somebody who has never seen the hand` (751) · `the way water finds its level` (817).

Flat-verdict closers, 10: `That is what you are for.` (70) · `That is the intended effect.` (142) · `That is the frightening part.` (300) · `This is what safety is.` (374) · `That is what the lyre is for.` (488) · `It is the arrangement.` (453) · `and it is the correct trade.` (528) · `It is easier to be a copy.` (592) · `and it was worth it.` (637) · `That is what it is for.` (743). Plus `That was the whole of the problem.` (807).

Supporting counts: `Cycladic head` ×6, `eleven minutes` ×6, `nineteen degrees`/`19.1` ×12.

*Proposed fix:* Halve both. Keep the best four similes (the bruise, the bird, the stair light, the glove) and convert the rest to direct statement — the register is stronger without the comparison. For the closers, keep the ones that are ironic in context (`That is what you are for.`, `That is what it is for.`) and cut the rest; several results are stronger ending one sentence earlier. Cap `Cycladic head` at three (it is a refrain at three and a tic at six).

### [MINOR] js/ui.js:333

**`shatter` — an irreversible bad end — fires from choices carrying `warn: false` and no UI tell, violating SPEC §4's "never spring an irreversible bad end unannounced".**

*Evidence:* Live, at http://localhost:8746/?seed=2438 driving [shift, drink, the-hands, call, fight, take-it, the-swab]: at hour 7 the integrity rail renders at `7%` with `data-frail="1"`, and all three offered choices come back with `classList.contains('choice--warn') === false` and no `.choice__warn` text — including `the-swab` ("Think about the acetone", hint "cold, on a place you cannot reach"), the most passive-sounding of the three. It costs −5 integrity plus −2 from the warmth coupling, lands integrity on 0, and the run ends in `shatter` (palette broken) with no warning of any kind. Over 200,000 random-policy nights this happens 116 times (0.058% of nights, ~26% of all shatters); the unwarned killers include `guard-stops-walking/freeze` (label "Stop absolutely", hint "she needs to be wrong about this; help her") at integrity 4, `the-other-fragment/let-be` (hint "restful; the room prefers it") at integrity 3, and `hvac-deadband/match` at integrity 7. The meters show no numbers by design (SPEC §8), so the player cannot distinguish integrity 4 from integrity 24.

*Proposed fix:* `warn` is a static content flag and cannot know the state, but `renderChoices` already has both `state` and `choice.effects` in hand. Add the tell dynamically alongside the authored one: treat a choice as warned when `state.integrity + Math.min(Number(effects.integrity)||0, -warmPrice(effects.warmth)) <= 0` (export `warmPrice`, or approximate with the raw effect). That keeps the authored `warn` flags as-is and closes the case where every remaining option is lethal.

### [MINOR] tools/playtest.mjs:141

**The dead-hour-7 fix has no regression guard: reverting it leaves 97/97 tests passing and the playtest exiting 0 with "No structural faults", while silently costing the player their last and most consequential hour.**

*Evidence:* I copied the tree to a scratch dir and reverted seam #2 exactly — `hvac-deadband` back to `hours: [1,2,3,4]` and `the-accession-number` back to `hours: [1,2,3,4,5]` — then ran the instruments unmodified: `node --test "test/*.test.mjs"` → tests 97, pass 97, fail 0, exit 0; `node tools/playtest.mjs` → "No structural faults. All six endings reachable, none over 55%.", exit 0. The same reverted content produces 36 dead hours in 20,000 random nights, all of them at hour 7 (e.g. seed 1021, which arrives at hour 7 having seen the-well-at-midas, the-cleaner-and-the-radio, hvac-deadband, the-aulos, the-hillside, the-other-fragment, and is dealt nothing). Both instruments swallow it: `tools/playtest.mjs:141` and `test/integration.test.mjs:48` both do `if (!enc) { state = {...state, hour: state.hour + 1}; continue; }` with no counter and no assertion, and `main.js`'s safety valve turns it into a silently six-hour night. The current tree is genuinely clean (my independent 100,000-night sweep across three seed bases found zero dead hours and zero empty choice pools), but nothing stops the next content edit from reopening it.

*Proposed fix:* Count null deals inside `playNight` and promote them to a structural fault: `if (!enc) { deadHours[state.hour] = (deadHours[state.hour]||0)+1; ... }`, then `if (Object.keys(deadHours).length) faults.push(...)`. Cheaper and stronger as a unit test: for each hour 1..7, assert that for both gate states (settled: stillness≥55 ∧ integrity≥45, and hostile) the number of encounters legal at that hour exceeds the maximum number that could already have been seen (hour − 1).

### [MINOR] js/audio.js:1019

**`endTaken` gives `wobbleDepth` a-rate depth into `master.gain` and then ramps master to 0.0001, so the ending that is supposed to fade to nothing never does — it leaves a 0.35 Hz through-zero tremolo running at 265× the intended floor, forever.**

*Evidence:* `wobbleDepth.connect(master.gain)` (line 557) sums into the param, and `glide()`/`cancelAndHoldAtTime` only affect the *intrinsic* automation, not connected inputs. `endTaken` eases `wobbleDepth.gain` to `MASTER_CEILING * 0.12 = 0.0264` and then calls `setMaster(0.0001, 14.0)`. After the 14 s ramp the effective master gain is `0.0001 + 0.0264·sin(2π·0.35·t)`, i.e. it swings between −0.0264 and +0.0265 instead of resting at 0.0001 — a factor of 265 (48 dB) above the intended floor. With the post-compressor drone at ≈0.2 amplitude that is a −45 dBFS, 0.7 Hz through-zero wobble (phase inverting twice per cycle) that never stops for as long as the page is open. It is the only ending whose written intent is silence and that never reaches it.

*Proposed fix:* Ramp the wobble down with the master: add `ease(wobbleDepth.gain, 0, 6.0)` alongside the `setMaster(0.0001, 14.0)` call, or route the wobble through its own gain stage after master rather than into `master.gain`, so the master fade actually governs it.

### [MINOR] js/audio.js:784

**The pump's catch-up guard only re-seats cursors more than 250 ms late, so events scheduled 0–250 ms in the past render as complete silence rather than a truncated attack.**

*Evidence:* `if (nextTap < t - 0.25) nextTap = t + 0.05;` leaves a 250 ms window in which `scheduleTap(nextTap)` is called with a time already past. In `tapAt`, the gate envelope is `setValueAtTime(0.0001, t) → ramp(1, t+0.0006) → ramp(0.0001, t+0.003)`; if `ctx.currentTime` is t+0.10, all three events are behind the cursor and the param holds the last one, 0.0001, so the 3 ms noise slice is fully gated off. `out.gain` is meanwhile mid-decay at 0.9·(0.0001/0.9)^(0.10/0.18) ≈ 0.0058. Product ≈ 6e-7 — the tap is inaudible. This fires whenever a single pump interval exceeds `LOOKAHEAD` (0.15 s), which the per-frame SVG filter re-rasterisation above makes routine; the heartbeat SPEC §7 says "must be felt" simply drops beats under load, most often exactly when the player is transitioning between scenes.

*Proposed fix:* Clamp forward instead of scheduling into the past: at the top of the while loops use `const when = Math.max(nextTap, t + 0.02)` and pass `when` to `scheduleTap`, keeping `nextTap += tapPeriod` for phase. Widen `LOOKAHEAD` to ~0.35 s (still well under the 0.4–0.6 s at which a period change becomes noticeably laggy) so ordinary frame stalls never reach the horizon.

### [MINOR] js/content.js:485

**`the-aulos/remember-marsyas` hint sells the choice as the cold safe one while it charges the joint-largest unwarned integrity cost in the roster.**

*Evidence:* hint: `'cold clarity; the lesson is not a warm one'`
effects: `{ warmth: -1, stillness: +2, integrity: -6 }`

Compare the sibling `play` at the same -6, whose hint does disclose it: "loud, old, and it takes something out of your chest". A player reading these two side by side will correctly infer that playing costs structure and reflecting does not. It costs exactly the same. Confirmed lethal in the sweep: at w=37 s=67 i=3 it shattered the run with `warn:false`.

*Proposed fix:* Give it a structural tell to match its price: `'cold clarity, and it is not free either — the skin comes off slowly'`. Or reduce integrity to -2 and let the hint stand.

### [MINOR] js/content.js:624

**`guard-stops-walking/let-her-see` carries `warn: true` but its hint promises safety, so the hint fights the warning tell the UI renders beside it.**

*Evidence:* hint: `'she will not be believed, and she already knows it'`
warn: `true`
effects: `{ warmth: +2, stillness: -8, integrity: -12 }`

The hint's content is entirely social reassurance — nobody will believe her, so nothing follows. The actual danger is structural and enormous (-12, second-largest in the game) and the result spells it out: `the shoulder that moved has torn its old fill from the inside`. A player who trusts the hint will read the warn marker as being about Marisol's reaction, not about their own ribs.

*Proposed fix:* Move the tell to the body: `'she will not be believed; the fill will not care either way'` — keeps the social beat, and stops the hint from arguing against its own warning.

### [MINOR] js/content.js:634

**`guard-stops-walking/the-hum` has a hint that gives no consequence flavour at all, and its result is the closest the faun comes to speaking — which §9 forbids.**

*Evidence:* hint: `'she drops the third; you did not'`

That is a callback to encounter 1, not a tell. It says nothing about what the choice will do (warmth +11, integrity -6, the largest warm gain in the encounter).

result (line 637): `You make no sound — there is nothing in you to make one with — but the shape of her own tune comes back off the plaster, third and all, corrected... Then she hums the corrected version, quietly, the whole way down the west stair.` §9: "The faun does not speak; he remembers, and the remembering is the warmth." Here the faun is not remembering — he is transmitting a correction to another person and she receives and acts on it. The disclaimer sentence is doing a lot of work to license something the contract rules out. `and it was worth it` also editorialises, which the voice elsewhere refuses to do.

*Proposed fix:* Hint: `'her tune, given back with the note she never finds — and something opens to do it'`. For the result, pull the transmission back inside: let the corrected third happen in the faun and let Marisol simply arrive at it on the stair without cause — the coincidence is colder and stays inside the contract. Cut `and it was worth it.`

### [MINOR] js/content.js:400

**The single most purple passage in the game: an abstract-noun rhetorical build in a spec that asks for tactile and lean.**

*Evidence:* `the-well-at-midas/drink` result: `Your knees go out to the sides and your arm goes up over your head and the entire architecture of you unlocks at once, without modesty, without reservation. Two thousand years of holding a pose, and the pose was always this — the exact shape of something that has stopped defending itself.`

"the entire architecture of you unlocks at once" is an abstraction where the paragraph had been doing beautifully concrete work one clause earlier ("the cold of the stone lip, the flies, the wrong sweetness, the ground tipping about six degrees and staying tipped"). "without modesty, without reservation" is an anaphoric flourish. "Two thousand years of holding a pose" is the epic register §9 rules out.

*Proposed fix:* Cut to the body: `Your knees go out to the sides and your arm goes up over your head, and all of it unlocks at once. The pose was always this — the shape of something that has stopped defending itself.` Loses nothing, drops two abstractions and the flourish.

### [MINOR] js/content.js:783

**`waking` is the weakest of the six: it states the thesis in the same words `museum` uses, explains its own material, and closes on the only abstract coda in the set.**

*Evidence:* waking (line 791): `Stone is safe. You are not stone this morning.`
museum (line 743): `You are perfectly safe. Stone is safe. That is what it is for.`
The thesis is stated flatly in both, in the same three words. Two endings out of six restating the theme in the player's face weakens both.

waking (line 783): `Bole — iron and clay and rabbit-skin glue, laid down to make gold sit warm on top of it, and the gold never came.` This explains the game's central material image in a glossary aside at the last possible moment. It is also the one place the research wobbles: bole is a water-gilding ground for gesso, and the premise (SPEC §3, a plaster fragment with a red ground under a green-grey patina) is much more naturally the standard 19th-century faux-bronze finish on a cast — in which case the ground was never waiting for gold, and the ending's central pathos rests on the wrong process.

waking coda (line 792): `Whatever it costs is already being paid, and the paying is the warm part.` Abstract and aphoristic, next to museum's `The label does not mention the tail. Nobody has walked round to the right in ninety years.` and shatter's `The tool marks are all there, on the inside faces, where nobody ever polished. Somebody will read them now.`

*Proposed fix:* Cut `Stone is safe.` from waking and let `You are not stone this morning.` stand alone. Cut or relocate the bole gloss — the ending is stronger opening on the ribs moving. Replace the coda with something physical: e.g. `The eyelid does not close again. Nobody opens the gallery until ten.`

### [MINOR] js/content.js:787

**Two endings assert a specific stat state the player may not be in, so the prose can contradict the faun rendered beside it.**

*Evidence:* 1. waking (line 787): `The fissure across the ribs opened at about four. You can feel the two edges of it not meeting.` But `waking` only requires `integrity > 20` (state.js WAKING_INTEGRITY, line 125) and SPEC §6 puts the rib fissure at `integrity < 25`. A run reaching dawn at integrity 55 gets told about a fissure that faun.js is not drawing.

2. dream-kept (line 817): `The green settles back over your belly the way water finds its level, and by ten you photograph exactly as you did in 1911.` But `dream-kept` fires at warmth 50–80 (DREAM_MIN/DREAM_MAX, state.js lines 126-127), and SPEC §6 says the patina burns off the chest and belly FIRST. At warmth 78 the belly is the most exposed red on the figure. The ending claims the green came back; the art shows it did not.

*Proposed fix:* Make both conditional in language rather than assertion. waking: `Wherever the plaster has opened, every breath is taken through it.` dream-kept: `The green does what it can. By ten you photograph near enough to 1911 that nobody opens the file.`

### [MINOR] js/content.js:680

**`the-case-opens` has all three choices marked `warn:true` and two of the three force `taken`, so being dealt it on a warm line is a near-certain run-ender the player cannot play around.**

*Evidence:* go-rigid → `flags: ['stolen']` (line 698, warn) · the-cold → `flags: ['stolen']` (line 716, warn) · fight → `integrity: -14` (line 707, warn). `when: (s) => s.stillness < 55 || s.integrity < 45` (line 685), weight 5.

A committed warm line is below integrity 45 by roughly hour 5 by design, which is exactly when this becomes legal at the highest weight in the roster. Sweep result: the `taken` ending takes 6,349/20,000 random runs (31.7%), the largest non-default share. The state.js comment at line 96 explains the ember was added specifically so `waking` "depend[s] on the player rather than on the deal" — this encounter reintroduces the deal-dependency it was meant to remove.

Separately, `the-cold`'s hint (line 714) — `'so far down that what he lifts is not the part that matters'` — frames a run-ending theft as the clever escape. It is warned, so it does not breach the rule, but it is the one hint that actively misdirects about the outcome.

*Proposed fix:* Give `fight` a survivable branch or add a fourth non-terminal choice, so the encounter can be lost rather than always lost. Alternatively drop its weight from 5 to 2, or tighten `when` to `s.stillness < 45 || s.integrity < 35` so it fires later and less often.

### [POLISH] tools/playtest.mjs:108

**The `cold-max` policy is a byte-identical duplicate of `greedy-stillness` on this roster, so the report advertises seven policies but measures six.**

*Evidence:* In the committed playtest output both policies print exactly the same numbers: shatter 0, taken 940 (23.50%), restored 0, dream-kept 0, waking 0, museum 3060 (76.50%), and identical quantiles (warmth min/max 0, stillness 100 flat, integrity min 19 p25 36 med 38 p75 39 max 41 mean 34.4). Every encounter in the roster pairs its coldest choice with its most stillness-positive one, so `best(-warmth)` and `best(+stillness)` resolve to the same choice at every node and `cold-max` contributes no coverage the report does not already have.

*Proposed fix:* Make the mirror actually mirror something the other policies do not: e.g. a `warm-but-safe` policy that maximises warmth among `warn: false` choices only (that is the line a cautious player actually plays, and it is the one that exposes the 82–84 waking band in finding 1), or a `stillness-min` policy that stress-tests the hostile-variant routing at `stillness < 55`.

### [POLISH] js/content.js:120

**A cluster of hints that are too vague to be load-bearing — they name a mood, not a sensory tell of the consequence. SPEC §4 calls the hint "mandatory and load-bearing".**

*Evidence:* `hvac-deadband/match` (120): `'the room is very good at this'` — good at what? No tell.
`hvac-deadband/count` (138): `'time passes; you stay exactly where you are'` — states that nothing changes; effects are `{warmth:-2, stillness:+2, integrity:-3}`.
`the-accession-number/be-the-number` (165): `'tidy, and it fits'` — mood only.
`the-accession-number/the-swab` (183): `'cold, on a place you cannot reach'` — promises warmth loss; `warmth: 0`, and the real cost is `integrity: -5`, the largest in the encounter.
`the-girl-who-stayed/breathe` (272): `'the whole night turns on how she takes it'` — overpromises a branch that does not exist (the result is fixed and positive) and reads as "this one is important, pick it", which is closer to a mechanics leak than a flavour tell.
`the-hillside/lie-down` (569): `'sun on stone, coming up from underneath'` — pure atmosphere, no consequence.

For contrast, the roster's best hints all name a body: `'she will not see it; the pins will'` (84), `'nine years of the same corner, and the fill has been counting'` (352), `'one hard flat sound, and then a much smaller one'` (660), `'loud, old, and it takes something out of your chest'` (476).

*Proposed fix:* Rewrite each to a physical consequence. e.g. match → `'the band closes, and it closes on you too'`; count → `'the hours go somewhere; so does a little of the plaster'`; the-swab → `'the resin holds; the ground under it has been drying since'`; breathe → `'a millimetre and a half, and she will see all of it'`; lie-down → `'sun coming up through the hip that is broken'`.
