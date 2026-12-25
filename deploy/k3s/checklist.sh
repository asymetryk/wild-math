#!/bin/sh
# Run the delivery checklist for every live lab against this checkout (in a throwaway pod, as
# try.sh does) and write the results into docs/CHECKLIST.md between its two markers.
set -eu
cd "$(dirname "$0")/../.."
OUT="$(mktemp)"
STATUS=0
sh deploy/k3s/try.sh checklist > "$OUT" 2>&1 || STATUS=$?
grep -v "^ok \|^ROW " "$OUT" | sed -n '/checklist:start/,$!p' || true
sed -n '/<!-- checklist:start -->/,/<!-- checklist:end -->/p' "$OUT" > "$OUT.table"
tail -4 "$OUT"
if [ -s "$OUT.table" ] && [ -f docs/CHECKLIST.md ]; then
  { sed -n '1,/<!-- checklist:start -->/p' docs/CHECKLIST.md | sed '$d'; cat "$OUT.table"; sed -n '/<!-- checklist:end -->/,$p' docs/CHECKLIST.md | sed '1d'; } > "$OUT.doc"
  cp "$OUT.doc" docs/CHECKLIST.md
  echo "docs/CHECKLIST.md updated"
fi
rm -f "$OUT" "$OUT.table" "$OUT.doc"
exit "$STATUS"
