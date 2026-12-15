#!/usr/bin/env python3
"""
Builds Norwegian Bokmål's form tables (public/forms/paradigms.nb.txt.gz) from Norsk ordbank, the word bank behind
Bokmålsordboka (Språkbanken, Nasjonalbiblioteket, CC BY 4.0), in the format tools/build-paradigms.py describes.

    python3 tools/build-paradigms-ordbank.py <fullformsliste.txt> <ranks.txt> [<old paradigms.nb.txt.gz>] [<nynorsk.txt.gz>]

<nynorsk.txt.gz>: tables of Nynorsk words, made by tools/build-paradigms.py nb from the Norwegian Nynorsk export of
kaikki.org (copy the file it writes aside first). A Nynorsk word Bokmål has no table for (kome, vere, ete) keeps its
row, so that a Nynorsk book's words have their tables too (kjem: kome).

Only words with a form among the RANKED (default 100,000) most used are kept, and words the old file has (English
Wiktionary has a page for them): the whole ordbank is ~1 MB compressed, mostly rare compounds. A word of the old file
the ordbank does not have keeps its old row.

Why not Wiktionary, as the other languages: Wiktionary's Bokmål tables hold about 20,000 words and the ordbank about
150,000, and every form the norm allows. Bokmål allows several spellings of many forms (boka and boken, kastet and
kasta, dro and drog); a book prints one of them, and the reader must find its table whichever it is.

So a cell holds all the spellings the norm allows, the most used first: "4a/4en" is senga, then sengen. The order is
the word's place in <ranks.txt>, a list of Bokmål words most used first (tools/wordfreq-ranks.py on wordfreq's
large_nb list; only the order is used, the list is not shipped). The app shows the first spelling, or the one the
book printed.

<fullformsliste.txt> is the ordbank's list of every form with its tags (tab separated, UTF-8), as in
https://github.com/bitjungle/nobank (src/ordbank) or the ordbank's own download from Språkbanken.

Pronoun rows (jeg, meg, min) are not in the ordbank's shape: they are carried over from <old paradigms.nb.txt.gz>,
which tools/build-paradigms.py made. Determiners (min, mi, mitt, mine; denne, dette, disse) take the adjective's
cells they share: the form with en (and ei), with et, and the plural.
"""
import gzip
import os
import sys
from collections import defaultdict

# The cells of each kind, as tools/build-paradigms.py names them for nb (and src/forms/more-layouts.ts lays out).
CELLS = {
    'verb': ['inf', 'pres', 'past', 'perf', 'imp', 'pass', 'part.pres'],
    'noun': ['indef.sg', 'def.sg', 'indef.pl', 'def.pl'],
    'adj': ['base', 'neut', 'def', 'pl', 'comp', 'sup', 'sup.def'],
    'pron': ['subj', 'obj', 'poss'],
}

LETTERS = set('abcdefghijklmnopqrstuvwxyzæøåéèêóòôüäöç')


def cell_of(word_class, tags):
    """The kind and cell a form's ordbank tags put it in, or None."""
    if 'gen' in tags: return None
    if word_class == 'subst':
        if 'appell' not in tags: return None
        number = 'sg' if 'ent' in tags else 'pl' if 'fl' in tags else None
        definite = 'def' if 'be' in tags else 'indef' if 'ub' in tags else None
        return ('noun', f'{definite}.{number}') if number and definite else None
    if word_class == 'verb':
        if 'pass' in tags: return ('verb', 'pass') if 'inf' in tags or 'pres' in tags else None
        for tag, cell in (('inf', 'inf'), ('pres', 'pres'), ('pret', 'past'), ('perf-part', 'perf'), ('imp', 'imp')):
            if tag in tags: return ('verb', cell)
        return None
    if word_class == 'adj':
        if '<pres-part>' in tags: return ('verb', 'part.pres')
        if any(t.startswith('<') for t in tags): return None  # a participle used as an adjective (dradd, dradde)
        if 'komp' in tags: return ('adj', 'comp')
        if 'sup' in tags: return ('adj', 'sup.def' if 'be' in tags else 'sup')
        if 'pos' not in tags: return None
        if 'fl' in tags: return ('adj', 'pl')
        if 'be' in tags: return ('adj', 'def')
        if 'nøyt' in tags: return ('adj', 'neut')
        return ('adj', 'base')
    if word_class == 'det':
        if 'fl' in tags: return ('adj', 'pl')
        if 'nøyt' in tags: return ('adj', 'neut')
        if 'mask' in tags or 'fem' in tags: return ('adj', 'base')
    return None


