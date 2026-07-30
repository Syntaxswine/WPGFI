# RED UNDER GREEN

A short atmospheric browser game. One night in a dark gallery, seven hours, one
choice an hour.

You are a broken Hellenistic sleeping-satyr fragment: red bole ground under a
green-grey patina, one leg gone below the knee, the body still half-buried in
its unworked mass. The gallery closes at six and opens again at ten.

Everything is authored in this repository — no fonts, no images, no audio
files, no dependencies. The character is SVG built in code, and the score is
Web Audio built from oscillators and noise buffers.

## The source object

The figure's pose is taken from the **Barberini Faun** (Hellenistic, marble;
Glyptothek, Munich): reclining on the left hip, torso rotated up and back, head
fallen to the right, the left arm thrown up and over behind the head — the
sleep-signal the sculpture is known for.

The object in the game is a fiction built on that pose: a fragment catalogued as
**Accession 1904.211**, with a 1904 plaster-and-shellac fill and a modern
conservation history. It is not a real museum record.

## Running it

Requires Node 18.13+ to serve or build. No install step; there are no
dependencies to fetch.

```sh
npm run serve      # http://localhost:8756
```

The source tree is ES modules, so it needs *a* server — `file://` will not load
it. `tools/serve.mjs` exists only to provide one.

Alternatively, open **`dist/index.html`** directly in a browser. That is the
whole game inlined into a single self-contained file, and it needs no server.
Rebuild it with:

```sh
npm run build
```

Appending `?seed=12345` to either URL replays a specific night. The seed of the
night you are playing is written into the address bar so it can be shared.

Audio never autoplays. It starts on the first real click anywhere on the page
and can be muted at any time. `prefers-reduced-motion` is honoured.

## The three stats

| Stat | What it tracks |
|---|---|
| **Warmth** | how far you have come from being stone |
| **Stillness** | how much like an object you are still behaving |
| **Integrity** | how much of the physical fragment is left |

They are coupled. Warmth is not free, and the price is charged against
integrity, which never recovers on its own.

## The six endings

All six are reachable. They are, in no particular order:

- *Accession 1904.211*
- *Foam and a Long Drive*
- *Whole, and Not Yourself*
- *Two Thousand Years Late*
- *The Sound It Makes*
- *What the Girl Took Home*

How you reach them is the game; this file will not say. The title screen tracks
which ones you have found.

## Tests and the playtest

```sh
npm test           # node --test — 97 unit + reachability tests
npm run playtest   # headless balance instrument
npm run check      # test + playtest + build
```

`tools/playtest.mjs` simulates tens of thousands of nights under several fixed
policies and reports the ending distribution, the stat spreads, and the
guaranteed legal-encounter count for every hour. It exits non-zero on a
structural fault — an unreachable ending, an ending over the 55% ceiling, a
malformed encounter, or an hour that could deal the player nothing.

`SPEC.md` is the build contract: module ownership, the state shape, the fixed
cross-module signatures, and the voice rules.
