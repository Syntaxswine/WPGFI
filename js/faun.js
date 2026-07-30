/**
 * js/faun.js — the character.
 *
 * The art is the health bar.
 *
 * A 19th-century plaster cast of a Hellenistic sleeping faun: red bole ground
 * laid over gesso, patinated green, the leaf never laid or long gone. He
 * reclines on his left hip, hips side-on and chest opened up toward the viewer,
 * head fallen BACK so the chin lifts and the throat is bare — the Barberini
 * sleep-signal, which in Archaic vase-painting marked corpses. The left arm is
 * thrown up and behind the head, the elbow high and far left, the forearm
 * coming back down-right, the hand hanging limp with the fingers drooping. The
 * right arm has fallen across the body and slid onto the thigh. A sleeping body
 * is heavy: everything here sags toward the ground.
 *
 * HOW THIS FILE IS BUILT, and why it is built that way.
 *
 * The first two passes drew the figure as a heap of independent semi-opaque
 * capsules — one rounded tube per limb, each with a soft highlight down its
 * middle, each let through the one behind it. The result was a balloon animal:
 * you could see the torso through the arm crossing it, and nothing anywhere
 * had mass. The fix is architectural, not cosmetic:
 *
 *   1. ONE closed silhouette path, SIL, for the whole figure. It is the
 *      drawing. If it does not read as a reclining bearded man with an arm
 *      thrown behind his head, no amount of paint will save it.
 *   2. That silhouette is filled flat with the bole.
 *   3. Everything after that — patina, modelling, cracks, breaks — is clipped
 *      to `#body-clip`, which is SIL. Nothing floats free of the body.
 *   4. Every body form is opacity 1. Value is carried by FLAT OPAQUE SHAPES
 *      with hard terminators — lit plane, turning plane, shadow plane — the way
 *      a linocut or a museum catalogue plate does it. Confident simplification,
 *      not failed rendering. Partial alpha survives only in the faintest
 *      ambient wash, never enough to see one limb through another.
 *
 * There are exactly TWO breaks, both at the thinnest section of a limb and
 * never at a joint: the left leg truncated MID-SHIN, and the right forearm
 * sheared MID-FOREARM where it lies across the thigh. A real fracture plane in
 * plaster is an irregular chalky polygon seen at an angle, with a thin dark lip
 * where the paint layer stops. It is not a sock cuff and it is not a ball joint.
 *
 * COLOUR. The source photograph IS the low-warmth state and it is RED-
 * DOMINANT: iron-oxide red across every broad lit plane — chest, belly, the
 * raised upper arm, the near thigh — with the green-grey patina living in the
 * hollows, along the undersides of the limbs, over the whole head and beard,
 * on the knee and shin, and wherever the form turns away from the light.
 * SPEC §6 says "at warmth 0 the patina covers everything"; that is a spec
 * error and this file is the correction. The FLOOR zones below are a static,
 * irregular set of holes punched in the patina mask that are there before the
 * first turn is taken, and they put the opening state at ~37% red.
 *
 * warmth    — the green retreats off the red, from that floor. Chest and belly
 *             first, where a hand would rest. The face last.
 * integrity — hairlines open, then a fissure across the ribs.
 * breathing — at warmth 0 there is none at all.
 *
 * Everything is authored here: no assets, no dependencies, no photo trace.
 */

import { resolveDawn } from './state.js';

const NS = 'http://www.w3.org/2000/svg';
const VB_W = 700;
const VB_H = 460;

/* ------------------------------------------------------------------ *
 * The warmth at which one eyelid is not quite closed.
 *
 * This used to be the literal 85 from SPEC §6. state.js's balance audit moved
 * the `waking` ending down to 82 and SPEC was never amended, so for every
 * waking run landing in the 82-84 band — 36% of them under random play — the
 * ending prose said "finds one eyelid not quite closed" over an eye the art
 * kept shut. A number this file does not own has no business being spelled
 * out in it twice.
 *
 * So ask instead of copying. `resolveDawn` is state.js's published rule
 * (SPEC §2), it is pure, and it is the very function that writes the ending
 * the player is reading. Probe it for the lowest warmth that resolves to
 * `waking` on an otherwise clean dawn state. Re-tune state.js and the eyelid
 * follows on its own; there is no second place to remember.
 * ------------------------------------------------------------------ */
function probeWakingWarmth() {
  try {
    for (let w = 0; w <= 100; w++) {
      if (resolveDawn({ warmth: w, stillness: 50, integrity: 100, flags: [], ending: null }) === 'waking') {
        return w;
      }
    }
  } catch (_) { /* fall through */ }
  // Unreachable unless state.js stops resolving `waking` at all. Not a second
  // copy of the threshold — a floor so the lid can still open on a broken rule.
  return 82;
}
const WAKE_AT = probeWakingWarmth();

/* ------------------------------------------------------------------ *
 * THE SILHOUETTE.
 *
 * One closed path, traversed clockwise. It was drawn, rendered as flat black
 * on white, looked at, and redrawn seven times before anything was painted
 * into it. The order of traversal is the part that is easy to get wrong: the
 * raised arm is a peninsula and it has to be walked OUT along the underside of
 * the upper arm, round the elbow, BACK along the top of the forearm to the
 * wrist, round the hand and the four drooping fingers, in along the underside
 * of the forearm to the inner crease, and only then down the top of the upper
 * arm to the shoulder. Walk it any other way and the two halves of the arm lie
 * on top of each other and the whole limb collapses into a needle. (It did,
 * twice.)
 *
 * The beard is NOT in this path. A beard hangs down over the chest, so it is
 * interior to the union of head and torso; drawing it as a lobe on the outline
 * punched a white bite the size of a fist out of the middle of the ribcage.
 * What the silhouette carries is the bearded JAW — one thick straight diagonal
 * from the sternal notch up to the chin, with a corner where the beard ends.
 * The mass of it is painted, below, in the head group.
 *
 * SKELETON (image coordinates in the 700x460 viewBox):
 *
 *   far hip / trochanter   (256,336)   buried in the block
 *   near hip               (330,352)
 *   navel                  (452,330)
 *   sternum                (468,240)
 *   pit of the throat      (450,222)
 *   far shoulder (raised)  (390,208)
 *   near shoulder          (547,199)
 *   raised elbow           (276, 96)   high, and far left
 *   raised wrist           (420, 86)
 *   fingertips             (380-444, 134-164)   drooping; nothing is held up
 *   near elbow             (512,290)
 *   MID-FOREARM SHEAR      (430,338)   break #2
 *   knee                   (614,320)
 *   MID-SHIN TRUNCATION    (600,404)   break #1
 *   chin                   (516,167)   lifted; the head has gone back
 *   nose                   (503,133)
 *   crown                  (560, 92)
 *   back of the skull      (599,127)
 * ------------------------------------------------------------------ */

const SIL = [
  /* the back: buttock, the hollow of the lumbar, the ribcage riding up */
  'M 246 330',
  'C 252 322 258 318 264 314', 'C 288 300 302 296 308 288',
  'C 322 268 342 246 350 234', 'C 356 226 366 224 372 223',
  /* OUT along the underside of the raised upper arm, to the elbow */
  'C 342 194 312 148 282 115',
  'C 274 106 270 96 274 88', 'L 264 78', 'L 288 82', 'L 298 80',
  /* BACK along the top of the forearm, to the wrist */
  'C 328 74 378 68 418 66',
  /* THE HAND.
     It was four separate tabs of near-equal length hanging at even spacing off
     the wrist, with background showing all the way up between them. That is a
     rake. It is not a hand, and it sat at the top of the composition where the
     eye goes first.
     A hand hanging limp off a wrist thrown behind the head is ONE soft mass.
     The fingers are unequal (middle longest, little much shorter), they curl
     rather than hang, and from this angle they OVERLAP — you do not see four
     gaps, you see one cupped shape with a couple of shallow notches bitten out
     of its lower edge. So the outline carries the mass and two notches; the
     finger divisions are painted, below, as short creases inside it.
     The thumb is the one thing that genuinely sits apart, so the thumb is the
     one thing that gets its own lobe on the contour. */
  'C 438 66 450 78 450 96',
  'C 456 104 458 116 455 127', 'C 452 137 447 144 442 143',   // the ball of the thumb
  'C 439 140 437 137 435 136',                                 // the web: a shallow notch
  'C 434 150 428 164 419 164',                                 // middle finger, the longest
  'C 414 163 411 158 411 154',                                 // a shallow notch
  'C 408 158 400 161 393 157',                                 // ring, six units shorter
  'C 390 154 389 152 390 148',                                 // a shallower notch still
  'C 385 152 377 150 373 143',                                 // little finger, much shorter
  'C 369 138 370 129 375 124', 'C 381 118 390 113 398 112',
  /* IN along the underside of the forearm, to the crease of the elbow */
  'C 380 116 340 118 302 120',
  'C 296 114 296 104 300 98', 'C 305 92 312 88 318 85',
  /* down the top of the upper arm, to the far shoulder */
  'C 348 118 380 162 408 193',
  /* the clavicle dips to the sternal notch; then the bearded jaw, one
     straight diagonal with a corner where the beard stops */
  'C 418 200 430 208 440 214', 'L 449 228',
  'C 466 212 486 194 506 176', 'C 511 172 514 170 516 167',
  /* the profile: chin, the OPEN MOUTH as a real notch, lip, nose, brow */
  'L 523 161', 'L 512 154', 'L 521 146', 'L 513 142', 'L 503 133', 'L 513 127',
  'L 509 119', 'L 522 114',
  'C 527 107 537 99 549 97',
  /* two small goat horns pushing up through the hair */
  'L 545 81', 'L 555 90',
  'C 558 89 561 89 564 90',
  'L 563 76', 'L 573 91',
  /* the hair over the crown and the back of the skull, then the nape */
  'C 585 97 597 109 599 127', 'C 601 143 597 157 589 167',
  'C 581 175 571 181 561 185', 'C 555 189 550 194 547 199',
  /* the near shoulder and deltoid, then the fallen arm down to the notch */
  'C 565 205 577 221 575 243',
  'C 567 265 549 281 525 289', 'L 537 301',
  /* the top of the near thigh, rising to an angular knee */
  'C 559 297 583 299 599 307', 'L 613 309', 'L 623 323', 'L 625 337',
  /* the shin, and the fracture plane that ends it */
  'C 631 355 633 375 629 391',
  'C 623 407 609 413 595 407', 'C 587 401 583 393 583 385',
  /* back up the inside of the shin, round the back of the knee */
  'C 579 367 573 347 563 335', 'C 553 325 547 321 541 321',
  /* the underside of the thigh, the buttock, and home */
  'C 511 343 469 361 423 371',
  'C 387 379 351 385 319 385', 'L 309 383',
  'C 285 383 263 371 251 355', 'C 245 347 243 340 246 330',
  'Z'
].join(' ');

/* ------------------------------------------------------------------ *
 * palette — SPEC §6 hexes, opened out into two matched six-step ramps.
 *
 * BOLE and PAT are the same ladder in two hues: the patina is darker and
 * greyer than the bole at every step, so the green reads as a crust sitting in
 * the hollows of a red statue rather than as a film laid over the top of one.
 * Because the two ramps agree step for step, the modelling reads identically
 * whichever colour a given plane happens to be wearing.
 * ------------------------------------------------------------------ */

const BOLE = {
  hi:   '#d9855c',   // rubbed thin, red ochre showing through
  lit:  '#c2643f',
  core: '#a94a2e',   // armenian bole — the flat fill of the whole figure
  turn: '#8a3722',
  deep: '#652419',   // burnt sienna and black
  void: '#40150f'
};

const PAT = {
  hi:   '#8d977f',
  lit:  '#727e66',
  core: '#5a6650',
  turn: '#44503e',   // terre verte over bole
  deep: '#2e392e',
  void: '#1b231c'
};