def usable(form):
    return form and all(c in LETTERS for c in form)


def encode(form, word):
    if form == word: return '='
    keep = 0
    while keep < min(len(form), len(word)) and form[keep] == word[keep]: keep += 1
    return f'{keep}{form[keep:]}' if keep else f'0{form}'


def gender_of(genders):
    if 'nøyt' in genders: return 'mn' if 'mask' in genders else 'n'
    if 'fem' in genders: return 'mf' if 'mask' in genders else 'f'
    return 'm' if 'mask' in genders else None


FIRST, LAST = 3, 3  # as src/forms/compound-heads.ts


def decode(code, word):
    out = []
    for one in code.split('/'):
        if one == '-': continue
        if one == '=': out.append(word); continue
        digits = len(one) - len(one.lstrip('0123456789'))
        out.append(word[:int(one[:digits])] + one[digits:])
    return out


def noun_cells(lines):
    """Each noun row of the file: its word, and its cells' spellings."""
    nouns = {}
    for (word, kind), line in lines.items():
        if kind != 'noun': continue
        nouns[word] = [decode(code, word) for code in line.split('\t')[2].split(' ')]
    return nouns


WORDS = set()  # every form and word of the file, for first parts


def first_part(part):
    return part in WORDS or (part[-1:] in ('s', 'e') and len(part) > FIRST and part[:-1] in WORDS)


def head_of(word, nouns, skip=None):
    """The split src/forms/compound-heads.ts makes of a word with no row: its first part and last noun, or None."""
    for start in range(FIRST, len(word) - LAST + 1):
        if word[start:] in nouns and word[start:] != skip and first_part(word[:start]): return word[:start], word[start:]
    return None


def fill_words(lines):
    WORDS.clear()
    for (word, kind), line in lines.items():
        WORDS.add(word)
        for code in line.split('\t')[2].split(' '): WORDS.update(decode(code, word))


def add_compound_rows(lines, entries, ordered, rank, far):
    """A ranked compound noun the app would give a wrong table from its last noun (another head, other spellings) keeps its
    own row; every other compound noun is left to the app (compound-heads.ts)."""
    nouns = noun_cells(lines)
    for (word, kind), (cells, gender_set) in entries.items():
        if kind != 'noun' or (word, kind) in lines or len(word) < 2 or len(cells) < 2: continue
        if not any(rank.get(f, far) < far - 1 for forms in cells.values() for f in forms): continue
        split = head_of(word, nouns)
        real = [ordered(cells.get(name, []), word, name) for name in CELLS['noun']]
        if split:
            front, head = split
            made = [[front + f for f in forms] for forms in nouns[head]]
            # The head's order of spellings is kept, and its Nynorsk spellings may come along.
            if all(set(r) <= set(m) and bool(r) == bool(m) for m, r in zip(made, real)): continue
        codes = ['/'.join(encode(f, word) for f in forms) if forms else '-' for forms in real]
        gender = gender_of(gender_set)
        lines[(word, kind)] = f'{word}\tnoun\t' + ' '.join(codes) + (f'\t{gender}' if gender else '')


def drop_made_compounds(lines, old):
    """Leaves out a compound noun's row where the app makes the same one from its last noun (same spellings, the same one
    first): about a third of the file."""
    nouns = noun_cells(lines)
    drop = []
    for word, cells in nouns.items():
        if (word, 'noun') in old or (word, 'verb') in lines or (word, 'adj') in lines: continue
        split = head_of(word, nouns, skip=word)
        if not split: continue
        front, head = split
        made = [[front + f for f in forms] for forms in nouns[head]]
        gender = lines[(word, 'noun')].split('\t')[3:]
        same = all(m[:1] == c[:1] and set(c) <= set(m) for m, c in zip(made, cells))
        if same and gender == lines[(head, 'noun')].split('\t')[3:]: drop.append(word)
    for word in drop: del lines[(word, 'noun')]


