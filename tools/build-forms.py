#!/usr/bin/env python3
"""
Builds public/forms/forms.<lang>.txt.gz, the table of every form of a language's words with its dictionary forms
("fece": fare; "si": si, essere), from English Wiktionary through the Wiktextract export (kaikki.org, CC BY-SA 4.0).
Spanish and Norwegian had such a table; Italian, Portuguese, French and German had only the tables shown on a word's
Forms tab, so a word's dictionary form was known only once the word had been looked up, and an expression was found
only as printed (14 Dec 2026: "si fece avanti" was never farsi avanti).

    curl -s https://kaikki.org/dictionary/Italian/kaikki.org-dictionary-Italian.jsonl > it.jsonl
    python3 tools/wordfreq-ranks.py large_it.msgpack.gz > it-ranks.txt
    python3 tools/build-forms.py it it.jsonl it-ranks.txt

A form comes from a dictionary entry's own forms (its conjugation or declension) and from the entries that say they
are a form of another word ("fa": form of fare). Where a form has several dictionary forms, the one most used comes
first, by a wordfreq list (<ranks.txt>, tools/wordfreq-ranks.py; only its order is used, and it is not shipped).
Old, rare and misspelt forms are left out, as tools/build-nynorsk-forms.py does.

The format is src/forms/table.ts's ("#hilight-forms 1 lemma-edits"); run node tools/forms-index.mjs after.
"""
import gzip
import json
import re
import sys
from collections import defaultdict

B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
SKIP = {'table-tags', 'inflection-template', 'class', 'romanization', 'obsolete', 'archaic', 'dated', 'rare', 'nonstandard',
        'misspelling', 'dialectal', 'canonical', 'poetic', 'literary', 'abbreviation', 'error-unrecognized-form',
        'multiword-construction', 'auxiliary', 'diminutive', 'augmentative', 'alternative'}
# Letters only: forms with an apostrophe, a hyphen or a space ("dell'", "dar-se", "ha fatto") are not one printed word.
WORD = re.compile(r'^[^\W\d_]+$')
# Words some exports put in a form's place (a table's label).
NOT_FORMS = SKIP | {'archaic', 'regional', 'imperative', 'participle', 'gerund', 'infinitive', 'subjunctive', 'indicative',
                    'conditional', 'present', 'past', 'future', 'imperfect', 'preterite', 'singular', 'plural', 'masculine',
                    'feminine', 'personal', 'impersonal', 'auxiliary'}
# Italian dictionaries mark the stress inside a word ("fàccio", "avére"); a book does only on its last letter (città).
INNER_STRESS = {'it': re.compile(r'[àèéìíòóùú].')}
# Languages that write their nouns with a capital.
CAPITAL_NOUNS = {'de'}
KINDS = {'verb', 'noun', 'adj', 'pron', 'det', 'adv', 'num', 'article', 'prep', 'conj', 'particle'}


def form_of(sense):
    """The dictionary forms a sense says its word is a form of, unless the sense is old, rare or misspelt."""
    tags = set(sense.get('tags') or [])
    if tags & SKIP: return []
    return [f.get('word', '') for f in sense.get('form_of') or []] if 'form-of' in tags or sense.get('form_of') else []


def main():
    language, path, ranks = sys.argv[1:4]
    rank = {}
    with open(ranks, encoding='utf-8') as fh:
        for i, line in enumerate(fh): rank.setdefault(line.strip(), i)
    far = len(rank) + 1
    lemmas_of = defaultdict(list)
    lemmas = set()

    stress = INNER_STRESS.get(language)

    def add(form, lemma):
        if form in NOT_FORMS or not WORD.match(form) or not WORD.match(lemma) or lemma in lemmas_of[form]: return
        if stress and (stress.search(form) or stress.search(lemma)): return
        lemmas_of[form].append(lemma)

    with open(path, encoding='utf-8') as fh:
        for line in fh:
            d = json.loads(line)
            if d.get('lang_code') != language or d.get('pos') not in KINDS: continue
            word = d.get('word', '')
            # A name is not a word's form ("Marco"). German writes every noun with a capital, so there a capital is
            # kept in the dictionary form (Wärme, not wärmen, for a capitalised Wärme: src/forms/registry.ts).
            # Forms are keyed in lower case, as the app reads words (src/forms/table.ts tableKey).
            # Only a noun keeps its capital: a capitalised pronoun (Sie, Ihr) is the same word as a sentence starts
            # it, and an abbreviation (AN) is no word's form.
            capital = word[:1] != word[:1].lower()
            if not word or (capital and (language not in CAPITAL_NOUNS or d.get('pos') != 'noun' or word[1:2] != word[1:2].lower())): continue
            key = word.lower()
            senses = d.get('senses', [])
            pointed = [lemma for sense in senses for lemma in form_of(sense)]
            only_form = senses and all('form-of' in (s.get('tags') or []) or s.get('form_of') for s in senses)
            for lemma in pointed: add(key, lemma)
            if only_form: continue
            lemmas.add(word)
            add(key, word)
            for f in d.get('forms', []):
                if set(f.get('tags') or []) & SKIP: continue
                add((f.get('form') or '').lower(), word)

    # A form's dictionary forms, most used first; a dictionary form that is only some other word's form gets no line
    # of its own (its first word would become a dictionary form).
    edits = defaultdict(list)
    for form, found in lemmas_of.items():
        found = [lemma for lemma in found if lemma in lemmas]
        if not found: continue
        # The word as its own dictionary form goes last: its count is every use of the spelling ("sono" is far more
        # often essere than the noun "sleep"). Which is usual in real text is set after, from a treebank
        # (tools/build-usual-forms.ts, src/forms/usual/<lang>.txt).
        # German is the other way round: the app's word keys are in lower case, so "schule" must still find the noun
        # Schule before schulen, and "weinen" the verb before Wein: there a spelling's own word comes first. Of two
        # own words the one in lower case does ("er", not the noun Er; "essen", not Essen), and of the rest the most
        # used, then the one in lower case ("großen" is groß, not Groß). A printed capital puts nouns first
        # (src/forms/registry.ts byCapital) where a caller has the print.
        if language in CAPITAL_NOUNS:
            found.sort(key=lambda lemma: (lemma.lower() != form, rank.get(lemma.lower(), far) if lemma.lower() != form else 0, lemma != lemma.lower()))
        else:
            found.sort(key=lambda lemma: (lemma.lower() == form, rank.get(lemma.lower(), far)))
        for place, lemma in enumerate(found):
            if form == lemma and len(found) == 1:
                edits.setdefault(lemma, [])
                continue
            keep = 0
            while keep < min(len(form), len(lemma), 35) and form[keep] == lemma[keep]: keep += 1
            edits[lemma].append(B36[keep] + form[keep:] + (f'|{place}' if len(found) > 1 else ''))
    out = ['#hilight-forms 1 lemma-edits'] + [' '.join([lemma] + sorted(set(e))) for lemma, e in sorted(edits.items())]
    with open(f'public/forms/forms.{language}.txt.gz', 'wb') as fh:
        fh.write(gzip.compress(('\n'.join(out) + '\n').encode(), 9, mtime=0))
    print(language, len(out) - 1, 'lines', sum(len(e) for e in edits.values()), 'pairs', file=sys.stderr)


if __name__ == '__main__':
    main()
