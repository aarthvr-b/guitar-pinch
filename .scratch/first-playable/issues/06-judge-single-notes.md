# 06: Hit, miss and score single notes

**What to build:** The game is playable: I pinch in time to hit single notes, build a combo and multiplier, and see my score as I play. When the song ends I see my score, notes hit and longest combo, and can start again.

All rules are under "Judging and score" in the spec. They live in one pure game module with no camera or page code.

**Blocked by:** 05 (Falling notes)

**Status:** ready-for-human

**Spec:** `.scratch/first-playable/spec.md`

- [x] A press within 70 ms either side of a note, edges included, hits it, timed from its camera frame
- [x] A press goes to the earliest unjudged note for its finger whose window contains it
- [x] A press that hits no note is a stray stroke, even with no note near: it resets the combo and costs no points
- [x] Hitting a later note first turns earlier unjudged notes into misses, leaving a combo of 1
- [x] A note is missed only once input is complete past its window, or by the song clock if no frames arrive for 500 ms
- [x] A hit scores 50 times the multiplier, which is 2x from the 10th hit in a row, 3x from the 20th and 4x from the 30th
- [x] Left-hand presses, and presses made while paused, are ignored
- [x] The hit window and similar values are named constants, and the calibration offset is an input set to 0
- [x] Hits, misses and stray strokes look clearly different, with no hit sounds
- [x] Score, combo and multiplier are on the left while playing
- [x] The song always plays to the end, then shows score, notes hit and longest combo, with a way to start again
- [x] Unit tests cover every rule above, including window edges and late-arriving presses
- [x] An end-to-end test plays the song with the simulated camera hand, hits most notes and reaches the results
- [x] Type check, lint, unit tests and end-to-end tests all pass

## Comments

- An index pinch also presses the button on screen: Start, Resume and Play again. The browser needs one click on the page first, or it keeps the song silent. After playing, a panel ignores pinches for its first second.
- Pinches made between Resume and the sound returning (about half a second) are ignored too, because the song still stands still.