def add_nynorsk(lines, path, rank, far, ranked, bokmal):
    """Nynorsk spellings in the tables: a word both have gets Nynorsk's spellings after Bokmål's in each cell (gå: gjekk
    after gikk), shown where the book printed them; a Nynorsk word with a form among the RANKED most used gets its own
    row (kome, vere), unless Bokmål has the word as another word (her, "here", is no Nynorsk "army")."""
    with gzip.open(path, 'rt', encoding='utf-8') as fh:
        rows = [line.rstrip('\n').split('\t') for line in fh if not line.startswith(('#', '@'))]
    words = {word for word, _ in lines}
    for parts in rows:
        if len(parts) < 3 or parts[1] not in ('verb', 'noun', 'adj'): continue
        word, kind = parts[0], parts[1]
        theirs = [decode(code, word) for code in parts[2].split(' ')]
        key = (word, kind)
        if key in lines:
            mine = lines[key].split('\t')
            cells = [decode(code, word) for code in mine[2].split(' ')]
            merged = [ours + [f for f in other if f not in ours] if ours else ours for ours, other in zip(cells, theirs)]
            mine[2] = ' '.join('/'.join(encode(f, word) for f in forms) if forms else '-' for forms in merged)
            lines[key] = '\t'.join(mine)
        elif word not in words and word not in bokmal and any(rank.get(f, far) < ranked for forms in theirs for f in forms):
            lines[key] = '\t'.join(parts)


def rows_all(forms_file):
    """Every current form of the ordbank, and whether it is a noun's."""
    with open(forms_file, encoding='utf-8') as fh:
        next(fh)
        for line in fh:
            parts = line.split('\t')
            if len(parts) > 3: yield parts[2].lower(), parts[3].startswith('subst')


def nynorsk_words(path='public/forms/forms.nb.nynorsk.txt.gz'):
    """Every form and dictionary form of the Nynorsk forms table (tools/build-nynorsk-forms.py), if built."""
    words = set()
    if not os.path.exists(path): return words
    with gzip.open(path, 'rt', encoding='utf-8') as fh:
        next(fh)
        for line in fh:
            lemma, *edits = line.rstrip('\n').split(' ')
            words.add(lemma)
            for edit in edits:
                bar = edit.find('|')
                words.add(lemma[:int(edit[0], 36)] + (edit[1:bar] if bar >= 0 else edit[1:]))
    return words


def unsplit_words(lines, forms, rank):
    """Words of the ordbank, among those wordfreq lists, that are no noun and have no row but end in a noun's form (kanskje),
    or are a noun's form with -s (ellers): the app must not read them as a compound or a genitive."""
    in_table, noun_forms = set(), set()
    for (word, kind), line in lines.items():
        for code in line.split('\t')[2].split(' '):
            for form in decode(code, word):
                in_table.add(form)
                if kind == 'noun': noun_forms.add(form)
    candidates, nouny, ordbank = set(), set(), set()
    for form, is_noun in forms:
        ordbank.add(form)
        if is_noun: nouny.add(form)
        elif form in rank and form not in in_table and usable(form): candidates.add(form)
    # Nynorsk words the ordbank does not have (korleis, not a genitive of korlei), from the app's Nynorsk forms table.
    candidates |= {form for form in nynorsk_words() if form in rank and form not in ordbank and form not in in_table and usable(form)}

    def splits(form):
        return any(form[start:] in noun_forms and first_part(form[:start]) for start in range(FIRST, len(form) - LAST + 1))

    out = set()
    for form in candidates - nouny:
        stem = form[:-1] if form.endswith('s') and len(form) > LAST else None
        if splits(form) or (stem and (stem in noun_forms or splits(stem))): out.add(form)
    return out


