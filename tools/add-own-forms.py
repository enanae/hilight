#!/usr/bin/env python3
"""
Adds the forms of tools/own-forms-uk.txt to the Ukrainian table as it stands, without building it again: the present
table came from an older build, and a new one would change words that readers have levels on (29 Dec 2026). A form the
table has already keeps its words, and is named here so that it can be taken out of the list.

  python3 tools/add-own-forms.py && node tools/forms-index.mjs
"""
import gzip

TABLE = 'public/forms/forms.uk.txt.gz'
OWN = 'tools/own-forms-uk.txt'
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'


def printed(lemma, edit):
    edit = edit.split('|')[0]
    return lemma[:B36.index(edit[0])] + edit[1:]


def edit_of(form, lemma):
    keep = 0
    while keep < min(len(form), len(lemma), 35) and form[keep] == lemma[keep]: keep += 1
    return B36[keep] + form[keep:]


def main():
    with gzip.open(TABLE, 'rt', encoding='utf-8') as fh: head, *lines = fh.read().splitlines()
    table = {lemma: edits for lemma, *edits in (line.split(' ') for line in lines)}
    known = set(table) | {printed(lemma, edit) for lemma, edits in table.items() for edit in edits}
    added = 0
    with open(OWN, encoding='utf-8') as fh:
        for lemma, *forms in (line.split() for line in fh if not line.startswith('#')):
            theirs = {printed(lemma, edit) for edit in table.get(lemma, [])}
            others = [word for word in (lemma, *forms) if word in known and word not in theirs and not (word == lemma and lemma in table)]
            if others: print(lemma, 'left to other words:', *others)
            if lemma in others: continue
            new = [form for form in dict.fromkeys(forms) if form not in known]
            known.update((lemma, *new))
            table[lemma] = sorted({*table.get(lemma, []), *(edit_of(form, lemma) for form in new)})
            added += len(new)
    text = '\n'.join([head, *(' '.join([lemma, *edits]) for lemma, edits in sorted(table.items()))]) + '\n'
    with open(TABLE, 'wb') as fh: fh.write(gzip.compress(text.encode(), 9, mtime=0))
    print(added, 'forms added')


if __name__ == '__main__':
    main()
