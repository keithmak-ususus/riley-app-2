#!/bin/sh
# Cache-busting for GitHub Pages (it lets browsers reuse files for 10 minutes, so a device can end up with
# a NEW index.html and an OLD app.js). Stamps ?v=<hash of the JS> onto the script tag and the module imports,
# so the page and its scripts always change together. Run it before committing anything that changes
# app.js, store.js, coach.js, photos.js, planner.js, prefs.js, routine.js, poo.js, cues.js, food.js, day.js, share.js or config.js, or index.html, the manifest or an icon (sw.js lists a hash of each). `--check` only verifies the stamp is current.
cd "$(dirname "$0")/.." || exit 1
v=$(cat app.js store.js coach.js photos.js planner.js prefs.js routine.js poo.js cues.js food.js day.js share.js config.js | sed -E 's/\?v=[A-Za-z0-9]+//g' | shasum | cut -c1-8)
# The files the service worker keeps on the device, each with a hash (sw.js, between the SHELL markers).
shell_block() {
  files="index.html app.js store.js config.js coach.js photos.js planner.js prefs.js routine.js poo.js cues.js food.js day.js share.js manifest.json icon-192.png icon-512.png logo.png"
  list=$(shasum -a 256 $files | awk '{printf "  \"%s\": \"%s\",\n", $2, substr($1,1,16)}')
  echo "const STAMP = \"$v\", VERSION = \"$(echo "$list" | shasum | cut -c1-8)\";"
  echo "const SHELL = {"; echo "$list"; echo "};"
}
if [ "$1" = "--check" ]; then
  n=$(grep -c "?v=$v" index.html app.js store.js share.js | awk -F: '{s+=$2} END {print s}')
  [ "$n" = "15" ] || { echo "version stamp is stale: run scripts/stamp-version.sh"; exit 1; }
  [ "$(sed -n '/SHELL:START/,/SHELL:END/p' sw.js | sed '1d;$d')" = "$(shell_block)" ] || { echo "the file list in sw.js is stale: run scripts/stamp-version.sh"; exit 1; }
  echo "version stamp is current ($v)"; exit 0
fi
sed -i.bak -E "s#(src=\"app\.js)(\?v=[A-Za-z0-9]+)?\"#\1?v=$v\"#" index.html
sed -i.bak -E "s#(from \"\./(store|config|coach|photos|planner|prefs|routine|poo|cues|food|day|share)\.js)(\?v=[A-Za-z0-9]+)?\"#\1?v=$v\"#" app.js store.js share.js
rm -f index.html.bak app.js.bak store.js.bak share.js.bak
shell_block > sw.block
sed -i.bak -e '/SHELL:START/r sw.block' -e '/SHELL:START/,/SHELL:END/{/SHELL:/!d;}' sw.js
rm -f sw.block sw.js.bak
echo "stamped $v"