def main():
    forms_file, ranks_file = sys.argv[1], sys.argv[2]
    old_file = sys.argv[3] if len(sys.argv) > 3 else None
    nynorsk_file = sys.argv[4] if len(sys.argv) > 4 else None
    rank = {}
    with open(ranks_file, encoding='utf-8') as fh:
        for i, line in enumerate(fh): rank.setdefault(line.strip(), i)
    far = len(rank) + 1
    ranked = int(os.environ.get('RANKED', '100000'))

    # The base form of each lemma: the infinitive, the indefinite singular, the adjective's or determiner's form with en.
    base_tags = {('verb', 'inf'), ('noun', 'indef.sg'), ('adj', 'base')}
    rows = []
    with open(forms_file, encoding='utf-8') as fh:
        next(fh)
        for line in fh:
            parts = line.rstrip('\n').split('\t')
            if len(parts) < 9 or parts[7] != '4000': continue
            lemma_id, form, tag = parts[1], parts[2].lower(), parts[3].split()
            found = cell_of(tag[0], tag[1:]) if tag else None
            if not found or not usable(form): continue
            # A determiner's form with ei (mi) sits with its form with en (min), after it: it is never the base.
            feminine_only = tag[0] == 'det' and 'fem' in tag and 'mask' not in tag
            rows.append((lemma_id, found[0], found[1], form, tag, feminine_only, int(parts[5] or 0)))

    by_lemma = defaultdict(lambda: defaultdict(list))
    genders = defaultdict(set)
    base_of = {}
    for lemma_id, kind, cell, form, tag, feminine_only, number in rows:
        cells = by_lemma[(lemma_id, kind)][cell]
        if form not in cells: cells.append(form)
        if kind == 'noun': genders[(lemma_id, kind)].update(t for t in tag if t in ('mask', 'fem', 'nøyt'))
        if (kind, cell) in base_tags and not feminine_only and number == 1 and (lemma_id, kind) not in base_of:
            base_of[(lemma_id, kind)] = form

    # One row per spelling and kind: homographs of one kind (two lemmas spelled "lage") share it, their forms merged.
    entries = {}
    for key, cells in by_lemma.items():
        word = base_of.get(key)
        if not word: continue
        kind = key[1]
        merged = entries.setdefault((word, kind), ({}, set()))
        for cell, forms in cells.items():
            have = merged[0].setdefault(cell, [])
            have.extend(f for f in forms if f not in have)
        merged[1].update(genders.get(key, ()))

    def ordered(forms, word, cell):
        # The most used spelling first; the word itself first in its own cell.
        return sorted(forms, key=lambda f: (f != word if cell in ('inf', 'indef.sg', 'base') else False, rank.get(f, far), f))

    old = {}
    if old_file:
        with gzip.open(old_file, 'rt', encoding='utf-8') as fh:
            for line in fh:
                parts = line.rstrip('\n').split('\t')
                if len(parts) >= 3 and not line.startswith(('#', '@')): old[(parts[0], parts[1])] = line.rstrip('\n')

    out = [f'#hilight-paradigms 1 nb'] + [f'@{k} ' + ' '.join(v) for k, v in CELLS.items()]
    lines = {}
    for (word, kind), (cells, gender_set) in entries.items():
        if kind == 'verb' and len(cells) < 4: continue  # a verb with only its infinitive and imperative is no table
        if len(word) < 2: continue  # a letter's name (i, a) as a noun
        codes = []
        for name in CELLS[kind]:
            forms = ordered(cells.get(name, []), word, name)
            codes.append('/'.join(encode(f, word) for f in forms) if forms else '-')
        if sum(1 for c in codes if c != '-') < 2: continue
        if (word, kind) not in old and not any(rank.get(f, far) < ranked for forms in cells.values() for f in forms): continue
        gender = gender_of(gender_set) if kind == 'noun' else None
        lines[(word, kind)] = f'{word}\t{kind}\t' + ' '.join(codes) + (f'\t{gender}' if gender else '')
    for key, line in old.items():
        if len(key[0]) > 1 and (key[1] == 'pron' or key not in entries): lines[key] = line
    if nynorsk_file: add_nynorsk(lines, nynorsk_file, rank, far, ranked, {form for form, _ in rows_all(forms_file)})
    fill_words(lines)
    add_compound_rows(lines, entries, ordered, rank, far)
    drop_made_compounds(lines, old)
    out += [lines[k] for k in sorted(lines)]
    out.append('!unsplit ' + ' '.join(sorted(unsplit_words(lines, rows_all(forms_file), rank))))
    data = ('\n'.join(out) + '\n').encode()
    with open('public/forms/paradigms.nb.txt.gz', 'wb') as fh:
        fh.write(gzip.compress(data, 9, mtime=0))
    counts = defaultdict(int)
    for _, kind in lines: counts[kind] += 1
    print(dict(counts), len(data), 'bytes raw', file=sys.stderr)


if __name__ == '__main__':
    main()
