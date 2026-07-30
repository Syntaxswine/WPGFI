// js/content.js — all prose. Pure data, no DOM, no randomness, no imports.
//
// Contract: SPEC.md §4 (ENCOUNTERS), §5 (ENDINGS + INTERSTITIALS), §9 (voice).
// Numbers follow the balance audit:
//
//   START            warmth 16 · stillness 80 · integrity 70
//   warm-line budget 2×+14 · 4×+11 · 3×+8 · 1×+6  = +102 across the core ten
//                    (encounters 1–10; 11–15 sit outside that budget and are
//                    gated, so they cannot inflate a casual line)
//   integrity price  warmth >= +8 costs -4; the two +14s cost -6
//   inaction price   every holding choice costs integrity too — 19 °C and a
//                    century of pin corrosion do not wait to be invited
//   stillness bands  <70 the girl comes over · <40 the coupling doubles
//   hostile routing  guard/cleaner/thief run their hostile variants when
//                    `stillness < 55 || integrity < 45` — the night turns on you
//                    once you are either moving or visibly coming apart
//   gave-the-dream   costs warmth -12 and requires witnessed-by-child. The -12
//                    is charged by js/state.js FROM THE FLAG — the choices
//                    below must not also write it into `effects.warmth`.
//
// Measured against a reference implementation of the audited rules, 20k runs:
// random policy — museum 53% · taken 32% · restored 14% · waking 0.7% ·
// dream-kept 0.2% · shatter 0.2% (all six reachable, none over 55%).
// A committed warm line takes `waking` ~71% of the time and arrives at dawn
// with integrity in the low twenties, which is the point.
//
// Every choice carries a mandatory `hint`: the flavour of the consequence,
// never a number, never a mechanic name. Anything that can end the run badly
// carries `warn: true`.
//
// ---------------------------------------------------------------------------
// THE WARN LINE (editorial pass, post-review). `warn` is static and lethality
// is dynamic, so the two halves are split:
//
//   js/ui.js  owns the DYNAMIC tell — a choice whose projected outcome is
//             `shatter` from the state actually in hand gets the marker
//             whatever this file says. That is what closes the coupling cases
//             (a warm restless faun bleeds up to -12 from coupling alone, and
//             no authored flag can see it).
//   this file owns the STATIC tell: a choice is `warn: true` when its own
//             authored integrity cost, after js/state.js's warm-price floor,
//             is **6 or worse** — i.e. large enough to end a fragile run on
//             its own — or when it sets `stolen`/`consented-to-completion`,
//             which end the night outright.
//
// 16 of 44 choices carry it. Five encounters carry none at all, which is the
// point: a marker on everything is a marker on nothing. The one encounter
// where BOTH doors are warned is `the-mop-catches` — the trolley is already
// swinging, and there is no safe door. That is the truth of it, not an
// oversight.
//
// ---------------------------------------------------------------------------
// THE CLOCK. js/main.js shows INTERSTITIALS[h] immediately BEFORE hour h, and
// INTERSTITIALS[5] pins two in the morning, so the night reads:
//
//   hour 1 ~ 22:00 · 2 ~ 23:00 · 3 ~ 00:00 · 4 ~ 01:00 · 5 ~ 02:00 ·
//   6 ~ 03:00 · 7 ~ 04:00 · dawn ~ 05:00-06:00
//
// The interstitials are the only monotonic clock the game has (they are keyed
// to the hour, so they cannot run backwards). An ENCOUNTER may therefore state
// minutes past an unnamed hour ("at five past", "at twelve past", "at ten
// past") — those cannot contradict anything — but it may NOT name an absolute
// hour unless its `hours` array is narrow enough to make that hour true.
// Exactly one does: `haugen-with-the-lamp`, hours [4,5], because SPEC §1 pins
// the restorer to 1am and the title says so. Everything else that used to name
// an hour has been made relative. Do not re-add an absolute time to a
// wide-hours encounter; a 100-minute reversal is visible in a game this
// precise about 19.1 and 50.

// ---------------------------------------------------------------------------
// Prologue (hour 0). Additive export; ENCOUNTERS/ENDINGS/INTERSTITIALS are the
// contracted three.
// ---------------------------------------------------------------------------

export const PROLOGUE = `The last of them goes at six and the doors take the sound out with them. What is left is the plant: a compressor somewhere under the floor, catching, holding, letting go. Nineteen degrees. Fifty per cent. It will be nineteen degrees and fifty per cent tonight and next year and after the people who specified it are dead.

You are a faun asleep on a rock. Four hundred kilos of plaster over something much older, one leg gone below the knee, the right forearm sheared, the hip a raw plane where the mass never let go of you. Your left arm is thrown up and back behind your head, which is how they show sleep, and before that was how they showed the dead.

Under the green there is red. There has always been red.`;

// ---------------------------------------------------------------------------
// ENCOUNTERS
// ---------------------------------------------------------------------------