const C = {
  massLight: '#cdc6b6',
  massMid:   '#aaa397',
  massLit:   '#bfb8aa',
  massDark:  '#8e8879',
  massDeep:  '#6b6559',
  massVoid:  '#4c4841',

  atacamite: '#8fbf56',   // bronze disease — a fault, not a colour

  coreFresh: '#e8e2d4',   // a break made this year
  core:      '#d8cfbc',   // a break made in 1904
  coreAged:  '#c2b8a1',
  coreShade: '#9d937e',

  /* THE TWO FRACTURE PLANES.
     They used to be painted out of the block's own core ramp, which put the
     two brightest values in the entire picture at the two extremities: the
     eye was dragged past the figure to a pair of bottle-caps on a shin and a
     forearm. A break is not an applied cap. It is an ABSENCE — the place where
     the limb stops — and an absence is dull, chalky and close in value to the
     form around it. These three are a full stop darker than the ramp above,
     and nothing on the figure is brighter than the lit plaster of the block. */
  breakDeep: '#565043',
  breakMid:  '#736b5a',
  breakLit:  '#8c836e',
  breakGrit: '#968d78',

  ink:       '#2a120d',
  cavity:    '#1b0b08',
  cold:      '#cfd6d8'
};

/* ------------------------------------------------------------------ *
 * THE MODELLING.
 *
 * Flat opaque planes, painted over the flat silhouette, back to front. Each
 * one is a `v` step on the ramp above and each one has a HARD edge: this is a
 * cut, not a gradient. Two or three values per form is the whole vocabulary —
 * lit plane, turning plane, shadow plane. No shape here is a rounded capsule
 * and none of them has a soft highlight running down its middle.
 *
 * Shapes are allowed — encouraged — to overshoot the silhouette. Everything is
 * clipped to `#body-clip`, so a plane that runs off the edge of a limb comes
 * back cut exactly to the contour, which is how you get a hard terminator that
 * meets the outline cleanly instead of a hairline of base colour showing round
 * every form.
 *
 *   g:  back | ribs | front   — z-order, and `ribs` is the group that breathes
 *   v:  hi | lit | core | turn | deep | void
 * ------------------------------------------------------------------ */

