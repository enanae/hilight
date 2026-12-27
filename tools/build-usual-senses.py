#!/usr/bin/env python3
"""
Builds src/dictionary/usual-senses/<lang>.txt: for a language's commonest words, the English words of the usual sense
where Wiktionary lists another sense first (round 10 of the root-cause check, 15 Dec 2026; see
src/dictionary/usual-senses.ts).

Two kinds of evidence must agree:
- The app's own translation model (Bergamot), given the word alone, names its usual English word: Thai รถ "car",
  Arabic صناعة "industry", German wollen "want". A later sense must say that word, and the first must not.
- English Wiktionary's translation tables: an English entry lists the words of other languages that translate it
  ("industry" lists صناعة). That later sense must be named by more of the English entries that list the word than the
  first sense is.
Either alone was wrong too often in hand checks (15 Dec 2026): the model alone moved Italian mangiare to an idiom line
and topolino to "computer mouse" (about 3 right for every 2 wrong); the tables alone covered few words. Together,
about 5 of 6 moves were right and most of the rest were near-synonyms. Where the tables alone name a later sense two
or more times and the first sense never, that sense is taken too (about 4 in 5 right). An English entry spelled as the
word itself says nothing (Danish drift is listed under English drift, but means running a business), nor does a
model that gives the word back unchanged, nor one that gives the first sense's own word in another form
(systematisch: "systematically" is the adverb of "systematic").

    curl -s https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz | gunzip > /tmp/en.jsonl
    curl -s https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl > /tmp/de.jsonl
    pip install wordfreq
    python3 tools/build-usual-senses.py words de /tmp/de.jsonl > /tmp/de-words.json
    node tools/translate-glosses.mjs /tmp/de-words.json /tmp/de-alone.json de en <models folder>/deen
    python3 tools/build-usual-senses.py build /tmp/en.jsonl de /tmp/de.jsonl /tmp/de-alone.json [fr ... ...]

Wiktionary text is CC BY-SA; wordfreq's lists are CC BY-SA 4.0. Languages wordfreq lacks (Thai) take every word.
"""
import collections
import json
import os
import re
import sys
import unicodedata

TOP = 40000
LEAST = 2
# The commonest words with two senses or more, translated alone.
ALONE = 6000
OUT = 'src/dictionary/usual-senses'
# The codes English Wiktionary's tables use, to the app's.
CODES = {'no': 'nb', 'nb': 'nb', 'cmn': 'zh'}
STOP = set('a an the to of in on or and be is for with by as at from that this one someone something some any'.split())
# Marks the tables write and the app's dictionary words do not: Arabic vowel marks and tatweel, Russian and Ukrainian stress.
MARKS = {'ar': re.compile('[ً-ٰٟـ]'), 'ru': re.compile('[̀́]'), 'uk': re.compile('[̀́]')}
SKIPPED = {'name', 'character', 'romanization', 'suffix', 'prefix'}
# Languages where the model's sense is taken when the tables name it as often as the first: Thai เงิน is listed under
# "silver" and "money" once each, and the model says "money" (16 Dec 2026). Checked by hand for Thai only: 80 more
# words, about 5 in 6 right; the wrong ones are in REJECTED. Other languages keep the stricter rule until checked.
TIES = {'th'}
# Words whose model sense was wrong in that hand check: ก่อน is "before", not "first"; มะนาว is a lime, not a lemon.
REJECTED = {
    'th': set('ก่อน ตาย ร้อง ไส้ โหล เผือก โคลน มุม มะนาว สมุด ทาก ตอน เลน'.split()),
}
# Lines checked by hand from other evidence, added to the built ones: tools/usual-senses-checked-<lang>.txt.
# Arabic (18 Dec 2026): 8,526 modern news sentences (PADT, PUD) translated whole by the app's own model; a sense
# whose English words came up in the translations of a word far more often than the first sense's was proposed,
# then each line was read by hand (news-only senses such as عين "appoint" and ذهب "gold" were left out).
CHECKED = 'tools/usual-senses-checked-{code}.txt'


def read_checked(code):
    """Each word's lines without the word: several where HiLight writes the senses itself (Bank: "bank", "bench")."""
    checked = collections.defaultdict(list)
    try:
        with open(CHECKED.format(code=code), encoding='utf8') as lines:
            for line in lines:
                if line.strip() and not line.startswith('#'):
                    word, rest = line.rstrip('\n').split('\t', 1)
                    checked[word].append(rest)
    except FileNotFoundError:
        pass
    return checked


def norm(code, word):
    word = unicodedata.normalize('NFC', word)
    if code in MARKS:
        word = unicodedata.normalize('NFC', MARKS[code].sub('', unicodedata.normalize('NFD', word)))
    return word


def words(text):
    return re.findall(r"[a-z][a-z'-]*", text.lower())


def gloss_words(gloss):
    """A sense's English words outside brackets, with simple endings taken off too (records: record)."""
    found = set()
    for word in words(re.sub(r'\([^)]*\)', ' ', gloss)):
        if word in STOP:
            continue
        found.add(word)
        for ending in ('s', 'es', 'ing', 'ed', 'd'):
            if word.endswith(ending) and len(word) - len(ending) >= 3:
                found.add(word[: -len(ending)])
    return found


def entry_words(english):
    return {word for word in words(english) if word not in STOP}


def read_tables(path, codes):
    """Each language's words, to the English entries whose translation tables list them."""
    tables = {code: collections.defaultdict(set) for code in codes}
    with open(path, encoding='utf8') as lines:
        for line in lines:
            if '"translations"' not in line:
                continue
            entry = json.loads(line)
            english = entry.get('word', '')
            if entry.get('lang_code') != 'en' or not english or english.count(' ') > 2:
                continue
            listed = list(entry.get('translations') or [])
            for sense in entry.get('senses') or []:
                listed += sense.get('translations') or []
            for translation in listed:
                code = CODES.get(translation.get('code'), translation.get('code'))
                if code in tables and translation.get('word'):
                    tables[code][norm(code, translation['word'])].add(english)
    return tables


