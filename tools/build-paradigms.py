#!/usr/bin/env python3
"""
Builds the labelled form tables of Other forms (story VT15): per dictionary word, its forms in the cells of the
table learners know from grammar books, from Wiktionary's own tables through the Wiktextract export (kaikki.org),
into public/forms/paradigms.<language>.txt.gz.

    curl -s https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl | python3 tools/build-paradigms.py es

The format (read by src/forms/paradigms.ts):
    #hilight-paradigms 1 <language>
    @<kind> <cell> <cell> ...          the cells of each kind of table, in order
    <word>\t<kind>\t<form> <form> ...   one form per cell; "-" for none, "=" for the word itself, else the number of
                                         letters kept from the word followed by the rest ("4go" from tener is "tengo");
                                         a noun may add \t<gender>: m, f or mf (for its article, "el / los")
A cell with two forms keeps the first. Forms with a space or a hyphen are left out. Nothing is made up: a cell
Wiktionary does not fill stays empty, apart from an adjective that is the same for both genders, whose feminine
singular is the word itself.
"""
import gzip, json, sys, unicodedata

PERSONS = [('1s', {'first-person', 'singular'}), ('2s', {'second-person', 'singular'}), ('3s', {'third-person', 'singular'}),
           ('1p', {'first-person', 'plural'}), ('2p', {'second-person', 'plural'}), ('3p', {'third-person', 'plural'})]
SKIP_ALWAYS = {'vos-form', 'negative', 'combined-form', 'obsolete', 'archaic', 'dated', 'rare', 'nonstandard', 'misspelling', 'alternative'}

def noun_gender(d):
    """m, f or mf from the noun's head template ({{es-noun|m}}, {{es-noun|mfbysense}}); None when it gives none."""
    for h in d.get('head_templates', []):
        g = (h.get('args') or {}).get('1', '').split('-')[0]
        if g.startswith('mf'): return 'mf'
        if g in ('m', 'f'): return g
    return None

def tense(cell, tags, skip=()):
    return [(f'{cell}.{p}', tags | ptags, set(skip)) for p, ptags in PERSONS]

LANGS = {
    'es': {
        'verb': tense('ind.pres', {'indicative', 'present'}) + tense('ind.pret', {'indicative', 'preterite'}) +
                tense('ind.impf', {'indicative', 'imperfect'}) + tense('ind.fut', {'indicative', 'future'}) +
                tense('ind.cond', {'conditional'}) + tense('sub.pres', {'subjunctive', 'present'}) +
                tense('sub.impf', {'subjunctive', 'imperfect'}, {'imperfect-se'}) +
                [('imp.2s', {'imperative', 'second-person', 'singular'}, {'formal'}), ('imp.3s', {'imperative', 'third-person', 'singular'}, set()),
                 ('imp.1p', {'imperative', 'first-person', 'plural'}, set()), ('imp.2p', {'imperative', 'second-person', 'plural'}, {'formal'}),
                 ('imp.3p', {'imperative', 'third-person', 'plural'}, set()),
                 ('inf', {'infinitive'}, set()), ('ger', {'gerund'}, set()), ('part', {'participle', 'past'}, {'feminine', 'plural'})],
        'noun': [('sg', None, None), ('pl', {'plural'}, {'feminine'}), ('f.sg', {'feminine'}, {'plural', 'diminutive', 'augmentative'}), ('f.pl', {'feminine', 'plural'}, set())],
        'adj': [('m.sg', None, None), ('f.sg', {'feminine'}, {'plural', 'superlative', 'comparative', 'diminutive'}), ('m.pl', {'masculine', 'plural'}, set()), ('f.pl', {'feminine', 'plural'}, set())],
    },
}

def norm(text):
    return unicodedata.normalize('NFC', text).lower()

def encode(form, word):
    if form is None: return '-'
    if form == word: return '='
    keep = 0
    while keep < min(len(form), len(word)) and form[keep] == word[keep]: keep += 1
    return f'{keep}{form[keep:]}' if keep else f'0{form}'

def main():
    lang = sys.argv[1]
    kinds = LANGS[lang]
    entries = {}
    for line in sys.stdin:
        try: d = json.loads(line)
        except ValueError: continue
        kind = d.get('pos')
        if kind not in kinds or not d.get('word'): continue
        word = norm(d['word'])
        if ' ' in word or '-' in word: continue
        forms = [(norm(f['form']), set(f.get('tags', []))) for f in d.get('forms', []) if f.get('form') and f.get('tags')]
        forms = [(f, t) for f, t in forms if ' ' not in f and '-' not in f and f != '-' and not (t & SKIP_ALWAYS)]
        if not forms: continue
        cells = []
        for cell, need, skip in kinds[kind]:
            if need is None:
                cells.append(word)
                continue
            found = next((f for f, t in forms if need <= t and not (t & skip)), None)
            cells.append(found)
        if kind == 'adj':
            names = [c for c, *_ in kinds[kind]]
            m, f = cells[names.index('m.pl')], cells[names.index('f.pl')]
            if cells[names.index('f.sg')] is None and m is not None and m == f: cells[names.index('f.sg')] = word
        filled = sum(1 for c in cells[1:] if c is not None) if kind != 'verb' else sum(1 for c in cells if c is not None)
        if filled == 0 or (kind == 'verb' and filled < 12): continue
        key = (word, kind)
        if key not in entries: entries[key] = (cells, noun_gender(d) if kind == 'noun' else None)
    out = [f'#hilight-paradigms 1 {lang}'] + [f'@{k} ' + ' '.join(c for c, *_ in v) for k, v in kinds.items()]
    for (word, kind), (cells, gender) in sorted(entries.items()):
        out.append(f'{word}\t{kind}\t' + ' '.join(encode(c, word) for c in cells) + (f'\t{gender}' if gender else ''))
    data = ('\n'.join(out) + '\n').encode()
    with open(f'public/forms/paradigms.{lang}.txt.gz', 'wb') as fh:
        fh.write(gzip.compress(data, 9, mtime=0))
    counts = {}
    for _, kind in entries: counts[kind] = counts.get(kind, 0) + 1
    print(lang, counts, len(data), 'bytes raw', file=sys.stderr)

main()
