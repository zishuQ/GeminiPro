#!/usr/bin/env bash
# Smoke-test the exact npm archive in a fresh prefix without changing global commands.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
if [[ $# == 0 ]]; then
  pkg="$tmp/$(npm pack --silent --pack-destination "$tmp")"
else
  pkg="$1"
fi
npm install -g --prefix "$tmp/cli" --ignore-scripts --no-fund "$pkg"
export HOME="$tmp/home"
mkdir -p "$HOME"
cli="$tmp/cli/bin/geminipro"
"$cli" --help | grep -q 'geminipro init'
test "$("$cli" --version)" = "$(node -p "require('./package.json').version")"
if "$cli" init http://not-https.example.test 2>/dev/null; then exit 1; fi
"$cli" init https://mcp.example.test
"$cli" init https://other.example.test
grep -qx 'PUBLIC_ORIGIN=https://mcp.example.test' "$HOME/.config/geminipro/config.env"
"$cli" status | grep -q 'access=read\|GeminiPro settings'
for mode in read edit full; do
  TEST_CLI="$cli" node test/e2e.mjs "$mode"
done
