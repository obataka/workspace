#!/bin/sh
# Run a command with the Spotify client credentials in its environment, read from the macOS keychain
# through secret-run (coding.md section 13: secrets are not kept in .env).
# Why one wrapper: the store, the project key and the secret names are written once here, instead of in
# every slash command and in start-spotify-mcp.sh.
# Register the values once, in your own terminal:
#   node ~/.claude/tools/secret-run.mjs --store keychain --project spotify-playlist-automation --put SPOTIFY_CLIENT_ID
#   node ~/.claude/tools/secret-run.mjs --store keychain --project spotify-playlist-automation --put SPOTIFY_CLIENT_SECRET
# Usage: scripts/with-secrets.sh <command> [args...]
set -eu
exec node "$HOME/.claude/tools/secret-run.mjs" --store keychain --project spotify-playlist-automation \
  SPOTIFY_CLIENT_ID SPOTIFY_CLIENT_SECRET -- "$@"
