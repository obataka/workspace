#!/bin/sh
# Verify gate: this project has no unit tests yet, so the check is a simulator build.
# A generic destination avoids depending on which simulators are installed.
set -eu
cd "$(dirname "$0")/.."
exec xcodebuild build -project AudioPlayingDetector.xcodeproj -scheme AudioPlayingDetector \
  -destination "generic/platform=iOS Simulator" CODE_SIGNING_ALLOWED=NO -quiet
