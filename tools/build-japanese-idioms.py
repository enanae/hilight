"""
Write src/text/analysers/japanese-idioms.txt: Japanese four-character idioms (四字熟語), for the analyser to keep
whole (17 Dec 2026).

IPADIC knows the common ones (一石二鳥, 自業自得) as one word, but cuts about half of the rest into two words
(問答 + 無用, 一意 + 専心), and each half then shows its own definition, not the idiom's. Wiktionary puts the idioms in
the category "Japanese yojijukugo"; every one written in four kanji is listed.

Usage: python3 tools/build-japanese-idioms.py kaikki.org-dictionary-Japanese.jsonl
  (from https://kaikki.org/dictionary/Japanese/kaikki.org-dictionary-Japanese.jsonl)
"""
import json
import re
import sys

OUT = 'src/text/analysers/japanese-idioms.txt'
FOUR_KANJI = re.compile(r'^[一-鿿々]{4}$')
CATEGORY = 'Japanese yojijukugo'


def names(categories):
    return {c if isinstance(c, str) else c.get('name', '') for c in categories}


def is_idiom(entry):
    found = names(entry.get('categories', []))
    for sense in entry.get('senses', []):
        found |= names(sense.get('categories', []))
    return CATEGORY in found


def main(path):
    idioms = set()
    with open(path, encoding='utf-8') as lines:
        for line in lines:
            if 'yojijukugo' not in line:
                continue
            entry = json.loads(line)
            if FOUR_KANJI.match(entry.get('word', '')) and is_idiom(entry):
                idioms.add(entry['word'])
    with open(OUT, 'w', encoding='utf-8') as out:
        out.write('# Written by tools/build-japanese-idioms.py from English Wiktionary (CC BY-SA 4.0), category "Japanese yojijukugo".\n')
        out.write(''.join(word + '\n' for word in sorted(idioms)))
    print(f'{len(idioms)} idioms written to {OUT}')


if __name__ == '__main__':
    main(sys.argv[1])
