#!/usr/bin/env python3
"""
Writes src/dictionary/hindi-nukta.txt: the Hindi words English Wiktionary spells with a nukta (रक़म, फ़ीसदी, मुक़ाबले)
whose spelling without it is not a word or form of its own there. Hindi news is often printed without the nukta, and the
app then looks the word up in Wiktionary's spelling (src/dictionary/hindi-nukta.ts).

    curl -O https://kaikki.org/dictionary/Hindi/kaikki.org-dictionary-Hindi.jsonl.gz
    python3 tools/build-hindi-nukta.py kaikki.org-dictionary-Hindi.jsonl.gz

Headwords and their listed forms are read; a spelling without the nukta that two words could stand for is left out.
"""
import gzip, json, sys, unicodedata

NUKTA = '़'


def nfc(text):
    return unicodedata.normalize('NFC', text)


def without_nukta(word):
    return nfc(unicodedata.normalize('NFD', word).replace(NUKTA, ''))


def devanagari(word):
    return word != '' and all('ऀ' <= c <= 'ॿ' for c in word)


known = set()
for line in gzip.open(sys.argv[1], 'rt', encoding='utf-8'):
    entry = json.loads(line)
    if entry.get('lang_code') != 'hi':
        continue
    known.add(nfc(entry['word']))
    for form in entry.get('forms', []):
        spelled = nfc(form.get('form', ''))
        if devanagari(spelled):
            known.add(spelled)

spellings = {}
for word in known:
    bare = without_nukta(word)
    if bare != word and bare not in known:
        spellings.setdefault(bare, set()).add(word)
lines = sorted(next(iter(words)) for words in spellings.values() if len(words) == 1)
with open('src/dictionary/hindi-nukta.txt', 'w', encoding='utf-8') as out:
    out.write('\n'.join(lines) + '\n')
print(len(lines), 'spellings')
