#!/usr/bin/env bash
# Offline mode test (PLAN-OFFLINE §5): production build, Cloudflare headers (wrangler pages dev), real browsers.
set -euo pipefail
export WRANGLER_SEND_METRICS=false
export EDUBRIDGE_URL=http://127.0.0.1:8790
log=$(mktemp)
node_modules/.bin/wrangler pages dev dist/edubridge-ai/browser --ip 127.0.0.1 --port 8790 --compatibility-date 2026-01-01 >"$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -f "$log"' EXIT
for attempt in {1..40}; do
  if curl -fsS "$EDUBRIDGE_URL/manifest.webmanifest" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$pid" 2>/dev/null; then tail -20 "$log"; exit 1; fi
  sleep 1
done
node tests/offline.mjs
