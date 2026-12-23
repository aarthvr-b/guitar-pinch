# 06: Hit, miss and score single notes

**What to build:** The game is playable: I pinch in time to hit single notes, build a combo and multiplier, and see my score as I play. When the song ends I see my score, notes hit and longest combo, and can start again.

All rules are under "Judging and score" in the spec. They live in one pure game module with no camera or page code.

**Blocked by:** 05 (Falling notes)

**Status:** ready-for-agent

**Spec:** `.scratch/first-playable/spec.md`

- [ ] A press within 70 ms either side of a note, edges included, hits it, timed from its camera frame
- [ ] A press goes to the earliest unjudged note for its finger whose window contains it
- [ ] A press that hits no note is a stray stroke, even with no note near: it resets the combo and costs no points
- [ ] Hitting a later note first turns earlier unjudged notes into misses, leaving a combo of 1
- [ ] A note is missed only once input is complete past its window, or by the song clock if no frames arrive for 500 ms
- [ ] A hit scores 50 times the multiplier, which is 2x from the 10th hit in a row, 3x from the 20th and 4x from the 30th
- [ ] Left-hand presses, and presses made while paused, are ignored
- [ ] The hit window and similar values are named constants, and the calibration offset is an input set to 0
- [ ] Hits, misses and stray strokes look clearly different, with no hit sounds
- [ ] Score, combo and multiplier are on the left while playing
- [ ] The song always plays to the end, then shows score, notes hit and longest combo, with a way to start again
- [ ] Unit tests cover every rule above, including window edges and late-arriving presses
- [ ] An end-to-end test plays the song with the simulated camera hand, hits most notes and reaches the results
- [ ] Type check, lint, unit tests and end-to-end tests all pass
