# Which word and which sense a spelling usually has

Wiktionary lists a word's senses by their history, and Arabic spells several words alike. To find what readers of
today's text meet, the words are counted in translations (Arabic, 23 Dec 2026):

1. Take modern text the language's checks have not used, tens of thousands of sentences.
2. Translate each sentence with the app's own model (`tools/translation-engine.mjs`), with every word wrapped in a
   numbered link. The model carries the links over, so each printed word comes back with its English.
3. Count, for each printed word, the English words it became.
4. Compare the counts with the senses the app shows:
   - another sense of the same word fits better: a line in `tools/usual-senses-checked-<lang>.txt`, and in
     `src/dictionary/usual-senses/<lang>.txt`;
   - no sense fits but another dictionary word's does: a `spelling word` line in `src/forms/usual/<lang>.txt`;
   - no sense says it plainly: our own words for it, a line `word<TAB>Word class<TAB>definition` in the same two files
     of usual senses, or in `src/dictionary/glosses/` where the dictionary has no entry at all.
5. Read every line by hand. News says "fund" where a novel says "box": leave out a sense only news uses.
6. Judge the change on pages that were kept aside, never on the counted text.
