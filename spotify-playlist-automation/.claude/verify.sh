#!/bin/sh
# Verify gate: Python tests (pytest) and Node tests (node:test) under scripts/tests.
set -u
cd "$(dirname "$0")/.." || exit 1

# pytest exits 5 when it collects no test, so an empty suite fails here too.
python3 -m pytest -q scripts/tests || exit 1

# --test-force-exit: a test whose server is never closed would otherwise keep the run alive forever.
LOG="$(mktemp)"
node --test --test-force-exit 'scripts/tests/*.test.mjs' >"$LOG" 2>&1
STATUS=$?
grep -E "^(✔|✖|ℹ (tests|pass|fail))" "$LOG"
if [ $STATUS -ne 0 ]; then
  echo "verify: node tests failed with status $STATUS (see $LOG)" >&2
  exit $STATUS
fi
# node --test exits 0 when no test file matches, which would verify nothing; require at least one test.
if ! grep -qE "^ℹ tests [1-9][0-9]*$" "$LOG"; then
  echo "verify: no node tests ran (see $LOG)" >&2
  exit 1
fi
rm -f "$LOG"
