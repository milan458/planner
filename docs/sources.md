# How each source is read

Written from each brand's official documentation in December 2026. No live account has been used yet: the tests use stand-in servers built from those documents. The first real connection should be checked against the watch app.

## What differs from SPEC.md

**WHOOP** (API v2)
- Each person makes their own free developer app. There is no shared one.
- `state` must be exactly 8 characters.
- Daily steps are available. GPS is not.
- Limits are 100 requests a minute and 10,000 a day.
- Every refresh replaces the refresh token, so it is saved before it is used.

**Garmin** (personal API)
- The key is exchanged for a pass that lasts 24 hours. The key lasts 30, 90, 180 or 365 days.
- The key's end date is shown only once, so `connect` asks which length was chosen. The Sources screen warns 14 days before.
- For personal, non-commercial use.

**COROS** (official MCP server)
- Answers are mostly text with no promised form. Dayline reads the forms it knows, leaves the rest blank and says so.
- The permission also covers making changes. Dayline has a fixed list of read-only questions and refuses others.
- 50 route files a day. Dayline uses at most 40, and 5 per sync.
- Accounts live in different regions. Redirects are followed only within `coros.com`.

**Apple Watch** (Health Auto Export)
- Automatic export needs the app's paid plan, and the phone must be unlocked for Apple to allow it.
- Apple's HRV is SDNN. The others use RMSSD. The two are not comparable, so they are never mixed.
- The Windows location of the iCloud folder is not confirmed. `--folder` sets it by hand.

**Oura** (through Apple Health)
- Oura does not write HRV or resting heart rate there. Dayline shows "Overnight low", the lowest 5-minute average while asleep, and labels it as calculated.

**Strava** is left out because its terms limit storing data.

## How a sync works

1. Read from a week before the last loaded day up to today, because devices upload late and scores get corrected.
2. Continue the first 12-month load, newest first.
3. Fetch a few routes.

Each step's readings and its progress are saved in one transaction, so stopping at any point loses and repeats nothing. A missing value never erases a stored one.

## Your own calendar

`lib/calendars/parse.ts` reads the iCal format with `ical.js` (MPL-2.0). It keeps names, times and whether you are free, from two months back to 13 months ahead, and replaces them at each read. If a read fails, the last events stay and Sources says why. Entries that came from Dayline's own plan file are left out, so importing it does not show each workout twice.

Tested with files written like Google's and Outlook's, against a stand-in server. No live calendar has been read yet.
