#!/bin/sh
# Verify gate: Python tests (pytest) and Node tests (node:test) under scripts/tests.
set -u
cd "$(dirname "$0")/.." || exit 1

# pytest exits 5 when it collects no test, so an empty suite fails here too.
python3 -m pytest -q scripts/tests || exit 1

# --test-force-exit: a test that never closes its server already fails by its own timeout; without the flag the
# open server would then keep the run alive forever. The failure is still reported and the exit status is non-zero.
# --test-reporter=spec pins the output format (the default differs by Node version and TTY).
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "verify: Node 22 or later is required (found $NODE_MAJOR)" >&2
  exit 1
fi
LOG="$(mktemp)"
node --test --test-force-exit --test-reporter=spec 'scripts/tests/*.test.mjs' >"$LOG" 2>&1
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
