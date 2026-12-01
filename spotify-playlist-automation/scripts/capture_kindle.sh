#!/bin/bash
# Capture the spread currently shown in the Kindle app into input/.
# Why a script: keeps the osascript/screencapture details out of the slash command,
# so the command only decides when to stop (by reading page numbers in the image).
#
# Usage: capture_kindle.sh [--next] <index>
#   --next   turn to the next spread (Right arrow) before capturing.
#            Without it, the center of the page is clicked first to show the toolbar,
#            so the first capture includes the book title (used to identify the magazine).
#   <index>  sequence number used in the file name (input/kindle_<index>.png)
# Prints the path of the saved image.
# Afterwards, the app that was frontmost before the call (e.g. Orca, where Claude Code runs)
# is brought back to the front, so the user is not left in Kindle.
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
INPUT_DIR="$PROJECT_DIR/input"

next=0
if [ "${1:-}" = "--next" ]; then
  next=1
  shift
fi
index="${1:?usage: capture_kindle.sh [--next] <index>}"

if ! pgrep -xq Kindle; then
  echo "error: Kindle app is not running. Open the magazine in Kindle first." >&2
  exit 1
fi

previous_app="$(osascript -e 'tell application "System Events" to get name of first process whose frontmost is true')"
restore_previous_app() {
  osascript -e "tell application \"System Events\" to set frontmost of process \"$previous_app\" to true" >/dev/null || true
}
# Restore even when a later step fails, so focus never stays stuck on Kindle.
trap restore_previous_app EXIT

# Bring Kindle to front; page turn needs keyboard focus and the capture needs it visible.
osascript -e 'tell application "System Events" to tell process "Kindle" to set frontmost to true' -e 'delay 0.3'
bounds="$(osascript -e 'tell application "System Events" to tell process "Kindle" to get {position, size} of front window' | tr -d ' ')"
IFS=, read -r x y w h <<< "$bounds"

if [ "$next" -eq 1 ]; then
  # key code 124 = Right arrow. Wait for the page-turn animation before capturing.
  osascript -e 'tell application "System Events" to key code 124' -e 'delay 1.5'
else
  # A click at the center toggles the toolbar without turning the page (edges would turn it).
  osascript -e "tell application \"System Events\" to click at {$((x + w / 2)), $((y + h / 2))}" -e 'delay 1.0'
fi

mkdir -p "$INPUT_DIR"
out="$INPUT_DIR/kindle_$(printf '%02d' "$index").png"
screencapture -x -R"$bounds" "$out"
echo "$out"
