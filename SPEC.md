# Dayline health dashboard build spec

30 Dec 2026 · @Milan

## What to build

Dayline is a personal health and training dashboard that runs on the user’s own computer, connects to their smartwatch, fitness band or ring, and updates itself every hour. It has a dark “night” look and six screens. It is built in two parts: the dashboard on sample data first, then the device connections. “Dayline” is a working name and has not been checked for existing apps or trademarks.

This is a different product from the Dayline planner in the earlier planner spec. They share a name and a visual family for now.

| In scope | Out of scope |
| --- | --- |
| Today, Check-in, Training, Routes, Calendar, Sources screens | Cloud accounts, hosting, payments |
| Connections to WHOOP, Garmin, COROS, Apple Health and Oura | Strava as a data source |
| Hourly sync that keeps running after a restart, with no AI running | A native Mac or phone app |
| A demo mode on sample data, for filming | The other five themes from the Check-in prototype |
| Check-in inputs saved on the computer | Medical advice or diagnosis of any kind |
| One theme, Night, plus the showcase view | Putting the dashboard on the public internet |

Every screen shows a “Sample data” chip in demo mode and an “Updated” time on real data.

## Reference files

Two working prototypes define the look and behaviour. Treat them as the visual source of truth and rebuild them as components; do not paste their code in as is.

| File | What it defines |
| --- | --- |
| `reference/today/index.html` | The Night look, the app shell, the Today screen, the showcase tilt |
| `reference/today/session.jpg` | The photo on the session card, 1280 x 720 |
| `reference/checkin/index.html` | Check-in behaviour and the 3D glass, shaker and pills. Use its Midnight theme as the closest match to Night |

