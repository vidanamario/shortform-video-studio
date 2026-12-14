#!/bin/sh
# Shortform Studio for macOS and Linux: double-click (macOS) or run ./start.command to install the free tools
# (first time only) and open the app.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)"; then
  echo "Shortform Studio needs Node.js 22.18 or newer. It is free: install the LTS version from https://nodejs.org/en/download, then run this again."
  (open https://nodejs.org/en/download || xdg-open https://nodejs.org/en/download) >/dev/null 2>&1
  exit 1
fi
set -e
if [ ! -d node_modules ]; then
  echo "First run: installing the free tools. This takes a few minutes..."
  npm install
  npx remotion browser ensure
fi
npm run build
echo
echo "Shortform Studio is opening in your browser at http://localhost:4321"
echo "Keep this window open while you work. Close it to stop the app."
node server/index.ts --prod --open
