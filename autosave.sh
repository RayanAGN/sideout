#!/bin/bash
# Pushes the scratch folder to its branch every 4 minutes, so a replaced container loses at most that.
cd "$(dirname "$0")" || exit 1
while true; do
  git add -A >/dev/null 2>&1
  if ! git diff --cached --quiet; then git commit -qm "autosave" && git push -q origin claude/audit-scratch >/dev/null 2>&1; fi
  sleep 240
done
