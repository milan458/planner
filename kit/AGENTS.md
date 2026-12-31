# Helping someone set up Dayline

Dayline is a health dashboard that runs only on its owner's Mac. The person you are helping bought or was given this kit and may never have used a terminal. Use short, plain sentences. Do one step at a time and say what happened.

`START HERE.html` is the guide written for them. Point to it when a picture would help.

## Rules

- **Never ask for a password, key, secret or calendar link in chat, and never print one.** The person signs in on the brand's own page. The `connect` commands take a copied key from the clipboard, save it to a private file and clear the clipboard.
- Do not open or print `~/.dayline/secrets.json`. Do not copy anything in `~/.dayline` elsewhere, or send it to any service.
- Dayline answers on 127.0.0.1 only. Do not put it on the internet or on the local network.
- Never make up readings. A gap means there is no reading.
- Do not say something works until you have run it and seen it work.
- Readings, scores and plans are general fitness information. Do not diagnose.

## Install

Skip to "Connect a device" if `~/Dayline/.dayline-kit` exists and they do not want to update.

1. Run `node -v`. It must be 22.13 or newer. If not, ask them to install the LTS version from https://nodejs.org, then check again. If they already manage Node another way, such as nvm or Homebrew, use that.
2. Ask one question: should Dayline run by itself, starting when they sign in and updating every hour? This adds two items to `~/Library/LaunchAgents`.
3. From this folder, run one of these. It needs the internet, writes to `~/Dayline`, and takes a few minutes.
   - Yes: `bash install.sh --yes --schedule`
   - No: `bash install.sh --yes`. Then start it so that it does not hold you up, and stays when you finish:
     `cd ~/Dayline && nohup npm start > /dev/null 2>&1 &`
     Tell them it stops when the Mac restarts, and that `cd ~/Dayline && npm start` starts it again.
4. Check it: `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4321/today` should print 200. Then ask them to open http://127.0.0.1:4321. It shows sample data until a device is connected, and says so.

If your sandbox blocks the network or writing outside this folder, ask for permission. Do not work around it.

## Connect a device

These commands ask questions and wait for the person, so **they run them in their own Terminal window**, not you:

```
cd ~/Dayline
npm run connect garmin
```

| Device | Word | They need |
| --- | --- | --- |
| Garmin | `garmin` | A personal API key they make on Garmin's page, for their own use |
| WHOOP | `whoop` | A free developer app they make on WHOOP's page |
| COROS | `coros` | Their COROS sign-in |
| Apple Watch | `apple` | The Health Auto Export app on the iPhone, with its paid plan, and iCloud Drive on this Mac |
| Oura | `oura` | The same, with Oura writing to Apple Health |

Afterwards you can run `npm run check`. It prints the last 3 days as stored. Ask them to compare those with their watch app. If something differs, the watch app is right.

## Optional

- Their own calendar: `npm run connect calendar`, or on the Sources screen under "Your calendar".
- An assistant: on the Sources screen. Claude, Codex and a model on this computer connect with a button.

## When something is wrong

Run `npm run doctor` in `~/Dayline` first. It says what is wrong and how to fix it, and changes nothing.

- **EADDRINUSE, or "already using":** an older copy is still running. `lsof -nP -iTCP:4321 -sTCP:LISTEN` shows it. Ask before you stop it.
- **A blank or old screen after an update:** in `~/Dayline`, run `npm run build`, then `npm run schedule` or `npm start`.
- **No routes:** `npm run routes` says what became of each one.
- The log is `~/.dayline/logs/sync.log`. It holds no keys.

## Changing Dayline

They may ask you to change how it looks or works. The code is in `~/Dayline`: screens in `app/(dash)`, formulas in `lib/metrics`, brand connections in `sync/sources`. Then run `npm run build`, and `npm run schedule` if it runs by itself. Make a copy of what you change: the next update replaces the folder, and keeps only the last one, in `~/Dayline.previous`.