The same prototypes are viewable at [Dayline Today, night](https://claude.ai/artifact/P92ateqb1c2NtV7TLfYHjp) and [Check-in, five themes](https://claude.ai/artifact/1fRWjLo2aYdaMqrQaNPYDJ).

The design is original. Do not copy the layout, wording, palette or name of any other company’s dashboard, including ones used as inspiration.

## Stack and project structure

| Layer | Choice |
| --- | --- |
| Framework | Next.js, App Router, TypeScript, served on 127.0.0.1 only |
| Styling | Tailwind CSS v4, with the tokens below as CSS variables |
| Motion | GSAP for entrances and number changes |
| 3D | Three.js, only on Check-in, loaded lazily |
| Charts | Hand-written SVG components, no chart library |
| Database | One local SQLite file |
| Sync | A `sync` command in TypeScript. Use another language only where a brand’s official client requires it |
| Schedule | LaunchAgent on Mac, Task Scheduler on Windows |
| Secrets | A private file readable only by the user, kept out of git |
| Fonts | Inter Tight for headings and numbers, Inter for body, self-hosted |
| Tests | Playwright: one screenshot per screen plus a no-console-errors check |

```
app/(dash)/layout.tsx        shell: sidebar, top bar, light sources
app/(dash)/today/page.tsx    one folder per screen
components/ui/               Card, Chip, Button, Ring, Slider
components/charts/           EnergyChart, Sparkline, Bars, SleepDial
components/three/            Vessel, Pills (client only)
lib/data/sample.ts           demo data, typed
lib/db/                      SQLite schema and queries
lib/metrics/                 normal range, load, fitness, readiness
sync/sources/                one adapter per brand
sync/cli.ts                  connect, sync, doctor commands
reference/                   the two prototypes, read only
```

## Design tokens

The look is a near-black stage lit by one cobalt light, with cream as the only bright accent. Values are taken from `reference/today/index.html`.

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#05070F` | Page ground |
| `--panel` | `rgba(10,13,24,.74)` | Card fill |
| `--line` | `rgba(255,255,255,.09)` | Card and chip borders |
| `--ink` | `#F3F5FA` | Text |
| `--mut` | `rgba(243,245,250,.68)` | Secondary text |
| `--cream` | `#F4E3B5` | Primary accent: buttons, peak marker, active bars |
| `--blue` | `#4C7DFF` | Data, glows, the active nav item |
| `--mint` | `#53E0B5` | “In range” and good states |
| `--amber` | `#F2A541` | The sun marker and warnings |

- **Type.** Inter Tight 500 for headings and numbers with -0.02em tracking and tabular figures. Inter 400 and 500 for body at 14 px. Small labels are 11 to 12 px and never below 4.5:1 contrast.
- **Shape.** Cards 22 px radius, app window 30 px, chips and buttons fully round.
- **Depth.** Cards carry a 1 px top inner highlight and a soft 24 px drop shadow. No coloured halos on cards.
- **Light.** Three fixed blurred fields behind the window: cobalt top right, violet bottom left, faint cream centre. They drift over 17 to 28 seconds.
- **Colour discipline.** Blue is for data, cream for the one thing to notice, mint for good, amber for now and for warnings. Nothing else gets colour.

## App shell and shared components

The whole app sits inside one glass window, 1440 px at most, with a 228 px sidebar and a 12-column card grid with 14 px gaps.

- **Sidebar.** Brand mark, six nav items as real links, and a profile card at the bottom showing the last sync time. The active item has a blue gradient fill and border.
- **Top bar.** Date chip, data-state chip, a one-sentence headline per screen, and the Showcase button on the right.
- **Headline pattern.** Two clauses: a short verdict in full ink, then the supporting fact in muted ink. Example: “Good to go. 5 points over your usual.”

| Component | Notes |
| --- | --- |
| `Card` | Label row with an optional right-side note, then content. No nested cards |
| `Chip` | Small pill for dates, states and stats |
| `Button` | Cream primary and a ghost variant, both at least 44 px tall |
| `Ring` | SVG arc with gradient stroke, glow and a tick ring. Animates from zero |
| `EnergyChart` | Smooth line, gradient fill, dashed forecast, peak tag, pointer crosshair |
| `Sparkline`, `Bars` | Small trend charts with an optional normal-range band |
| `SleepDial` | Ring split into deep, REM and light arcs |
| `Slider` | Styled range input with a visible thumb and focus ring |

## Screens

Six screens. Each figure has one home screen, and Today repeats a figure only as a small summary.

| Screen | Cards | Notes |
| --- | --- | --- |
| Today | Readiness ring with four sub-scores, Energy through the day, HRV, Resting HR, Today’s session, Sleep dial, Water, Steps | Built in `reference/today`. Match it |
| Check-in | Water, Tonight (bedtime dial), Energy, Supplements, Protein, Caffeine, Tomorrow estimate | Behaviour in `reference/checkin`. Restyle to Night |
| Training | Muscle activity figure front and back, Recovery by muscle group, Fitness and fatigue, Training load, Effort mix, Recent sessions | Label muscle data as an estimate from workout type |
| Routes | Map coloured by pace, Elevation, Run stats, Splits, Run picker | Only shown when GPS data exists. Keep the map credit visible |
| Calendar | Month grid with planned and done sessions, Month distance, Day detail | A run day shows its map and stats. A strength day shows sets, reps and weight, typed in by the user |
| Sources | One row per connection: last successful update, newest reading, one-line fix, Reconnect button | See Device connections |

Check-in rules:

- Typing a number must always work, alongside any tap or drag control.
- Three daily goals drive the headline: water target, protein target, all supplements taken.
- The caffeine curve uses a 5 hour half-life and reads bedtime from the Tonight dial.
- The Tomorrow figure is labelled an estimate.

Routes needs a real map. Use MapLibre with OpenStreetMap tiles and keep the credit visible. Street imagery stays off unless the user turns it on.

## Motion and interaction

Each screen gets one authored entrance and otherwise moves only in response to the user.

- **Entrance.** Cards rise 24 px and sharpen from a 10 px blur, staggered by 0.05 s, with an exponential ease-out over 0.9 s. Then rings and chart lines draw.
- **Numbers.** A changed figure counts to its new value over 0.7 s.
- **Charts.** Every chart responds to the pointer with a crosshair and a value label.
- **3D objects.** The water glass and shaker fill with a short elastic settle and lean slightly toward the pointer. Pills hop and spin when taken.
- **Showcase view.** A button tilts the whole window for presentation shots and tilts it back. It is a view only and changes no data.
- **Zoom.** Pressing Z over a card enlarges it, and Esc returns.
- **Reduced motion.** With the system setting on, nothing animates: values and positions appear in their final state.
- **No 3D fallback.** If WebGL is unavailable, Check-in shows flat drawings of the same objects and every control still works.

## Data model and derived metrics

All data lives in one local SQLite file, with each brand’s values stored separately and never averaged together.

| Table | Holds |
| --- | --- |
| `daily` | One row per local date and source: HRV, resting HR, breathing rate, oxygen, steps |
| `sleep` | One row per night, filed under the wake-up date: start, end, minutes per stage |
| `workout` | Type, start, duration, distance, average and max HR, source, optional route |
| `route_point` | Latitude, longitude, time, elevation, pace for a workout |
| `strength_set` | Exercise, sets, reps, weight for a workout, typed in by the user |
| `checkin` | Water, protein, supplements, caffeine cups, bedtime, energy per date |
| `plan_session` | Planned date, type, target, and the matched workout once done |
| `source` | Connection state, last success, newest reading, key expiry |

Derived metrics, computed the same way every time:

- **Normal range.** The 60-day mean plus or minus 1.3 standard deviations. It needs 14 readings; until then the screen says “Learning your range”.
- **Training load per workout.** minutes x r x 0.64 x e^(1.92 x r), where r = (average HR - resting) / (max - resting), kept between 0 and 1.
- **Fitness and fatigue.** Running averages of daily load over 42 and 7 days.
- **Readiness out of 100.** HRV against normal 40%, sleep against goal 25%, resting HR against normal 20%, recent load against fitness 15%. A missing input shares its weight among the rest. With no overnight inputs, no score is shown.
- **Energy through the day.** This chart is new in our design and has no agreed formula yet. See Open decisions.

Missing data is shown as a gap, never as zero, and no health number is ever invented outside demo mode.

## Device connections

Five sources are supported, each through official access only. The details below come from the health dashboard guide you shared and have not been checked against current vendor documentation, so Claude Code must read the current official docs before writing any connection.

| Source | Access route | What the user does |
| --- | --- | --- |
| WHOOP | Official API v2 with the user’s own developer app, OAuth with offline access | Signs in once and presses Allow |
| Garmin | Official personal API key | Signs in, creates a key, presses Copy |
| COROS | Official COROS connection with browser sign-in | Signs in once and presses Allow |
| Apple Watch and any band that saves to Apple Health | Health Auto Export app on iPhone writing daily JSON to iCloud Drive | Sets up two export automations on the phone |
| Oura Ring | Through Apple Health, not Oura’s own API | Turns on Apple Health sharing in the Oura app, then the Apple Health steps |

Source-specific notes from the guide:

- **WHOOP.** Each token refresh replaces the old refresh token, so save the new one at once and never run two syncs together. Skip unscored records and pick them up next run. Naps are not the night’s sleep.
- **Garmin.** The key expires, so store the expiry date and warn on the dashboard 14 days before.
- **COROS.** Workout file downloads are limited per day, so load old routes slowly.
- **Apple Health.** The phone exports only while unlocked, so data arrives in batches. Automatic export is a paid feature of the export app.
- **Oura.** HRV, resting HR and Oura’s own scores do not reach Apple Health. Leave them out and never estimate HRV. Use the lowest 5-minute average heart rate during main sleep as “Overnight low”, labelled as calculated.
- **Strava.** Not supported. The guide says its terms limit storage and do not allow use with AI. Point the user to their watch brand instead.
- **Other brands** such as Fitbit, Samsung or Amazfit: check for official personal access first. If none exists, use the Apple Health route where the brand can save to it.

Rules for keys and privacy:

- The user types passwords and codes only on the brand’s own page. Never ask for a password, key or secret in chat, and never print one.
- A `connect` command takes a copied key from the clipboard, saves it to the private file, and clears the clipboard.
- Never store a password, sign in with one, or scrape a brand’s web pages.
- Everything stays on the computer. No analytics, no outside scripts or fonts.

How sync behaves:

- **First run** loads the last 12 months in pages and resumes if interrupted.
- **Every later run** refetches the last 7 days, because devices upload late and scores get corrected. Running it twice creates no duplicates.
- **Two sources, one workout.** If starts are within 5 minutes and lengths within 20%, keep one and fill its gaps.
- **Main source wins.** Fill gaps from the second source for everything except HRV, which is not comparable between brands.
- **Failures.** On an outage or a rate limit, wait and retry later, keep showing the last good data, and never delete data because a request failed.
- **Freshness.** Show the “Updated” time on every screen, and say so clearly when data is more than 36 hours old.
- **Schedule.** Hourly, catching up after wake or restart, with a daily database backup keeping the last 7.

## Quality bar

- **Contrast.** Body and small text at least 4.5:1, large text at least 3:1, checked on the actual card fills.
- **Controls.** Real buttons, links, inputs and labels. Every control reachable by keyboard with a visible focus ring. Touch targets at least 44 px.
- **Charts.** Each has a text description of what it shows.
- **Responsive.** At 1440 x 900 the Today screen fits with at most a short scroll. Below 1020 px the sidebar becomes a top row. Below 640 px every card is full width.
- **Performance.** Three.js loads only on Check-in. No layout shift after the entrance.
- **Honesty.** Estimates are labelled as estimates. The app gives general fitness information and never diagnoses.

## Build stages

Seven stages, each ending with a check and a stop for approval. Stages 1 to 4 run on sample data and need no device.

1. **Shell and tokens.** Project setup, tokens, fonts, light sources, sidebar, top bar, Card, Chip, Button. Check: a screenshot of the empty shell matches `reference/today` at 1440 x 900.
2. **Today.** All eight cards from sample data, the entrance, the pointer crosshair, the showcase view. Check: side-by-side screenshots against the reference, with no console errors.
3. **Check-in.** Store, all seven cards, the 3D objects, the flat fallback. Check: every control works by keyboard, and state survives a reload.
4. **Training, Routes, Calendar.** Check: one screenshot per screen at 1440 x 900 and at 390 px wide, with no cut-off text or overlapping cards.
5. **First connection.** Database, the `connect` and `sync` commands, and the user’s main device only. Check: a table of the last 3 days of sleep, HRV, resting HR and workouts that the user compares with their watch app. Fix any difference before going on.
6. **Real data and Sources.** Switch every screen to the database, keep demo mode, build the Sources screen, add remaining sources. Check: sync twice in a row and the counts do not change.
7. **Run by itself.** Hourly schedule, start at login, daily backups, a `doctor` command, and a README. Check: the pass or fail table below, then a restart of the computer.

Final test table, each run for real:

| Test | Passes when |
| --- | --- |
| Sync twice in a row | Counts do not change |
| Sync through the scheduler, not the terminal | It succeeds, per the scheduler’s own log |
| Wrong key in a test copy | Old data stays and the dashboard asks to reconnect |
| Network blocked for one run | Nothing is lost and the next run catches up |
| First load stopped halfway | It resumes with no duplicates |
| Yesterday’s backup restored to a test copy | It opens |
| Every screen at the user’s window size | No errors, cut-off text or overlapping cards |

## Kickoff prompt for Claude Code

Paste this in a new session opened in the project folder, with this spec saved as `SPEC.md` and the prototypes in `reference/`.

```
Build the Dayline health dashboard described in SPEC.md.

Read SPEC.md fully, then open both prototypes in reference/ in a browser
and look at them before writing any code. They are the visual source of
truth. Rebuild them as components; do not paste their code in.

Work in the seven stages in the spec. At the end of each stage, run its
check, show me the result with screenshots, and wait for my OK.

Rules:
- Stages 1 to 4 use sample data only. Do not start on device
  connections until I approve stage 4.
- Before writing any device connection, look up that brand's current
  official documentation. If it differs from SPEC.md, follow the docs
  and tell me what changed.
- Never ask me for a password, key or secret in this chat, and never
  print one. Open the brand's page and let me sign in there.
- Never invent health numbers outside demo mode. Show a gap for
  missing data, never zero.
- Never say something works until you have run it and seen it work.
- Put the project in a folder directly inside my home folder, not on
  the Desktop, in Documents or in a cloud folder.
- The design is original. Do not copy another company's dashboard.

Start by asking me: which device I use and which should win if I use
two, Mac or Windows, kilometres or miles, my sleep goal, what I am
training for, and which daily habits I want to log by hand.
```

## Open decisions

- [ ] The name. “Dayline” is shared with the planner and is unchecked for existing apps and trademarks.
- [ ] The formula for “Energy through the day”. Options: drop the card, or derive it from heart rate against the day’s baseline and label it an estimate.
- [ ] Which device to connect first for your own use.
- [ ] Whether this ships as a free one-prompt kit, a paid code template, a hosted app, or more than one of these.
- [ ] The muscle figure. The prototypes have none in the Night look, so it needs an illustration or a generated asset.
- [ ] Whether to keep any of the other five themes from the Check-in prototype as an option.
- [ ] Licence for the session photo. It was generated for this prototype; confirm the generator’s terms cover commercial use.
