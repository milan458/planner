# Dayline

A private health dashboard for your own watch, ring or band. It runs on your computer, keeps everything there, and updates by itself every hour.

## Start

You need Node 22.13 or newer from [nodejs.org](https://nodejs.org). Put this folder directly inside your home folder, not on the Desktop, in Documents or in a cloud folder. Then, in a terminal in this folder:

```bash
npm install
```

```bash
npm run build
```

```bash
npm run start
```

Open http://127.0.0.1:4321. It shows sample data until you connect a device.

## Connect your device

Run one of these. Each one tells you what to do, and you always sign in on the brand's own page.

| Device | Command | You need |
| --- | --- | --- |
| WHOOP | `npm run connect whoop` | A free app on WHOOP's developer page. The command walks you through it |
| Garmin | `npm run connect garmin` | A personal API key from Garmin. It lasts up to a year |
| COROS | `npm run connect coros` | Your COROS sign-in |
| Apple Watch | `npm run connect apple` | The Health Auto Export app, with its paid plan |
| Oura | `npm run connect oura` | The same app, with Oura writing to Apple Health |

It loads your last 12 months, then shows the last 3 days so you can compare them with your watch app. Do compare them. If a number differs, trust the watch app and report the difference.

## Look back

- **Trends** shows HRV, resting heart rate, sleep, readiness, steps and training over 1, 3 or 12 months.
- **Sleep** shows each night's stages, how much your bedtime moves, and how far you are from your goal this week. Pick any night.
- **Review** sums up a week: what stood out, planned against done, and one thing to try. It opens on the last finished week, or on Sunday, the one ending that day.
- **Check-in** has a row of days at the top. Pick one to see it, or to fill in a day you forgot, up to a year back.

## Plan and body

- **Plan** builds a running plan, a strength plan, or both from a few questions. You see every session first. Nothing goes on your Calendar until you press **Use this plan**.
- On the **Calendar**, a strength day lists its exercises. Log what you did, and the next weights follow from it. Any session can be moved or removed.
- After missed sessions or poor sleep, Plan offers an easier week. You decide.
- **Body** keeps your weight and works out your BMI. You type the weight in, since no scale is read yet.

Plans are general advice, not medical advice.

## Your own calendar (optional)

**Show it in Dayline.** On **Sources**, under "Your calendar", follow the steps for Google, Outlook or Apple to copy your calendar's link. Then press **Use copied link**, or run `npm run connect calendar`. Your events appear on the Calendar screen, with a warning when one overlaps a workout. Dayline reads them at each sync and never changes them.

Anyone with that link can read your calendar, so it is kept in the private file. Apple has no private link: the calendar has to be public to whoever has its link.

**Put your plan in your calendar.** On **Calendar** or **Plan**, save the plan as a calendar file and import it. The file does not update itself. Import it into a separate calendar, so you can clear that one and import again after the plan changes.

## Add an assistant (optional)

An AI you already use can do three things. Dayline works fully without one.

- **Add or move:** on Today, write "yoga Thursday 6 pm" or "move tomorrow's run to Saturday". It is done at once, with an **Undo** button.
- **Ask:** on Today, write "how did I sleep last week?". The AI works out the question, and Dayline looks up the numbers.
- **Change a plan:** on Plan, write "I am away next week".

Choose one on the **Sources** screen, or type one of these in the Dayline folder:

| Command | Uses |
| --- | --- |
| `npm run connect claude` | The Claude Code app, signed in on this computer |
| `npm run connect codex` | The Codex app, signed in on this computer |
| `npm run connect local` | A model in Ollama or LM Studio. Nothing leaves your computer. Pick one with `npm run connect local -- --model NAME` |
| `npm run connect gemini` | A key from Google AI Studio |
| `npm run connect other` | Any service with an OpenAI-style address |

It is asked only when you press **Ask**. It gets what you wrote and what is planned. It never gets your name or your health readings. Dayline checks every change and refuses unsafe ones, and you see the result before you use it. [How each one is connected](docs/assistant.md).

## Let it run by itself

```bash
npm run schedule
```

This syncs every hour and starts the dashboard when you sign in, on Mac and Windows. If the computer was asleep, it catches up when it wakes. `npm run unschedule` turns it off. After you update or move Dayline, run `npm run build` and `npm run schedule` again.

## Commands

| Command | What it does |
| --- | --- |
| `npm run sync` | Fetches new readings now |
| `npm run routes` | Fetches GPS routes now and says what happened to them |
| `npm run check` | Prints the last 3 days as stored |
| `npm run doctor` | Finds problems and says how to fix them |

## If something is wrong

Run `npm run doctor` first. A sync that fails never removes data, and the next one catches up. The log is in `~/.dayline/logs/sync.log`.

## Your data

Everything is in `.dayline` in your home folder. Nothing is uploaded, and there are no analytics.

- `dayline.sqlite` holds your readings, check-ins and plan.
- `secrets.json` holds your sign-ins, readable only by you. On Windows it is limited to your account.
- `backups` holds one copy a day, for the last 7 days the computer was on.

Two things leave the computer: requests to the brand you connected, and requests for the map. When you open a route, OpenFreeMap, which draws it, sees which area you are looking at.

**To restore a backup:** run `npm run unschedule` and close any window running Dayline. In `.dayline`, move `dayline.sqlite` somewhere safe, along with `dayline.sqlite-wal` and `dayline.sqlite-shm` if they are there. Copy the backup you want into their place and name it `dayline.sqlite`. Then run `npm run doctor` and `npm run schedule`.

## Good to know

- Readiness, load, energy, recovery and caffeine are estimates made here. They will not match a brand's own scores. This is general fitness information, not medical advice.
- HRV comes from one device only, because brands measure it differently.
- Dayline is for your own data. Garmin's personal key is not for commercial use.
- Garmin and COROS routes are read with `@garmin/fitsdk`, which has Garmin's own licence. Read it before you sell or share a product built on this.

## For developers

`npm run kit` packs the version people install into `dist/`, from the files in `kit/`. Then `npm run typecheck`, `npm run test:sync` (connections, against stand-in servers) and `npm test` (screens, in a browser). How each brand is read, and where that differs from the first spec, is in [docs/sources.md](docs/sources.md).
