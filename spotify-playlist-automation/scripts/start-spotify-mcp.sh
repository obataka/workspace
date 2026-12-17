#!/bin/sh
# Start the Spotify MCP server with the client credentials from the keychain (see with-secrets.sh).
# SPOTIFY_REDIRECT_URI is not a secret; it used to come from .env, so keep passing the same default.
set -eu
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
export SPOTIFY_REDIRECT_URI="${SPOTIFY_REDIRECT_URI:-http://127.0.0.1:3000/callback}"
exec "$SCRIPT_DIR/with-secrets.sh" npx @darrenjaws/spotify-mcp