const SHADE = [

  /* ================================================================
     BACK PLANE — the flank turning away from the lamp, the pelvis,
     and the whole raised arm.
     ================================================================ */

  // the up-left flank: the light is from the upper right, so the entire back
  // of the trunk and the hip is one broad turning plane with a darker band at
  // the extreme contour. Two shapes, not eight.
  { id: 'flank-turn', v: 'turn', g: 'back', d:
    'M 232 344 C 248 316 296 292 306 284 C 322 262 344 238 374 214 ' +
    'L 416 250 C 386 274 352 304 326 334 C 302 360 276 376 250 370 Z' },
  { id: 'flank-deep', v: 'deep', g: 'back', d:
    'M 232 344 C 248 314 296 290 306 282 C 322 260 344 236 374 214 ' +
    'L 390 228 C 362 250 338 280 314 310 C 292 336 268 358 246 358 Z' },

  // the pelvis. The heaviest thing in the picture, and it should look it:
  // one lit crest on top, one hard shadow slung underneath. The shadow is a
  // BAND, not a sweep — at full size it swallowed the whole lower left and
  // the buttock stopped existing.
  { id: 'hip-lit', v: 'lit', g: 'back', d:
    'M 258 318 C 296 294 348 296 384 320 C 402 332 410 346 410 360 ' +
    'L 368 358 C 346 336 308 326 274 336 Z' },
  { id: 'hip-deep', v: 'deep', g: 'back', d:
    'M 228 352 C 248 388 300 406 366 400 C 400 396 426 388 448 376 ' +
    'L 458 404 C 414 424 340 428 286 412 C 250 400 228 378 220 356 Z' },
  // the tail: small, and the only thing on the sculpture that proves what he is
  { id: 'tail', v: 'void', g: 'back', d:
    'M 292 354 C 280 366 275 382 280 392 C 287 388 292 376 294 366 ' +
    'C 295 358 296 352 292 354 Z' },

  /* ---- The raised arm. The gesture is sleep and its ancestry is death: on
          Archaic vases it marks corpses. It un-guards the ribs, the armpit,
          the throat. Each segment is TWO flat planes split along a hard
          terminator running the length of the limb — never a tube with a
          highlight down the middle. ---- */

  { id: 'arm-up-deep', v: 'deep', g: 'back', d:
    'M 256 112 L 372 240 L 410 216 L 292 88 Z' },
  { id: 'arm-up-lit', v: 'lit', g: 'back', d:
    'M 292 88 L 410 216 L 424 200 L 302 70 Z' },
  { id: 'arm-up-hi', v: 'hi', g: 'back', d:
    'M 302 70 L 424 200 L 430 190 L 308 62 Z' },
  // the crease of the elbow, cut across the limb
  { id: 'elbow-crease', v: 'void', g: 'back', d:
    'M 297 108 L 318 131 L 311 139 L 289 117 Z' },

  { id: 'fore-deep', v: 'deep', g: 'back', d:
    'M 290 100 L 430 84 L 434 124 L 294 136 Z' },
  { id: 'fore-lit', v: 'lit', g: 'back', d:
    'M 286 68 L 430 54 L 430 86 L 290 100 Z' },
  { id: 'fore-hi', v: 'hi', g: 'back', d:
    'M 286 58 L 430 46 L 430 62 L 288 72 Z' },

  // the hand: the back of it takes the light, the knuckles turn, and the
  // curled fingers fall away into shadow. The three void slots that used to
  // run the whole length of the fingers are gone — they were the thing that
  // made it a comb. What is left is three SHORT creases of unequal length and
  // unequal value, none of which reaches the contour at either end, so the
  // mass stays one mass and the divisions stay inside it.
  { id: 'hand-lit', v: 'lit', g: 'back', d:
    'M 412 62 L 458 76 L 460 106 L 416 102 Z' },
  { id: 'knuckles', v: 'turn', g: 'back', d:
    'M 414 98 L 460 104 L 457 118 L 412 114 Z' },
  // the curl. The terminator between the two planes is an ARC that follows the
  // fingers over and under, not a horizontal cut — a straight one turned the
  // mass into a sandwich.
  { id: 'hand-turn', v: 'turn', g: 'back', d:
    'M 412 110 L 458 114 C 452 130 438 141 418 144 ' +
    'C 400 146 382 141 368 130 L 372 112 Z' },
  { id: 'hand-deep', v: 'deep', g: 'back', d:
    'M 370 126 C 384 138 402 143 420 141 C 438 138 452 128 458 114 ' +
    'L 456 138 C 446 156 430 168 412 168 C 392 168 374 156 364 140 Z' },
  // the thumb: a different shape at a different angle, told by paint rather
  // than by a canyon cut in the outline
  { id: 'thumb', v: 'turn', g: 'back', d:
    'M 442 100 L 458 112 L 456 130 L 445 142 L 437 128 Z' },
  { id: 'thumb-web', v: 'deep', g: 'back', d:
    'M 438 116 L 443 121 L 441 142 L 435 133 Z' },
  // the finger divisions: TWO short creases, tapering to a point, unequal in
  // length and unequal in value, neither reaching the contour at either end,
  // and each one landing on the notch the outline already has. A crease that
  // runs the whole length of a finger is a slot, and four slots are a comb.
  // A crease that does NOT land on a notch invents a finger the outline is not
  // carrying, which is how three of them came out reading as five.
  { id: 'finger-crease-1', v: 'void', g: 'back', d:
    'M 410 124 L 415 128 L 410 151 Z' },
  { id: 'finger-crease-2', v: 'deep', g: 'back', d:
    'M 388 127 L 392 131 L 388 146 Z' },
  // one knuckle mark, short, on the middle finger — a wrinkle, not a division
  { id: 'finger-knuckle', v: 'deep', g: 'back', d:
    'M 424 132 L 434 134 L 433 138 L 424 136 Z' },

  // the armpit: a hard hollow where the arm leaves the ribs. Small — at the
  // size it was first drawn it read as a hole punched in the shoulder.
  { id: 'armpit', v: 'deep', g: 'back', d:
    'M 390 198 C 402 212 412 226 417 240 L 402 246 C 396 232 386 218 378 208 Z' },

  /* ================================================================
     THE RIBCAGE — the part that breathes. Contiguous in this list, or
     buildBody's back/ribs/front split stops reproducing document order.
     ================================================================ */

  // the whole chest, turned a little off the light before anything is put on it
  { id: 'chest-turn', v: 'turn', g: 'ribs', d:
    'M 396 190 C 440 172 526 180 566 210 C 586 228 582 262 556 278 ' +
    'C 500 300 428 288 404 254 C 390 232 388 200 396 190 Z' },
  // the two pectorals. One bold lit plane each; two shapes do more for the
  // volume than eight, and this is the plane a hand would rest on.
  { id: 'pec-far', v: 'lit', g: 'ribs', d:
    'M 418 194 C 444 186 468 196 474 218 C 480 242 468 262 446 266 ' +
    'C 426 266 414 248 412 226 C 411 208 414 196 418 194 Z' },
  { id: 'pec-near', v: 'lit', g: 'ribs', d:
    'M 484 192 C 522 184 554 204 558 236 C 560 262 540 282 508 280 ' +
    'C 482 276 470 254 472 230 C 474 208 478 194 484 192 Z' },
  { id: 'pec-hi', v: 'hi', g: 'ribs', d:
    'M 496 198 C 522 192 542 202 550 220 C 528 208 508 206 492 212 Z' },
  // the hard terminator under both pectorals. A BAND, not a slab: at full
  // depth it read as a strap across the chest.
  { id: 'pec-shadow', v: 'deep', g: 'ribs', d:
    'M 432 258 C 456 282 502 294 542 280 C 558 274 568 264 574 252 ' +
    'C 574 274 542 294 500 296 C 460 298 434 282 424 262 Z' },
  // the arch of the lower ribs. ONE short blade running off the sternum onto
  // the far flank: the single mark that says there is a cage in there. Two of
  // them, long enough to reach the belly, crossed the fallen arm and the chest
  // came out wearing a bandolier.
  { id: 'costal', v: 'turn', g: 'ribs', d:
    'M 434 262 C 424 280 418 300 418 320 L 404 316 C 406 294 414 272 424 254 Z' },
  // the belly, sagging
  { id: 'belly-lit', v: 'lit', g: 'ribs', d:
    'M 408 294 C 444 278 492 290 508 318 C 524 346 504 374 468 378 ' +
    'C 432 380 406 358 402 332 C 400 314 402 298 408 294 Z' },
  { id: 'belly-turn', v: 'turn', g: 'ribs', d:
    'M 400 300 C 414 288 430 284 442 286 C 430 306 424 330 424 356 ' +
    'C 410 350 400 334 398 316 Z' },
  { id: 'belly-deep', v: 'deep', g: 'ribs', d:
    'M 392 340 C 414 374 466 390 508 370 C 522 363 532 354 538 344 ' +
    'C 534 378 476 400 428 392 C 404 388 392 364 390 342 Z' },
  { id: 'navel', v: 'void', g: 'ribs', d:
    'M 448 324 C 456 320 463 324 463 332 C 461 341 450 343 445 337 ' +
    'C 442 332 444 326 448 324 Z' },
  // the pit of the throat and the collarbones: short, and they set the
  // shoulder line the whole pose hangs off
  { id: 'notch', v: 'void', g: 'ribs', d:
    'M 443 215 C 452 211 459 215 460 222 C 455 229 445 229 441 224 Z' },

  /* ================================================================
     FRONT PLANE — the near shoulder, the fallen arm, the near leg,
     and the head over the top of everything.
     ================================================================ */

  { id: 'delt-lit', v: 'lit', g: 'front', d:
    'M 538 202 C 560 198 578 212 580 234 C 582 256 568 272 548 276 ' +
    'C 532 276 524 260 524 240 C 524 220 532 204 538 202 Z' },
  { id: 'delt-hi', v: 'hi', g: 'front', d:
    'M 556 208 C 570 210 578 220 579 232 C 571 220 562 214 553 213 Z' },
  { id: 'delt-deep', v: 'deep', g: 'front', d:
    'M 518 252 C 528 274 554 286 576 274 C 572 298 538 304 520 286 ' +
    'C 512 276 512 250 518 252 Z' },

  /* ---- The right arm has fallen where gravity put it: down the near flank
          and onto the thigh, ending in a raw shear halfway down the forearm.
          It is INSIDE the silhouette for its whole length — an arm lying
          across a torso does not break the outline — so it has to be carried
          entirely by value: two flat planes per segment, and a hard cast
          shadow underneath that lifts the whole limb off the belly. ---- */
  /* ---- the near leg: thigh, an angular knee, and a shin that stops.
          THREE values across the thigh, not two: at two the terminator was a
          single pale stripe running the length of it and the whole leg read as
          a sausage with a go-faster line on it. The top edge is held down on
          the left so the belly still has somewhere to be. ---- */
  { id: 'thigh-lit', v: 'lit', g: 'front', d:
    'M 330 350 C 396 336 480 314 552 300 C 586 294 606 298 618 306 ' +
    'L 612 328 C 576 318 502 326 440 344 C 400 356 358 366 330 368 Z' },
  { id: 'thigh-turn', v: 'turn', g: 'front', d:
    'M 332 368 C 398 358 482 338 550 318 C 584 308 606 302 618 304 ' +
    'L 620 314 C 580 316 500 336 438 354 C 396 366 358 374 332 376 Z' },
  { id: 'thigh-deep', v: 'deep', g: 'front', d:
    'M 336 380 C 402 376 486 358 550 336 C 584 324 606 314 620 306 ' +
    'L 632 324 C 608 342 562 360 502 376 C 448 390 390 400 338 396 Z' },
  { id: 'knee-lit', v: 'hi', g: 'front', d:
    'M 590 296 L 622 306 L 634 332 L 606 340 L 588 316 Z' },
  { id: 'knee-deep', v: 'deep', g: 'front', d:
    'M 578 322 L 606 342 L 636 340 L 638 358 L 592 354 L 570 332 Z' },
  { id: 'shin-deep', v: 'deep', g: 'front', d:
    'M 552 328 L 612 338 L 620 414 L 568 412 Z' },
  { id: 'shin-lit', v: 'lit', g: 'front', d:
    'M 608 324 L 640 336 L 642 400 L 616 404 Z' },
  { id: 'shin-turn', v: 'turn', g: 'front', d:
    'M 596 330 L 612 334 L 620 402 L 602 404 Z' },
  { id: 'shin-crease', v: 'deep', g: 'front', d:
    'M 588 350 L 618 358 L 616 370 L 586 362 Z' },

  /* ---- The right arm has fallen where gravity put it: down the near flank
          and across the belly, ending in a raw shear halfway down the forearm.
          It lies ON the thigh, so it is painted after it.

          It is INSIDE the silhouette for its whole length — an arm lying
          across a torso does not break the outline — so it is carried entirely
          by value: a wide lit plane along the top of each segment, a narrow
          dark one along the bottom, and one hard contact shadow underneath.
          The contact shadow is the mark that does the work; without it the arm
          is a stripe painted on a belly. ---- */
  { id: 'armn-lit', v: 'hi', g: 'front', d:
    'M 527 216 L 577 228 L 559 306 L 509 294 Z' },
  { id: 'armn-deep', v: 'deep', g: 'front', d:
    'M 527 216 L 549 222 L 531 302 L 509 294 Z' },
  { id: 'armn-fore-lit', v: 'hi', g: 'front', d:
    'M 520 283 L 548 317 L 484 369 L 456 335 Z' },
  { id: 'armn-fore-deep', v: 'deep', g: 'front', d:
    'M 533 299 L 548 317 L 484 369 L 469 351 Z' },
  { id: 'armn-elbow', v: 'void', g: 'front', d:
    'M 520 280 L 548 292 L 540 310 L 514 298 Z' },
  { id: 'armn-cast', v: 'void', g: 'front', d:
    'M 548 317 L 484 369 L 500 394 L 566 342 Z' },

  /* ================================================================
     THE HEAD. Fallen back, chin lifted, throat bare. We read it from
     slightly below: the underside of the jaw is visible, and the profile —
     brow, nose, open mouth, chin — is cut into the upper-left contour of
     the silhouette, because at this size that is the only thing that
     reliably reads as a face.
     ================================================================ */

  // the throat, bared by the gesture. One lit plane below the beard.
  { id: 'throat-lit', v: 'lit', g: 'head', d:
    'M 444 232 C 468 228 492 214 508 194 L 524 214 C 504 236 474 250 446 252 Z' },
  { id: 'throat-hollow', v: 'deep', g: 'head', d:
    'M 442 230 C 462 228 482 218 496 204 L 502 214 C 486 230 464 240 442 242 Z' },
  /* THE BEARD.
     It used to be four nested arcs of even width laid along the jaw, with a
     strip of bare bole between them and the silhouette. Even width, constant
     curvature, floating clear of the face it was supposed to grow out of: a
     chinstrap. A helmet liner. Anything but hair.
     A beard has WEIGHT. Four things give it weight and all four were missing:
       1. it STARTS at the jaw — no gap, or it is a strap laid on;
       2. it is FILLED, not outlined — arcs are a band, a band is a strap;
       3. it is DEEPEST under the chin and tapers to a point where it runs
          out toward the sternal notch, so it has a direction of hang;
       4. its free edge is UNEVEN — three lobes, and no two lobes and no two
          notches the same, because the moment two of them match the eye finds
          the rhythm and reads a strap again.
     The jaw itself is the silhouette's own diagonal, so the top edge here is
     that diagonal exactly; everything below it is mass. */
  // The top edge OVERSHOOTS the jaw by three or four units and lets the clip
  // cut it back. Drawn to sit just inside the silhouette instead, it left a
  // hairline of bare bole between the beard and the face — and a beard with a
  // gap between it and the jaw is, once again, a strap laid on top.
  { id: 'beard', v: 'deep', g: 'head', d:
    'M 446 226 C 463 209 484 190 505 172 L 518 165 ' +
    'C 530 173 536 187 534 201 C 532 213 525 221 515 224 ' +
    'C 510 219 506 217 501 218 C 498 228 490 236 480 237 ' +
    'C 475 232 471 230 467 231 C 464 239 458 243 451 242 ' +
    'C 447 239 446 234 448 229 Z' },
  // the lamp reaches over the jaw onto the top of the mass and stops
  // — and it too tapers, and it too is lobed. Drawn as an even-width arc
  // parallel to the jaw it put a second strap on top of the first one, which
  // is most of what survived of the chinstrap read after the mass was filled.
  { id: 'beard-lit', v: 'turn', g: 'head', d:
    'M 446 226 C 463 209 484 190 505 172 L 518 165 ' +
    'C 527 171 532 181 532 191 ' +
    'C 525 196 519 200 513 205 C 508 200 505 198 501 198 ' +
    'C 497 204 493 209 489 212 C 486 208 483 206 480 207 ' +
    'C 475 212 469 218 464 222 C 458 226 452 230 449 232 ' +
    'C 446 231 445 228 446 226 Z' },
  // the partings. They run DOWN out of the jaw, the way hair falls, and each
  // one lands on a notch in the lower edge, so the lobes are divisions of one
  // mass rather than three shapes stacked next to each other.
  // — and they are deliberately of three different lengths and three different
  // weights. Three bars of one length is the comb defect again, in miniature.
  { id: 'beard-part-1', v: 'void', g: 'head', d:
    'M 511 179 L 515 184 L 508 221 L 503 216 Z' },
  { id: 'beard-part-2', v: 'void', g: 'head', d:
    'M 490 202 L 493 206 L 487 232 L 484 228 Z' },
  { id: 'beard-part-3', v: 'deep', g: 'head', d:
    'M 471 216 L 473 219 L 470 230 L 468 228 Z' },
  // the hollow the mass makes where it leaves the jaw, and the shadow it drops
  // onto the throat below it — the mark that says it hangs off something
  { id: 'beard-cast', v: 'void', g: 'head', d:
    'M 515 224 C 510 219 506 217 501 218 C 498 228 490 236 480 237 ' +
    'C 475 232 471 230 467 231 C 464 239 458 243 451 242 ' +
    'C 461 249 477 247 491 241 C 505 235 513 229 515 224 Z' },

  // the skull. Hair is a MASS, not a helmet: one dark block over the crown
  // and the back, one lighter plane where the lamp catches it.
  { id: 'face-plane', v: 'turn', g: 'head', d:
    'M 500 116 C 518 106 540 114 546 134 C 552 158 538 180 518 184 ' +
    'C 502 184 492 168 494 148 C 496 130 496 120 500 116 Z' },
  { id: 'face-lit', v: 'lit', g: 'head', d:
    'M 516 122 C 532 118 544 128 546 144 C 538 132 526 126 514 128 Z' },
  { id: 'brow', v: 'void', g: 'head', d:
    'M 496 124 C 512 112 534 116 542 130 C 526 124 510 126 500 134 Z' },
  { id: 'hair', v: 'deep', g: 'head', d:
    'M 512 112 C 528 88 566 80 590 98 C 610 114 616 146 604 168 ' +
    'C 592 188 566 200 544 196 C 566 180 584 160 586 136 ' +
    'C 588 114 566 98 538 102 C 524 104 514 110 512 112 Z' },
  { id: 'hair-turn', v: 'turn', g: 'head', d:
    'M 538 96 C 566 86 592 100 602 122 C 582 104 556 98 536 104 Z' },
  { id: 'hair-lock-1', v: 'void', g: 'head', d:
    'M 596 126 C 604 144 602 164 592 178 L 584 170 C 592 158 594 142 590 128 Z' },
  { id: 'hair-lock-2', v: 'void', g: 'head', d:
    'M 578 174 C 570 186 558 194 546 196 L 544 186 C 556 184 566 176 572 166 Z' },
  // two small horns, pushing up through the hair at the crown
  { id: 'horn-near', v: 'turn', g: 'head', d:
    'M 545 81 L 556 91 L 550 98 L 541 90 Z' },
  { id: 'horn-far', v: 'turn', g: 'head', d:
    'M 563 76 L 574 92 L 566 96 L 558 82 Z' },
  { id: 'horn-hi', v: 'hi', g: 'head', d:
    'M 545 81 L 552 88 L 548 92 L 542 85 Z' },
  // the pointed ear, at the jaw hinge, half in the hair
  { id: 'ear', v: 'turn', g: 'head', d:
    'M 538 134 C 550 126 560 134 557 150 C 554 164 544 172 536 166 ' +
    'C 532 158 533 140 538 134 Z' },
  { id: 'ear-inner', v: 'void', g: 'head', d:
    'M 542 140 C 549 134 554 140 552 150 C 550 160 544 164 540 160 ' +
    'C 538 154 539 144 542 140 Z' },
  // the shadow the head throws down its own neck
  { id: 'jaw-cast', v: 'void', g: 'head', d:
    'M 520 176 C 534 182 544 194 546 208 L 528 214 C 524 200 514 190 504 186 Z' }
];

/**
 * The ribcage pivot, and the depth of the breath.
 *
 * Both are overrides of SPEC §6, which asks for a scaleY of `0 -> 1.6%`. That
 * figure was sized for a much larger canvas. The faun actually renders about
 * 458 CSS px wide inside the left grid column, i.e. 0.65 px per user unit, and
 * at 1.6% about a pivot at the diaphragm the topmost rib travels well under
 * one device pixel at the game's opening warmth. Under a pixel, and under two
 * layers of static turbulence, a chest rising is indistinguishable from the
 * mottle crawling. SPEC §6 also says "the first breath must be a moment", and
 * a moment you cannot see is not one.
 *
 * PIVOT = the ribcage group's bbox FLOOR, not its diaphragm. Anything above
 * the pivot lifts and anything below it drops, so a pivot inside the group
 * swings the chest's planes against a pelvis that is not in the group. 392 is
 * where the trunk folds over the pelvis, so the seam is pinned and the whole
 * cage lifts off it.
 *
 * The clip is on the PARENT of the three subgroups, never on the moving group
 * itself: `clip-path` is resolved in the element's own user space, so a clip
 * sitting on the ribs would scale with them and the chest would breathe its
 * way straight out through the silhouette.
 */
