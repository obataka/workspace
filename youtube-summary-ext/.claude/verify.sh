#!/bin/sh
# Thin wrapper: all logic lives in verify.mjs.
exec node "$(dirname "$0")/verify.mjs"
