# 03: Game page with your moving hand

**What to build:** I open a separate game page, allow the camera, and see an illustrated hand that moves as mine does. When I pinch, that fingertip lights up in its lane's colour. If something is wrong with the camera, the page tells me how to fix it.

**Blocked by:** 01 (Share the hand input between pages)

**Status:** ready-for-human

**Spec:** `.scratch/first-playable/spec.md`

- [x] The game page has its own address, links to the test page and back, and carries the Content-Security-Policy; the test page keeps its address
- [x] Both pages are included in the production build
- [x] The page shows that the camera and model are loading, then that they are ready
- [x] The hand figure is a filled, illustrated palm, fingers and thumb built around the tracked joints, not a line skeleton, and no camera picture is shown
- [x] The hand figure is mirrored, keeps the camera's proportions, and sits at the bottom right
- [x] Pinched fingertips light up: green, red, yellow, blue from index to pinky; both light up for a double
- [x] Only the right hand is shown and used
- [x] "Show your hand" replaces the hand figure after the hand has been out of view for 1 second
- [x] Blocked, missing and busy cameras each show a clear message with a way to try again
- [x] End-to-end tests cover pinches, a hand leaving view, camera errors, and that nothing leaves the machine
- [x] Screenshots at more than one window size look right
- [x] Type check, lint, unit tests and end-to-end tests all pass

**Checked by the user, not the agent:**

- [ ] The hand figure follows the user's real hand naturally

## Comments

- Built. Waiting for the user's check with a real hand.
- If only a left hand is in view, the page says "Show your right hand".
- The user finds the hand figure ugly (24 December 2026). Alternative looks are being prototyped. The rest of the page is accepted, so ticket 04 can start.
- The user chose the neon tube look out of five prototypes. It is rebuilt with a pure, tested shape module, and one redraw takes about 2 ms. The user checked it with a real hand: no flicker.
