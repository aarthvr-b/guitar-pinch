# Game plan

A Guitar Hero-style game played by touching thumb to finger in front of the webcam. This plan turns the pinch prototype into that game, in steps that each end with something you can run. The words used here are defined in [GLOSSARY.md](GLOSSARY.md).

## Decisions

| Topic | Choice | Why |
|---|---|---|
| Platform | TypeScript, Vite, Canvas 2D, no framework or engine | It already works, and eight lanes of falling notes are light work for Canvas |
| Master clock | The audio clock drives notes and judging | The song is what players hear, so nothing may drift from it |
| Hit time | The camera frame's capture time minus the player's calibration offset, never the time the result arrived | Removes constant camera and model delay from judging |
| Misses | A note is missed only after its window plus the detection delay has passed | A pinch made on time arrives late and must still count |
| Hit feedback | Visual only, no hit sounds | A sound would play about a tenth of a second late and feel off-beat |
| Modes | Pinch mode first: the pinch is the stroke. Strum mode later: one hand holds a pinch, the other presses space | Pinch mode is the simplest thing that can be fun |
| Input | Pinches only. The space bar is the one key, for Strum mode | This is not a keyboard game |
| Lanes | Flat, in the same order as the mirrored hand: index to pinky for the right hand, pinky to index for the left. Green, red, yellow, blue from index to pinky | Matches what the player sees, and Clone Hero's colours |
| Doubles | Index + middle, ring + pinky. One note, not two | The pairs the detector supports |
| Hit window | 70 ms either side of the note, with no Perfect or Good | Works like Clone Hero, using the default window of YARG, a similar open-source game. A 30 fps camera only times a pinch to within about 33 ms, so finer grades would be partly luck |
| Judging a double | Hit only if both fingers are down inside the window, timed on the second. Half a double scores 0 and is a miss | Chords are all or nothing in Clone Hero |
| Stray strokes | A stroke that hits no note resets the combo and costs no points, even when no note is near. In Strum mode a pinch alone is not a stroke | Otherwise pinching constantly would win |
| Skipped notes | A stroke matching a later note inside the window hits it, and the earlier note is a miss. Provisional | One slip costs one note. It needs notes 140 ms apart or less, which the demo song does not have |
| Score | 50 per note, 100 per double. Multiplier 1x to 4x, rising every 10 notes of combo. A double adds 1 to the combo | Same as Clone Hero |
| Note speed | Lead time of 1.5 s by default, adjustable from 0.6 to 2.5 s, whatever the tempo | Plays the same on any window size, and never affects judging |
| Hand figure | A neon hand drawn around the tracked joints that moves with the player. No camera picture | Shows what the game sees without the distraction of video |
| Songs | Stay in the browser (IndexedDB), never uploaded | No backend, and no rights problem from hosting other people's music |
| Test page | Kept as a separate page | Still needed to tune detection and compare changes |

## Steps

Each step gets its own commits, tests, and a check by you before the next one starts.

### 0. Baseline (done)
Prototype and plan in Git.

### 1. Split the input from the test page
Move camera, model and pinch detection behind one small interface that emits "press" and "release" with a time. The test page and the game both use it. Automated tests use the drawn-hand camera or feed scripted presses straight in.

Move the model to a Web Worker: in the test runs it cost 22 to 37 display frames per second on the main thread. Rename the code's `Note` type, which means a finger or pair, so that "note" only means the thing that falls.

**Done when:** the test page behaves as before, an empty game page reacts to pinches, and the model no longer causes dropped display frames.

### 2. Song clock and chart format
Define the chart format: title, audio file, offset, tempo changes, and notes with time, finger or double, and length per difficulty. Charts name fingers, not columns. Add a validator with clear errors, and playback with pause and resume.

The demo song is Beethoven's "Ode to Joy", generated in code, so there is nothing to license. It is easy: about 60 seconds at 100 BPM, one note every two beats, then one per beat, with a few index + middle doubles near the end.

