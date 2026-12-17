#!/bin/zsh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then
  echo 'Node.js 22.12+ is required. See README.md.'
  exit 1
fi
if [[ ! -d node_modules ]]; then
  npm ci --omit=dev --ignore-scripts
fi
export HOST="$(node -p "require('node:os').networkInterfaces().en0?.find(x=>x.family==='IPv4' && /^(10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.)/.test(x.address))?.address || '127.0.0.1'")"
export PORT=3141
export ENABLE_AI=false
if [[ -x .runs/relevance-judge ]]; then export ENABLE_DEVICE_AI=true; fi
echo "Open http://$HOST:$PORT in a browser. Press Control-C here to stop."
if [[ "$HOST" = '127.0.0.1' ]]; then
  echo 'No private Wi-Fi address found on en0. Only this Mac can connect.'
fi
exec node server.js
