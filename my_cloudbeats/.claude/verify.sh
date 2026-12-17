#!/bin/sh
# Verify gate: run the unit tests on an iOS Simulator.
# Override the simulator with VERIFY_DESTINATION (default: iPhone 17).
set -u
cd "$(dirname "$0")/.." || exit 1
DEST="${VERIFY_DESTINATION:-platform=iOS Simulator,name=iPhone 17}"
LOG="$(mktemp)"
xcodebuild test -project MyCloudBeats.xcodeproj -scheme MyCloudBeats -destination "$DEST" >"$LOG" 2>&1
STATUS=$?
grep -E "Executed [0-9]+ tests|error:|failed" "$LOG" | tail -20
# xcodebuild can succeed with zero tests, which would verify nothing; require at least one.
if ! grep -qE "Executed [1-9][0-9]* tests?, with 0 failures" "$LOG"; then
  echo "verify: no passing test run found (see $LOG)" >&2
  exit 1
fi
rm -f "$LOG"
exit $STATUS
