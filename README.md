# Pinchstar

A rhythm game you play with your bare hand. Notes fall down four lanes, and you touch your thumb to a finger in front of your webcam to hit them.

![Four lanes of falling notes, with the score on the left and a neon hand on the right](docs/game.png)

This is an early version: one song, for the right hand. What comes next is in [PLAN.md](PLAN.md).

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer, a webcam and a current version of Chrome.

```sh
npm install   # also downloads the hand model (7.8 MB)
npm run dev
```

Open the printed `http://localhost` address with `/game.html` at the end, and allow the camera.

## Play

Hold up your right hand, palm facing the camera, with the whole hand in view. When a note reaches the line, touch your thumb to its finger, then open your hand again.

| Lane | Finger |
|---|---|
| Green | Index |
| Red | Middle |
| Yellow | Ring |
| Blue | Pinky |

- **Hits:** pinch within 70 ms of a note's moment. Each hit is worth 50 points.
- **Combo:** every 10 hits in a row raise the multiplier, up to 4x. A missed note, or a pinch that hits no note, sets it back to 1x.
- **Note speed:** changes how long notes are visible, not how strictly they are judged.
- **Hands-free buttons:** pinch your index finger to press Start, Resume or Play again. Click anywhere on the page once first, because browsers keep a page silent until then.

Use built-in speakers or wired headphones, because Bluetooth audio adds its own delay. Good light helps detection.

If the game misses your pinches, the [pinch test](docs/pinch-test.md) shows what the camera sees.

## Privacy

Your video is processed in the page. It is never recorded or uploaded. The hand model, [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker), normally sends usage metrics (not video) to Google. The Content-Security-Policy on every page blocks that and every other outside connection, so a blocked-request error in the console is expected.

## Development

```sh
npm run typecheck
npm run lint
npm test            # rules, scoring, charts and timing
npm run test:e2e    # the real app and hand model in Chrome, with a drawn hand as the camera (about 4 minutes)
npm run build
```

It is written in TypeScript with Vite and Canvas 2D, without a framework.

- `src/pinch.ts` decides what counts as a pinch, and `src/game-rules.ts` what counts as a hit. Neither has camera or page code.
- `public/songs/` holds the charts. The demo song, Beethoven's "Ode to Joy", is generated in code.
- [GLOSSARY.md](GLOSSARY.md) defines the words used in the code and the plan.
