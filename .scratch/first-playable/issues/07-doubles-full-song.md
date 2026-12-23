# 07: Doubles, and the complete song

**What to build:** Near the end of the song I meet doubles, drawn as one joined note across two lanes, and hit them by pinching both fingers together. This completes the first playable version.

The rules are under "Doubles" in the spec.

**Blocked by:** 06 (Hit, miss and score single notes)

**Status:** ready-for-agent

**Spec:** `.scratch/first-playable/spec.md`

- [ ] A double is drawn as one joined note across its two lanes
- [ ] The first finger lights its lane at once and is not a stray stroke
- [ ] A double is hit, and timed, when the second finger is pressed inside the window while the first is still down, in either order
- [ ] A first finger pressed before the window opens is a stray stroke and doesn't count towards the double
- [ ] Half a double is one miss worth 0, with no extra stray stroke
- [ ] A second finger joining a single note is a stray stroke
- [ ] A double scores 100 times the multiplier and adds 1 to the combo
- [ ] Both index + middle and ring + pinky work; the demo song has a few near the end, all index + middle
- [ ] Unit tests cover every rule above and the exact score of a perfect run of the demo song
- [ ] An end-to-end test plays the whole song with the simulated camera hand, including doubles
- [ ] Screenshots of the start, play and results screens at more than one window size look right
- [ ] The README explains how to play
- [ ] Type check, lint, unit tests and end-to-end tests all pass

**Checked by the user, not the agent:**

- [ ] The user plays the song and decides whether it is fun
- [ ] The user decides whether the delay feels acceptable with music
