# Dayline film

31 seconds, 1920 × 1080, 30 frames a second. Built in code with three.js: no 3D software and no video generator.
The hero is the sun from Dayline's icon, a glossy cream ball. It's in every scene and starts what happens next.
Every number is from the same sample day in the app, so the desk, the cards and the screens agree.

| Beat | Time | We see | The ball | Camera | Title | Voice |
| --- | --- | --- | --- | --- | --- | --- |
| Problem | 0 to 6 | A desk at sunrise: a watch, a paper plan, a calendar. Each one speaks up | Rolls in, lands on the watch, hops off | From above, slowly in | Three places. One question. | Your watch knows how you slept. Your training plan doesn't. |
| Meet | 6 to 11 | A laptop, then the real Today screen, close enough to read | Rises behind it, wakes it, sits on the lid | Straight in | None | This is Dayline. Your whole day, on one screen. |
| How | 11 to 16 | 17 columns, 6 AM to 10 PM: the app's Energy numbers. Then the real card | Hops hour by hour to the peak | Slow drift right | Last night, then today | It turns last night's sleep into today's energy. |
| How | 16 to 20.5 | The app's own answer, in giant letters, with the real Readiness and session cards | Lands as the full stop | Back and down | None | So you know how hard to go. |
| Proof | 20.5 to 25.5 | Three real cards, close enough to read, turn over as they're named. Five more screens behind. All of it flies into one Mac | Lands on each card to turn it, then jumps onto the Mac | Level, then down and in | Kept on your Mac | Runs, sleep, plans. All on your own Mac. |
| Ask | 25.5 to 31 | Night. The name, the line, the address. Still for over two seconds | Drops, and the name comes out of it | Almost still | None | Dayline. See your day. Keep your data. |

The film is one day, so every scene is a real place at its own hour. All of it is drawn in `src/places.js`; nothing is downloaded.

| Scene | Hour | Place | What moves behind |
| --- | --- | --- | --- |
| Problem | Dawn | An oak desk with a felt mat, by a window | The shadow of a branch, a leaf |
| Meet | Morning | A table under a big window, hills outside | A plant, leaf shadows on the wall |
| How | Noon | Cream hills and trees under a wide sky | The camera, so near and far slide apart |
| Answer | Golden hour | The start gantry of a running track | The camera |
| Proof | Evening | A shelf and a desk at home, sunset outside | Plants |
| Ask | Night | A still lake with stars | The reflections |

The voice is 49 words in 31 seconds. Cuts land about a fifth of a second before their line. Music at 120 beats a minute, with a quiet
moment before the last drop. One easing for every move (`ease` in `src/kit.js`), apart from the ball, which falls and
bounces.

`node stills.mjs OUT SAMPLES time time …` draws single frames. `glyphs.py` makes the letter outlines from the app's font.
