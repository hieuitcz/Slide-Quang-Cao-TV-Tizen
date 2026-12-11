#!/bin/sh
# Builds dist/SlideQuangCaoTV-Tizen.wgt (a .wgt is a zip of the app folder).
#
# Signing: a .wgt signed on THIS machine would NOT install on the user's TV —
# Samsung distributor certificates are locked to the DUID of the signer's own
# TVs. So this script ships the .wgt UNSIGNED unless Tizen Studio's `tizen`
# CLI is on PATH and TIZEN_PROFILE names a profile the user created with
# their own Samsung account (see INSTALL.md). With the CLI present it signs
# with that profile; without it, it zips unsigned and says so.
#
# Checks before building:
#   - node tests pass (util + slideshow state machine)
#   - the shipped app contains no video / music code (slideshow only)
set -e
cd "$(dirname "$0")/.."

echo "== tests =="
sh tools/run-tests.sh

echo "== video/music check =="
if grep -rniE 'youtube\.com|iframe_api|YT\.Player|music\.json' app/ ; then
  echo "ERROR: shipped app references video or music — refusing to build." >&2
  exit 1
fi
echo "ok - slideshow only, no video or music code"

APP_DIR="app"
OUT="dist/SlideQuangCaoTV-Tizen.wgt"
rm -f "$OUT"
mkdir -p dist

if command -v tizen >/dev/null 2>&1 && [ -n "$TIZEN_PROFILE" ]; then
  echo "Signing with Tizen profile: $TIZEN_PROFILE"
  tizen package -t wgt -s "$TIZEN_PROFILE" -- "$APP_DIR"
  # `tizen package` writes <id>.wgt next to the project dir; move it to dist/.
  PKG="$(ls -t *.wgt 2>/dev/null | head -n 1)"
  if [ -n "$PKG" ]; then mv "$PKG" "$OUT"; fi
else
  if command -v tizen >/dev/null 2>&1; then
    echo "NOTE: tizen CLI found but TIZEN_PROFILE is not set — building UNSIGNED."
  else
    echo "NOTE: tizen CLI not found — building UNSIGNED .wgt (sign it in Tizen Studio, see INSTALL.md)."
  fi
  (cd "$APP_DIR" && zip -qr -X "../$OUT" . -x '.*')
fi

echo "Built: $OUT"
unzip -l "$OUT"
sha256sum "$OUT"
