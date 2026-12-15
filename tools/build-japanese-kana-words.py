"""
Write src/text/analysers/japanese-kana-words.txt: everyday Japanese words written in hiragana, for the
analyser to keep whole (round 16, 15 Dec 2026).

IPADIC knows とちゅう only as 途中, so written in hiragana it is cut into the longest pieces it knows (とち "to flub" +
ゅう). Wiktionary has a page for each such kana spelling, pointing to the kanji words it stands for. A spelling is
listed when one of those words is common (wordfreq's Japanese counts, which are of words in kanji) and the spelling has
three kana or more; two-kana words are too often made of a particle and another word.

Usage: python3 tools/build-japanese-kana-words.py kaikki.org-dictionary-Japanese.jsonl
  (from https://kaikki.org/dictionary/Japanese/kaikki.org-dictionary-Japanese.jsonl; needs `pip install wordfreq`)
"""
import json
import math
import re
import sys

from wordfreq import get_frequency_dict

OUT = 'src/text/analysers/japanese-kana-words.txt'
HIRAGANA = re.compile(r'^[ぁ-ゟ]{3,8}$')
HAN = re.compile(r'[一-鿿]')
# Classes kept: words that do not inflect, and na-adjectives (ぶきみ, 不気味). Verbs and i-adjectives inflect: the
# analyser joins their endings itself.
CLASSES = {'noun': 'noun', 'adv': 'adverb', 'adj': 'adjective', 'pron': 'noun', 'num': 'noun', 'counter': 'noun'}
MIN_ZIPF = 3.0

freq = get_frequency_dict('ja')


def zipf(word: str) -> float:
    f = freq.get(word)
    return math.log10(f) + 9 if f else 0.0


def main(path: str) -> None:
    targets: dict[str, list[str]] = {}
    classes: dict[str, str] = {}
    na_adjectives: set[str] = set()
    with open(path, encoding='utf-8') as lines:
        for line in lines:
            entry = json.loads(line)
            word = entry.get('word', '')
            pos = entry.get('pos', '')
            if pos == 'soft-redirect' and HIRAGANA.match(word):
                targets.setdefault(word, []).extend(t for t in entry.get('redirects', []) if HAN.search(t))
            elif HAN.search(word) and pos in CLASSES:
                if word not in classes or classes[word] == 'noun':
                    classes[word] = CLASSES[pos]
                if pos == 'adj' and any(t.get('name') == 'ja-adj' and t.get('args', {}).get('infl') in ('na', 'な') for t in entry.get('head_templates', [])):
                    na_adjectives.add(word)
            elif HIRAGANA.match(word) and pos in CLASSES:
                kanji = [f['form'] for f in entry.get('forms', []) if HAN.search(f.get('form', ''))]
                targets.setdefault(word, []).extend(kanji)
    rows = []
    for kana, words in sorted(targets.items()):
        kept = [w for w in dict.fromkeys(words) if w in classes and (classes[w] != 'adjective' or w in na_adjectives or not w.endswith('い'))]
        if not kept:
            continue
        best = max(kept, key=zipf)
        if zipf(best) < MIN_ZIPF:
            continue
        mark = {'noun': '', 'adverb': '\tadverb', 'adjective': '\tadjective'}[classes[best]]
        rows.append(f'{kana}{mark}')
    with open(OUT, 'w', encoding='utf-8') as out:
        out.write('# Hiragana spelling of a common word, and its class when not a noun. Written by tools/build-japanese-kana-words.py.\n')
        out.write('\n'.join(rows) + '\n')
    print(len(rows), 'words')


if __name__ == '__main__':
    main(sys.argv[1])
