# First playable version: play one song with one hand

Status: ready-for-agent

Covers steps 1 to 4 of `PLAN.md`. Terms are defined in `GLOSSARY.md`.

## Problem Statement

I have a page that proves a webcam can see me touch my thumb to a finger, but nothing to play. I can't tell whether pinching along to music is fun, or whether the delay between my pinch and the screen's reaction is acceptable, because both only show up in a real song. In my test runs the hand model also cost the display 22 to 37 frames per second, so falling notes would stutter if they were added to the page as it is.

## Solution

A game page where I hold up my right hand, start a song, and pinch the matching finger as each note reaches the hit line. Four flat lanes sit in the centre, the score is on the left, and an illustrated hand at the bottom right moves as mine does. Notes are hit or missed, hits build a combo and multiplier, and stray strokes break the combo. The song always plays to the end and then shows my score, notes hit and longest combo. Movement stays smooth because the hand model no longer runs where the page is drawn.

This is where we decide whether the game is fun before building more.

## User Stories

### Getting started

1. As a player, I want a game page separate from the test page, so that I can play without seeing measurement tools.
2. As a player, I want links between the game page and the test page, so that I can check detection when something feels wrong.
3. As a player, I want to see that the camera and hand model are loading, so that I know the game isn't stuck.
4. As a player, I want a clear message when the camera is blocked, missing or in use, so that I know how to fix it.
5. As a player, I want to try the camera again without reloading, so that fixing a permission is quick.
6. As a player, I want to start the song with a button once everything is ready, so that no notes fall before I can play.
7. As a player, I want a lead-in before the first note reaches the hit line, so that I have time to raise my hand.
8. As a player, I want my video to stay on my machine, so that I can play without privacy worries.

### Playing with my hand

9. As a player, I want each finger of my right hand to play its own lane, so that what I do matches what I see.
10. As a player, I want lanes to run index to pinky from left to right, so that they match my mirrored hand.
11. As a player, I want to play with pinches alone, so that I need no controller or keyboard.
12. As a player, I want my lane to light up as soon as a pinch is detected, so that I know the game saw it.
13. As a player, I want a held pinch to count once, so that holding never causes extra strokes.
14. As a player, I want my left hand to be ignored, so that having it in view never costs me anything.

### Seeing my hand

15. As a player, I want an illustrated hand that moves with mine, so that I can see what the game sees without watching video of myself.
16. As a player, I want the hand figure mirrored, so that it moves the way my hand appears to me.
17. As a player, I want a pinched fingertip to light up in its lane's colour, so that I learn which finger plays which lane.
18. As a player, I want "Show your hand" in place of the hand figure when my hand is out of view, so that I know why nothing registers.
19. As a player, I want the hand figure beside the lanes and never over them, so that it can't hide a note.

### Falling notes

20. As a player, I want notes to reach the hit line exactly on the beat, so that I can play by ear and by eye.
21. As a player, I want notes to move smoothly at my display's full frame rate, so that I can judge their timing.
22. As a player, I want each lane to have its own colour (green, red, yellow, blue from index to pinky), so that I can read notes quickly.
23. As a player, I want a double drawn as one joined note across its two lanes, so that I can tell it from two single notes.
24. As a player, I want notes to be visible for 1.5 seconds by default, so that I have time to react.
25. As a player, I want to set the note speed between 0.6 and 2.5 seconds of lead time before starting, so that the game suits my level.
26. As a player, I want note speed to leave judging unchanged, so that choosing a comfortable speed is never a disadvantage.
27. As a player, I want the same lead time in any window size, so that resizing doesn't make the game harder.
28. As a player, I want the game to stay sharp and correctly laid out when I resize the window, so that it always looks right.

### Judging

29. As a player, I want a pinch within 70 ms either side of a note to hit it, so that small timing errors are forgiven.
30. As a player, I want my pinch timed from the camera frame that shows it, so that model delay doesn't make me late.
31. As a player, I want an on-time pinch to count even when its result arrives late, so that I never see a miss for a note I played correctly.
32. As a player, I want hits and misses to look clearly different, so that I know how I'm doing without reading numbers.
33. As a player, I want a double to need both fingers down inside the window, so that it is a real challenge.
34. As a player, I want the first finger of a double to light its lane immediately, so that the game still feels responsive.
35. As a player, I want half a double to be a miss worth nothing, so that the rule is easy to understand.
36. As a player, I want a pinch that hits no note to break my combo without costing points, so that accuracy matters but one slip isn't a disaster.
37. As a player, I want a pinch when no note is near to break my combo too, so that pinching constantly doesn't pay.
38. As a player, I want a pinch for a slightly later note to hit it when I skipped the one before, so that one slip costs one note.

### Score