const RIB_PIVOT_Y = 392;
const BREATH_AMP = 0.042;

/* ------------------------------------------------------------------ *
 * THE FLOOR — where the red already is before the player does anything.
 *
 * Static holes punched in the patina mask, before any burn zone opens.
 *
 * The floor is the lit geometry itself: the two pectorals, the belly, the
 * quadriceps, the crest of the hip, the raised upper arm and forearm, the
 * deltoid, the fallen arm. Displaced and blurred so the tide-line is weather
 * and not a stencil of the drawing underneath, and shifted toward the lamp so
 * the red runs off the lit contour instead of leaving a green rim round every
 * form.
 *
 * Everything the floor does not name is green at warmth 0: every hollow, every
 * underside, the whole head and beard, the neck and throat, the hand and
 * fingers, the knee, the shin, the buried leg.
 *
 * Measured over the figure's own silhouette (a pixel is red when r > g * 1.18;
 * mass, breaks and the light layer excluded so the vignette cannot flatter the
 * number):
 *
 *     warmth    0   25   50   75  100
 *     red %  39.2 40.6 56.7 78.4 94.8
 *
 * The three knobs are, in order of leverage: the group's `scale` (it is the
 * only one that moves the number more than a point or two), then FLOOR_BLOBS,
 * then the shift. If you move a form, move these with it and re-measure — do
 * not guess.
 * ------------------------------------------------------------------ */

const FLOOR_SHAPES = [
  'pec-near', 'pec-far', 'belly-lit',
  'hip-lit',
  'arm-up-lit', 'fore-lit',
  'delt-lit', 'armn-lit', 'armn-fore-lit',
  'thigh-lit'
];
// Deliberately NOT here, and each for a reason the photograph gives:
//   hand-lit           extremities stay green
//   knee-lit/shin-lit  green on the knee and the shin
//   throat-lit         the throat never goes at all
//   face-lit/hair      the head goes last
//   flank-turn         that whole side is turned away from the lamp

const FLOOR_BLOBS = [
  { cx: 498, cy: 236, rx: 40, ry: 30, rot: -14 },   // the middle of the chest
  { cx: 452, cy: 328, rx: 44, ry: 30, rot: -18 },   // the middle of the belly
  { cx: 350, cy: 152, rx: 62, ry: 15, rot:  46 },   // the raised upper arm
  { cx: 356, cy:  86, rx: 66, ry: 14, rot:  -4 },   // the raised forearm
  { cx: 500, cy: 322, rx: 84, ry: 20, rot:  -8 },   // the top of the near thigh
  { cx: 320, cy: 322, rx: 40, ry: 18, rot: -22 },   // the crest of the hip
  { cx: 548, cy: 230, rx: 20, ry: 26, rot:  -6 },   // the deltoid, facing the lamp
  { cx: 476, cy: 300, rx: 32, ry: 14, rot: -26 }    // the fallen arm
];

/* ------------------------------------------------------------------ *
 * the burn zones. Warmth eats the patina outward from each of these,
 * on top of the floor.
 *   on   — warmth at which this zone starts to go
 *   full — warmth at which it is bare bole
 * Chest and belly first, where a hand would rest. The face last.
 * ------------------------------------------------------------------ */

const BURN = [
  { id: 'belly',  cx: 452, cy: 330, rx:  96, ry:  66, rot: -18, on:  2, full: 52 },
  { id: 'chest',  cx: 490, cy: 238, rx:  94, ry:  62, rot: -14, on:  6, full: 56 },
  { id: 'flank',  cx: 366, cy: 268, rx:  92, ry:  58, rot: -40, on: 16, full: 66 },
  { id: 'armnr',  cx: 500, cy: 292, rx:  74, ry:  44, rot: -26, on: 20, full: 70 },
  { id: 'thighU', cx: 506, cy: 330, rx: 124, ry:  52, rot:  -8, on: 24, full: 74 },
  { id: 'hip',    cx: 306, cy: 336, rx:  92, ry:  50, rot: -18, on: 30, full: 80 },
  { id: 'legFar', cx: 262, cy: 344, rx:  70, ry:  40, rot:  -8, on: 34, full: 84 },
  { id: 'knee',   cx: 604, cy: 348, rx:  56, ry:  66, rot: -18, on: 40, full: 88 },
  { id: 'armup',  cx: 344, cy: 130, rx: 130, ry:  54, rot:  30, on: 46, full: 92 },
  { id: 'neck',   cx: 470, cy: 224, rx:  52, ry:  42, rot: -30, on: 58, full: 96 },
  { id: 'hand',   cx: 412, cy: 110, rx:  50, ry:  50, rot:  -8, on: 64, full: 98 },
  { id: 'crown',  cx: 566, cy: 132, rx:  56, ry:  56, rot: -12, on: 72, full: 100 },
  // The face gives one point before the eye does, and not a point sooner —
  // it was authored as 84 against a waking threshold of 85, so it is keyed to
  // the threshold, not to the number the threshold used to be.
  { id: 'face',   cx: 518, cy: 160, rx:  56, ry:  52, rot: -16, on: WAKE_AT - 1, full: 100 }
];

/* What keeps its green however warm he gets: the pit of the throat, the
   armpit, the groin, and the cold end of the broken shin. Small. These are
   white in the mask, so they are guaranteed green at every warmth — and a keep
   zone belongs in a hollow the light never finds, which is not 50 units
   across. Two matched ovals in the middle of a chest read as goggles. */
const KEEP = [
  { id: 'armpit', cx: 404, cy: 218, rx: 15, ry: 18, rot: -34 },
  { id: 'throat', cx: 448, cy: 232, rx: 14, ry: 12, rot: -18 },
  { id: 'groin',  cx: 402, cy: 362, rx: 20, ry: 13, rot: -14 },
  { id: 'shinEnd',cx: 600, cy: 396, rx: 18, ry: 14, rot:  -8 }
];

/* ------------------------------------------------------------------ *
 * cracks. `at` is the integrity at which the hairline starts to run;
 * it is fully drawn `span` points later. They never un-draw.
 *
 * A crack in a plaster skin is SHORT, DARK and BRANCHING, and it follows the
 * form: it runs round a limb, not across the picture. The first pass drew them
 * as long pale near-straight lines and they read as scratches on the lens.
 * Each entry here is a stub of 30-70 units with one or two branches hanging
 * off it, authored as extra subpaths — the dash offset runs the subpaths in
 * order, so the branch opens after the trunk of the crack has, which is also
 * how they actually propagate.
 * ------------------------------------------------------------------ */

const CRACKS = [
  { id: 'ck1', at: 80, span: 14, len: 74,
    d: 'M 438 324 C 452 316 466 312 480 314 M 462 313 C 466 322 468 330 466 338' },
  { id: 'ck2', at: 66, span: 14, len: 82, rib: true,
    d: 'M 428 268 C 436 254 444 240 448 226 M 440 246 C 432 242 424 240 416 242' },
  { id: 'ck3', at: 56, span: 14, len: 64, rib: true,
    d: 'M 498 224 C 512 226 524 232 532 240 M 516 228 C 518 220 518 212 516 206' },
  { id: 'ck4', at: 46, span: 14, len: 88,
    d: 'M 490 320 C 512 322 534 320 552 314 M 528 320 C 532 330 538 338 546 344' },
  { id: 'ck5', at: 36, span: 12, len: 58,
    d: 'M 312 316 C 324 306 338 300 352 298 M 336 302 C 334 312 334 320 338 328' },
  { id: 'ck6', at: 28, span: 12, len: 66,
    d: 'M 350 168 C 362 180 374 192 386 202 M 370 188 C 378 184 386 182 394 182' },
  { id: 'ck7', at: 18, span: 12, len: 60,
    d: 'M 330 100 C 348 96 366 92 384 90 M 358 94 C 358 104 360 112 364 118' },
  { id: 'ck8', at: 10, span: 10, len: 62,
    d: 'M 596 322 C 594 340 594 358 598 374 M 595 348 C 604 346 612 346 620 348' }
];

/* the fissure across the ribs. It does not exist until integrity < 25. */
const FISSURE_OUTER =
  'M 478 244 L 466 262 L 458 258 L 446 278 L 438 274 L 426 294 ' +
  'L 418 290 L 406 310 L 413 319 L 425 301 L 433 305 L 445 285 ' +
  'L 453 289 L 465 269 L 473 273 L 485 253 Z';
const FISSURE_CORE =
  'M 478 244 L 466 262 L 458 258 L 446 278 L 438 274 L 426 294 ' +
  'L 418 290 L 406 310 L 410 314 L 421 296 L 429 300 L 441 280 ' +
  'L 449 284 L 461 262 L 469 266 L 481 247 Z';

/* ------------------------------------------------------------------ *
 * endings tint
 * ------------------------------------------------------------------ */

const PALETTES = {
  neutral: { wash: '#000000', a: 0,     rim: 0.16, warm: 1.00 },
  warm:    { wash: '#c25a42', a: 0.115, rim: 0.10, warm: 1.30 },
  cold:    { wash: '#5f6b7a', a: 0.140, rim: 0.26, warm: 0.65 },
  broken:  { wash: '#8b8378', a: 0.120, rim: 0.13, warm: 0.85 },
  amber:   { wash: '#c98b3a', a: 0.120, rim: 0.15, warm: 1.15 }
};

/* ------------------------------------------------------------------ *
 * small helpers
 * ------------------------------------------------------------------ */

function mk(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v !== null && v !== undefined) e.setAttribute(k, v);
  }
  return e;
}
function put(parent, tag, attrs) {
  const e = mk(tag, attrs);
  parent.appendChild(e);
  return e;
}
const cl = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const stat = (v, d) => (typeof v === 'number' && isFinite(v) ? cl(v, 0, 100) : d);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, t) => a + (b - a) * t;
const r2 = (n) => Math.round(n * 100) / 100;
// a breath is a percent or two of scale, so 2dp quantises the whole cycle
// into three or four steps — a twitch. The ribcage transform keeps four.
const r4 = (n) => Math.round(n * 10000) / 10000;

function prefersReducedMotion() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) { return false; }
}

/* ================================================================== *
 * createFaun
 * ================================================================== */

