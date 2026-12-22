#!/bin/sh
# Installs OpenClaw from npm into ./.cache. Nothing is written outside this folder.
set -eu
cd "$(dirname "$0")"
PATH="$PWD/.cache/node/bin:$PATH"
node -e 'const [a,b]=process.versions.node.split(".").map(Number); if(!((a===24&&b>=16)||a>26||(a===26&&b>=1))){console.error("OpenClaw needs Node 24.16+ or 26.1+, found "+process.version);process.exit(1)}'
mkdir -p .cache/openclaw
[ -f .cache/openclaw/package.json ] || echo '{"private":true}' > .cache/openclaw/package.json
npm install openclaw@2026.12.17 --prefix .cache/openclaw --cache .cache/npm --no-audit --no-fund
node check.js