export const ENCOUNTERS = [

  // -- 1 ---------------------------------------------------------------------
  {
    id: 'guard-first-round',
    cast: 'guard',
    hours: [1, 2, 3],
    weight: 4,
    once: true,
    when: (s) => s.stillness >= 55 && s.integrity >= 45,
    title: 'The First Round',
    text: `Marisol comes up the west stair at five past, as she has for fourteen years. The watchclock rides on a leather harness against her hip. She fits the station key into it at the door frame — one turn, one punch — and inside, on a paper strip nobody will ever read, it is recorded that at this hour somebody stood exactly here.

She hums. In fourteen years she has never once found the third of it. Her torch goes over the case labels, over the Cycladic head, over you, and does not stop anywhere.

The red is at your shoulder tonight. It comes up the way a bruise comes up through a week.`,
    choices: [
      {
        id: 'hold',
        label: 'Hold at the angle they set you at',
        hint: 'the safe thing, and the cold one',
        warn: false,
        effects: { warmth: -3, stillness: +5, integrity: -3 },
        pulse: 'settle',
        result: `She goes past without turning her head. That is what you are for. The cold takes another degree of you, and down where the plaster meets whatever you actually are, something lets go a little further. Her humming carries into the Roman room and stops being a tune. On the strip inside the clock: a punched mark, a printed time, and nothing at all about you.`
      },
      {
        id: 'listen',
        label: 'Take the tune off her',
        hint: 'a bad song, and it goes in through the break at the hip',
        warn: false,
        effects: { warmth: +8, stillness: -3, integrity: -4 },
        pulse: 'stir',
        result: `You take it. It is not a good tune — she drops the third every time and does not know it — but it goes in through the break at your hip and lands somewhere with a shape already cut for it. Double reed. Two pipes, one hand on each, the strap tight round the head. The remembering is warm and badly focused, and it costs: a hairline opens under the left ribs and closes on nothing.`
      },
      {
        id: 'shift',
        label: 'Turn your head a degree toward her',
        hint: 'she will not see it; the pins will',
        warn: true,
        effects: { warmth: +4, stillness: -12, integrity: -9 },
        pulse: 'stir',
        result: `A degree. Less than a degree. The torchlight is already up the stair and she does not turn round. But the iron pin in your right shoulder has been in there since 1904 and it does not like being asked. Rust is bigger than the iron it came from. It pushes outward from inside, and a crumb of you arrives on the plinth that nobody put there.`
      }
    ]
  },

  // -- 2 ---------------------------------------------------------------------
  {
    id: 'hvac-deadband',
    cast: 'room',
    // Was [1,2,3,4]. The plant runs all night — this is the room's own
    // encounter, not a scheduled event — and the roster needs seven entries
    // legal at hour 7 or a settled night can spend all six it has seen and be
    // dealt nothing for its last hour. (Measured: 25 dead hours in 20,000
    // nights before this, all of them hour 7. Now zero.)
    hours: [1, 2, 3, 4, 5, 6, 7],
    // Was 3. Widening the hours put two cold room encounters into the last two
    // hours and diluted the consequential ones: museum went 53.7% -> 56.6% of
    // random nights, over SPEC §10's 55% ceiling. Weight 1 keeps the room
    // available at every hour (which is what closes the dead-hour gap) without
    // letting it displace the night. Measured back to 52.0%.
    weight: 1,
    once: true,
    title: 'The Deadband',
    text: `The plant catches, holds, lets go. It is doing what it does every eleven minutes: nineteen degrees, fifty per cent, and the small correction it makes when the building leans on its footings.

You have been inside that band since they took you off the wooden crate. Nothing in this room is allowed to move except the air, and the air is only allowed to move enough to stop anything else from moving.

The vitrine glass across the bay holds its own cold. Behind you the label is screwed to the wall at the height of a standing adult's eye.`,
    choices: [
      {
        id: 'match',
        label: 'Let your temperature be the room’s',
        hint: 'the band closes, and it closes on you too',
        warn: false,
        effects: { warmth: -5, stillness: +5, integrity: -4 },
        pulse: 'settle',
        result: `You give it up without argument. The band closes over you and holds, as it holds the tray of loom weights and the air itself. It is restful. Somewhere under all of it the plaster goes on sitting on a core it did not choose, and the two of you go on not speaking. The glass ticks once as it cools.`
      },
      {
        id: 'hold-heat',
        label: 'Keep one degree back',
        hint: 'a small theft; small things are how it starts',
        warn: false,
        effects: { warmth: +6, stillness: -2, integrity: 0 },
        pulse: 'stir',
        result: `You keep a degree. One, in the belly, where a hand would rest if there were a hand. The plant does not notice — it is measuring the room, not you — and for eleven minutes you are marginally warmer than the Cycladic head. It is nothing. It is also the first thing you have chosen since a spade rang off your hip in a wet trench and somebody swore in a language you did not have.`
      },
      {
        id: 'count',
        label: 'Count the correction cycles',
        hint: 'the hours go somewhere; so does a little of the plaster',
        warn: false,
        effects: { warmth: -2, stillness: +2, integrity: -3 },
        pulse: null,
        result: `Eleven minutes. Eleven minutes. Eleven minutes. The counting does not fill anything, but it passes, which is the whole of what the room is offering. Somewhere in the eighth cycle you stop being able to tell whether you are counting the building or the building is counting through you. Nothing about that is restful, and it goes on for four more cycles before you stop.`
      }
    ]
  },

  // -- 3 ---------------------------------------------------------------------
  {
    id: 'the-accession-number',
    cast: 'room',
    // Was [1,2,3,4,5], widened with hvac-deadband for the same reason: the
    // number under the haunch is there at five to six as much as at eleven.
    hours: [1, 2, 3, 4, 5, 6, 7],
    weight: 1, // was 3 — see the note on hvac-deadband's weight
    once: true,
    title: '1904.211',
    text: `Under your left haunch, on the rough part where the mass was never worked and nobody looks, there is a rectangle of Paraloid B-72 the size of a thumbnail. It went on wet with acetone and flashed off cold. Then the number, in white ink, because black would not read on red ground. Then a second coat over the top, so that all of it can be taken off again.

That is the whole of what is claimed about you: four digits, a point, three more. Everything on the label is a guess with a date attached. Faun, Roman, after a Greek original.`,
    choices: [
      {
        id: 'be-the-number',
        label: 'Be the number',
        hint: 'a shelf mark holds you up about as well as the plinth does',
        warn: false,
        effects: { warmth: -4, stillness: +4, integrity: -3 },
        pulse: 'settle',
        result: `You settle into it. It takes no effort; a stone in a wall does not have to try. Four digits, a point, three more; a shelf mark, a row in a ledger, a line in the database that replaced the ledger. It is not wrong. It is the only sentence about you that anyone has troubled to make true, and it holds you up almost exactly as well as the plinth does.`
      },
      {
        id: 'the-guess',
        label: 'Argue with the label',
        hint: 'the horns are the tell, and the label has them wrong',
        warn: false,
        effects: { warmth: +8, stillness: -3, integrity: -4 },
        pulse: 'stir',
        result: `Roman, it says, after a Greek original. But a Greek satyr is a horse — horse ears, horse tail. The horns on you are not Greek at all: they are goat, short and set well back, and so are the ears. Somebody cut you knowing about goats, and about Faunus, and about a slope with actual goats on it. That somebody was a person. You remember the smell of his hands before you remember his face.`
      },
      {
        id: 'the-swab',
        label: 'Think about the acetone',
        hint: 'the resin holds; the ground under it has been drying since',
        warn: false,
        effects: { warmth: 0, stillness: +1, integrity: -5 },
        pulse: null,
        result: `It flashed off cold and left a window, and in the window they wrote on you, and then they sealed the writing so that it could be undone. Every part of that is a kindness. It is also the only time in a century that anything touched you on purpose and intended to be able to take it back. Under the resin the ground has been quietly drying since. It is drier again tonight.`
      }
    ]
  },

  // -- 4 -------------------------------------------------------- (four choices)
  {
    id: 'haugen-with-the-lamp',
    cast: 'restorer',
    // Was [2,3,4,5]. This is the ONE encounter that names an absolute hour, and
    // SPEC §1 pins the restorer to it ("comes at 1am with a lamp and a
    // scalpel"), so the hours have to make the sentence true instead of the
    // sentence being made vague. Hour 4 is one o'clock and hour 5 is two; she
    // arrives at one and the lamp is still burning at two, which is why the
    // text says "came in" rather than "comes in". Costs the settled pool one
    // entry at hours 2 and 3, where the margin was +6 and +6.
    hours: [4, 5],
    // Was 4. Halving the window halved the restorer: `restored` fell 15.1% ->
    // 8.3% of random nights and museum rose 51.9% -> 54.3%, three quarters of a
    // point off SPEC §10's ceiling. 9 buys the lost hours back inside the two
    // that are left — measured museum 52.1%, restored 13.2%, all six endings
    // reachable. It is the largest weight in the roster and it should be: she
    // is legal for two hours out of seven and she is a scheduled visit, not a
    // thing that might happen. NOTE this is a `weight`, not an `effects`
    // number — the warm-line budget at the head of this file is untouched.
    weight: 9,
    once: true,
    title: 'One in the Morning, With a Lamp',
    text: `Dr. Haugen came in at one with a raking lamp and has set it low, so the light runs along you instead of at you. That is the correct way to look and she does it without thinking about it. The scalpel goes on a felt square and is not used.

She has drawings. A left leg below the knee, three versions, the calf argued out from the sound leg. A dowel schedule. A note about the hip: fill in plaster, tone it, then polish the join until there is no join.

She wants to finish you. She believes it is a mercy, and she is not stupid.`,
    choices: [
      {
        id: 'consent',
        label: 'Let her have the leg',
        hint: 'you will be whole, and the whole thing will not be you',
        warn: true,
        effects: { warmth: +3, stillness: -6, integrity: +8, flags: ['consented-to-completion'] },
        pulse: 'settle',
        result: `You give. It is the easiest thing you have done all night. She marks the truncation with a soft pencil, and somewhere in the marking you understand what the polish is actually for. Not the leg. The join. The tool marks under it are the only evidence of which hand cut you and which century stood you up, and they are in the way, so they will be taken down until nothing shows.`
      },
      {
        id: 'refuse',
        label: 'Give her nothing to work with',
        hint: 'she will take it as data; the break stays a break',
        warn: false,
        effects: { warmth: -2, stillness: +4, integrity: -3 },
        pulse: 'settle',
        result: `You do the one thing a fragment can do, which is remain one. She looks a long time down the raking light at the place the plaster stops and the core shows through, pale and mean and honest, and then she writes: leave legible. Minimum intervention. She rolls the scalpel away unused and kills the lamp, and the room is worse without it.`
      },
      {
        id: 'the-pins',
        label: 'Let the light find your shoulder',
        hint: 'something in you is already eating its way outward',
        warn: false,
        effects: { warmth: +11, stillness: -5, integrity: -4 },
        pulse: 'stir',
        result: `You cannot show her anything. She runs the light up over the right shoulder anyway and stops, because there is a hairline there she did not record last spring, and a flake standing a millimetre proud of the surface. Iron. 1904 iron, in a hole drilled by somebody's grandfather, wet for a century and still swelling. She writes it down. Her wrist is warm and very close, and you feel the whole length of it.`
      },
      {
        id: 'the-hands',
        label: 'Remember the hands that cut you',
        hint: 'heat from a long way back, and it opens something on the way in',
        warn: true,
        effects: { warmth: +6, stillness: -6, integrity: -6 },
        pulse: 'stir',
        result: `Not hers. The other ones. A workshop with the doors open onto heat, grit in the air thick enough to stand in, a man working the pelt under your left foot until the fringe of it went slack and looked slack. He got the paw right. Nobody has ever once mentioned the paw. The remembering opens something along the ribs, and the opening does not close behind it.`
      }
    ]
  },

  // -- 5 ---------------------------------------------------------------------
  {
    id: 'the-girl-who-stayed',
    cast: 'child',
    hours: [2, 3, 4, 5, 6],
    weight: 4,
    once: true,
    when: (s) => s.stillness < 70,
    title: 'The One Who Did Not Leave',
    text: `She did not go out with the school group. She has been behind the bench in the Roman room since four, and now it is dark and she has stopped being pleased about it.

She comes and stands in front of you with her hands behind her back, because that is what they told her to do, and she looks at your mouth. It is open. All the sleeping ones have it open. She is working out whether that is because you are asleep or because somebody left it that way.

She is not frightened. She is checking. Something in this room moved earlier and she has narrowed it down to you.`,
    choices: [
      {
        id: 'be-stone',
        label: 'Be exactly as much stone as she needs',
        hint: 'she gets an answer; it is the boring one',
        warn: false,
        effects: { warmth: -2, stillness: +4, integrity: -3, flags: ['witnessed-by-child'] },
        pulse: 'settle',
        result: `You give her nothing and she takes it well. She puts one finger on the mass beside your foot — the rough part, the part nobody carved — and finds it cold and gritty and completely uninteresting, and something in her face closes over. She says, out loud, in an empty gallery: okay. Then she sits down against the plinth with her back to you and waits to be found.`
      },
      {
        id: 'breathe',
        label: 'Breathe once, where she can see it',
        hint: 'a millimetre and a half, and she will see all of it',
        warn: false,
        effects: { warmth: +11, stillness: -6, integrity: -4, flags: ['witnessed-by-child'] },
        pulse: 'stir',
        result: `Your ribs go up. It is a millimetre and a half and it takes four seconds and it is the first one in eighteen hundred years. She does not scream. She does not move at all, which is the part you will keep: she goes as still as you are supposed to be and lets it finish. Then she nods, once, like somebody signing for a delivery.`
      },
      {
        id: 'the-tail',
        label: 'Let her walk round to the right',
        hint: 'the small proof, in the shadow of your arm; you have to turn to hold her in it',
        warn: false,
        effects: { warmth: +6, stillness: -6, integrity: -5, flags: ['witnessed-by-child'] },
        pulse: 'stir',
        result: `She goes round. You cannot make her go, and she goes, and from the right the recess between your raised arm and your bent leg opens and there it is. The tail. Small. Set to the left. Tucked where only somebody willing to walk behind the plinth would find it. It is the only thing on you that settles what you are, and turning to keep her in it costs the crest of the shoulder a flake the size of a fingernail.`
      }
    ]
  },

  // -- 6 ---------------------------------------------------------------------
  {
    id: 'foam-and-a-case',
    cast: 'thief',
    hours: [2, 3, 4, 5, 6],
    weight: 3,
    once: true,
    when: (s) => s.stillness >= 55 && s.integrity >= 45,
    title: 'Foam, Cut to Shape',
    text: `He is in at twelve past and does not use a torch. He has a case with him, wheeled, and when he lays it open on the parquet the foam inside is already cut — a negative of something, and the something is your shape from the hip up.

He is not excited about any of it. He puts on nitrile gloves and reads your break line like a joint on a slab, working out where you come apart on your own and where he would have to help.

He is right about the hip. Everyone is right about the hip.`,
    choices: [
      {
        id: 'be-heavy',
        label: 'Be four hundred kilos',
        hint: 'weight is the only argument you have left, and a hairline is what it costs',
        warn: false,
        effects: { warmth: -3, stillness: +4, integrity: -5 },
        pulse: 'settle',
        result: `You are stone and stone is a fact. He gets a hand under the mass at your shoulder, tests it, and reads the number in his own wrist before the lift has properly started. The foam was cut off a photograph. Photographs do not weigh anything. He stands a while with his hand still on you, and you feel the second the job stops being possible for him — and, under his palm, the hairline that being a fact costs you.`
      },
      {
        id: 'let-him',
        label: 'Come away at the hip',
        hint: 'the case is lined and warm and it closes',
        warn: true,
        effects: { warmth: +4, stillness: -6, integrity: -8, flags: ['stolen'] },
        pulse: 'crack',
        result: `You give at the plane where you were always going to give. It is not a break, quite. It is a consent, and the sound is small and dry and nothing like what you had expected of yourself. The foam takes you the way a hand takes a bird. It is the warmest thing that has touched you since the mould came off. The lid comes down, and above you the room goes on holding nineteen degrees for nobody.`
      },
      {
        id: 'the-glove',
        label: 'Feel his hand through the nitrile',
        hint: 'warm, and it does not care about you at all',
        warn: false,
        effects: { warmth: +11, stillness: -5, integrity: -4 },
        pulse: 'stir',
        result: `Through the glove there is a hand, and inside the hand there is a person at thirty-seven degrees, and the difference between him and the room goes into you like a coal. He is checking your density. He is thinking about a van and a ferry. None of that reaches the heat, which has never been interested in intent. When he takes the hand away you can still find the shape of it for a long time afterwards.`
      }
    ]
  },

  // -- 7 ---------------------------------------------------------------------
  {
    id: 'the-cleaner-and-the-radio',
    cast: 'cleaner',
    hours: [2, 3, 4, 5, 6, 7],
    weight: 3,
    once: true,
    when: (s) => s.stillness >= 55 && s.integrity >= 45,
    title: 'The Mop and the Radio',
    // The text used to open "Two-forty." It cannot: this encounter is legal at
    // every hour from 2 to 7, and it has to stay legal at 7 — it is the seventh
    // entry in the settled pool at the last hour, and without it a settled
    // night that has spent six can be dealt nothing. So the clock goes and the
    // trolley stays. See the CLOCK note at the head of this file.
    text: `She comes in with the trolley and a small radio taped to the handle, tuned low to a station that is mostly people telephoning in. She does not look at the case labels. She does not look at the loom weights. She has cleaned this floor for nine years and the floor is what she cleans.

The mop goes round the plinth. It knocks the plinth. It knocks it every night, in the same corner, and every night a very small amount of you agrees to be somewhere else.

The radio is discussing weather in a town neither of you has been to.`,
    choices: [
      {
        id: 'endure',
        label: 'Take the knock',
        hint: 'nine years of the same corner, and the fill has been counting',
        warn: true,
        effects: { warmth: -2, stillness: +3, integrity: -12 },
        pulse: 'crack',
        result: `The handle goes into the plinth at the usual corner and the shock runs up through the mass into the old fill at your hip, which is plaster of Paris and shellac and somebody's afternoon in 1904. Tonight it does not give a little. It gives all at once, along a line it has been choosing for a century, and the crack runs up under the ribs and finds the pin. There is a great deal of buff dust on the parquet. She lifts it without looking.`
      },
      {
        id: 'the-radio',
        label: 'Take the radio instead',
        hint: 'a voice out of the air; it does not know you are here',
        warn: false,
        effects: { warmth: +8, stillness: -3, integrity: -4 },
        pulse: 'stir',
        result: `A woman in a town you will never see is describing rain to a stranger, and the stranger is agreeing with her, and neither of them wants anything from anyone. You have not been talked near in a hundred years. The sound comes in through the break at the hip and lands in the same hollow the pipes used to land in, and finds it the right size, which it has no business being.`
      },
      {
        id: 'be-floor',
        label: 'Be part of the floor',
        hint: 'she would mop you if you let her',
        warn: false,
        effects: { warmth: -4, stillness: +6, integrity: -3 },
        pulse: 'settle',
        result: `You go down to the level of the parquet and the skirting and the return grille. She works round you without registering the working-round. The mop water smells of pine and of something industrial underneath the pine, and the trolley wheel squeaks on the third rotation, always the third. It is not restful and it is not free: floors are wet things, and you are a plaster object standing on one.`
      }
    ]
  },

  // -- 8 --------------------------------------------------------- (two choices)
  {
    id: 'the-well-at-midas',
    cast: 'self',
    hours: [1, 2, 3, 4, 5, 6, 7],
    weight: 4,
    once: true,
    title: 'The Well',
    text: `The story they used to tell about you is not a story about a monster. Midas wanted one of you to talk, so he found the well you drank at and put wine in the water, and waited, and took what he found lying beside it in the morning.

You remember the well. You remember, more exactly, the moment the water stopped tasting of water and started tasting of the inside of a mouth, and that you did not stop, because there was no part of you built for stopping.

That is why the arm is up behind the head. It is not sleep. It is the last thing before sleep.`,
    choices: [
      {
        id: 'drink',
        label: 'Go back down to the water',
        hint: 'all of it at once, and none of it careful; nothing that opens like that closes',
        warn: true,
        effects: { warmth: +14, stillness: -6, integrity: -6 },
        pulse: 'stir',
        result: `It comes up whole: the cold of the stone lip, the flies, the wrong sweetness, the ground tipping about six degrees and staying tipped. Your knees go out to the sides and your arm goes up over your head, and all of it unlocks at once. The pose was always this — the shape of something that has stopped defending itself. Nothing that opens that far goes back to the width it was.`
      },
      {
        id: 'stay-dry',
        label: 'Stay on this side of it',
        hint: 'you keep your edges; the room goes on taking them anyway',
        warn: false,
        effects: { warmth: -6, stillness: +5, integrity: -5 },
        pulse: 'settle',
        result: `You leave it in the well. The arm stays where it is because the arm was carved that way, and tonight that is all it is: a limb in a position, held up by an armature and a hundred and twenty years of habit. Nothing tastes of anything. The room holds. What the room does to a thing it is holding, it does at the same rate whether the thing is trying or not.`
      }
    ]
  },

  // -- 9 ---------------------------------------------------------------------
  {
    id: 'the-other-fragment',
    cast: 'self',
    hours: [3, 4, 5, 6, 7],
    weight: 3,
    once: true,
    title: 'The One Across the Room',
    text: `There is another one on the far side, under the window bay. A torso from the waist down, male, no head, no arms, no label except a number. He came in the same year you did on the same manifest. Nobody has ever published him.

For a hundred and twenty years the two of you have been at an angle to each other, and in all that time he has done exactly nothing, which may mean he is stone, or may mean he is better at this than you are.

Marisol's torch touches him at ten past and swings away.`,
    choices: [
      {
        id: 'call',
        label: 'Reach for him without moving',
        hint: 'the reaching is the point; the answer is not promised',
        warn: false,
        effects: { warmth: +11, stillness: -5, integrity: -4 },
        pulse: 'stir',
        result: `There is no method for this and you use it anyway. It goes out of you unfocused and aimed at nothing, which is how heat leaves a wall at night, and across twelve metres of cold parquet it does not arrive, or it arrives and lands on plaster. That matters less than you had expected. The reaching warmed the thing that did the reaching. It has always worked like that, and you knew.`
      },
      {
        id: 'count-years',
        label: 'Count what you have both been through',
        hint: 'cold arithmetic, and the same salt bloom low down in both of you',
        warn: true,
        effects: { warmth: -3, stillness: +4, integrity: -6 },
        pulse: 'settle',
        result: `A crate, a customs shed, a wall, a war, a basement with sandbags across the light-well, a wall again. He was in the same basement. Neither of you remembers it and both of you carry the same salt bloom low down where the damp got in. There is company in that and none of it is warm. It is the company of two objects that survived the same weather.`
      },
      {
        id: 'let-be',
        label: 'Let him be furniture, and be furniture beside him',
        hint: 'you both stop putting anything out; the room goes on taking',
        warn: false,
        effects: { warmth: -4, stillness: +6, integrity: -3 },
        pulse: 'settle',
        result: `You stop putting anything out. Across the parquet he goes on not being anything, and you go on not being anything, and the room — which was built for precisely this — holds you both at nineteen degrees. It is the arrangement. The window bay greys towards morning about forty minutes before you would have expected it to.`
      }
    ]
  },

  // -- 10 --------------------------------------------------------------------
  {
    id: 'the-aulos',
    cast: 'self',
    hours: [4, 5, 6, 7],
    weight: 3,
    once: true,
    title: 'Two Pipes',
    text: `Not panpipes. Whatever they put in the paintings afterwards, the thing you actually held was the aulos: two pipes, one for each hand, both reeds in the mouth at once, and a strap round the head to hold the face together, because otherwise the face comes apart.

It is not a pretty instrument. It wails. It is built to. There was one of you who was better at it than a god, and they hung him from a tree and took his skin off in a single piece, and every one of you knew that and played anyway.

Your mouth is open. It has been open since 1904, and before that since whenever.`,
    choices: [
      {
        id: 'play',
        label: 'Put the reeds back in your mouth',
        hint: 'loud, old, and it takes something out of your chest',
        warn: true,
        effects: { warmth: +14, stillness: -6, integrity: -6 },
        pulse: 'stir',
        result: `The strap first, then the reeds, then the pressure — a column of air held under the ribs and pushed, and the two pipes disagreeing by a hair the entire way, which is the sound, which is the whole point of it. Your chest goes hard. Something in the plaster over the sternum lifts and does not lie back down. In the gallery, nothing happens at all. Inside you it is deafening.`
      },
      {
        id: 'remember-marsyas',
        label: 'Remember what it cost him',
        hint: 'cold clarity, and it is not free either — the skin comes off slowly',
        warn: true,
        effects: { warmth: -1, stillness: +2, integrity: -6 },
        pulse: null,
        result: `The tree, the rope, the knife, and Apollo's face doing nothing whatsoever through all of it, because a god who has already won is not required to have an expression. That is what the lyre is for. Order, and a civic education, and the correct quantity of feeling at the correct hour. You are the other instrument. They keep you indoors at nineteen degrees and the skin comes off you slowly, in dust, over centuries, and nobody has to hold a knife.`
      },
      {
        id: 'keep-mouth-shut',
        label: 'Close the mouth',
        hint: 'you cannot; the carving decided',
        warn: false,
        effects: { warmth: -4, stillness: +5, integrity: -4 },
        pulse: 'settle',
        result: `You try, and there is nothing to try with. The mouth is open because a chisel opened it, in a workshop, deliberately, so that anyone walking past would hear breathing that is not there. It is the loudest thing about you and it is a hole. You settle back down into it, and the drone under the floor comes up a quarter-tone and stays there.`
      }
    ]
  },

  // -- 11 --------------------------------------------------------------------
  {
    id: 'she-comes-back',
    cast: 'child',
    hours: [4, 5, 6, 7],
    weight: 4,
    once: true,
    when: (s) => s.flags.includes('witnessed-by-child'),
    title: 'She Comes Back',
    text: `They have found her. There is a woman in a lanyard holding her hand and apologising into a telephone, and they are going out through the Roman room to the west stair, and at the doorway the girl stops and turns round.

She has about four seconds. She spends all of them on you.

She is not checking any more. She got her answer earlier and she has been sitting with it in the dark for an hour, and what she is doing now is trying to work out what a person is supposed to do with a thing like that.`,
    choices: [
      {
        id: 'give-the-dream',
        label: 'Give her the well, the hillside, all of it',
        hint: 'it leaves you, and it does not come back',
        warn: false,
        when: (s) => s.flags.includes('witnessed-by-child'),
        // The −12 warmth is NOT written here: js/state.js charges DREAM_COST
        // from the `gave-the-dream` flag itself, so that the price holds no
        // matter how a choice spells it out. Writing it again cost −24.
        effects: { warmth: 0, stillness: -4, integrity: -3, flags: ['gave-the-dream'] },
        pulse: 'stir',
        result: `You hand it over. The heat off the stone lip, the grit in the workshop air, the tipped ground, the two pipes, the pelt under your foot with the fringe gone slack — all of it, out through four seconds of eye contact and into a nine-year-old who will not have language for any of it until she is thirty. It goes. You feel it go. You are colder immediately.`
      },
      {
        id: 'let-her-go',
        label: 'Let her go with nothing',
        hint: 'kinder for her; the room charges you for it anyway',
        warn: false,
        effects: { warmth: -2, stillness: +4, integrity: -4 },
        pulse: 'settle',
        result: `You give her the face you give the school groups. She looks for two more seconds and you watch the certainty go out of her, not all at once but in stages, the way a stair light steps itself down. By the landing she has already begun the work of having imagined it. It is kinder. Children who are believed about this sort of thing do not get easy decades.`
      },
      {
        id: 'one-breath',
        label: 'One more breath, for her',
        hint: 'warm, brief, and it takes a piece of you with it',
        warn: false,
        effects: { warmth: +8, stillness: -5, integrity: -4 },
        pulse: 'stir',
        result: `Ribs up, four seconds, down. The woman in the lanyard is looking at her telephone and misses the only thing that has happened in this room since 1904. The girl's hand tightens on hers and she says nothing at all, and they go out, and the doors do the slow hydraulic thing they do. Under your sternum something has come unstuck and is riding a little loose.`
      }
    ]
  },

  // -- 12 --------------------------------------------------------------------
  {
    id: 'the-hillside',
    cast: 'self',
    hours: [4, 5, 6, 7],
    weight: 2,
    once: true,
    title: 'The Hillside',
    text: `Before any of it: a slope with actual goats on it, thyme crushed under, and a rock warm enough on its top face to lie along and cold enough underneath to remind you it was rock. Nobody had accessioned anything. There was no word yet for the year.

You are not certain this happened. You are certain of the temperature of the rock, which is a different kind of certainty and possibly a better one.

Somewhere in the building a door on a delay closes twice.`,
    choices: [
      {
        id: 'lie-down',
        label: 'Lie along the warm face of it',
        hint: 'sun coming up through the hip that is broken',
        warn: false,
        effects: { warmth: +8, stillness: -3, integrity: -4 },
        pulse: 'stir',
        result: `You put your weight into it and the rock gives it back slower than air does, which is what rock is for. The heat comes up through the hip you are lying on. It is exactly the hip that is broken. There is no lesson in that and you take the heat anyway, and the green over your belly goes thin enough that a raking lamp would catch it, if anybody were holding one.`
      },
      {
        id: 'give-the-dream',
        label: 'Send the hillside out of the building, to her',
        hint: 'you will not be able to find your way back to it',
        warn: false,
        when: (s) => s.flags.includes('witnessed-by-child'),
        // As above: state.js charges the −12 from the flag. Do not repeat it.
        effects: { warmth: 0, stillness: -3, integrity: -1, flags: ['gave-the-dream'] },
        pulse: 'stir',
        result: `She is somewhere across a city in a car with the heater on. You do not know how this is done and you do it: the slope, the thyme, the warm top face and the cold under it, packed and sent and gone. Afterwards you go looking for it out of habit and find only the place where it was kept, which is smooth, and empty, and a degree or two colder than the plaster around it.`
      },
      {
        id: 'doubt-it',
        label: 'Decide you invented it',
        hint: 'putting a thing down leaves a place where it was',
        warn: false,
        effects: { warmth: -4, stillness: +5, integrity: -4 },
        pulse: 'settle',
        result: `Probably a workshop invented it. Probably a man who had never been up a hill in his life cut a faun for a Roman garden and put the sleep-arm on him because that was the arm you used, and the hillside came afterwards, out of a poem, off a wall painting, from the general supply. You put it down, and a thing you put down is still a thing you were holding. Copies do not have to have been anywhere.`
      }
    ]
  },

  // -- 13 ---------------------------------------------------- (hostile variant)
  {
    id: 'guard-stops-walking',
    cast: 'guard',
    // Was [2,3,4,5,6,7]. This is Marisol's SECOND encounter and it cannot
    // precede `guard-first-round` (hours [1,2,3]), which is where the humming
    // and the watchclock are established. Hours 2 and 3 were dead weight
    // anyway: from START (stillness 80, integrity 70) the hostile gate needs
    // -26 of one stat inside two turns and the deepest non-hostile door in the
    // roster is -12, so no run has ever reached this at hour 2 or 3. Dropping
    // them costs the hostile pool nothing it was using and buys the ordering.
    hours: [4, 5, 6, 7],
    weight: 5,
    once: true,
    when: (s) => s.stillness < 55 || s.integrity < 45,
    title: 'She Stops Walking',
    text: `Marisol is four steps past you when she stops. She does not turn round straight away. Fourteen years on this floor have taught her what the room sounds like, and the room has just sounded wrong.

Then she comes back. The torch goes on you and stays on you, and she does the thing people do when they are frightened and employed at the same time: she talks. Low, level, to a plaster faun, in a room with nothing in it that can hear her.

Her free hand is up on the radio at her shoulder. She has not pressed it.`,
    choices: [
      {
        id: 'freeze',
        label: 'Stop absolutely',
        hint: 'she needs to be wrong about this, and going that far down costs you degrees',
        warn: false,
        effects: { warmth: -8, stillness: +12, integrity: -3 },
        pulse: 'settle',
        result: `You go down past stillness into absence. The beam sits on your ribs for eleven seconds and finds a surface, a break line, a number under the haunch, and a shadow behind the raised arm that is only shadow. Her thumb comes off the radio. She says a word to herself that is not a word, and laughs at it badly, and walks on. The humming does not come back for the rest of the night.`
      },
      {
        id: 'let-her-see',
        label: 'Let her have it',
        hint: 'she will not be believed; the fill will not care either way',
        warn: true,
        effects: { warmth: +2, stillness: -8, integrity: -12 },
        pulse: 'crack',
        result: `You let the shoulder move. It is small. She sees all of it. What crosses her face is not wonder — it is the fast arithmetic of a woman with a mortgage working out what she can say into a radio and still be employed in the morning. She says nothing. She writes nothing. And the shoulder that moved has torn its old fill from the inside, and the tear runs down under the ribs and stops somewhere it can be found later.`
      },
      {
        id: 'the-hum',
        label: 'Give her the tune back',
        hint: 'her tune, with the note she never finds — and something opens to hold it',
        warn: true,
        effects: { warmth: +11, stillness: -4, integrity: -6 },
        pulse: 'stir',
        result: `You take the tune off her and put the third back where it goes. It happens inside, in the hollow the pipes used to land in, and no sound comes out of you. She stops in the doorway with her hand flat on the frame, for no reason she could give. Then she goes down the west stair humming it right for the first time in fourteen years, and does not notice. Something across your chest opened to hold the note and has not shut.`
      }
    ]
  },

  // -- 14 ------------------------------------ (hostile variant, two choices)
  {
    id: 'the-mop-catches',
    cast: 'cleaner',
    hours: [3, 4, 5, 6, 7],
    weight: 5,
    once: true,
    when: (s) => s.stillness < 55 || s.integrity < 45,
    title: 'The Trolley',
    text: `She is not looking. She has never looked. That is what made her safe, and it is what makes this happen.

The trolley comes round the plinth at the angle it always comes round it, except that tonight you are not where you were. A degree of rotation. Less. The accumulated cost of a night of small movements, and the steel handle does not clear your foot.

The radio is still going. Somebody is describing a road closure to somebody who does not drive.`,
    choices: [
      {
        id: 'take-it',
        label: 'Take the hit',
        hint: 'one hard flat sound, and then a much smaller one',
        warn: true,
        effects: { warmth: 0, stillness: +4, integrity: -20 },
        pulse: 'crack',
        result: `The handle catches the ankle above the truncation, and the sound is a single flat report that goes up into the coffers and comes back wrong. Then a second sound, smaller, of something arriving on the parquet. She swears at the trolley, not at you, and does not look down. What is lying by her left wheel is the outer plane of your shin — red under green under a hundred and twenty years of dust — and it is the size of a hand.`
      },
      {
        id: 'get-out-of-the-way',
        label: 'Move',
        // The only other door here is `take-it` at -20, so this is the one a
        // player who reads the warning takes — and it is the largest movement
        // in the roster, into a hip fill that is already the weakest thing on
        // the figure. Both doors are marked. There is no safe one; that is the
        // encounter.
        hint: 'she is two metres off and facing you, and the hip fill pays for the move',
        warn: true,
        effects: { warmth: +8, stillness: -12, integrity: -4 },
        pulse: 'stir',
        result: `You take the foot back. It is the largest thing you have done since they set you on this plinth, and it costs the hip fill something it will not be getting back. The trolley goes through the space where you were. She feels the handle not hit something, and glances at the plinth, and at the floor, and at the plinth again. Then she turns the radio up and moves on, because the alternative is a night she cannot afford to have had.`
      }
    ]
  },

  // -- 15 ---------------------------------------------------- (hostile variant)
  {
    id: 'the-case-opens',
    cast: 'thief',
    hours: [3, 4, 5, 6, 7],
    weight: 5,
    once: true,
    when: (s) => s.stillness < 55 || s.integrity < 45,
    title: 'He Has Been Watching the Room',
    text: `He came in twice this week on a ticket, and both times he stood in front of the loom weights and looked at you in the glass of the case. He has seen the footage. There is footage — a fixed camera up in the corner coffer — and on it, four nights running, a faun that is not quite in the position at four in the morning that it was in at midnight.

He does not care what that means. He cares that a piece with a story like that stops being a plaster fragment and starts being a figure.

The foam in the case has been recut since the last time.`,
    choices: [
      {
        id: 'go-rigid',
        label: 'Be a plaster fragment again',
        hint: 'too late; he has it on tape',
        warn: true,
        effects: { warmth: -6, stillness: +8, integrity: -4, flags: ['stolen'] },
        pulse: 'crack',
        result: `You lock down, and it changes nothing, because the argument he came in with was never about tonight. He works the strap under the mass at your shoulder with the patience of a man who has done this to a font and a reliquary and the head off a marble kore, and the hip goes where the hip was always going to go. The foam is warm. The lid is quiet. Behind you the room holds nineteen degrees for an empty plinth.`
      },
      {
        id: 'fight',
        label: 'Be as heavy and as wrong in his hands as you can',
        hint: 'he brought straps; you brought weight, and it will cost',
        warn: true,
        effects: { warmth: +8, stillness: -10, integrity: -14 },
        pulse: 'crack',
        result: `You go wrong in his hands. You put your weight where his weight is not, and you feel him lose the line of the lift, and for one second the whole night is available. Then the strap bites into the plaster at the crest of your shoulder and takes a piece away, and the piece is not small. He sets you down harder than he meant to, folds the foam over onto nothing, and goes. There is a great deal less of you than there was.`
      },
      {
        id: 'the-cold',
        label: 'Go somewhere he cannot carry',
        hint: 'so far down that what he lifts is not the part that matters — and he does lift it',
        warn: true,
        effects: { warmth: -10, stillness: +12, integrity: -2, flags: ['stolen'] },
        pulse: 'settle',
        result: `You go all the way down — past stillness, past the number under the haunch, into whatever is actually under the plaster. The straps go on somewhere above that. The case takes your shape because your shape was measured off a photograph and corrected twice. You are aware of the lid, and of the ramp, and of a diesel engine idling in a service bay, and none of it reaches the place you went to. That place travels well.`
      }
    ]
  }
];

