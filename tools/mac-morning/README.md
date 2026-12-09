# Mac tasks for the morning of 9 Dec 2026

Run from the hilight checkout on the Mac after `git pull`. Each script runs with one command and prints what it did.
The cloud can't do these: Wiktionary's api.php answers it 429, and StoryWeaver and Wikisource are out of its reach.

| Order | Task | Command | Time |
|---|---|---|---|
| 1 | Save word-history test pages (fr, ar, zh, ru, fi) | `node tools/mac-morning/save-history-pages.mjs` | about 2 min |
| 2 | Look for a Finnish starter book in modern spelling | `node tools/mac-morning/find-finnish-books.mjs > ~/hilight-data/finnish-candidates.json` | about 1 min |
| 3 | First-definition check with real sentence translation (after the models are uploaded) | `bash tools/mac-morning/translation-check.sh es`, then without `es` for all | 8 min for one language, 2 to 3 h for all |

After each step, hand the output back to the cloud thread: the new files in `tests/fixtures/word-history/` (commit
them on a new branch and push), `~/hilight-data/finnish-candidates.json`, and `~/hilight-data/translation-check/`.
The cloud then writes the history tests, builds the Finnish book and judges the translated definitions.

Arabic root pages are not needed from the Mac: the Arabic family misses (50% of words) are words with an article,
"and" or a pronoun attached (الدجاجة, وكان), not missing roots, and that is fixed in the app, in the cloud.