def read_senses(code, path):
    """The language's commonest words, each to its senses' first glosses in the dictionary's order, forms left out."""
    try:
        from wordfreq import top_n_list

        common = set(top_n_list(code, TOP))
    except (ImportError, LookupError, ValueError):
        common = None
    senses = {}
    with open(path, encoding='utf8') as lines:
        for line in lines:
            entry = json.loads(line)
            word = entry.get('word')
            if not word or (common is not None and word not in common and word.lower() not in common):
                continue
            if entry.get('pos') in SKIPPED:
                continue
            for sense in entry.get('senses') or []:
                if sense.get('form_of') or sense.get('alt_of') or 'form-of' in (sense.get('tags') or []):
                    continue
                gloss = (sense.get('glosses') or [''])[0]
                if gloss:
                    senses.setdefault(word, []).append(gloss)
    return senses


def bare(text):
    """A gloss's head or a translation, without its article or "to" (to stop: stop)."""
    text = re.split(r'[,;(]', text.lower())[0].strip().rstrip('.')
    for article in ('to ', 'a ', 'an ', 'the '):
        text = text.removeprefix(article)
    return text


def same_root(one, other):
    return len(os.path.commonprefix([one, other])) >= max(5, min(len(one), len(other)) - 3)


def by_model(word, glosses, alone):
    """The later sense the word translated alone names, or None."""
    said = {w for w in words(alone or '') if w not in STOP}
    if not said or len(said) > 2 or alone.strip().lower() == word.lower():
        return None
    first = gloss_words(glosses[0])
    if any(same_root(w, f) for w in said for f in first):
        return None
    hits = [bool(said & gloss_words(gloss)) for gloss in glosses]
    if hits[0] or not any(hits):
        return None
    headed = [i for i, gloss in enumerate(glosses) if hits[i] and bare(gloss) == bare(alone)]
    return headed[0] if headed else hits.index(True)


def usual_sense(word, glosses, english, alone=None, ties=False):
    """The English word to name the usual sense by, or None where the first sense may be the usual one. With `ties`,
    the model's sense is taken where the tables name it as often as the first sense (see TIES)."""
    english = {e for e in english if e.lower() != word.lower() and entry_words(e)}
    if len(glosses) < 2:
        return None
    said = [gloss_words(gloss) for gloss in glosses]
    scores = [sum(1 for e in english if entry_words(e) <= words_of) for words_of in said]
    best = by_model(word, glosses, alone)
    if best is None or scores[best] < 1 or scores[best] < scores[0] or (scores[best] == scores[0] and not ties):
        best = next((i for i, score in enumerate(scores) if score > 0), 0)
        if best == 0 or scores[0] > 0 or scores[best] < LEAST:
            return None
        support = set().union(*(entry_words(e) for e in english if entry_words(e) <= said[best]))
    else:
        support = {w for w in words(alone) if w not in STOP}
    # A word the gloss itself prints, so that the app finds the sense by it.
    printed = words(re.sub(r'\([^)]*\)', ' ', glosses[best]))
    return next((w for w in printed if w in support or any(w.startswith(s) for s in support)), None)


def candidates(code, path):
    """The words worth translating alone: the commonest with two senses or more."""
    senses = read_senses(code, path)
    try:
        from wordfreq import top_n_list

        rank = {w: i for i, w in enumerate(top_n_list(code, TOP))}
    except (ImportError, LookupError, ValueError):
        rank = {}
    many = sorted((w for w, glosses in senses.items() if len(glosses) >= 2), key=lambda w: rank.get(w, rank.get(w.lower(), TOP)))
    return {w: [w] for w in many[:ALONE]}


def build(english_path, triples):
    tables = read_tables(english_path, [code for code, _, _ in triples])
    for code, path, alone_path in triples:
        senses = read_senses(code, path)
        with open(alone_path, encoding='utf8') as file:
            alone = {w: (t or [''])[0] for w, t in json.load(file).items()}
        checked = read_checked(code)
        lines = [f'{word}\t{said}' for word, all_said in checked.items() for said in all_said]
        for word in sorted(senses):
            if word in checked:
                continue
            english = tables[code].get(norm(code, word)) or tables[code].get(norm(code, word).lower()) or set()
            if word in REJECTED.get(code, ()):
                continue
            said = usual_sense(word, senses[word], english, alone.get(word), code in TIES)
            if said:
                lines.append(f'{word}\t{said}')
        header = f'# Usual senses of {code} words where Wiktionary lists another first (tools/build-usual-senses.py).\n'
        with open(f'{OUT}/{code}.txt', 'w', encoding='utf8') as out:
            out.write(header + '\n'.join(sorted(lines, key=lambda line: line.split('\t')[0])) + '\n')
        print(code, len(senses), 'words,', len(lines), 'usual senses', file=sys.stderr)


if __name__ == '__main__':
    arguments = sys.argv[1:]
    if arguments[:1] == ['words'] and len(arguments) == 3:
        json.dump(candidates(arguments[1], arguments[2]), sys.stdout, ensure_ascii=False)
    elif arguments[:1] == ['build'] and len(arguments) >= 5 and (len(arguments) - 2) % 3 == 0:
        rest = arguments[2:]
        build(arguments[1], list(zip(rest[0::3], rest[1::3], rest[2::3])))
    else:
        sys.exit('usage: build-usual-senses.py words <lang> <lang jsonl> | build <English jsonl> <lang> <lang jsonl> <words translated alone> ...')