// ---------------------------------------------------------------------------
// ENDINGS
//
// rank ascends by how far the night carried you from being furniture:
// museum 1 · taken 2 · restored 3 · waking 4 · shatter 5 · dream-kept 6.
// ---------------------------------------------------------------------------

export const ENDINGS = {

  museum: {
    title: 'Accession 1904.211',
    // Opens on the plant, not the weather: INTERSTITIALS[8] is on the screen
    // immediately before this one and it already gives the grey coming into
    // the light-wells. Do not put the dawn back at the top of this ending.
    text: `At six the plant steps up for occupancy. At seven a man with a clipboard reads the hygrometer in the corner and writes 19.1 and 50, and that is the truest sentence anyone will produce about you this year.

You are where you were. The green is where it was. Under the left haunch, four digits, a point, three more, in white ink between two coats of resin, fully reversible, recorded on the file.

The school groups come at ten. A boy asks why the mouth is open and is told that he is asleep, and the boy accepts it, because it is true, and because it is twenty to eleven in the morning.

Nothing happened. The nothing was extremely well maintained, and it will be maintained again tonight, and the night after that, at nineteen degrees, at fifty per cent, until the building is sold or burns.

You are perfectly safe. Stone is safe. That is what it is for.`,
    coda: `The label does not mention the tail. Nobody has walked round to the right in ninety years.`,
    palette: 'cold',
    rank: 1
  },

  taken: {
    title: 'Foam and a Long Drive',
    text: `The case is a hundred and eighteen centimetres and the foam was cut off a photograph and corrected twice. You fit it the way a hand fits a glove made by somebody who has never seen the hand.

Down the service ramp. A van with the engine already turning over. Then a long time — six hours, seven — of road surface coming up through steel and foam and plaster and into whatever you actually are, and it is the most that has ever happened to you.

Nobody will publish you. Nobody will number you again. Somewhere there is a room with a controlled climate and no visitors and three other things standing in it, all of which had labels once, and the man who owns it comes down at night with a glass in his hand and stands in front of you and does not touch, because touching leaves salts.

Nineteen degrees. Fifty per cent. He is careful. They are all careful.

It was warm in the case. For about four minutes, going down the ramp, it was the warmest you have ever been.`,
    coda: `The plinth stays. They leave the label up for eleven months.`,
    palette: 'cold',
    rank: 2
  },

  restored: {
    title: 'Whole, and Not Yourself',
    text: `It takes fourteen months. A left leg below the knee, cut from a block matched on the third attempt; a stainless dowel, because iron was what they had; a fill at the hip in a mortar that can be reversed; a toning coat laid on in glazes so that the new does not shout at the old.

Then the join. Worked down and down through abrasives in decreasing grades until there is no join.

You stand in the new case with two legs. The school groups look longer. The label is longer as well — there is a paragraph on it now, and the paragraph is about the restoration.

Here is what went. Under the polish at the hip there were tool marks: the angle a point chisel was held at, the width of a claw, the rhythm of one man's afternoon. That was the only surviving evidence of which hand made you and which century stood you up, and it was in the way of the join.

You are complete. There is nothing left on you that can be read.`,
    coda: `Dr. Haugen is very good at her job. That is not a separate thing from this.`,
    palette: 'amber',
    rank: 3
  },

  waking: {
    title: 'Two Thousand Years Late',
    // No gloss on the ground here — the material is the whole game and it does
    // not want explaining at the last possible moment. No `Stone is safe.`
    // either; `museum` says it, and two endings out of six stating the theme
    // in the same three words weakens both. And the fissure is CONDITIONAL:
    // `waking` only needs integrity > 20, so this ending can arrive at 55,
    // where faun.js draws no fissure at all.
    text: `The green is gone off your chest and your belly and the inside of the raised arm, and what is under it is red. It has been warm this whole time. Under everything. Waiting on the only thing it ever needed, which was somebody to be warm at.

Your ribs are moving. Not much. A millimetre and a half, three and a half seconds up, four down, and it does not stop when you stop attending to it, which is the part that frightens you.

Wherever the plaster has opened, every breath is taken through it, and each one takes a little more.

At six the light gets in and finds one eyelid not quite closed.

You are two thousand years late, and you are made of something that cannot hold this, and it does not matter, because it is happening. You are not stone this morning.`,
    coda: `The eyelid does not close again. Nobody opens the gallery until ten.`,
    palette: 'warm',
    rank: 4
  },

  shatter: {
    title: 'The Sound It Makes',
    text: `It is not a crash. Everybody expects a crash. What actually happens is one dry report, like a dropped plate two rooms off, and then a long soft slide of material that goes on a great deal longer than the sound did.

The pins went first — 1904 iron, driven in by a man doing his best with what he had, and a century of damp made them too big for the hole. Then the fill at the hip. Then everything above it, which was only ever standing because everything below it was.

On the parquet: red under green under buff, in something like four hundred pieces, and a fine dust that will still be coming out of the coffers at Christmas.

Marisol finds you at ten to five. She stands in the doorway and does not come in, and she says the word she said the other night, the one that was not a word.

You were warm right up to the end. That was the whole of the problem.`,
    coda: `The tool marks are all there, on the inside faces, where nobody ever polished. Somebody will read them now.`,
    palette: 'broken',
    rank: 5
  },

  'dream-kept': {
    title: 'What the Girl Took Home',
    text: `You gave it away, so you do not have it, and the not-having is a clean cold place under the sternum about the size of a fist.

Dawn comes. Nineteen degrees. The green does what it can, and by ten you photograph near enough to 1911 that nobody opens the file.

Across the city a girl is at a kitchen table not eating her toast. She has a slope with goats on it and thyme crushed under. She has a rock warm on the top face and cold underneath. She has two pipes and a strap round the head and a sound that will not resolve, and the taste of a well that somebody put wine in. She has none of the words and will not have them for twenty years, and then she will have most of them at once, in a lecture hall, in the dark, during a slide of something else entirely.

She will never work out where any of it came from.

You will not be woken. You have done something better than being woken, and much colder.`,
    coda: `She walks round to the right, every time, in every museum, for the rest of her life.`,
    palette: 'amber',
    rank: 6
  }
};

// ---------------------------------------------------------------------------
// INTERSTITIALS — gallery time between hours. Cold, ambient, no plot.
// ---------------------------------------------------------------------------

export const INTERSTITIALS = {
  1: `The lights on the west run step down to their night setting, and the room loses the last of its colour a wall at a time.`,
  2: `Eleven minutes. The plant catches, holds, lets go. The Cycladic head does not change.`,
  3: `A radiator on the floor above ticks its way down through the hour and stops with something still left in it.`,
  4: `The building leans on its footings the way it does around now, and every case in the room agrees to it at once.`,
  5: `Two in the morning is when the deadband widens. For a few minutes the air is permitted to be almost anything, and it chooses nineteen.`,
  6: `Out on the ring road a lorry goes past low enough to be felt and not heard. The loom weights shift a grain each in their tray.`,
  7: `The dust that was in the air at midnight is on the floor now. It will be back up by ten.`,
  8: `Grey comes into the light-wells without any moment where it begins. The plant steps up for the day, and the night is over, and nothing in this room is asked what it was.`
};
