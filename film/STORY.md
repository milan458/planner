# Dayline film

31.6 seconds, 1920 × 1080, 30 frames a second. Photographs of real-looking places, made with AI, and real Dayline screens
with sample data, cut together with fast slides. No screen text or number comes from AI: the app is captured, then
placed into the photographs. The last frame says so.

| Beat | Time | We see | Label | Voice |
| --- | --- | --- | --- | --- |
| Problem | 0 to 2.6 | A watch on a bedside table at dawn | Your watch knows how you slept | Your watch knows how you slept. |
| Problem | 2.6 to 5 | A paper plan taped up by the running shoes | Your training plan doesn’t | Your training plan doesn't. |
| Meet | 5 to 9.4 | A laptop by a window; the camera goes into the Today screen | This is Dayline | This is Dayline. Your whole day, on one screen. |
| How | 9.4 to 14.6 | The Sleep card, then the Energy line draws itself | Last night’s sleep, Today’s energy | It turns last night's sleep into today's energy. |
| How | 14.6 to 20.2 | "Good to go." and Readiness, then a runner with today's session | So you know how hard to go | So you know how hard to go. |
| Proof | 20.2 to 27.2 | The route map, the nights, the plan maker, then the laptop at home in the evening | Runs, Sleep, Plans, All on your own Mac | Runs, sleep, plans. All on your own Mac. |
| Ask | 27.2 to 31.6 | A lake after sunset, the name, the line, the address | None | Dayline. See your day. Keep your data. |

The voice is 49 words. Every move uses one easing. A slide takes 0.4 seconds and is centred on its cut.

`cut/cut.js` is the edit, `cut/plates` the photographs, `cut/screens` the app.
`node cut/shoot.mjs OUT time time …` takes single frames and `node cut/shoot.mjs OUT.mp4` renders the film without sound.
