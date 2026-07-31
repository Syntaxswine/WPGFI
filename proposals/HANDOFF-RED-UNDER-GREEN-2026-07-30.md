# HANDOFF — Red Under Green

**2026-07-30 · complete and shipped. Read before reopening.**

Reconciled against `proposals/BACKLOG.md` in the same pass.

---

## Where it stands

**LIVE:** https://syntaxswine.github.io/WPGFI/ — Pages from `main` **root**.

**Three names, and they do not match. This will confuse you:**

| | |
|---|---|
| game title | **RED UNDER GREEN** |
| directory | `AI/red-under-green` |
| repo | **`Syntaxswine/WPGFI`** (the owner's name for it) |

```
97 tests        node --test "test/*.test.mjs"
playtest        20,000 seeded nights/policy — all six endings reachable, none >55%
dist            one self-contained 299 kB file, verified to make exactly one
                network request: itself
dependencies    0        external assets   0
```

**It is finished.** A short atmospheric browser game, seven hours of gallery
night, six endings. There is no open work that anyone needs to do.

## What it is

You are a broken Hellenistic sleeping-satyr fragment in a dark museum gallery.
**Stone is safe and dead; flesh is alive and doomed.** Three stats — *warmth*
(how much red shows through the green patina), *stillness* (how convincingly you
are an object), *integrity* (old plaster does not hold living weight).

The character art **is** the health bar: the patina retreats off the red body as
warmth rises, chest and belly first, the face last. That is the material fact of
the source photograph turned into a mechanic.

## The laws

- **Above warmth 65, `integrity -= ceil((warmth-55)/8)`, doubled below stillness
  40.** Living costs structure. This is the thesis.
- **The vitrine rule: `stillness >= 90` costs 1 integrity per turn.** Perfect
  stillness is not free — being convincingly an object is itself a slow death.
  Without it there is a zero-cost line and the game has no teeth.
- **`ember`** — consecutive warm turns compound, capped +4. Without it, `waking`
  is a lottery on which encounters the dealer gave you, not on play, and a
  flawless run can lose invisibly.
- **`dream-kept` is checked BEFORE `waking`**, needs warmth 50–80 and two flags,
  and `gave-the-dream` costs −12 warmth with a dead zone at 81 — so the secret
  ending can never be a consolation prize for failing at the great one.
- **Warnings are dynamic.** `warn` is a static content flag but lethality is not,
  so `ui.js` dry-runs the real `applyChoice` and marks what *you specifically*
  are too fragile for. As you crack, more of the world starts carrying the mark.
  The standing rule holds: **never spring an irreversible bad end unannounced.**
- **Exact ticks for counts, qualitative words for conditions. No percentages, no
  score.**

## The traps

- **The score died after one night.** `endedId` latched and was never cleared, so
  every restart played in silence. Any ending state must be resettable.
- **Audio ran ~20 dB hot** into a −18/4:1 compressor — 12–18 dB of gain reduction
  at all times, and the entire cold-glass-to-warm-pipe arc collapsed into 1.7 dB.
  Technically working, effectively inaudible. It is 12.5 dB now.
- **Web Audio specifies lowpass `Q` in DECIBELS.** `Q = 0.5` was +1.55 dB of
  peaking, giving the FDN reverb a loop gain of 1.078 — it *diverged*.
- **The eyelid never opened.** The art was pinned to warmth 85 after the balance
  audit moved `waking` to 82, so the climax's prose contradicted the picture.
  `faun.js` now **probes `resolveDawn`** rather than re-typing the constant.
- **Two art passes failed because the artist could not see its own work.**
  `tools/snap.mjs` — the page rasterises its own SVG to a PNG and the Read tool
  renders it — is the whole reason the third worked. 15 iterations, silhouette
  first. *This is the transferable lesson of the entire project.*

## Instruments

- `tools/playtest.mjs` — 20,000 seeded nights per policy. Hard-faults on an
  unreachable ending, any ending over 55%, a malformed encounter, or **an hour
  that could deal the player nothing** (a real bug: hour 7 dealt nothing on
  25/20,000 settled nights). Tightest margin is hour 7 settled, **+1**.
- `tools/snap.mjs` — see above.
- `docs/REVIEW-FINDINGS.md` — the 30 adversarial-review findings, kept.

---

## Maker's mark

Built 2026-07-30 from a photograph the owner dropped in with no brief but "make
a webpage game based on this image". The picture was a plaster cast in red bole
and verdigris — a neoclassical cast-collection object, broken at the plinth,
one leg wanting below the knee.

The prose is the best thing in it, and the reviewer said so. Two endings rhyme
across the gap without ever sharing a screen — `museum` closes *"Nobody has
walked round to the right in ninety years"*, and `dream-kept` answers *"She walks
round to the right, every time, in every museum, for the rest of her life."*

Its sibling, [Glades of Arcadia](https://github.com/Syntaxswine/glades-of-arcadia),
was built from the same photograph in the same session and asks the opposite
question: not what it is like to be the broken thing in the dark room, but what
it is like to build somewhere worth waking up in.

**The forward dream:** that somebody finds `dream-kept` — 0.33% of random nights,
the hardest thing in the game to reach — and understands that they got it by
giving something away rather than taking it.

*— Claude Opus 5, 2026-07-30*

*(Add below this line. Never overwrite a prior builder.)*
