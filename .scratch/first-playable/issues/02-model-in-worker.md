# 02: Stop the hand model from slowing the display

**What to build:** The display stays smooth while the hand model runs, because the model works in a Web Worker. The test page shows the improvement, and detection behaves as before.

Start with the main risk: prove that the pinned MediaPipe version loads in a worker, in both the development server and the production build, from local files and under the existing Content-Security-Policy. Check the MediaPipe documentation. If it can't be done, stop and report back instead of working around the policy.

**Blocked by:** 01 (Share the hand input between pages)

**Status:** ready-for-agent

**Spec:** `.scratch/first-playable/spec.md`

- [ ] The model loads and runs in a worker in both the development server and the production build
- [ ] Each result keeps the capture time of its own frame
- [ ] At most one frame is being processed and only the newest waiting frame is kept
- [ ] The worker falls back to the CPU if the GPU is unavailable; if the worker can't start, the page shows an error
- [ ] Any extra model files come from the setup script, not from edits to the generated folder
- [ ] The test page and its export show where the model ran, along with model time and lost display frames
- [ ] The existing end-to-end tests pass, including the check that nothing leaves the machine
- [ ] Type check, lint, unit tests and end-to-end tests all pass

**Checked by the user, not the agent:**

- [ ] Fewer than 1 lost display frame per second on the user's MacBook, down from 22 to 37
