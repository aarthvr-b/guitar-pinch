# 02: Stop the hand model from slowing the display

**What to build:** The display stays smooth while the hand model runs, because the model works in a Web Worker. The test page shows the improvement, and detection behaves as before.

Start with the main risk: prove that the pinned MediaPipe version loads in a worker, in both the development server and the production build, from local files and under the existing Content-Security-Policy. Check the MediaPipe documentation. If it can't be done, stop and report back instead of working around the policy.

**Blocked by:** 01 (Share the hand input between pages)

**Status:** resolved

**Spec:** `.scratch/first-playable/spec.md`

- [x] The model loads and runs in a worker in both the development server and the production build
- [x] Each result keeps the capture time of its own frame
- [x] At most one frame is being processed and only the newest waiting frame is kept
- [x] The worker falls back to the CPU if the GPU is unavailable; if the worker can't start, the page shows an error
- [x] Any extra model files come from the setup script, not from edits to the generated folder
- [x] The test page and its export show where the model ran, along with model time and lost display frames
- [x] The existing end-to-end tests pass, including the check that nothing leaves the machine
- [x] Type check, lint, unit tests and end-to-end tests all pass

**Checked by the user, not the agent:**

- [x] Fewer than 1 lost display frame per second on the user's MacBook, down from 22 to 37

## Comments

- Checked by the user on their MacBook on 24 December 2026: 0 lost display frames, the model runs on the GPU in a worker, and every finger responds.
- A worker loaded from a file escapes the page's Content-Security-Policy, and MediaPipe then contacts Google after about a minute. The worker therefore starts from a `blob:` URL, which inherits the policy.
- Simulated camera, one browser at a time: 0 lost display frames in 10 seconds, against 17 to 19 before. Model time rose from about 20 to 25 ms.
- The CPU fallback moved over unchanged, but no test forces it.
