# Pinch Test

A browser prototype that measures whether a MacBook webcam can detect thumb-to-finger pinches fast and accurately enough for a rhythm game. The full brief is in [test-brief.md](test-brief.md).

## Start

```sh
npm install   # also downloads the hand model (7.8 MB) into public/mediapipe
npm run dev
```

Open the printed `http://localhost` address in Chrome and allow the camera.

This opens the pinch test, described below. The game is at `/game.html`.

## Play the game

Hold up your right hand. When a note reaches the line, touch your thumb to its finger: index, middle, ring or pinky, from left to right. Then open your hand again.

- A note counts if you pinch within 70 ms of its moment. It is worth 50 points.
- Every 10 hits in a row raise the multiplier, up to 4x. A missed note, or a pinch that hits no note, sets it back to 1x.
- **Note speed** changes how long notes are visible, not how strictly they are judged.
- Pinching your index finger also presses Start, Resume and Play again. Click anywhere on the page once first, because browsers keep a page silent until then.

## Before testing

1. Close other camera apps. Sit in good light, palms facing the camera, whole hand in view.
2. In the macOS camera menu, turn off Center Stage and Reactions if they are there.
3. Under **Camera**, check that **Device** is the MacBook camera. macOS may offer a nearby iPhone too.
4. Raise your right hand. The **Right hand** lights should show numbers. If the left ones do, tick **Swap left and right**.
5. Pinch each finger. The number under each light is thumb-to-fingertip distance divided by hand size. If pinches are missed, raise **Press below**. If lights turn on without contact, lower it.
6. Try the double presses: thumb to **index + middle**, and thumb to **ring + pinky**. Both lights should turn on. If the second one stays off, raise **Second finger below**. If single pinches light two fingers, lower it.
7. Try 640 x 480 and 1280 x 720. Keep whichever gives the better camera fps and accuracy.

Keep the same settings for all runs. Use the built-in speakers: Bluetooth audio adds its own delay.

## Accuracy test

Choose the hands, then **Accuracy test**. After a 3-second countdown, a new finger is prompted every 1.5 seconds: pinch it once, then open your hand. There are 40 prompts per hand (1 minute for one hand, 2 for both). Set **Prompts** to **Include doubles** to mix in the two double presses: 60 prompts per hand (1.5 minutes, or 3 for both).

- **Correct / Wrong:** the first pinch detected after the prompt decides. The wrong hand also counts as wrong. So does half of a double, or a double when a single was asked for.
- **Missed:** no pinch detected before the next prompt.
- **Extra:** any further pinch before the next prompt, counted against the finger that was detected.

## Timing test

Choose **Timing input**, then **Timing test**. Four high clicks count you in, then 40 low clicks follow at 100 BPM. Pinch index to thumb on each low click. With **Both hands**, use either hand and keep both in view.

- **Median offset** is a constant delay, which calibration can remove.
- **Standard deviation** is inconsistency, which calibration cannot remove. It includes your own timing error, so also run the test with **Space bar (baseline)**.

## What to run

| Test | Runs |
|---|---|
| Accuracy, single fingers | Right hand, left hand, both hands |
| Accuracy, include doubles | Right hand, left hand |
| Timing, index pinch | Right hand, left hand, both hands |
| Timing, space bar | Once |
| True delay | See below |

Results live only in the open page, so press **Export results** before closing it. One export holds every run.

**True delay:** film your hand and the screen together with an iPhone at 240 fps. Count the video frames from finger contact to the light turning on, and multiply by 4.2 ms. Repeat 10 times and take the median. The app cannot measure this itself, because it cannot see delay inside the camera or display.

## Double presses

The first finger fires immediately, so single pinches are not delayed. Its partner can join within 100 ms. After that, a held pinch ignores its neighbour.

The brief sets no pass mark for doubles, so the results show their percentage without a verdict. The table to watch is prompted versus detected: it shows whether doubles are read as singles, and singles as doubles. To compare with single-finger detection only, untick **Detect double presses**.

## Reading the stats

- **Model time:** how long hand detection takes per frame.
- **Frame to result:** from the frame's timestamp to the light being switched on in code, before the display shows it. If **Frame time source** is "capture time", it starts when the browser received the frame from the camera. If it is "callback", it starts later and looks better than it is.
- **Dropped display frames:** if these climb steadily, the model is blocking the page and should move to a Web Worker.

## Privacy

Video is processed in the page. It is never recorded or uploaded. MediaPipe normally sends usage metrics (not video) to Google. The Content-Security-Policy in `index.html` blocks that and every other outside connection, so one blocked-request error in the console is expected.

The export contains measurements, pinch ratios per frame, the camera's name and the browser version. It contains no images.

## Development

```sh
npm test            # pinch rules and scoring
npm run test:e2e    # the real app and model in Chrome, with a drawn hand as the camera (about 2 minutes)
npm run lint
npm run build
```

The pinch rules are in `src/pinch.ts`, with no camera or page code. End-to-end tests share the GPU, so their performance numbers mean nothing.
