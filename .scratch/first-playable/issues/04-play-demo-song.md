# 04: Play the demo song

**What to build:** Once the camera is ready, I press start and hear "Ode to Joy". I can pause and resume, and a progress indicator shows where I am in the song. The song and its notes come from a chart, and a broken chart is explained clearly.

See "Song clock and chart" in the spec.

**Blocked by:** 03 (Game page with your moving hand)

**Status:** ready-for-agent

**Spec:** `.scratch/first-playable/spec.md`

- [ ] The chart format holds a title, audio source, offset, tempo changes, and notes per difficulty with a position in beats, a fingering and a length; it supports doubles
- [ ] The validator returns a usable chart with note times, or every error at once with its location and reason, covering all the cases listed in the spec
- [ ] The demo song is synthesised in code at 100 BPM for about 60 seconds
- [ ] The demo chart has one single note every two beats, then one per beat; every note falls on a melody note and none are closer than one beat (doubles arrive in ticket 07)
- [ ] There is a lead-in before the first note
- [ ] The song clock gives the audible position, accounts for audio output latency, and converts between song time and camera frame time
- [ ] Pause and resume are an on-screen button, and the song clock is still correct afterwards
- [ ] The visible progress indicator follows the song clock
- [ ] Unit tests cover the validator, tempo changes and the demo chart; an end-to-end test covers start, pause, resume and the end of the song
- [ ] Type check, lint, unit tests and end-to-end tests all pass
