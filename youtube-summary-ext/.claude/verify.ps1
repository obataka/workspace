# Thin wrapper: all logic lives in verify.mjs.
node (Join-Path $PSScriptRoot "verify.mjs")
exit $LASTEXITCODE
