# Game plan

A Guitar Hero-style game played by touching thumb to finger in front of the webcam. This plan turns the pinch prototype into that game, in steps that each end with something you can run.

## Decisions

| Topic | Choice | Why |
|---|---|---|
| Platform | TypeScript, Vite, Canvas 2D, no framework or engine | It already works, and eight lanes of falling notes are light work for Canvas |
| Master clock | The audio clock drives notes and judging | The song is what players hear, so nothing may drift from it |
| Hit time | The camera frame's capture time minus the player's calibration offset, never the time the result arrived | Removes constant camera and model delay from judging |
| Misses | A note is missed only after its window plus the detection delay has passed | A pinch made on time arrives late and must still count |
| Hit feedback | Visual only, no hit sounds | A sound would play about a tenth of a second late and feel off-beat |
| Lanes | Index to pinky, in the same order as the mirrored hand | Matches what the player sees |
| Doubles | Index + middle, ring + pinky | The pairs the detector supports |
| Songs | Stay in the browser (IndexedDB), never uploaded | No backend, and no rights problem from hosting other people's music |
| Test page | Kept as a separate page | Still needed to tune detection and compare changes |

## Steps

Each step gets its own commits, tests, and a check by you before the next one starts.

### 0. Baseline (done)
Prototype and plan in Git.

### 1. Split the input from the test page
Move camera, model and pinch detection behind one small interface that emits "press" and "release" with a time. The test page and the game both use it. Add a keyboard as a second input, for development and automated tests. Move the model to a Web Worker if the test results show dropped display frames.

**Done when:** the test page behaves as before, and an empty game page reacts to pinches and keys.

### 2. Song clock and chart format
Define the chart format: title, audio file, offset, tempo changes, and notes with time, lane and length per difficulty. Add a validator with clear errors, playback with pause and resume, and one original demo song generated in code, so there is nothing to license.

**Done when:** the demo song plays, and the clock is correct after pausing.

### 3. Falling notes
Draw lanes, notes and the hit line from the song clock. Include note speed and a small camera preview.

**Done when:** notes cross the hit line on the beat, at the display's full frame rate.

### 4. Judging and score: first playable version
Match presses to notes, with Perfect, Good and Miss, plus combo and score. Window sizes come from the measured timing spread. Pure logic, fully unit tested.

**Done when:** you can play the demo song with one hand and get a score. **We decide here whether it is fun before building more.**

### 5. Calibration
A short tap-along screen that measures the player's offset and saves it per camera and audio device. Per-finger thresholds if ring or pinky needs them.

**Done when:** on-time pinches average within 10 ms of zero.

### 6. Full game flow
Song select, countdown, pause, results, retry, saved high scores. Pause automatically when the camera disconnects or the hands stay out of view.

**Done when:** someone new can start and finish a song without help.

### 7. Doubles, holds and difficulty
Double notes, held notes (with tolerance for brief tracking loss), and Easy, Medium and Hard charts. Easy uses only the fingers that test best.

**Done when:** the demo song is playable at all three levels.

### 8. Two hands
Eight lanes, two-hand charts, and handling of crossed or swapped hands.

**Done when:** both hands score as accurately as one hand does alone, within a few percent.

### 9. Your own songs
Import an audio file, then a chart in the game's format or a Clone Hero `.chart` file. That format has five frets, so its notes must be mapped to four lanes. Then a simple editor: play the song, pinch or tap the notes, adjust, save, export.

**Done when:** you can go from an MP3 to a playable song without leaving the game.

### 10. Release
Safari check, loading states, sound and visual polish, privacy notice, public hosting.

**Done when:** a friend can play from a link.

## Not planned
Accounts, multiplayer, online leaderboards, a song store, phones, native apps.

## Still needed from testing
These numbers shape steps 1, 4, 5 and 7:

- The exported test results: finger accuracy, timing spread, model time, dropped display frames
- The slow-motion delay from contact to light

If the measured delay is over 150 ms, or fingers are often misread, we revisit the approach using the table in [test-brief.md](test-brief.md) before step 3.
