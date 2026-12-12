#!/usr/bin/env python3
"""
Builds public/forms/forms.nb.nynorsk.txt.gz: Nynorsk forms that Bokmål does not have (gjekk, kjem, eg, ikkje), each
with its Nynorsk dictionary form (gå, kome, eg, ikkje), from English Wiktionary's Norwegian Nynorsk entries through the
Wiktextract export (kaikki.org, CC BY-SA 4.0). Norwegian books are read as Bokmål; a Nynorsk book, or a Nynorsk
passage in one, then still finds its words' dictionary forms. Forms the Bokmål tables already know are left out, so
the file never changes what a Bokmål word is read as.

    curl -s 'https://kaikki.org/dictionary/Norwegian%20Nynorsk/kaikki.org-dictionary-NorwegianNynorsk.jsonl' > nn.jsonl
    python3 tools/build-nynorsk-forms.py nn.jsonl ranks.txt

A form Bokmål knows only as a rare word of its own or a rare word's form (kjem: kjemme "comb"; gjekk) is kept too,
when the form itself is common: in a Norwegian text it is almost always the Nynorsk word (kjem: kome). <ranks.txt>
is a list of Norwegian words most used first (tools/wordfreq-ranks.py on wordfreq's large_nb list, which holds both
written forms); only its order is used. The file is read before the Bokmål tables (tools/forms-index.mjs), so such a
form's Nynorsk dictionary form comes first.

The format is src/forms/table.ts's ("#hilight-forms 1 lemma-edits"); run node tools/forms-index.mjs after.
"""
import gzip
import json
import re
import sys
from collections import defaultdict

B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
SKIP = {'table-tags', 'inflection-template', 'class', 'romanization', 'obsolete', 'archaic', 'dated', 'rare', 'nonstandard',
        'misspelling', 'dialectal', 'canonical', 'genitive'}
WORD = re.compile(r'^[a-zæøåéèêóòôüäö]+$')
KINDS = {'verb', 'noun', 'adj', 'pron', 'det', 'adv', 'num'}


COMMON = 30000   # a form among this many most used words is common
RARE = 60000     # a dictionary form past this many is rare


def read_forms_table(path):
    """Every form and dictionary form of one of the app's tables, with the form's dictionary forms."""
    known = defaultdict(set)
    with gzip.open(path, 'rt', encoding='utf-8') as fh:
        next(fh)
        for line in fh:
            lemma, *edits = line.rstrip('\n').split(' ')
            known[lemma].add(lemma)
            for edit in edits:
                bar = edit.find('|')
                known[lemma[:B36.index(edit[0])] + (edit[1:bar] if bar >= 0 else edit[1:])].add(lemma)
    return known


def nynorsk_forms(path):
    """Each Nynorsk form, with the Nynorsk dictionary forms it is a form of."""
    found = defaultdict(set)
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            d = json.loads(line)
            if d.get('pos') not in KINDS: continue
            for f in d.get('forms', []):
                if not set(f.get('tags') or []) & SKIP: found[(f.get('form') or '').lower()].add(d.get('word', ''))
    return found


def main():
    wiktionary = read_forms_table('public/forms/forms.nb.wiktionary.txt.gz')
    known = defaultdict(set, {form: set(lemmas) for form, lemmas in wiktionary.items()})
    for form, lemmas in read_forms_table('public/forms/forms.nb.ordbank.txt.gz').items(): known[form] |= lemmas
    rank = {}
    with open(sys.argv[2], encoding='utf-8') as fh:
        for i, line in enumerate(fh): rank.setdefault(line.strip(), i)
    far = len(rank) + 1
    # Forms Bokmål knows only as rare words: read as Nynorsk.
    weak = {form for form, lemmas in known.items() if rank.get(form, far) < COMMON and all(rank.get(l, far) > RARE for l in lemmas)}
    # Forms only the word bank knows, and only as their own word (gjekk), that Nynorsk has as a form of a common word
    # (gå): read as Nynorsk too.
    nynorsk = nynorsk_forms(sys.argv[1])
    weak |= {form for form, lemmas in known.items() if form not in wiktionary and all(rank.get(l, far) > RARE for l in lemmas - {form})
             and any(lemma != form and rank.get(lemma, far) < COMMON for lemma in nynorsk.get(form, ()))}
    # A Nynorsk dictionary form that Bokmål reads only as another word's form (jenta: jente) gets no line: a line's
    # first word is a dictionary form, and jenta would become one.
    only_form = {form for form, lemmas in known.items() if form not in lemmas}
    known = {form for form in known if form not in weak}
    lemmas_of = defaultdict(list)
    with open(sys.argv[1], encoding='utf-8') as fh:
        for line in fh:
            d = json.loads(line)
            lemma = d.get('word', '')
            if d.get('pos') not in KINDS or not WORD.match(lemma): continue
            if all('form-of' in (s.get('tags') or []) or s.get('form_of') for s in d.get('senses', [])): continue
            for f in d.get('forms', []):
                form = (f.get('form') or '').lower()
                if not WORD.match(form) or set(f.get('tags') or []) & SKIP or form in known: continue
                if lemma not in lemmas_of[form]: lemmas_of[form].append(lemma)
            if lemma not in known and lemma not in lemmas_of[lemma]: lemmas_of[lemma].insert(0, lemma)
    edits = defaultdict(list)
    for form, lemmas in lemmas_of.items():
        lemmas.sort(key=lambda lemma: rank.get(lemma, far))  # the most used dictionary form first (kjem: kome, not koma)
        for place, lemma in enumerate(lemmas):
            if form == lemma and len(lemmas) == 1: edits.setdefault(lemma, []); continue
            keep = 0
            while keep < min(len(form), len(lemma), 35) and form[keep] == lemma[keep]: keep += 1
            edits[lemma].append(B36[keep] + form[keep:] + (f'|{place}' if len(lemmas) > 1 else ''))
    edits = {lemma: e for lemma, e in edits.items() if lemma not in only_form}
    out = ['#hilight-forms 1 lemma-edits'] + [' '.join([lemma] + sorted(set(e))) for lemma, e in sorted(edits.items())]
    with open('public/forms/forms.nb.nynorsk.txt.gz', 'wb') as fh:
        fh.write(gzip.compress(('\n'.join(out) + '\n').encode(), 9, mtime=0))
    print(len(out) - 1, 'lines', sum(len(e) for e in edits.values()), 'pairs', file=sys.stderr)


if __name__ == '__main__':
    main()
