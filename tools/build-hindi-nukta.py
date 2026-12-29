#!/usr/bin/env python3
"""
Writes src/dictionary/hindi-spellings/nukta-hi.txt: the Hindi words English Wiktionary spells with a nukta (रक़म, फ़ीसदी, मुक़ाबले)
whose spelling without it is not a word of its own there, nor a form of another word. Hindi news is often printed without
the nukta, and the app then looks the word up in Wiktionary's spelling (src/dictionary/hindi-nukta.ts).

    curl -O https://kaikki.org/dictionary/Hindi/kaikki.org-dictionary-Hindi.jsonl.gz
    python3 tools/build-hindi-nukta.py kaikki.org-dictionary-Hindi.jsonl.gz

Its headwords and their listed forms are read, and the words HiLight defines itself (glosses-hi.txt: ब्राउज़र); a spelling without the nukta that two words could stand for is left out.
"""
import gzip, json, sys, unicodedata

NUKTA = '़'


def nfc(text):
    return unicodedata.normalize('NFC', text)


def without_nukta(word):
    return nfc(unicodedata.normalize('NFD', word).replace(NUKTA, ''))


def devanagari(word):
    return word != '' and all('ऀ' <= c <= 'ॿ' for c in word)


headwords = set()
listed_by = {}
for line in gzip.open(sys.argv[1], 'rt', encoding='utf-8'):
    entry = json.loads(line)
    if entry.get('lang_code') != 'hi':
        continue
    headword = nfc(entry['word'])
    headwords.add(headword)
    listed_by.setdefault(headword, set()).add(headword)
    for spelled in (nfc(form.get('form', '')) for form in entry.get('forms', [])):
        if devanagari(spelled):
            listed_by.setdefault(spelled, set()).add(headword)

for line in open('src/dictionary/glosses/glosses-hi.txt', encoding='utf-8'):
    word = nfc(line.split('\t')[0])
    headwords.add(word)
    listed_by.setdefault(word, set()).add(word)

spellings = {}
for word, owners in listed_by.items():
    bare = without_nukta(word)
    # बुखार has no page of its own: only the page of बुख़ार lists it, as another spelling.
    if bare != word and bare not in headwords and listed_by.get(bare, owners) <= owners:
        spellings.setdefault(bare, set()).add(word)


def one_word(words):
    """The one spelling these are, or None: of several that a single page lists, the page's own (ज़ख़्म of ज़ख़्म and ज़ख्म)."""
    if len(words) == 1:
        return next(iter(words))
    owners = set.union(*(listed_by[word] for word in words))
    return next(iter(owners & words), None) if len(owners) == 1 else None


lines = sorted(filter(None, map(one_word, spellings.values())))
with open('src/dictionary/hindi-spellings/nukta-hi.txt', 'w', encoding='utf-8') as out:
    out.write('\n'.join(lines) + '\n')
print(len(lines), 'spellings')