**Done when:** the demo song plays, and the clock is correct after pausing.

### 3. Falling notes
Draw the lanes, notes, doubles and hit line from the song clock, with adjustable note speed. With one hand, the four lanes are centred, the score is on the left and the hand figure is at the bottom right, never over the lanes. A pinched fingertip lights up in its lane's colour. When the hand is out of view, "Show your hand" takes its place.

**Done when:** notes cross the hit line on the beat, at the display's full frame rate, and the hand figure follows the player's.

### 4. Judging and score: first playable version
Pinch mode with the right hand. Match presses to notes using the rules above, with combo, multiplier and score. The song always plays to the end, then shows score, notes hit and longest combo. Pure logic, fully unit tested.

**Done when:** you can play the demo song with one hand and get a score. **We decide here whether it is fun, and whether the delay feels acceptable with music, before building more.**

### 5. Calibration
A short tap-along screen that measures the player's offset and saves it per camera and audio device. Per-finger thresholds if ring or pinky needs them.

**Done when:** on-time pinches average within 10 ms of zero.

### 6. Full game flow
Song select, countdown, pause, results, retry, saved high scores. Pause automatically when the camera disconnects or the hands stay out of view. Decide whether playing badly can end a song early.

**Done when:** someone new can start and finish a song without help.

### 7. Holds and difficulty
Held notes (with tolerance for brief tracking loss), and Easy, Medium and Hard charts. Easy uses only the fingers that test best.

**Done when:** the demo song is playable at all three levels.

### 8. Two hands
Eight lanes, two-hand charts, and handling of crossed or swapped hands. The score moves to the middle, with each hand figure on its own side.

**Done when:** both hands score as accurately as one hand does alone, within a few percent.

### 9. Strum mode
One hand holds a pinch and the other presses the space bar for each stroke. Pinching without a stroke never breaks the combo.

**Done when:** the demo song is playable in both modes.

### 10. Your own songs
Import an audio file, then a chart in the game's format or a Clone Hero `.chart` file. That format has five frets, so its notes must be mapped to four lanes. Then a simple editor: play the song, pinch the notes, adjust, save, export.

**Done when:** you can go from an MP3 to a playable song without leaving the game.

### 11. Release
Safari check, loading states, sound and visual polish including lanes in perspective, privacy notice, public hosting.

**Done when:** a friend can play from a link.

## Not planned
Accounts, multiplayer, online leaderboards, a song store, phones, native apps.

## Test results

Right hand accuracy and one timing run, 23 December 2026, on the built-in 30 fps camera:

| Measure | Result |
|---|---|
| Correct finger | 34 of 40. In the 5 misses no fingertip came near the thumb |
| Timing | Median -3 ms, spread (SD) 30 ms, including the player's own error |
| Matched pinches inside a 70 ms window | 36 of 37 |
| Model time, p95 | 34.5 and 31.8 ms. The brief's limit is 33 ms |
| Lost display frames | 22 to 29 per second |

Right hand accuracy with doubles, same day and camera, at 1280 x 720:

| Measure | Result |
|---|---|
| Single fingers | 34 of 40 |
| Index + middle | 9 of 10 |
| Ring + pinky | 5 of 10. In 3 of the failures no pinch was made, 1 was an index pinch corrected late, and in 1 the pinky never closed |
| Gap between the two fingers of a double | Same camera frame, or one frame apart (about 33 ms), in all 14 correct doubles |
| Single pinches read as doubles | None |
| Model time, p95 | 26.6 ms |
| Lost display frames | 37 per second. Since moving the model to a Web Worker: 0 |

So timing a double on its second finger is fair.

Still to test:

- **Ring + pinky:** whether it stays hard in a song, where the next note is visible in advance.
- **Delay from contact to light:** it felt fine but was not measured. We judge it with music at the end of step 4. If it feels late, measure it in slow motion and use the table in [test-brief.md](test-brief.md).
