#!/usr/bin/env python3
"""
Builds src/text/hyphenated-words/<lang>.txt: the words written with a hyphen that English Wiktionary lists whole in the
language (French grand-mère, arc-en-ciel; Portuguese arco-íris), for src/text/hyphenated-words.ts.

Kept: headwords with a hyphen between letters, not a prefix or suffix, not a name, with a sense of their own (not only
"form of"), whose pieces are all among the language's 60,000 commonest words (wordfreq). Left out: words that end in a
pronoun, which the language writes after a verb with a hyphen (French a-t-il, allez-y; Portuguese dá-lhe): those are
two words, which the app looks up apart.

    curl -s https://kaikki.org/dictionary/French/kaikki.org-dictionary-French.jsonl | python3 tools/build-hyphenated-words.py fr

Wiktionary text is CC BY-SA; wordfreq's lists are CC BY-SA 4.0.
"""
import json
import re
import sys

TOP = 60000
OUT = 'src/text/hyphenated-words'
# Pronouns written after a verb with a hyphen: a word ending in one is a verb and its pronoun.
PRONOUNS = {
    'fr': {'t', 'il', 'elle', 'on', 'ils', 'elles', 'je', 'tu', 'nous', 'vous', 'y', 'en', 'le', 'la', 'les', 'moi', 'toi', 'lui', 'leur', 'ce'},
    'pt': {'se', 'me', 'te', 'lhe', 'lhes', 'lo', 'la', 'los', 'las', 'no', 'na', 'nos', 'nas', 'vos', 'o', 'a', 'os', 'as'},
}
SKIPPED = {'name', 'prefix', 'suffix', 'character', 'romanization', 'abbrev'}
LETTER = re.compile(r'[^\W\d_]')


def keep(code, word, entry, common):
    if '-' not in word or word.startswith('-') or word.endswith('-') or ' ' in word or '--' in word:
        return False
    if entry.get('pos') in SKIPPED:
        return False
    pieces = word.lower().split('-')
    if not all(LETTER.search(piece) for piece in pieces) or not all(piece in common for piece in pieces):
        return False
    if pieces[-1] in PRONOUNS.get(code, set()):
        return False
    return any(not (sense.get('form_of') or sense.get('alt_of')) for sense in entry.get('senses') or [])


def main(code):
    from wordfreq import top_n_list

    common = set(top_n_list(code, TOP))
    found = set()
    for line in sys.stdin:
        if '-' not in line[:300]:
            continue
        entry = json.loads(line)
        word = entry.get('word', '')
        if keep(code, word, entry, common):
            found.add(word.lower())
    header = f'# Words written with a hyphen that Wiktionary lists whole ({code}; tools/build-hyphenated-words.py).\n'
    with open(f'{OUT}/{code}.txt', 'w', encoding='utf8') as out:
        out.write(header + '\n'.join(sorted(found)) + '\n')
    print(code, len(found), file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1])
