#!/bin/sh
# Runs the Node tests (no TV, no browser needed).
# Usage: sh tools/run-tests.sh
set -e
cd "$(dirname "$0")/.."
node tests/util.test.js
node tests/slideshow.test.js
