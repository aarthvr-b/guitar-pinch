# Pinch Test: build brief for Claude Code

## Your task

Build a small prototype that answers one question: **can a MacBook webcam detect thumb-to-finger pinches fast and accurately enough for a rhythm game?**

Build Phase A only (the browser version). Do not start Phase B, or any game features, until I have run the test and shared the results.

## The game this is for (context only)

A Guitar Hero-style arcade game with no controller. Notes fall from top to bottom in lanes. The player hits a note by touching their thumb to the matching finger, in view of the webcam.

- One hand gives 4 lanes: index, middle, ring, pinky. Two hands give 8.
- Difficulty rises within one-hand play, then moves to two hands.
- Players will later import their own songs and note charts.

## Technology decision

**Start with TypeScript in the browser. Switch to native Swift only if the test shows it would help.**

| Option | Responsiveness | Cost | Verdict |
|---|---|---|---|
| TypeScript + MediaPipe | Probably good enough; must be measured | Low; runs from a link | **Build first** |
| Swift + Apple Vision | Potentially lowest delay | Higher; Mac only, needs app distribution | Fallback |
| Python + MediaPipe | No clear advantage over Swift | Hard to distribute | Skip |
| Unity | Adds an engine, does not fix camera delay | High | Skip |

Reasons:

1. **TypeScript does not run the heavy work.** MediaPipe runs the hand model in WebAssembly and on the GPU. TypeScript only compares distances. In a benchmark on a cloud Linux machine, checking 8 fingers took a median of 0.0006 ms in JavaScript.
2. **The camera causes much of the delay in either language.** At 30 fps, a pinch waits 17 ms on average, and up to 33 ms, for the next frame. At 60 fps that is 8 ms and 17 ms. Exposure, camera processing and display add more.
3. **Native can still be faster at running the model.** A 2024 study found browser GPU inference averaged 4.9x slower than native on PCs (https://arxiv.org/abs/2402.05981). It covered various models, not this one on a Mac. This is why the test measures model time separately.

No webcam or Mac was used to reach this decision. The prototype has to confirm it.

## Phase A: browser prototype

### Stack

- TypeScript and Vite, with no UI framework
- `@mediapipe/tasks-vision`, Hand Landmarker, `VIDEO` mode, GPU delegate, `numHands: 2`
- Plain HTML and Canvas 2D
- Pin the package version. Serve the WASM and model files locally, not from a CDN.
- Model: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task
- Target Chrome on macOS first, then check Safari

### Screen

- Mirrored webcam view with the hand landmarks drawn on top
- Eight large lights, four per hand, that turn on while that finger is pinched
- Live stats: camera fps, model time, frame-to-result time (median and p95), dropped frames
- Sliders for the press and release thresholds
- Buttons: Free play, Accuracy test, Timing test, Export results (JSON)

### Camera and processing loop

- Request 60 fps at 640x480 as `ideal` values, then show what the camera actually delivers. Many built-in cameras may give only 30.
- Also try 1280x720, and keep whichever gives the better fps and accuracy.
- Use `requestVideoFrameCallback`, not a plain `requestAnimationFrame` loop, so each camera frame is processed once.
- Use `metadata.captureTime` as the time of the pinch. If it is missing, use the callback's `now` and record that in the export.
- Always process the newest frame. Never build a queue.
- `detectForVideo()` blocks its thread. Start on the main thread. Move it to a Web Worker if it causes dropped display frames, and check that the pinned MediaPipe version loads correctly in a worker.

### Pinch detection

Landmarks: thumb tip 4, index tip 8, middle tip 12, ring tip 16, pinky tip 20.

1. Multiply x by the video's width/height ratio first. MediaPipe scales x and y separately, so raw distances are distorted.
2. Hand size = the larger of distance(5, 17) and distance(0, 9).
3. Ratio = distance(thumb tip, fingertip) / hand size.
4. Press when the ratio drops below the press threshold. Release when it rises above a higher release threshold. Start around 0.25 and 0.35, then tune.
5. Allow one active finger per hand. If several qualify, choose the smallest ratio.
6. Fire once per press. Holding must not retrigger.
7. Do not smooth over several frames by default, because that adds delay. Offer it as an off-by-default toggle.
8. If a hand disappears, release its fingers.

Keep this logic in a pure module with no camera or DOM code, and unit test it with made-up landmarks: press, release, hold, flicker near the threshold, two fingers close together, lost hand.

Check left/right labels against a real hand, since mirroring can swap them.

### Accuracy test

Prompt 40 pinches per hand, 10 per finger, in random order, one every 1.5 seconds. For each finger record correct, wrong finger, missed and extra presses. Show a table of prompted versus detected fingers.

### Timing test

Play a metronome at 100 BPM for 40 beats, scheduled with the Web Audio clock. The player pinches index to thumb on each beat. Record the offset of every pinch from its beat, and report the median and standard deviation.

- The median is a constant offset, which calibration can remove.
- The standard deviation is inconsistency, which calibration cannot remove. It includes the player's own timing error, so also run the test with the space bar as a baseline.

## How I will run it

1. Close other camera apps. Sit in good light with palms facing the camera and the whole hand in view.
2. In the macOS camera menu, turn off Center Stage and Reactions if they are available. Reactions can trigger effects from hand gestures.
3. Run both tests once per hand, then with both hands visible.
4. **Measure the true delay:** film my hand and the screen together with an iPhone in 240 fps slow motion. Count the video frames between finger contact and the light turning on. Each frame is 4.2 ms. Repeat 10 times and take the median.

Step 4 matters most. The app cannot see delay that happens inside the camera or display.

## Pass or fail

These are starting targets, not industry standards.

| Measure | Pass | Borderline | Fail |
|---|---|---|---|
| True delay, contact to light (median) | up to 100 ms | 100-150 ms | over 150 ms |
| Model time (p95) | up to 20 ms | 20-33 ms | over 33 ms |
| Extra timing spread versus space bar (SD) | up to 15 ms | 15-30 ms | over 30 ms |
| Correct finger: index, middle | 95%+ | 90-95% | under 90% |
| Correct finger: ring, pinky | 90%+ | 80-90% | under 80% |

What to do next:

- **All pass:** stay with TypeScript and build the one-hand game.
- **Delay fails and model time is high:** build Phase B. Native may fix this.
- **Delay fails but model time is low:** the camera or display is the likely cause. Try a 60 fps external camera before considering Swift.
- **Only ring or pinky fails:** tune thresholds per finger. If that is not enough, use fewer lanes on easier levels.
- **All fingers are inaccurate:** try Phase B, because Apple Vision uses a different hand model.

## Phase B: native comparison (only if I ask)

A minimal SwiftUI macOS app using AVFoundation for the camera and Apple Vision's hand pose request (`VNDetectHumanHandPoseRequest`, macOS 11+). Use the same pinch rules, tests and JSON format, so the two versions can be compared directly.

## Out of scope for now

Falling notes, songs, scoring, menus, accounts, a backend, song import and visual polish.

## Done when

- `npm install` and `npm run dev` start it, and the README explains both tests
- Unit tests for the pinch logic pass
- All eight lights, both tests and the JSON export work
- Camera permission denied, no camera and no hand visible each show a clear message
- Video stays on the device: no uploads and no recording

When finished, tell me how to run it and which results to send back. Do not claim it is responsive enough until I have tested it on my MacBook.
