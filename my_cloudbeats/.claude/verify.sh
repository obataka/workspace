#!/bin/sh
# Verify gate: run the unit tests on an iOS Simulator.
# Override the simulator with VERIFY_DESTINATION (default: iPhone 17).
set -u
cd "$(dirname "$0")/.." || exit 1
DEST="${VERIFY_DESTINATION:-platform=iOS Simulator,name=iPhone 17}"
LOG="$(mktemp)"
xcodebuild test -project MyCloudBeats.xcodeproj -scheme MyCloudBeats -destination "$DEST" >"$LOG" 2>&1
STATUS=$?
grep -iE "Executed [0-9]+ tests|error:|failed" "$LOG" | tail -20
# Failures are judged by the xcodebuild exit status; keep the full log for diagnosis.
if [ $STATUS -ne 0 ]; then
  echo "verify: xcodebuild failed with status $STATUS (see $LOG)" >&2
  exit $STATUS
fi
# xcodebuild can succeed with zero tests, which would verify nothing; require at least one.
if ! grep -qE "Executed [1-9][0-9]* tests?" "$LOG"; then
  echo "verify: no tests were executed (see $LOG)" >&2
  exit 1
fi
rm -f "$LOG"
