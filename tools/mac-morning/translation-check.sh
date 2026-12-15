#!/usr/bin/env bash
# Mac task 3 (9 Dec 2026), after the translation models are uploaded: the first-definition check with real sentence
# translation. Opens the first 30 words of each starter book in the app, presses "Translate the sentence" in each
# panel and records the definition the translation picks (field "translated" in each word's record).
#
#   bash tools/mac-morning/translation-check.sh [languages]      # default: all 19 starter languages but English
#
# Needs: the hilight checkout with node_modules, Chrome for the e2e runner, and the models reachable from the app.
# Writes ~/hilight-data/translation-check/<lang>.json and the shared Wiktionary recording next to it. About 6 to 9
# minutes per language (the first run fetches the dictionary answers; later runs replay them): 2 to 3 hours for all.
# Run one language first (e.g. "es") and check its "translated" fields are filled before starting the rest.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
LANGS="${1:-es,fr,de,it,pt,nl,sv,da,nb,pl,fi,ru,tr,ar,hi,zh,ja,ko,vi}"
OUT="$HOME/hilight-data/translation-check"
mkdir -p "$OUT"
[ -f "$OUT/wiktionary.json.gz" ] || cp tools/first-page-check/recorded/wiktionary.json.gz "$OUT/wiktionary.json.gz"
FIRST_PAGE_TRANSLATE=1 FIRST_PAGE_NO_TRANSLATIONS=1 FIRST_PAGE_FETCH=1 FIRST_PAGE_WORDS=30 \
  FIRST_PAGE_LANGS="$LANGS" FIRST_PAGE_OUT="$OUT" FIRST_PAGE_CACHE="$OUT/wiktionary.json.gz" \
  node e2e/run.mjs --files=first-page.e2e.mjs
node -e '
  const fs = require("fs"); const dir = process.argv[1];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const { words = [] } = JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8"));
    const filled = words.filter((w) => w.translated && !w.translated.startsWith("(no translation")).length;
    console.log(`${f.replace(".json", "")}: ${filled} of ${words.length} words translated`);
  }' "$OUT"
