#!/bin/bash
# Takes Dayline off this computer. Your health data stays unless you say otherwise.
set -u
target="${DAYLINE_DIR:-$HOME/Dayline}"
data="${DAYLINE_HOME:-$HOME/.dayline}"
[ -f "$target/.dayline-kit" ] || { echo "Dayline is not at $target, so nothing was changed."; exit 1; }

printf 'Remove Dayline from %s? Type y for yes. ' "$target"
read -r answer
case "$answer" in [Yy]*) ;; *) echo "Nothing was changed."; exit 0 ;; esac

# Done here rather than by Dayline, so it also works when Dayline itself is damaged.
for job in sync dashboard; do
  plist="$HOME/Library/LaunchAgents/dayline.$job.plist"
  if [ -f "$plist" ]; then
    launchctl bootout "gui/$(id -u)/dayline.$job" 2>/dev/null
    rm -f "$plist"
  fi
done
cd "$HOME" || exit 1
rm -rf "$target"
[ -f "$target.previous/.dayline-kit" ] && rm -rf "$target.previous"
echo "Dayline is removed. If it is still open in a Terminal window, press Control and C there."

if [ -d "$data" ]; then
  echo
  echo "Your readings, check-ins, plan and sign-ins are still in $data"
  printf 'To delete those too, for good, type DELETE. To keep them, press Return. '
  read -r answer
  if [ "$answer" = "DELETE" ]; then rm -rf "$data"; echo "Deleted."; else echo "Kept. If you install Dayline again, it finds them."; fi
fi
echo "Keys you made with a brand, such as Garmin, still exist there. Remove them on the brand's own page."
