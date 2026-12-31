#!/bin/bash
# Puts Dayline in your home folder, gets the parts it needs, and starts it.
# Run it again with a newer kit to update. Your data is in ~/.dayline and is never touched.
#
#   bash install.sh                    asks one question on the way
#   bash install.sh --yes              no questions: installs, and leaves starting it to you
#   bash install.sh --yes --schedule   no questions: installs, and keeps it running by itself
#
# Written for the bash that comes with every Mac (3.2).
set -u

kit="$(cd "$(dirname "$0")" && pwd)"
target="${DAYLINE_DIR:-$HOME/Dayline}"
port="${DAYLINE_PORT:-4321}"
url="http://127.0.0.1:$port"
marker=".dayline-kit"
log="$(mktemp "${TMPDIR:-/tmp}/dayline-install.XXXXXX")"
yes=no; schedule=ask; moved=no; finished=no
mac=no; [ "$(uname)" = "Darwin" ] && mac=yes

for arg in "$@"; do
  case "$arg" in
    --yes) yes=yes ;;
    --schedule) schedule=yes ;;
    *) echo "Not an option here: $arg. Use --yes or --schedule."; exit 1 ;;
  esac
done

say() { printf '%s\n' "$*"; }
step() { printf '\n%s\n' "$*"; }
stop() { printf '\n%s\n' "$*"; exit 1; }
show() { if [ "$mac" = yes ]; then open "$1"; elif command -v xdg-open >/dev/null; then xdg-open "$1" >/dev/null 2>&1; fi; }

# If anything goes wrong half way, what was there before goes back.
undo() {
  if [ "$finished" = no ] && [ "$moved" = yes ]; then
    rm -rf "$target"
    mv "$target.previous" "$target"
    say "Your earlier copy of Dayline is back in place."
  elif [ "$finished" = no ] && [ "$moved" = new ]; then
    rm -rf "$target"
  fi
}
trap undo EXIT
trap 'exit 130' INT TERM

node_ok() { command -v node >/dev/null && node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null; }
listener() { command -v lsof >/dev/null && lsof -nP -iTCP:"$port" -sTCP:LISTEN 2>/dev/null | awk 'NR==2 {print $1}'; }
scheduled() { [ -f "$HOME/Library/LaunchAgents/dayline.dashboard.plist" ]; }
answers() { curl -s -o /dev/null --max-time 3 "$url/today"; }

run() { # what to say when it fails, then the command
  local problem="$1"; shift
  if ! "$@" >"$log" 2>&1; then
    tail -n 15 "$log"
    stop "$problem The full record is in $log"
  fi
}

say "Dayline installer"

step "1 of 4  Checking this computer"
[ "$(id -u)" = 0 ] && [ "$mac" = yes ] && stop "Run this without sudo. Dayline belongs in your own account."
[ -f "$kit/app/package.json" ] || stop "The app folder is missing next to this file. Unzip the whole kit, then try again."
[ "$mac" = yes ] || say "This is not a Mac. The kit is made for Macs, so some steps may not work."
until node_ok; do
  if command -v node >/dev/null; then say "Node $(node -v) is too old. Dayline needs 22.13 or newer."; else say "Node is not installed. Dayline runs on it, and it is free."; fi
  [ "$yes" = yes ] && stop "Install the LTS version from https://nodejs.org, then run this again."
  say "The download page opens now. Choose the LTS version for macOS, open the file and follow it."
  show "https://nodejs.org/en/download"
  printf 'When it has finished, press Return here. To stop, press Control and C. '
  read -r _ || stop "Stopped."
  hash -r
  PATH="/usr/local/bin:$PATH"
done
say "Node $(node -v) is ready."
free=$(df -Pk "$HOME" | awk 'NR==2 {print $4}')
[ "$free" -gt 2000000 ] || stop "Dayline needs about 2 GB free while it installs. Make some room, then try again."
if [ -e "$target" ] && [ ! -f "$target/$marker" ]; then
  stop "There is already something at $target that this installer did not make. Rename it, then run this again."
fi
who="$(listener)"
[ -z "$who" ] && curl -s -o /dev/null --max-time 3 "$url" && who="Something"
if [ -n "$who" ] && ! scheduled; then
  stop "$who is already using $url. If that is Dayline in another Terminal window, press Control and C there, then run this again."
fi

step "2 of 4  Copying Dayline to $target"
if [ -d "$target" ]; then
  # Only ever a copy this installer made: checked by its marker.
  if [ -e "$target.previous" ]; then
    [ -f "$target.previous/$marker" ] || stop "$target.previous is in the way. Rename it, then run this again."
    rm -rf "$target.previous"
  fi
  mv "$target" "$target.previous" || stop "The earlier copy could not be moved."
  moved=yes
else
  moved=new
fi
mkdir -p "$target" && touch "$target/$marker" && cp -R "$kit/app/." "$target/" || stop "Dayline could not be copied to $target."
for file in "START HERE.html" AGENTS.md CLAUDE.md CREDITS.txt uninstall.sh; do
  [ -f "$kit/$file" ] && cp "$kit/$file" "$target/"
done
cd "$target" || stop "The new folder could not be opened."

step "3 of 4  Getting the parts it needs"
say "This downloads from npm, the public library for this kind of software. It takes a minute or two."
run "The download did not finish. Check your internet connection, then run this again." npm ci --include=dev --no-audit --no-fund

step "4 of 4  Building it"
say "About a minute."
run "The build did not finish." npm run build

finished=yes
if [ "$moved" = yes ]; then
  rm -rf "$target.previous/node_modules" "$target.previous/.next"
  say "Updated. If you had changed any files, your old ones are in $target.previous"
fi
rm -f "$log"

step "Dayline is installed."
scheduled && schedule=yes
if [ "$schedule" = ask ] && [ "$yes" = no ] && [ "$mac" = yes ]; then
  say "Should it run by itself? It then starts when you sign in and updates every hour."
  printf 'Type y for yes, or press Return for no. '
  read -r answer || answer=n
  case "$answer" in [Yy]*) schedule=yes ;; esac
fi

ready() { # waits until it answers, then opens it
  local n=0
  until answers; do n=$((n + 1)); [ "$n" -gt 60 ] && return 1; sleep 1; done
}

if [ "$schedule" = yes ]; then
  npm run --silent schedule || stop "It is installed, but could not be set to run by itself. Start it with: cd \"$target\" && npm start"
  if ready; then show "$url"; say "It is running. Open $url at any time."; else say "It has not answered yet. Wait a minute, then open $url"; fi
elif [ "$yes" = yes ]; then
  say "To start it: cd \"$target\" && npm start"
  say "Then open $url"
else
  say "Starting it now. Keep this window open while you use Dayline. Control and C stops it."
  say "Next time: cd \"$target\" && npm start"
  (ready && show "$url") &
  npm start
fi
