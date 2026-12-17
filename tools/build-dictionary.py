#!/usr/bin/env python3
"""
Builds public/dictionaries/<lang>/, the dictionary a reader can download to look words up offline, from English
Wiktionary through the Wiktextract export (kaikki.org, CC BY-SA 4.0): the same dictionary the app asks online, so
an answer offline reads like the answer online (src/dictionary/offline-dictionary.ts reads it).

    curl -s https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl > es.jsonl
    python3 tools/build-dictionary.py es es.jsonl

Norwegian Bokmål also takes the Nynorsk words that have no Bokmål entry, as the app does online (wiktionary.ts SISTERS):

    python3 tools/build-dictionary.py nb nb.jsonl nn.jsonl

The words are sorted as JavaScript compares strings (by UTF-16 code units) and cut into parts of about PART_BYTES, so
that a lookup reads one small part, not the whole dictionary. Each part is a gzipped text file named by its contents;
index.json lists the parts with the first word of each. A line is one entry: the word, its part of speech as
Wiktionary heads it, then its definitions, each one of:

    text                    a definition ("house")
    (labels) text           a definition with Wiktionary's labels ("(music) bass")
    @lemma@text             a form of another word ("first-person singular present indicative of bajar")

separated by tabs (a definition never holds a tab or a line break).
"""
import gzip
import hashlib
import json
import os
import re
import sys

PART_BYTES = 192 * 1024
MAX_DEFINITIONS = 12
FORMAT = 1

HEADINGS = {
    'noun': 'Noun', 'verb': 'Verb', 'adj': 'Adjective', 'adv': 'Adverb', 'name': 'Proper noun', 'pron': 'Pronoun',
    'det': 'Determiner', 'prep': 'Preposition', 'postp': 'Postposition', 'conj': 'Conjunction', 'intj': 'Interjection',
    'num': 'Numeral', 'article': 'Article', 'particle': 'Particle', 'phrase': 'Phrase', 'prep_phrase': 'Prepositional phrase',
    'proverb': 'Proverb', 'suffix': 'Suffix', 'prefix': 'Prefix', 'infix': 'Infix', 'interfix': 'Interfix',
    'affix': 'Affix', 'contraction': 'Contraction', 'character': 'Han character', 'symbol': 'Symbol',
    'counter': 'Counter', 'classifier': 'Classifier', 'abbrev': 'Abbreviation', 'adnominal': 'Adnominal',
    'romanization': 'Romanization', 'punct': 'Punctuation mark', 'root': 'Root', 'combining_form': 'Combining form',
}
# Entries no reader looks up from a book.
SKIP_POS = {'romanization', 'punct', 'symbol'}
SKIP_TAGS = {'misspelling'}
INFLECTION_OF = re.compile(r'^(?:inflection|conjugation|declension) of (.+?):?$')
SPACES = re.compile(r'\s+')


def clean(text):
    return SPACES.sub(' ', text).strip()


def definition(sense):
    """A sense as one definition of the format above, or None."""
    glosses = sense.get('glosses') or []
    if not glosses or SKIP_TAGS & set(sense.get('tags', [])):
        return None
    target = (sense.get('form_of') or sense.get('alt_of') or [{}])[0].get('word')
    if target:
        first = INFLECTION_OF.match(clean(glosses[0]))
        # "inflection of casar:" over "third-person singular present indicative" reads as one line.
        text = f'{clean(glosses[-1])} of {target}' if first and len(glosses) > 1 else clean(glosses[-1])
        return f'@{clean(target)}@{text}' if '@' not in target else None
    raw = sense.get('raw_glosses') or glosses
    text = clean(raw[-1])
    return text or None


def entries(paths, only_missing_from=None):
    for path in paths:
        with open(path, encoding='utf-8') as lines:
            for line in lines:
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue
                word = entry.get('word')
                pos = entry.get('pos', '')
                if not word or '\t' in word or '\n' in word or pos in SKIP_POS:
                    continue
                if only_missing_from is not None and word in only_missing_from:
                    continue
                definitions = []
                for sense in entry.get('senses', []):
                    found = definition(sense)
                    if found and found not in definitions:
                        definitions.append(found.replace('\t', ' '))
                if definitions:
                    yield word, HEADINGS.get(pos, pos.replace('_', ' ').capitalize()), definitions[:MAX_DEFINITIONS]


def js_order(word):
    """How JavaScript's < orders strings: by UTF-16 code units."""
    return word.encode('utf-16-be')


def write_parts(language, lines, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for old in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, old))
    parts, chunk, size = [], [], 0

    def flush():
        nonlocal chunk, size
        if not chunk:
            return
        data = gzip.compress(''.join(chunk).encode('utf-8'), compresslevel=9, mtime=0)
        name = hashlib.sha256(data).hexdigest()[:12] + '.txt.gz'
        with open(os.path.join(out_dir, name), 'wb') as f:
            f.write(data)
        parts.append({'first': chunk[0].split('\t', 1)[0], 'file': name, 'bytes': len(data)})
        chunk, size = [], 0

    previous = None
    for word, line in lines:
        # One word's lines stay in one part, so that a lookup reads them all.
        if size >= PART_BYTES and word != previous:
            flush()
        chunk.append(line)
        size += len(line.encode('utf-8'))
        previous = word
    flush()
    index = {
        'format': FORMAT,
        'language': language,
        'source': 'English Wiktionary through Wiktextract (kaikki.org), CC BY-SA 4.0',
        'entries': len(lines),
        'bytes': sum(part['bytes'] for part in parts),
        'parts': parts,
    }
    with open(os.path.join(out_dir, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, indent=0)
    return index


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    language, own, *sisters = sys.argv[1:]
    found = list(entries([own]))
    words = {word for word, _, _ in found}
    if sisters:
        found += entries(sisters, only_missing_from=words)
    lines = sorted(((word, '\t'.join([word, pos, *definitions]) + '\n') for word, pos, definitions in found), key=lambda pair: js_order(pair[0]))
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'dictionaries', language)
    index = write_parts(language, lines, root)
    print(f"{language}: {index['entries']} entries, {len(index['parts'])} parts, {index['bytes'] / 1e6:.1f} MB")


if __name__ == '__main__':
    main()