39. As a player, I want 50 points per note and 100 per double, so that harder notes are worth more.
40. As a player, I want my multiplier to rise every 10 notes of combo, up to 4x, so that consistent play is rewarded.
41. As a player, I want a miss or stray stroke to reset my combo and multiplier, so that a long combo means something.
42. As a player, I want to see score, combo and multiplier while I play, so that I know what is at stake.

### The song

43. As a player, I want an easy song I already know, so that I can concentrate on pinching.
44. As a player, I want the song to start with widely spaced single notes, then one per beat, then a few doubles, so that I learn as I go.
45. As a player, I want to pause and resume, so that an interruption doesn't ruin the song.
46. As a player, I want notes and music to stay together after a pause, so that the rest of the song is fair.
47. As a player, I want pinches made while paused to be ignored, so that I can relax my hand.
48. As a player, I want the song to play to the end however badly I do, so that I can judge the game properly.
49. As a player, I want to see my score, notes hit and longest combo at the end, so that I know how I did.
50. As a player, I want to start again from the results, so that I can try to improve.

### Building and tuning

51. As the developer, I want the test page to behave as before after the split, so that I can still compare detection changes.
52. As the developer, I want both pages to use the same input code, so that test results describe the game.
53. As the developer, I want the test page to report display frames lost with the model off the main thread, so that I can confirm the fix on my MacBook.
54. As the developer, I want chart mistakes reported with their location and reason, all at once, so that I can fix a chart quickly.
55. As the developer, I want charts to name fingers rather than columns, so that a later left-hand layout needs no new charts.
56. As the developer, I want judging and scoring free of camera and page code, so that every rule can be tested quickly and exactly.
57. As the developer, I want timing values such as the hit window kept as named constants, so that I can tune them after calibration.

## Implementation Decisions

### Hand input (step 1)

- One **hand input** module owns the camera, hand model and pinch detector. Both pages use it. It reports:
  - **presses and releases**, each with hand, finger and frame time;
  - the **hand's joints** for each processed frame, or that no hand is visible;
  - the **time up to which input is complete**, meaning the time of the newest processed frame;
  - loading, ready and error states, and performance measurements.
- A **press** means a finger went down. In Pinch mode, each press is a stroke, except that the two presses of a double make one stroke.
- The hand model runs in a **Web Worker**. At most one frame is being processed and only the newest waiting frame is kept, so no queue can build up. Each frame carries its own capture time to its result.
- If the GPU is unavailable, the worker falls back to the CPU as today. If the worker itself fails to start, the page shows an error rather than quietly running on the main thread.
- **Known risk, tackle first:** confirm that the pinned MediaPipe version loads in a worker in both the development server and the production build, using local files under the existing Content-Security-Policy. Check the MediaPipe documentation. The generated asset set may need another file, which means changing the setup script and not the generated folder.
- Pinch rules and thresholds do not change.
- The code's `Note` type becomes `Fingering`, meaning a finger or supported pair. "Note" is then free for the thing that falls. The test export uses the new name, records where the model ran, and gets a new schema version.
- The game has its own page. The test page keeps its current address. Both carry the Content-Security-Policy.

### Song clock and chart (step 2)

- The **song clock** gives the song position that is currently audible, taking audio output latency into account, and converts between song time and the clock used for camera frames. The metronome already solves this with a median of repeated samples; reuse that approach and start sampling afresh after a pause.
- Notes, judging and drawing all use this clock. Nothing keeps its own running time.
- A **chart** is JSON with a title, audio source, offset, tempo changes, and a list of notes per difficulty. Each note has a position in **beats**, a fingering and a length. Beats keep charts readable and make tempo changes simple. Lengths are stored but have no effect yet.
- The **chart validator** returns either a usable chart, with note times worked out, or every error found, each with its location. It rejects at least: missing fields, unknown fingers, unsupported pairs, notes out of order, two notes at the same moment, negative positions or lengths, tempos that are not above zero, and a missing starting tempo.
- The **demo song** is Beethoven's "Ode to Joy", synthesised in code at 100 BPM for about 60 seconds. It has one difficulty: one note every two beats, then one per beat, with a few doubles near the end. Those doubles are all index + middle, the pair that tested best. Charted notes fall on melody notes. No two are closer than one beat.

### Drawing (step 3)

- Canvas 2D, redrawn on every display frame. A note's position depends only on the song clock and lead time.
- Lead time is 1.5 seconds by default, adjustable from 0.6 to 2.5 before the song starts.
- Four flat lanes are centred, with the hit line near the bottom, the score on the left and the hand figure at the bottom right. Nothing overlaps the lanes at supported window sizes.
- The **hand figure** is a filled, illustrated hand (palm, fingers and thumb) built around the 21 tracked joints of the right hand. It is mirrored and keeps the camera's proportions. It is not a line skeleton, and no camera picture is shown.
- "Show your hand" appears after the hand has been out of view for 1 second, as on the test page.
- Feedback is visual only. There are no hit sounds.

