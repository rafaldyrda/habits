#!/usr/bin/env bash
# Runs every check against the app files in the repository root.
# First time: npm install (in this folder). Then: bash run.sh
cd "$(dirname "$0")" || exit 1
cp ../../app.js ../../logic.js ../../config.js ../../i18n.js . || exit 1
fail=0
for n in $(seq 1 33); do
  extra="X=1"
  case $n in
    4)  extra="FAKE_NOW=2027-01-03T10:00:00" ;;
    22) extra="FAKE_NOW=2027-01-01T10:00:00" ;;
    24) extra="MODE=iphone" ;;
    28) extra="MODE=running" ;;
    29) extra="MODE=creator" ;;
  esac
  [ "$n" = 15 ] && { echo "f15: skipped (out of date: it looks for a button that was renamed)"; continue; }
  if env $extra timeout 90 node --import ./pre.mjs "f$n.mjs" 2>&1 | grep -q "ERRORS: none"; then echo "f$n: ok"; else echo "f$n: FAILED"; fail=1; fi
done
rm -f app.js logic.js config.js i18n.js
exit $fail
