# BACKLOG — Red Under Green

Reconciled 2026-07-30 against `HANDOFF-RED-UNDER-GREEN-2026-07-30.md`.

**The game is finished and shipped.** Nothing here needs doing. These are the
things a future builder might *choose* to do, and the reasons they were left.

---

## Deliberately left alone

**`dream-kept` lands on 0.33% of random nights.** It is the best writing in the
file and the hardest ending to reach. That is correct — it should be hard, and
it is reachable at 20.5% under a policy that actually plays for it. Raising it
would make the secret ending a consolation prize, which the balance audit
specifically designed it not to be. **A design call, not a defect.**

**`museum` is 52% of random nights.** It is the structural default and will
always be the largest bucket — it is the gravity of the building. Under the 55%
ceiling with real margin (measured at 60,000 nights, not sampled).

**Hour 7 settled has a legal-encounter margin of +1.** The roster is one
encounter from a dead last hour. Now guarded by the playtest, but there is no
slack: **any future narrowing of an `hours` array at hour 7 will trip the gate.**
Adding one more late-night encounter would buy headroom.

## Small, if anyone cares

- A ~2-unit orange tick at the near shoulder around user (547,196) in `faun.js`
  that predates the final art pass. Cosmetic, nobody has noticed it in play.
- The **shin break reads slightly quiet** at warmth 0 — a dark recess with a
  chalky sliver rather than plaster. Judged the right side of "an absence, not
  an applied cap", but half a step of value is available if you disagree.
- Audio finding 6 (a 0–250 ms window where a scheduled tap could be dropped) is
  **verified by construction only** — reproducing it needs a real frame stall,
  which neither an offline render nor a live harness can produce.

## If it were ever reopened

- The **beard** occupies more of the upper chest than the old band did, and the
  throat plane below it survives only as a sliver. The least certain call in the
  final art pass.
- The hand's three finger lobes are graded (164/157/143) but still slightly
  paw-like under magnification. Correct at frame scale.

---

## Done, for the record

Shipped 2026-07-30: six endings · the ember/vitrine/coupling balance model ·
dynamic fragility warnings · the procedural Web Audio score with six musical
resolutions · hand-authored SVG whose patina retreat *is* the health bar ·
97 tests · the 20,000-night playtest · a single self-contained 299 kB dist ·
live on Pages.