export function createFaun(mountEl, { reducedMotion = false } = {}) {
  const still = !!reducedMotion || prefersReducedMotion();

  const svg = mk('svg', {
    xmlns: NS,
    viewBox: `0 0 ${VB_W} ${VB_H}`,
    preserveAspectRatio: 'xMidYMid meet',
    class: 'faun',
    role: 'img',
    'aria-label': 'A broken plaster faun asleep on rough stone: red under green.',
    focusable: 'false'
  });
  svg.style.display = 'block';
  svg.style.width = '100%';
  svg.style.height = 'auto';

  put(svg, 'title').textContent = 'The fragment';
  put(svg, 'desc').textContent =
    'A sleeping faun in red bole under a green-grey patina, one leg gone below ' +
    'the knee, still half-buried in its unworked mass.';

  /* ---------------- defs ---------------- */

  const defs = put(svg, 'defs');

  /* THE CLIP. Every layer of the body hangs off this one path. */
  const clip = put(defs, 'clipPath', { id: 'body-clip', clipPathUnits: 'userSpaceOnUse' });
  put(clip, 'path', { d: SIL });

  // the block keeps its gradients — it is stone, and stone may be graded
  function grad(id, a, b, c) {
    const g = put(defs, 'linearGradient', {
      id, gradientUnits: 'userSpaceOnUse',
      x1: 636, y1: 44, x2: 150, y2: 400
    });
    put(g, 'stop', { offset: '0',    'stop-color': a });
    put(g, 'stop', { offset: '0.52', 'stop-color': b });
    put(g, 'stop', { offset: '1',    'stop-color': c });
    return g;
  }
  grad('rug-mass',      C.massDark,  C.massDeep, C.massVoid);
  grad('rug-mass-lit',  C.massLight, C.massLit,  C.massMid);
  grad('rug-mass-dark', C.massDeep,  C.massVoid, '#37342e');

  // the broken faces are 1904 plaster gone grey: duller than the mass they
  // sit against, never the brightest thing in the picture
  grad('rug-core',      '#a89e88',   C.coreShade, '#6d6555');
  grad('rug-core-deep', '#8d8471',   '#6d6555',   '#544d40');

  // contact shadow
  const ao = put(defs, 'radialGradient', { id: 'rug-ao', gradientUnits: 'userSpaceOnUse',
    cx: 340, cy: 380, r: 230 });
  put(ao, 'stop', { offset: '0',    'stop-color': '#120f0c', 'stop-opacity': '0.42' });
  put(ao, 'stop', { offset: '0.5',  'stop-color': '#120f0c', 'stop-opacity': '0.16' });
  put(ao, 'stop', { offset: '1',    'stop-color': '#120f0c', 'stop-opacity': '0' });

  // the red coming up, the way a bruise comes up through a week
  const glow = put(defs, 'radialGradient', { id: 'rug-glow', gradientUnits: 'userSpaceOnUse',
    cx: 460, cy: 270, r: 210 });
  put(glow, 'stop', { offset: '0',   'stop-color': '#d4674a', 'stop-opacity': '0.5' });
  put(glow, 'stop', { offset: '0.5', 'stop-color': '#b4462f', 'stop-opacity': '0.2' });
  put(glow, 'stop', { offset: '1',   'stop-color': '#8f3324', 'stop-opacity': '0' });

  // vignette: the gallery is dark and the object is lit
  const vig = put(defs, 'radialGradient', { id: 'rug-vig', gradientUnits: 'userSpaceOnUse',
    cx: 440, cy: 230, r: 440 });
  put(vig, 'stop', { offset: '0',    'stop-color': '#000000', 'stop-opacity': '0' });
  put(vig, 'stop', { offset: '0.5',  'stop-color': '#000000', 'stop-opacity': '0.05' });
  put(vig, 'stop', { offset: '1',    'stop-color': '#03060a', 'stop-opacity': '0.48' });

  // the burn. Black at the middle, feathering to nothing. Painted
  // source-over onto white it can only ever darken, so overlapping zones
  // never restore patina — the retreat is monotonic, like the thing it
  // stands for. The FLOOR zones use the same gradient, and because they are
  // painted first they can only ever be added to.
  const burnG = put(defs, 'radialGradient', { id: 'rug-burn-g' });
  put(burnG, 'stop', { offset: '0',    'stop-color': '#000', 'stop-opacity': '1' });
  put(burnG, 'stop', { offset: '0.44', 'stop-color': '#000', 'stop-opacity': '1' });
  put(burnG, 'stop', { offset: '0.76', 'stop-color': '#000', 'stop-opacity': '0.5' });
  put(burnG, 'stop', { offset: '1',    'stop-color': '#000', 'stop-opacity': '0' });

  const keepG = put(defs, 'radialGradient', { id: 'rug-keep-g' });
  put(keepG, 'stop', { offset: '0',   'stop-color': '#fff', 'stop-opacity': '1' });
  put(keepG, 'stop', { offset: '0.5', 'stop-color': '#fff', 'stop-opacity': '0.95' });
  put(keepG, 'stop', { offset: '1',   'stop-color': '#fff', 'stop-opacity': '0' });

  /* --- filters: plaster granularity, patina mottle, chalky breaks ---
     All of these MULTIPLY a noise field over the layer. None of them blurs
     it, because the whole point of the rewrite is that the terminators stay
     hard: a filter here is surface, never modelling. */

  function filt(id, pad) {
    return put(defs, 'filter', {
      id, x: `-${pad}%`, y: `-${pad}%`, width: `${100 + pad * 2}%`, height: `${100 + pad * 2}%`,
      'color-interpolation-filters': 'sRGB'
    });
  }

  // 1 — the unworked mass: plaster of Paris, aggregate, no tool marks at all
  let f = filt('fx-plaster', 6);
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '0.92', numOctaves: '4', seed: '3', result: 'n' });
  put(f, 'feColorMatrix', { in: 'n', type: 'matrix', result: 'g', values:
    '0 0 0 0 0.28  0 0 0 0 0.26  0 0 0 0 0.22  0 0 0 0.52 0' });
  put(f, 'feComposite', { in: 'g', in2: 'SourceGraphic', operator: 'in', result: 'gi' });
  put(f, 'feBlend', { in: 'SourceGraphic', in2: 'gi', mode: 'multiply' });

  // 2 — bole over gesso: a finer tooth, agate-burnished in places
  f = filt('fx-bole', 5);
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '0.7', numOctaves: '3', seed: '9', result: 'n' });
  put(f, 'feColorMatrix', { in: 'n', type: 'matrix', result: 'g', values:
    '0 0 0 0 0.46  0 0 0 0 0.26  0 0 0 0 0.20  0 0 0 0.2 0' });
  put(f, 'feComposite', { in: 'g', in2: 'SourceGraphic', operator: 'in', result: 'gi' });
  put(f, 'feBlend', { in: 'SourceGraphic', in2: 'gi', mode: 'multiply' });

  // 3 — patina: it crawls. Low-frequency displacement so the green does not
  //     sit exactly on the drawing beneath it, plus a coarse mottle over
  //     the top. Small scale — the edge should wander, not dissolve.
  f = filt('fx-patina', 9);
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '0.026 0.041', numOctaves: '4', seed: '5', result: 't' });
  put(f, 'feDisplacementMap', { in: 'SourceGraphic', in2: 't', scale: '3',
    xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' });
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '0.22', numOctaves: '3', seed: '21', result: 't2' });
  put(f, 'feColorMatrix', { in: 't2', type: 'matrix', result: 'm', values:
    '0 0 0 0 0.20  0 0 0 0 0.27  0 0 0 0 0.21  0 0 0 0.3 0' });
  put(f, 'feComposite', { in: 'm', in2: 'd', operator: 'in', result: 'mi' });
  put(f, 'feBlend', { in: 'd', in2: 'mi', mode: 'multiply' });

  // 4 — the break planes. Chalk, not paint. Powder, and a torn edge.
  f = filt('fx-chalk', 10);
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '0.36', numOctaves: '4', seed: '23', result: 't' });
  put(f, 'feDisplacementMap', { in: 'SourceGraphic', in2: 't', scale: '1.6',
    xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' });
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '1.6', numOctaves: '2', seed: '31', result: 't2' });
  put(f, 'feColorMatrix', { in: 't2', type: 'matrix', result: 's', values:
    '0 0 0 0 0.66  0 0 0 0 0.63  0 0 0 0 0.57  0 0 0 0.4 0' });
  put(f, 'feComposite', { in: 's', in2: 'd', operator: 'in', result: 'si' });
  put(f, 'feBlend', { in: 'd', in2: 'si', mode: 'multiply' });

  // 5 — the burn edge itself, so the green does not retreat in circles
  f = filt('fx-burn', 30);
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '0.019 0.028', numOctaves: '3', seed: '13', result: 't' });
  put(f, 'feDisplacementMap', { in: 'SourceGraphic', in2: 't', scale: '28',
    xChannelSelector: 'R', yChannelSelector: 'G' });

  // 6 — the floor. The same idea with a blur on the end, because the floor is
  //     made of the drawing's own lit planes and without softening it would
  //     read as an outline of them: displace first so the tide-line wanders,
  //     then blur so it is a plane catching light and not a cut mask.
  f = filt('fx-floor', 30);
  put(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: '0.022 0.031', numOctaves: '3', seed: '17', result: 't' });
  put(f, 'feDisplacementMap', { in: 'SourceGraphic', in2: 't', scale: '15',
    xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' });
  put(f, 'feGaussianBlur', { in: 'd', stdDeviation: '9' });

  /* --- the mask that makes the whole game work --- */

  const mask = put(defs, 'mask', {
    id: 'fx-patina-mask', maskUnits: 'userSpaceOnUse',
    x: -30, y: -30, width: VB_W + 60, height: VB_H + 60
  });
  put(mask, 'rect', { x: -30, y: -30, width: VB_W + 60, height: VB_H + 60, fill: '#fff' });

  const byId = {};
  for (const p of SHADE) byId[p.id] = p;

  const floorGroup = put(mask, 'g', {
    id: 'fx-floor-zones', filter: 'url(#fx-floor)',
    transform: 'translate(9 -9) translate(450 250) scale(0.80) translate(-450 -250)'
  });
  FLOOR_SHAPES.forEach((id) => {
    const p = byId[id];
    if (p) put(floorGroup, 'path', { d: p.d, fill: '#000' });
  });
  FLOOR_BLOBS.forEach((z) => put(floorGroup, 'ellipse', {
    cx: z.cx, cy: z.cy, rx: z.rx, ry: z.ry, fill: '#000',
    transform: `rotate(${z.rot} ${z.cx} ${z.cy})`
  }));

  const burnGroup = put(mask, 'g', { id: 'fx-burn-zones', filter: 'url(#fx-burn)' });
  const burnEls = BURN.map((z) => put(burnGroup, 'ellipse', {
    cx: z.cx, cy: z.cy, rx: 0, ry: 0, fill: 'url(#rug-burn-g)',
    transform: `rotate(${z.rot} ${z.cx} ${z.cy})`
  }));

  const keepGroup = put(mask, 'g', { id: 'fx-keep-zones' });
  const keepEls = KEEP.map((z) => put(keepGroup, 'ellipse', {
    cx: z.cx, cy: z.cy, rx: z.rx, ry: z.ry, fill: 'url(#rug-keep-g)',
    transform: `rotate(${z.rot} ${z.cx} ${z.cy})`
  }));

  /* ================= 1. #mass — never changes ================= */

  const gMass = put(svg, 'g', { id: 'mass', filter: 'url(#fx-plaster)' });

  /* A broken block of plaster, not a row of teeth. A few large flat facets,
     chipped corners, shallow conchoidal scoops, and deliberately no repeating
     rhythm anywhere in the silhouette: the step lengths along the bottom ledge
     are 62, 76, 50, 80, 86 and the top is not stepped at all. */
  put(gMass, 'path', { fill: 'url(#rug-mass)', d:
    'M 0 460 L 0 236 ' +
    'L 26 210 L 78 224 L 108 194 L 160 206 ' +
    'L 182 248 ' +
    'C 200 258 220 254 238 246 ' +
    'L 272 262 ' +
    'C 260 288 266 306 282 316 ' +
    'L 318 326 ' +
    'C 332 340 328 354 314 360 ' +
    'L 352 370 L 318 382 ' +
    'L 380 393 L 452 381 L 504 399 L 582 387 L 666 403 L 700 391 ' +
    'L 700 460 Z' });

  // the light catches only the top lip of each facet
  put(gMass, 'path', { fill: 'url(#rug-mass-lit)', opacity: '0.85', d:
    'M 26 210 L 78 224 L 108 194 L 160 206 L 182 248 ' +
    'C 200 258 220 254 238 246 L 272 262 ' +
    'C 264 276 262 288 266 298 ' +
    'C 250 290 234 274 224 260 ' +
    'C 212 266 198 268 186 262 L 160 220 L 110 208 L 82 236 L 30 224 Z' });
  put(gMass, 'path', { fill: 'url(#rug-mass-lit)', opacity: '0.55', d:
    'M 318 382 L 380 393 L 452 381 L 504 399 L 582 387 L 666 403 L 700 391 ' +
    'L 700 401 L 664 413 L 580 397 L 504 409 L 452 391 L 380 403 L 324 392 Z' });

  // the block's shadowed left face, cut square by whoever crated it
  put(gMass, 'path', { fill: 'url(#rug-mass-dark)', opacity: '0.92', d:
    'M 0 460 L 0 238 L 26 212 L 38 268 L 32 344 L 38 460 Z' });
  // large flat facets, in shadow, that give the block its bulk
  put(gMass, 'path', { fill: '#2f2c27', opacity: '0.30', d:
    'M 108 206 L 180 250 L 198 300 L 126 306 L 104 254 Z' });
  put(gMass, 'path', { fill: '#2f2c27', opacity: '0.22', d:
    'M 208 262 L 268 264 L 282 318 L 222 330 Z' });
  put(gMass, 'path', { fill: '#2f2c27', opacity: '0.26', d:
    'M 66 300 L 134 312 L 146 372 L 58 366 Z' });
  put(gMass, 'path', { fill: '#2f2c27', opacity: '0.22', d:
    'M 396 398 L 478 390 L 474 416 L 392 420 Z' });
  put(gMass, 'path', { fill: '#2f2c27', opacity: '0.26', d:
    'M 580 394 L 670 408 L 662 432 L 572 422 Z' });

  // conchoidal scoops: shallow crescents, a faint lit lip below, dark above.
  // Kept quiet — at 0.2 white the lips read as eyes in the block.
  [[150, 268, 30, 12, -18], [240, 300, 24, 10, 12], [92, 350, 34, 13, -6],
   [524, 406, 26, 9, 5], [326, 398, 20, 8, -10]]
    .forEach(([x, y, rx, ry, rot]) => {
      put(gMass, 'ellipse', { cx: x, cy: y, rx, ry, fill: '#2f2c27', opacity: '0.22',
        transform: `rotate(${rot} ${x} ${y})` });
      put(gMass, 'ellipse', { cx: x, cy: y + ry * 0.5, rx: rx * 0.82, ry: ry * 0.42,
        fill: C.massLight, opacity: '0.1', transform: `rotate(${rot} ${x} ${y})` });
    });

  // chipped corners: someone moved this once, badly
  put(gMass, 'path', { fill: '#2f2c27', opacity: '0.5', d:
    'M 108 194 L 128 188 L 136 206 L 114 210 Z' });
  put(gMass, 'path', { fill: '#2f2c27', opacity: '0.42', d:
    'M 272 262 L 290 254 L 298 270 L 278 276 Z' });
  put(gMass, 'path', { fill: C.core, opacity: '0.34', d:
    'M 26 210 L 46 204 L 52 220 L 30 224 Z' });
  put(gMass, 'path', { fill: C.core, opacity: '0.28', d:
    'M 504 399 L 522 404 L 516 416 L 500 410 Z' });

  // aggregate, where the surface has worn back to the fill
  const grains = [[52,262,2.1],[120,238,1.6],[204,286,1.4],[256,278,2.0],
                  [86,330,1.5],[166,330,1.8],[244,346,1.4],[134,398,2.0],
                  [50,410,1.7],[308,404,1.5],[438,404,1.9],[608,410,1.5],
                  [206,382,1.3],[372,414,1.6],[690,404,1.4]];
  grains.forEach(([x, y, r]) => put(gMass, 'circle', {
    cx: x, cy: y, r, fill: C.coreAged, opacity: '0.2' }));

  // the feline skin he was laid on, if he ever was: a slack fringe,
  // just where the buried leg goes into the block
  const drape = put(gMass, 'g', { id: 'drape', opacity: '0.42' });
  [[222,336],[238,344],[254,336],[270,344],[286,350],[300,344]]
    .forEach(([x, y], i) => put(drape, 'path', {
      fill: 'none', stroke: '#2f2c27', 'stroke-width': 1.6, 'stroke-linecap': 'round',
      d: `M ${x} ${y} C ${x - 2} ${y + 9} ${x - 5} ${y + 15} ${x - 3 - (i % 3)} ${y + 22}`
    }));

  /* ================= contact shadow (mass ← body) ================= */

  const gContact = put(svg, 'g', { id: 'contact' });
  put(gContact, 'ellipse', { cx: 340, cy: 380, rx: 190, ry: 52, fill: 'url(#rug-ao)' });
  put(gContact, 'ellipse', { cx: 520, cy: 372, rx: 140, ry: 42, fill: 'url(#rug-ao)', opacity: '0.5' });

  /* ================= 2. #flesh — the figure, painted flat ================= */

  /**
   * The layer is built as THREE sibling subgroups — back, ribs, front — inside
   * ONE clipped wrapper, each subgroup carrying the layer's own filter.
   *
   * The reason for the split is the breath. `applyRibTransform()` rewrites the
   * ribs group's transform every animation frame; any mutation *inside* a
   * filtered subtree dirties that filter's cached raster, so the whole chain —
   * turbulence, displacement, composite, multiply — is a candidate for
   * re-running on every frame. A transform on an element that IS the filtered
   * element moves the cached result instead.
   *
   * The reason the clip sits on the WRAPPER and not on the subgroups is also
   * the breath: `clip-path` is resolved in the element's own user space, so a
   * clip on the ribs would be scaled by the ribs' transform and the chest
   * would breathe straight out through the silhouette.
   *
   * The first child of `back` is the silhouette itself, filled flat. Every
   * plane after it is painted over the top, and none of them can escape.
   */
  function buildBody(parent, ramp, prefix, filterUrl) {
    const wrap = put(parent, 'g', { 'clip-path': 'url(#body-clip)' });
    const sub = (name) => put(wrap, 'g', { id: prefix + '-' + name, filter: filterUrl });
    const back = sub('back');
    const ribs = sub('ribs');
    const front = sub('front');
    const headG = put(front, 'g', { id: prefix + '-head' });

    put(back, 'path', { d: SIL, fill: ramp.core });

    for (const p of SHADE) {
      const target = p.g === 'ribs' ? ribs : p.g === 'front' ? front : p.g === 'head' ? headG : back;
      put(target, 'path', { d: p.d, fill: ramp[p.v] });
    }
    return ribs;
  }

  const gFlesh = put(svg, 'g', { id: 'flesh' });
  const fleshRibs = buildBody(gFlesh, BOLE, 'flesh', 'url(#fx-bole)');

  /* ================= 3. #patina — the same drawing, retreating ================= */

  const gPatina = put(svg, 'g', { id: 'patina', mask: 'url(#fx-patina-mask)' });
  const patinaRibs = buildBody(gPatina, PAT, 'patina', 'url(#fx-patina)');

  /* BRONZE DISEASE — light-green powder pushing out of a pit no wider than a
     pin. It occupies more space than the metal it used to be.
     The first pass drew it as twelve concentric dots: a bright pip inside a
     bright ring, four or five units across, several of them sitting squarely
     on the lit knee, the lit belly and the crown. At warmth 0 they read as
     stray marks — debris on the lens, or a mistake someone forgot to clean up.
     Three changes, and all three matter:
       SITE     every one of them is now in a HOLLOW the lamp does not reach.
                Corrosion collects where water sits. It does not bead on the
                top of a knee.
       SIZE     a fleck, not a spot. One to two units, in clusters of two or
                three, so what you see is a bloom rather than a dot.
       CONTRAST no bright pip. One flat value per fleck, at about half the old
                alpha, and the shape is an irregular polygon rather than a
                circle, because nothing in corrosion is round. */
  const gBloom = put(gPatina, 'g', { id: 'patina-bloom', 'clip-path': 'url(#body-clip)' });
  const BLOOM_SITES = [
    [450, 233, 3],   // the pit of the throat
    [404, 218, 3],   // the armpit
    [403, 361, 3],   // the groin
    [291, 361, 2],   // the hollow behind the tail
    [264, 344, 2],   // the far hip, going into the block
    [599, 396, 3],   // the cold end of the broken shin
    [478, 268, 2],   // under the pectorals, in the terminator
    [304, 124, 2],   // the crease of the raised elbow
    [529, 296, 2]    // the elbow of the fallen arm
  ];
  // deterministic: the same flecks land in the same pits on every load
  const FLECK_OFF = [[0, 0, 1.7], [3.1, -2.2, 1.1], [-2.4, 2.8, 1.3], [1.6, 3.4, 0.9]];
  const FLECK_LOBE = [1, 0.66, 1.08, 0.72, 0.9];
  function fleckPath(x, y, r, spin, roll) {
    let d = '';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + spin;
      const rr = r * FLECK_LOBE[(i + roll) % FLECK_LOBE.length];
      d += (i ? 'L ' : 'M ') + r2(x + Math.cos(a) * rr) + ' ' +
           r2(y + Math.sin(a) * rr * 0.84) + ' ';
    }
    return d + 'Z';
  }
  BLOOM_SITES.forEach(([x, y, n], si) => {
    for (let k = 0; k < n; k++) {
      const [dx, dy, s] = FLECK_OFF[(si + k) % FLECK_OFF.length];
      put(gBloom, 'path', {
        d: fleckPath(x + dx, y + dy, s, si * 0.7 + k, si + k),
        fill: (si + k) % 2 ? '#7fa650' : C.atacamite,
        opacity: (si + k) % 2 ? '0.2' : '0.16'
      });
    }
  });

  /* ========== mass-fore — the block in FRONT of the hip ==========
     The figure is embedded in the mass, not resting on it: the block has to
     overlap the body or the hip reads as sitting on a stage flat. Drawn after
     #patina and before #breaks, with the same plaster granularity as #mass. */

  const gMassFore = put(svg, 'g', { id: 'mass-fore', filter: 'url(#fx-plaster)' });
  put(gMassFore, 'path', { fill: 'url(#rug-mass)', d:
    'M 216 288 C 234 280 256 286 272 300 C 290 316 300 338 296 356 ' +
    'C 286 378 260 386 236 378 L 200 390 L 182 342 L 196 304 Z' });
  put(gMassFore, 'path', { fill: 'url(#rug-mass-lit)', opacity: '0.78', d:
    'M 216 288 C 234 280 256 286 272 300 C 282 310 291 322 295 336 ' +
    'C 278 322 256 308 234 300 C 222 296 216 292 216 288 Z' });
  put(gMassFore, 'path', { fill: '#2f2c27', opacity: '0.34', d:
    'M 200 390 L 236 378 C 260 386 286 378 296 356 ' +
    'C 298 378 274 398 242 396 Z' });
  put(gMassFore, 'path', { fill: C.core, opacity: '0.28', d:
    'M 268 300 L 286 306 L 280 320 L 264 312 Z' });
  put(gMassFore, 'ellipse', { cx: 244, cy: 340, rx: 26, ry: 11, fill: '#2f2c27',
    opacity: '0.2', transform: 'rotate(-14 244 340)' });
  [[218,318,1.8],[258,330,1.5],[230,362,2.0],[276,346,1.4]].forEach(([x, y, r]) =>
    put(gMassFore, 'circle', { cx: x, cy: y, r, fill: C.coreAged, opacity: '0.22' }));

  /* ================= 4. #breaks — chalk, not paint =================
     TWO breaks, and both of them at the thinnest section of the limb:
       - the left leg, MID-SHIN
       - the right forearm, MID-FOREARM
     Each one is an irregular jagged polygon, flattened and rotated so it
     reads as a plane seen at an angle; a dark painted lip so it is a cut
     THROUGH something; a hairline of bare bole where the paint layer stops;
     and a granular interior. There is no third break, and no joint on this
     figure shows core. */

  const gBreaks = put(svg, 'g', { id: 'breaks', 'clip-path': 'url(#body-clip)' });

  // a dark painted lip first, un-filtered, so the plane reads as a cut
  // through something rather than a stone sitting on top of it
  function lip(d, w, op) {
    put(gBreaks, 'path', { d, fill: 'none', stroke: BOLE.void,
      'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      opacity: op });
  }

  const gPlanes = put(gBreaks, 'g', { id: 'break-planes', filter: 'url(#fx-chalk)' });

  function plane(outer, inner, facet) {
    put(gPlanes, 'path', { d: outer, fill: C.breakDeep });
    if (inner) put(gPlanes, 'path', { d: inner, fill: C.breakMid });
    if (facet) put(gPlanes, 'path', { d: facet, fill: C.breakLit });
  }
  // The near edge of the plane, painted over the chalk: the wall of the cut,
  // seen from inside. Without it the fracture is a coin lying on the limb.
  // It is deliberately LARGE — it takes the near third or more of the polygon,
  // so what survives is a crescent of core with the limb's own dark wall in
  // front of it, which is what you actually see looking into a broken tube.
  function cutWall(d) {
    put(gBreaks, 'path', { d, fill: BOLE.void, opacity: '0.6' });
  }
  // the paint stops at the edge of the break: a hairline of bare bole
  // where the green was never laid, then chalk
  function edge(d, w, op, colour) {
    put(gBreaks, 'path', { d, fill: 'none', stroke: colour || '#7a3526',
      'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      opacity: op });
  }

  /* BREAK 1 — the left leg, truncated MID-SHIN. Both of these polygons used to
     be twelve-sided and near-equilateral: a circle, i.e. a plane seen dead-on,
     which from this viewpoint is impossible for either limb. A fracture seen
     at an angle is a SQUASHED IRREGULAR polygon, and the flatter it is the
     more obliquely you are reading the limb. The shin drops down-right off the
     knee, so this one's long axis runs across it, roughly 46 by 29, with no
     two edges the same length. */
  const SHIN_BREAK =
    'M 582 389 L 589 379 L 603 374 L 619 375 L 630 383 ' +
    'L 627 392 L 613 399 L 596 397 Z';
  // the lip is a hairline where the paint layer stops, not a gasket: at the
  // width it was first drawn the ring round each break was louder than the
  // core inside it, and the pair read as two mouths
  lip(SHIN_BREAK, 2.8, 0.36);
  plane(
    SHIN_BREAK,
    'M 587 386 L 594 380 L 605 376 L 618 377 L 627 383 ' +
    'L 619 384 L 602 386 L 590 383 Z',
    'M 598 380 L 610 379 L 619 382 L 608 384 L 599 383 Z');
  // the near wall of the cut takes half the polygon, so the core survives as a
  // lens along the far lip — thinning to nothing at both ends — instead of as
  // a full disc. This is the shape you actually get looking into a broken tube.
  cutWall('M 582 389 L 596 397 L 613 399 L 627 392 L 630 383 ' +
      'L 619 385 L 602 387 L 589 383 Z');
  edge(SHIN_BREAK, 1.3, 0.26);
  // aggregate in the broken face: plaster of Paris, and whatever was in it
  [[601,382,1.3],[613,381,1.1],[593,384,1.0]]
    .forEach(([x, y, r]) => put(gBreaks, 'circle', { cx: x, cy: y, r,
      fill: C.breakGrit, opacity: '0.28' }));

  /* BREAK 2 — the right forearm, sheared MID-FOREARM where the arm has slid
     off the flank onto the thigh. Smaller than the shin, tilted the other way,
     and squashed harder because we are looking almost along the limb: the long
     axis lies along the arm's own end-edge, down-right at about fifty degrees. */
  const FORE_BREAK =
    'M 459 332 L 468 333 L 481 343 L 486 356 ' +
    'L 485 366 L 473 363 L 462 352 L 458 342 Z';
  lip(FORE_BREAK, 2.5, 0.36);
  plane(
    FORE_BREAK,
    'M 461 337 L 470 337 L 480 346 L 484 356 L 477 353 L 468 344 Z',
    'M 469 341 L 477 347 L 480 353 L 473 348 Z');
  cutWall('M 458 342 L 462 352 L 473 363 L 485 366 L 486 356 ' +
      'L 477 354 L 469 344 L 459 332 Z');
  edge(FORE_BREAK, 1.2, 0.24);
  [[471,343,1.2],[479,351,1.0],[464,339,0.9]]
    .forEach(([x, y, r]) => put(gBreaks, 'circle', { cx: x, cy: y, r,
      fill: C.breakGrit, opacity: '0.28' }));

  // White ink over a barrier layer of Paraloid B-72 — black would not read
  // on the red. Somewhere unobtrusive: the underside of the hip.
  const acc = put(gBreaks, 'g', { id: 'accession', opacity: '0.55' });
  [[318,372,8],[329,374,5],[336,375,7],[345,377,5]].forEach(([x, y, w]) =>
    put(acc, 'rect', { x, y, width: w, height: 1.7, rx: 0.8,
      fill: '#f6f3ea', opacity: '0.5',
      transform: 'rotate(6 ' + x + ' ' + y + ')' }));

  /* ================= 5. #cracks ================= */

  const gCracks = put(svg, 'g', { id: 'cracks', 'clip-path': 'url(#body-clip)' });

  // the fissure sits under the hairlines, so the hairlines run into it
  // the gap first, then the spalled lip drawn along its upper edge only
  const fissureDark = put(gCracks, 'path', {
    id: 'fissure', d: FISSURE_OUTER, fill: C.cavity, opacity: '0'
  });
  const fissureCore = put(gCracks, 'path', {
    id: 'fissure-core', d: FISSURE_CORE, fill: C.coreShade, opacity: '0'
  });

  // the ribcage cracks move with the ribcage
  const crackRibs = put(gCracks, 'g', { id: 'cracks-ribs' });

  const crackEls = CRACKS.map((ck) => {
    const g = put(ck.rib ? crackRibs : gCracks, 'g', { id: 'crack-' + ck.id });
    // Rust does not stain outward. It swells inside and spalls the surface
    // off from within: a hairline, then a lifted flake, then a crumb on the
    // plinth that nobody put there.
    const spall = put(g, 'path', {
      d: ck.d, fill: 'none', stroke: C.coreShade, 'stroke-width': 2.2,
      'stroke-linecap': 'round', opacity: '0',
      transform: 'translate(-1.2 1.4)'
    });
    const line = put(g, 'path', {
      d: ck.d, fill: 'none', stroke: C.ink, 'stroke-width': 1.9,
      'stroke-linecap': 'round', opacity: '0.9'
    });
    let len = ck.len;
    try {
      if (typeof line.getTotalLength === 'function') {
        const m = line.getTotalLength();
        if (isFinite(m) && m > 1) len = m;
      }
    } catch (_) { /* headless: the authored length stands in */ }
    [spall, line].forEach((e) => {
      e.setAttribute('stroke-dasharray', r2(len) + ' ' + r2(len + 2));
      e.setAttribute('stroke-dashoffset', r2(len));
    });
    return { ck, g, spall, line, len };
  });

  // pulse('crack') runs a white flash along whichever hairline just moved
  const crackFlash = put(gCracks, 'path', {
    id: 'crack-flash', d: CRACKS[0].d, fill: 'none', stroke: '#fff8ec',
    'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: '0'
  });

  /* ================= 6. #face — the last thing to warm ================= */

  const gFace = put(svg, 'g', { id: 'face', 'clip-path': 'url(#body-clip)' });

  // The head has gone back, so we are reading the face from slightly below:
  // the brow overhangs, the eyes are set deep under it, and the mouth is open
  // because he is asleep and slack-jawed. Everything here is small — at this
  // size a face is four marks, and a fifth turns it into a cartoon.

  // the shadow the brow throws down over both eyes
  put(gFace, 'path', { fill: C.cavity, opacity: '0.42', d:
    'M 500 126 C 514 118 532 122 540 132 C 530 142 512 142 502 136 Z' });

  // The near eye, closed: light ON the lid, one dark lash line UNDER it.
  // A dark hole here would read as an open eye, and he is asleep.
  const lid = put(gFace, 'g', { id: 'eye-near' });
  put(lid, 'path', { fill: BOLE.hi, opacity: '0.5', d:
    'M 516 130 C 526 128 534 132 538 138 C 529 141 519 140 515 136 Z' });
  put(lid, 'path', { fill: 'none', stroke: C.ink, 'stroke-width': 1.9,
    'stroke-linecap': 'round', opacity: '0.85', d:
    'M 515 136 C 523 140 532 141 539 138' });
  // Two thousand years late: above the waking threshold, one eyelid is not
  // quite closed.
  const eyeOpen = put(gFace, 'path', { id: 'eye-open', fill: '#0d0605', opacity: '0', d:
    'M 518 133 C 526 131 534 133 539 137 C 531 138 522 137 518 135 Z' });
  const eyeWet = put(gFace, 'path', { id: 'eye-wet', fill: '#7a3a2a', opacity: '0', d:
    'M 524 134 C 529 133 533 134 536 136 C 532 137 528 137 524 135 Z' });

  // the nose: because the head is back we are under it. Two nostrils, no more.
  put(gFace, 'ellipse', { cx: 507, cy: 137, rx: 2.8, ry: 1.9, fill: C.cavity,
    opacity: '0.62', transform: 'rotate(-32 507 137)' });
  put(gFace, 'ellipse', { cx: 514, cy: 141, rx: 2.6, ry: 1.8, fill: C.cavity,
    opacity: '0.55', transform: 'rotate(-24 514 141)' });

  // THE OPEN MOUTH. Not a line — a dark irregular gap. That is the audible
  // part: breathing heavily, like a drunken man, the body still running while
  // the will is off.
  put(gFace, 'path', { id: 'mouth', fill: C.cavity, d:
    'M 511 149 C 516 147 521 149 523 154 C 524 159 520 162 515 161 ' +
    'C 510 159 508 155 509 151 Z' });
  put(gFace, 'path', { fill: '#4d1e14', opacity: '0.65', d:
    'M 513 151 C 517 150 520 152 521 156 C 517 157 513 155 512 153 Z' });

  // one shadow where the beard leaves the jaw, so it hangs FROM something
  put(gFace, 'path', { fill: 'none', stroke: BOLE.void, 'stroke-width': 1.7,
    'stroke-linecap': 'round', opacity: '0.45', d:
    'M 519 168 C 529 178 532 190 530 200' });
  // Curls, in the mass of it. These used to run ALONG the jaw — three more
  // concentric arcs on top of the four the beard was already made of, which is
  // the whole reason it read as a strap. Hair falls. So they fall: out of the
  // jaw, down across the mass, shortening as the mass runs out toward the
  // sternal notch.
  [ 'M 521 177 C 526 190 524 206 516 219',
    'M 499 193 C 502 208 496 224 485 233',
    'M 477 209 C 478 221 473 232 465 238',
    'M 459 221 C 459 230 457 236 452 240'
  ].forEach((d, i) => put(gFace, 'path', { fill: 'none', stroke: BOLE.void,
    'stroke-width': 1.7 - i * 0.25, 'stroke-linecap': 'round',
    opacity: 0.4 - i * 0.07, d }));

  // Horns are not Greek satyr grammar at all — the Greeks made their satyrs
  // equine. Goat horns are the Roman faun, Pan and Faunus merged. The label
  // would probably say faun, and would probably be right.
  [ 'M 545 82 C 549 86 553 90 555 92',
    'M 563 78 C 567 84 571 89 573 92'
  ].forEach((d) => put(gFace, 'path', { fill: 'none', stroke: BOLE.void,
    'stroke-width': 1.3, 'stroke-linecap': 'round', opacity: '0.5', d }));

  // thick locks over the crown
  [ 'M 528 104 C 546 92 568 94 586 108',
    'M 590 116 C 602 132 604 152 596 170',
    'M 588 174 C 578 188 564 196 548 196'
  ].forEach((d, i) => put(gFace, 'path', { fill: 'none', stroke: BOLE.void,
    'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.34 - i * 0.05, d }));

  /* ================= #light — rim, bloom, washes ================= */

  const gLight = put(svg, 'g', { id: 'light', 'pointer-events': 'none' });

  // the cold rim along the upper-right contours. This is what makes the head
  // sit in front of the arm instead of inside it. Restrained: only true outer
  // contours, and only where the light actually falls. Lines that cross the
  // form flatten it.
  const rim = put(gLight, 'g', { id: 'rim', fill: 'none', stroke: C.cold,
    'stroke-linecap': 'round', opacity: '0.16' });
  [ ['M 522 114 C 527 107 537 99 549 97', 1.5],
    ['M 573 91 C 585 97 597 109 599 127', 1.8],
    ['M 599 127 C 601 143 597 157 589 167', 1.6],
    ['M 328 74 C 378 68 418 66 418 66', 1.8],
    ['M 418 66 C 438 66 450 78 450 96', 1.5],
    ['M 547 199 C 565 205 577 221 575 243', 1.7],
    ['M 537 301 C 559 297 583 299 599 307', 1.7],
    ['M 613 309 L 623 323 L 625 337', 1.5],
    ['M 625 337 C 631 355 633 375 629 391', 1.4],
    ['M 449 228 C 466 212 486 194 506 176', 1.3]
  ].forEach(([d, w]) => put(rim, 'path', { d, 'stroke-width': w }));

  // the red coming up: grows with warmth
  const warmGlow = put(gLight, 'ellipse', {
    id: 'warm-glow', cx: 460, cy: 272, rx: 214, ry: 164, fill: 'url(#rug-glow)', opacity: '0'
  });
  // pulse('stir')
  const stirBloom = put(gLight, 'ellipse', {
    id: 'stir-bloom', cx: 456, cy: 252, rx: 254, ry: 198, fill: 'url(#rug-glow)', opacity: '0'
  });
  // 21 °C, 50 % RH, forever
  const chill = put(gLight, 'rect', {
    id: 'chill', x: 0, y: 0, width: VB_W, height: VB_H, fill: '#5d7285', opacity: '0'
  });
  // pulse('settle')
  const settleWash = put(gLight, 'rect', {
    id: 'settle-wash', x: 0, y: 0, width: VB_W, height: VB_H, fill: '#8d918c', opacity: '0'
  });
  // setPalette()
  const paletteWash = put(gLight, 'rect', {
    id: 'palette-wash', x: 0, y: 0, width: VB_W, height: VB_H, fill: '#000', opacity: '0'
  });
  put(gLight, 'rect', { x: 0, y: 0, width: VB_W, height: VB_H, fill: 'url(#rug-vig)' });

  if (mountEl && mountEl.appendChild) mountEl.appendChild(svg);

  /* ================================================================ *
   * state → picture
   * ================================================================ */

  const ribGroups = [fleshRibs, patinaRibs, crackRibs].filter(Boolean);

  const cur = { warmth: -1, integrity: -1, stillness: -1, hour: -1, palette: 'neutral' };
  const breath = { amp: 0, period: 6.5, t0: 0, firstBreath: false };
  const transients = [];

  let ribScale = 1, ribLift = 0, stirLift = 0;
  let lastCrack = null;
  let raf = 0;

  function now() {
    try {
      if (typeof performance !== 'undefined' && performance.now) return performance.now();
    } catch (_) { /* fall through */ }
    return Date.now();
  }

  function applyRibTransform() {
    const s = ribScale;
    const dy = ribLift + stirLift;
    const t = (s === 1 && dy === 0)
      ? null
      : `translate(0 ${r4(dy)}) translate(0 ${RIB_PIVOT_Y}) scale(1 ${r4(s)}) translate(0 ${-RIB_PIVOT_Y})`;
    for (const g of ribGroups) {
      if (t === null) g.removeAttribute('transform');
      else g.setAttribute('transform', t);
    }
  }

  function ensureLoop() {
    if (still || raf) return;
    if (breath.amp <= 0 && transients.length === 0) return;
    if (typeof requestAnimationFrame !== 'function') return;
    raf = requestAnimationFrame(tick);
  }

  function clearTransientVisuals(kind) {
    if (kind === 'stir') { stirBloom.setAttribute('opacity', '0'); stirLift = 0; }
    else if (kind === 'crack') crackFlash.setAttribute('opacity', '0');
    else if (kind === 'settle') settleWash.setAttribute('opacity', '0');
  }

  function tick(ts) {
    raf = 0;
    const ms = typeof ts === 'number' ? ts : now();
    const t = ms / 1000;

    if (breath.amp > 0) {
      const cyc = (t - breath.t0) / breath.period;
      let a = breath.amp;
      if (breath.firstBreath) {
        // the first one after silence is deeper, and it takes its time
        if (cyc >= 1) breath.firstBreath = false;
        else a *= 1 + 0.65 * (1 - cyc);
      }
      const ph = Math.sin(cyc * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
      ribScale = 1 + a * ph;
      ribLift = -a * ph * 26;
    }

    stirLift = 0;
    for (let k = transients.length - 1; k >= 0; k--) {
      const tr = transients[k];
      const u = (ms - tr.t0) / tr.dur;
      if (u >= 1) { clearTransientVisuals(tr.kind); transients.splice(k, 1); continue; }
      const bell = Math.sin(Math.PI * cl(u, 0, 1));
      if (tr.kind === 'stir') {
        stirBloom.setAttribute('opacity', r2(0.34 * bell));
        // one shoulder shift, and then he is furniture again
        stirLift += -3.6 * Math.max(0, 1 - u * 6.5);
      } else if (tr.kind === 'crack') {
        crackFlash.setAttribute('opacity', r2(0.95 * (1 - u) * (1 - u)));
      } else if (tr.kind === 'settle') {
        settleWash.setAttribute('opacity', r2(0.09 * bell));
      }
    }

    applyRibTransform();

    if (breath.amp > 0 || transients.length) raf = requestAnimationFrame(tick);
  }

  /* ---- render: idempotent, and cheap enough for every state change ---- */

  function render(state) {
    const s = state || {};
    const warmth    = stat(s.warmth, 0);
    const integrity = stat(s.integrity, 100);
    const stillness = stat(s.stillness, 100);
    const hour      = (typeof s.hour === 'number' && isFinite(s.hour)) ? cl(s.hour, 0, 8) : 0;

    if (warmth === cur.warmth && integrity === cur.integrity &&
        stillness === cur.stillness && hour === cur.hour) return;

    const w = warmth / 100;

    /* --- the patina retreats, from the floor it already sits at --- */
    for (let k = 0; k < BURN.length; k++) {
      const z = BURN[k];
      const t = smooth(cl((warmth - z.on) / Math.max(1, z.full - z.on), 0, 1));
      burnEls[k].setAttribute('rx', r2(z.rx * t));
      burnEls[k].setAttribute('ry', r2(z.ry * t));
    }
    // the pit of the throat, the armpit, the groin, the cold end of the shin.
    // They shrink. They do not go.
    for (let k = 0; k < KEEP.length; k++) {
      const z = KEEP[k];
      const fk = 1 - 0.28 * w;
      keepEls[k].setAttribute('rx', r2(z.rx * fk));
      keepEls[k].setAttribute('ry', r2(z.ry * fk));
    }
    // The patina stays OPAQUE wherever it survives — it is a crust, not a
    // film, and a translucent one is exactly what made the first two passes
    // read as a plush toy. The retreat is entirely the mask's job.
    // bronze disease is a cold-body disease; it goes as the red comes up
    gBloom.setAttribute('opacity', r2(0.9 * (1 - w) * (1 - w)));

    /* --- integrity opens the fragment --- */
    let newest = null;
    for (const c of crackEls) {
      const t = cl((c.ck.at - integrity) / c.ck.span, 0, 1);
      const off = r2(c.len * (1 - t));
      c.line.setAttribute('stroke-dashoffset', off);
      c.spall.setAttribute('stroke-dashoffset', off);
      // the spall lags the hairline: first a line, then a lifted flake
      c.spall.setAttribute('opacity', r2(0.32 * cl((t - 0.35) / 0.65, 0, 1)));
      c.g.setAttribute('opacity', t > 0 ? 1 : 0);
      if (t > 0 && t < 1) newest = c;
      else if (t >= 1 && !newest) newest = c;
    }
    lastCrack = newest || lastCrack || crackEls[0];

    const fis = cl((25 - integrity) / 25, 0, 1);
    fissureDark.setAttribute('opacity', r2(fis));
    fissureCore.setAttribute('opacity', r2(0.8 * fis * fis));

    /* --- the face is the last thing to warm --- */
    // At WAKE_AT exactly the lid is already not quite closed — the threshold
    // is the event, so it has to be visible the moment it lands, and it lands
    // on the same number the ending does.
    const wake = warmth >= WAKE_AT
      ? 0.4 + 0.6 * cl((warmth - WAKE_AT) / Math.max(1, 100 - WAKE_AT), 0, 1)
      : 0;
    eyeOpen.setAttribute('opacity', r2(0.9 * wake));
    eyeWet.setAttribute('opacity', r2(0.7 * wake));
    if (wake > 0) lid.setAttribute('transform', `translate(0 ${r2(-2.2 * wake)})`);
    else lid.removeAttribute('transform');

    /* --- light --- */
    const pal = PALETTES[cur.palette] || PALETTES.neutral;
    warmGlow.setAttribute('opacity', r2(0.24 * w * w * pal.warm));
    // the gallery cools by degrees; stillness makes the room bigger and colder
    chill.setAttribute('opacity', r2(0.012 * hour + 0.055 * (stillness / 100) * (1 - w)));
    rim.setAttribute('opacity', r2(pal.rim * (0.6 + 0.4 * (stillness / 100))));

    /* --- breathing --- */
    // At warmth 0 there is no breath at all. The first one is a moment.
    const wasSilent = breath.amp === 0;
    breath.amp = warmth <= 0 ? 0 : BREATH_AMP * (0.30 + 0.70 * w);
    breath.period = lerp(6.5, 3.8, w);
    if (breath.amp > 0 && wasSilent) { breath.t0 = now() / 1000; breath.firstBreath = true; }

    if (breath.amp === 0) { ribScale = 1; ribLift = 0; applyRibTransform(); }

    if (still) {
      // a correct STILL frame: the chest held part-way into a shallow breath,
      // not frozen mid-anything.
      ribScale = 1 + breath.amp * 0.5;
      ribLift = -breath.amp * 13;
      applyRibTransform();
    } else {
      ensureLoop();
    }

    cur.warmth = warmth; cur.integrity = integrity;
    cur.stillness = stillness; cur.hour = hour;
  }

  /* ---- pulses ---- */

  function pulse(kind) {
    if (kind === 'crack') {
      const c = lastCrack || crackEls[0];
      if (c) crackFlash.setAttribute('d', c.ck.d);
    }
    if (still) {
      // no motion: land the end state directly and leave it there.
      if (kind === 'crack') {
        crackFlash.setAttribute('opacity', '0');
        if (lastCrack) lastCrack.line.setAttribute('opacity', '1');
      }
      return;
    }
    if (kind !== 'stir' && kind !== 'crack' && kind !== 'settle') return;
    const dur = kind === 'stir' ? 900 : kind === 'crack' ? 720 : 800;
    transients.push({ kind, t0: now(), dur });
    ensureLoop();
  }

  /* ---- palette ---- */

  function setPalette(name) {
    const key = (name && PALETTES[name]) ? name : 'neutral';
    cur.palette = key;
    const p = PALETTES[key];
    paletteWash.setAttribute('fill', p.wash);
    paletteWash.setAttribute('opacity', r2(p.a));
    rim.setAttribute('opacity', r2(p.rim * (0.6 + 0.4 * (Math.max(cur.stillness, 0) / 100))));
    warmGlow.setAttribute('opacity',
      r2(0.24 * Math.pow(Math.max(cur.warmth, 0) / 100, 2) * p.warm));
  }

  /* first frame: cold, still, whole enough */
  render({ warmth: 0, stillness: 100, integrity: 100, hour: 0 });

  return { render, pulse, setPalette, el: svg };
}

export default createFaun;
