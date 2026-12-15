#!/bin/bash
# A phone keeps every script it fetched under its ?v= (sw.js caches each file by its address). The same version number with other
# files would mix old and new scripts on that phone, and the page would not start. So: when the files of the site differ from what
# is published, the version must differ too (python3 tools/set_version.py <version>).
#   tools/version_check.sh [--strict] [<commit>]      <commit>: what is published; origin/main when not given
# --strict: files that differ under the same version are a failure. GitHub asks for it on every push to main, with the commit that
# was there before the push; tools/check.sh asks for it on the branch main. Without --strict it is only said: on a work branch the
# version is set in the commit that brings the branch to main.
cd "$(dirname "$0")/.." || exit 1
strict=0
if [ "$1" = "--strict" ]; then strict=1; shift; fi
base="${1:-origin/main}"
ver() { grep -o "APP_VERSION = '[^']*'"; }
if ! git rev-parse -q --verify "$base^{commit}" >/dev/null; then
  echo "version: the commit $base is not here (git fetch origin main): not checked"
  exit 0
fi
if git diff --quiet "$base" -- js index.html sw.js; then
  echo "version: ok, the site's files are those of $base"
  exit 0
fi
was="$(git show "$base:js/version.js" | ver)"
now="$(ver < js/version.js)"
if [ "$was" != "$now" ]; then
  echo "version: ok, the site's files changed and so did the version ($was -> $now)"
  exit 0
fi
if [ "$strict" = "1" ]; then
  echo "version: js/, index.html or sw.js differ from $base and the version is the same ($now)."
  echo "A phone that has this version would mix old and new scripts: run python3 tools/set_version.py <new version>"
  exit 1
fi
echo "version: to remember, this branch changes the site's files under the version of $base ($now); set a new one when it goes to main"
exit 0
