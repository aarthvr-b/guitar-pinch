# 01: Share the hand input between pages

**What to build:** The test page works exactly as it does today, but the camera, hand model and pinch detector now sit behind one hand input module that another page can use. Its behaviour is described under "Hand input" in the spec. The model stays on the main thread in this ticket.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `.scratch/first-playable/spec.md`

- [ ] The hand input module reports presses and releases (hand, finger, frame time), the hand's joints or that no hand is visible, the time up to which input is complete, loading/ready/error states, and performance measurements
- [ ] The test page gets all its hand data through this module
- [ ] The `Note` type is now `Fingering` throughout, so "note" is free for the thing that falls
- [ ] The test export uses the new name and has a new schema version
- [ ] Pinch rules and thresholds are unchanged
- [ ] The existing unit and end-to-end tests pass, changed only where names changed
- [ ] Type check, lint, unit tests and end-to-end tests all pass
