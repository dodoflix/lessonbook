#!/bin/sh
# Rebuilds banner.jpg (the README banner): captures the screenshots in src/ from a running dev server
# (sample data, light mode plus one dark phone; desktop 1440x900, phone 390x844 at 2x), then renders
# banner.html. Needs Playwright's Chromium (npx playwright install chromium) and ImageMagick 7.
#   npm run dev
#   LESSONBOOK_URL=http://localhost:5173/ sh docs/screenshots/banner.sh     # capture + render
#   SKIP_CAPTURE=1 sh docs/screenshots/banner.sh                            # render only
set -e
D=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
[ -n "$SKIP_CAPTURE" ] || node "$D/capture.mjs"
CHROME=${CHROME:-$(cd "$D/../.." && node -e "console.log(require('@playwright/test').chromium.executablePath())" 2>/dev/null || echo chromium)}
"$CHROME" --headless --disable-gpu --hide-scrollbars --no-sandbox \
  --window-size=1800,860 --force-device-scale-factor=2 --virtual-time-budget=4000 \
  --screenshot="$T/banner.png" "file://$D/banner.html" >/dev/null 2>&1
magick "$T/banner.png" -resize 1800x -quality 90 "$D/banner.jpg"