### Judging and score (step 4)

- One pure **game** module takes a chart, presses and releases in song time, and the time up to which input is complete. It gives back each note's state, score, combo, multiplier, longest combo and the events the page should show.
- **Hit window:** 70 ms either side, inclusive. There are no grades inside it.
- **Matching:** a press goes to the earliest unjudged note that uses that finger and whose window contains the press. If none exists, the stroke is stray.
- **Doubles:**
  - The first matching press marks that finger as down and is not stray.
  - The note is hit, and timed, when the second finger is pressed inside the window while the first is still down.
  - A first finger pressed before the window opens is a stray stroke, and the double can't be completed without pressing it again.
  - If the window passes with one finger down, the note is one miss, with no additional stray stroke.
  - A second finger that joins a single note is a stray stroke.
- **Skipped notes:** when a press hits a later note, earlier unjudged notes become misses first. The combo is therefore 1 after that hit. This rule is provisional.
- **Misses:** a note is missed once input is complete past the end of its window. If no frames arrive for 500 ms, the song clock decides instead, so a stopped camera can't freeze the game.
- **Score:** 50 per note and 100 per double, times the multiplier. The multiplier is 1x for a combo of 0 to 9, 2x for 10 to 19, 3x for 20 to 29, and 4x from 30. A hit raises the combo first and then scores, so the 10th hit in a row earns 2x. A double adds 1 to the combo.
- **Stray strokes and misses** reset the combo to 0 and never remove points.
- The player's calibration offset exists as an input and is 0 until step 5.
- Pausing is an on-screen button. There are no gameplay keys.

## Testing Decisions

A good test checks what a player or caller can observe: what appears, what counts as a hit, what the score is. It doesn't check private state or how a module is arranged inside, so it should survive a rewrite of the internals.

**Two seams carry the feature:**

1. **The whole page in Chrome, with a simulated camera hand.** This seam already exists: the end-to-end tests replace the camera with a drawn hand and run the real model.
   - The existing test-page tests must still pass, changed only where names changed.
   - Game page: a scripted player performs the demo song from start to results and hits most notes; the hand figure appears, and "Show your hand" replaces it when the hand is removed; pausing and resuming keeps notes and music together; camera errors are explained; nothing leaves the machine.
   - The scripted player follows a visible song progress indicator, so no test-only hook is needed.
   - Screenshots cover the start, play and results screens at more than one window size.
2. **The pure game module, with a chart and scripted presses.** This is a new seam. It checks exact timing that a real camera can't produce reliably.
   - Both edges of the hit window, and just outside them.
   - Doubles in either finger order, half doubles, early first fingers, and a finger released too soon.
   - Stray strokes with and without a note nearby, a joining finger on a single, and skipped notes.
   - Late-arriving presses, and a camera that stops.
   - Combo and multiplier at each threshold, and the exact score of a perfect run of the demo song.

The chart validator is a pure function and gets direct unit tests, including one that the demo chart is valid. The existing pinch and scoring unit tests are the model for all of these.

End-to-end tests should not assert exact hit counts or frame rates, because browsers sharing the GPU distort both.

**Only the user can check on a real hand:**

- Step 1: fewer than 1 lost display frame per second on the MacBook. This target is proposed here, not agreed earlier.
- Step 3: notes look smooth and land on the beat, and the hand figure follows naturally.
- Step 4: whether it is fun, and whether the delay is acceptable with music.

## Out of Scope

- Strum mode, two hands, and a left-hand option
- Keyboard play
- Calibration and per-finger thresholds
- Held notes and further difficulty levels
- Failing a song
- Song select, countdown after a pause, saved scores and saved settings
- Pausing automatically when the camera or hand is lost
- Importing songs or charts, and the editor
- Lanes in perspective, and wider visual polish
- Safari

## Further Notes

- **Doubles were tested on the user's right hand.** In all 14 correct doubles, both fingers landed in the same camera frame or one frame apart, so timing a double on its second finger is fair. No single pinch was read as a double. Index + middle scored 9 of 10 and ring + pinky 5 of 10, mostly because no pinch was made.
- **Delay from contact to light was never measured.** It felt fine. If it feels late with music, measure it in slow motion and follow the table in `test-brief.md`.
- **Why 70 ms:** Clone Hero does not publish its window, so this comes from YARG, a similar open-source game. In the user's timing run, 36 of 37 matched pinches fell inside it. The camera runs at 30 fps, so it times a pinch only to within about 33 ms.
- Each step ends with a check by the user before the next begins.
