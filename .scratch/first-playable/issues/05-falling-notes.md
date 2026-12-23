# 05: Falling notes

**What to build:** While the song plays, single notes fall down four coloured lanes and reach the hit line exactly on the beat. My lane lights up when I pinch. I can choose the note speed before I start.

Nothing is judged yet. See "Drawing" in the spec.

**Blocked by:** 02 (Stop the hand model from slowing the display), 04 (Play the demo song)

**Status:** ready-for-agent

**Spec:** `.scratch/first-playable/spec.md`

- [ ] Four flat lanes are centred, index to pinky from left to right, in green, red, yellow and blue, with the hit line near the bottom
- [ ] A note's position depends only on the song clock and lead time, and is redrawn on every display frame
- [ ] Lead time is 1.5 seconds by default and can be set from 0.6 to 2.5 before the song starts
- [ ] Lead time is the same at every window size and whatever the tempo
- [ ] A lane lights up as soon as its finger's press is detected
- [ ] Notes stop while paused and stay with the music after resuming
- [ ] Nothing overlaps the lanes, and the page stays sharp and correctly laid out when resized
- [ ] Unit tests cover note position; end-to-end screenshots cover more than one window size
- [ ] Type check, lint, unit tests and end-to-end tests all pass

**Checked by the user, not the agent:**

- [ ] On the user's MacBook, notes move smoothly and land on the beat
