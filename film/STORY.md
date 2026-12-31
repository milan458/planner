# Dayline film

31.5 seconds, 30 frames a second, in two shapes: 1920 × 1080, and 1080 × 1920 for a phone. Photographs of places, the
voice, the music and the small sounds are made with AI. The app is not: every screen is a real capture of Dayline with
sample data, placed into the photographs. The last frame says so.

| Beat | Time | We see | Voice |
| --- | --- | --- | --- |
| Problem | 0 to 2.5 | A watch on a bedside table at dawn | Your watch knows how you slept. |
| Problem | 2.5 to 5 | A paper plan taped up by the running shoes | Your training plan doesn't. |
| Meet | 5 to 9 | A laptop by a window; the camera goes into the Today screen | This is Dayline. Your whole day, on one screen. |
| How | 9 to 13 | The Sleep card, then the Energy line draws itself | It turns last night's sleep into today's energy. |
| How | 13 to 15 | "Good to go." and Readiness, as the music opens up | None |
| How | 15 to 18 | A runner, with today's session | So you know how hard to go. |
| Proof | 18 to 25.5 | The route map, the nights, the plan maker, then the laptop at home in the evening | Runs, sleep, plans. All on your own Mac. |
| Ask | 25.5 to 31.5 | A quiet moment, then a lake after sunset, the name, the line, the address | Dayline. See your day. Keep your data. |

The music runs at 120 beats a minute and every cut is on a beat, about 0.2 seconds before its line. Every move uses one
easing. A slide takes 0.4 seconds. In the phone version nothing that matters is in the top 250 or bottom 340 pixels.

`cut/cut.js` is the edit, `cut/plates` the photographs, `cut/screens` the app, `cut/sound.py` the sound mix.

```bash
node film/cut/shoot.mjs wide.mp4
TALL=1 node film/cut/shoot.mjs tall.mp4
python3 film/cut/sound.py sound.wav
ffmpeg -i wide.mp4 -i sound.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart dayline-film.mp4
```
