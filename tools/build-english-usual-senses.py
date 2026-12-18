#!/usr/bin/env python3
"""
Builds src/dictionary/usual-senses/en.txt: for English's commonest words, the words of the usual sense where Wiktionary
lists another sense first (18 Dec 2026: on modern English pages one word in five showed a misleading definition, many
of them a rare or old first sense: visit "to go to comfort someone in distress", fix "to pierce", may "to be strong").

tools/build-usual-senses.py does this for other languages with English Wiktionary's translation tables and the app's
translation model, which cannot say which sense of an English word is usual. Here two other kinds of evidence are used:

- Wiktionary's own labels. A first sense labelled obsolete, archaic, dated, historical or rare gives way to the first
  sense without such a label that the two sources below name most, and stays where they name none (the next unlabelled
  sense is often just as rare: issue "a sortie" would give way to "the outflow of a bodily fluid"; words that are
  mostly names, ben or travis, have no counts). A word that is also a form of
  another (won, putting) is left alone: the app shows the other word's senses with it.
- How often each sense is used, where two sources agree: WordNet's sense counts (how often each sense was found in
  tagged English text, SemCor) and the size of each sense's translation table on Wiktionary (editors translate the
  usual senses into the most languages). A later sense must be the one both name most, at least twice as often as the
  first sense, before it moves. Each source is matched to Wiktionary's senses by the words they share, which slips
  now and then; the moves were checked by hand and the wrong ones are in REJECTED.

The line's words are the head of the sense's definition (up to its first comma, semicolon or bracket), with more of
its words where another sense starts the same way, so that usual-senses.ts finds that sense and no other.

    curl -s https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz > /tmp/en.jsonl.gz
    pip install wordfreq nltk    # and WordNet 3.0 in ~/nltk_data/corpora/wordnet (from the nltk_data repository)
    python3 tools/build-english-usual-senses.py /tmp/en.jsonl.gz

Wiktionary text is CC BY-SA; wordfreq's lists are CC BY-SA 4.0. WordNet 3.0 (WordNet licence) only helps choose: none of
its text goes into the file.
"""
import collections
import gzip
import json
import re
import sys

TOP = 30000
OUT = 'src/dictionary/usual-senses/en.txt'
# Parts of speech the app shows senses of; names, letters and the like say nothing about a word's usual sense.
SKIPPED_POS = {'name', 'character', 'symbol', 'letter', 'prefix', 'suffix', 'phrase', 'proverb', 'romanization', 'infix', 'interfix'}
# Labels of a sense the language hardly uses now (as sense-fit.ts reads them, plus "historical": a thing of the past).
OLD = {'obsolete', 'archaic', 'dated', 'historical', 'rare'}
WORDNET_POS = {'n': 'noun', 'v': 'verb', 'a': 'adj', 's': 'adj', 'r': 'adv'}
STOP = set(
    'a an the to of in on or and be is for with by as at from that this one someone something some any etc especially '
    'usually often who which such it its other their his her into out up not used being having make made way kind sort'.split()
)
# Moves a hand check found wrong or no better (18 Dec 2026): a year is not first "an orbital period", an overall not a
# garment, a mission not a parish gathering (from the counts); a galaxy is not "an assemblage of things", a geek not
# someone on crack cocaine (from the labels). About 7 in 10 moves from the counts and 9 in 10 from the labels were right.
REJECTED = set(
    'year open decision overall mission library woman back west step track stock stroke spray permit mount glue rent '
    'sensitivity bright reference cold '
    'address rate galaxy mechanical chorus wardrobe dummy gee geek cripple bailiff ell lat rout rider issue privy '
    'archipelago linden refrain'.split()
)


def words(text, head=''):
    """A definition's words outside brackets, without filler or the headword itself, with simple endings off too."""
    found = set()
    for word in re.findall(r"[a-z][a-z'-]*", re.sub(r'\([^)]*\)', ' ', text.lower())):
        if word in STOP or (head and word.startswith(head[: max(3, len(head) - 1)])):
            continue
        found.add(word)
        for ending in ('s', 'es', 'ing', 'ed', 'd', 'ly'):
            if word.endswith(ending) and len(word) - len(ending) >= 3:
                found.add(word[: -len(ending)])
    return found


def ordered(word):
    return re.findall(r"[a-z][a-z'-]*", word.lower())


def head_words(text):
    return ordered(re.split(r'[,;(]', text)[0])


def read_entries(path, top):
    entries = collections.defaultdict(list)
    with gzip.open(path, 'rt') as lines:
        for line in lines:
            entry = json.loads(line)
            if entry.get('lang_code') == 'en' and entry.get('word') in top and entry.get('pos') not in SKIPPED_POS:
                entries[entry['word']].append(entry)
    return entries


def senses_of(word, entries):
    """The word's senses in the order the app shows them, without lines that name a form of another word."""
    found = []
    for at, entry in enumerate(entries):
        for sense in entry.get('senses', []):
            tags = set(sense.get('tags', []))
            glosses = sense.get('glosses') or []
            if not glosses or 'form-of' in tags or ('alt-of' in tags and 'abbreviation' not in tags) or 'misspelling' in tags:
                continue
            found.append({'pos': entry['pos'], 'entry': at, 'text': glosses[-1], 'tags': tags, 'words': words(glosses[-1], word)})
    return found


def best_match(said, senses, among):
    """The one sense among `among` that shares the most words with `said`, or None when none or two share as many."""
    overlap = [len(said & senses[at]['words']) for at in among]
    if not overlap or max(overlap) == 0:
        return None
    best = max(overlap)
    if overlap.count(best) > 1 or (len(among) > 1 and best < 2 and len(said) > 3):
        return None
    return among[overlap.index(best)]


def translation_counts(entries, senses):
    """For each sense, how many languages Wiktionary's translation tables give for it."""
    counts = collections.Counter()
    for at, entry in enumerate(entries):
        among = [i for i, sense in enumerate(senses) if sense['entry'] == at]
        tables = collections.defaultdict(set)
        for translation in entry.get('translations') or []:
            tables[translation.get('sense') or ''].add(translation.get('lang_code') or translation.get('lang'))
        for gloss, languages in tables.items():
            match = best_match(words(gloss, entry['word']), senses, among)
            if match is not None:
                counts[match] += len(languages)
    return counts


def wordnet_counts(word, senses, wordnet):
    """For each sense, how often WordNet's tagged text used the word in it."""
    counts = collections.Counter()
    for synset in wordnet.synsets(word):
        count = sum(lemma.count() for lemma in synset.lemmas() if lemma.name().lower() == word)
        pos = WORDNET_POS[synset.pos()]
        among = [i for i, sense in enumerate(senses) if sense['pos'] == pos]
        if count == 0 or not among:
            continue
        said = words(synset.definition(), word) | {part.lower() for lemma in synset.lemmas() for part in lemma.name().split('_') if part.lower() != word}
        match = best_match(said, senses, among)
        if match is not None:
            counts[match] += count
    return counts


def usual(word, senses, entries, wordnet):
    """The index of the usual sense where it is not the first, and why; None where the first is usual or it is unclear."""
    by_use, by_tables = wordnet_counts(word, senses, wordnet), translation_counts(entries, senses)
    current = next((i for i, sense in enumerate(senses) if not sense['tags'] & OLD), None)
    if current is None:
        return None
    if current > 0:
        # The unlabelled sense the two sources name most, each source's counts taken as shares of its largest.
        unlabelled = [i for i, sense in enumerate(senses) if not sense['tags'] & OLD]
        most_use, most_tables = max(by_use.values(), default=0) or 1, max(by_tables.values(), default=0) or 1
        current = max(unlabelled, key=lambda i: (by_use[i] / most_use + by_tables[i] / most_tables, -i))
        if not by_use[current] and not by_tables[current]:
            return None
    if by_use and by_tables and senses[current]['pos'] in WORDNET_POS.values():
        top_use, top_tables = by_use.most_common(1)[0][0], by_tables.most_common(1)[0][0]
        agreed = top_use == top_tables and top_use != current and not senses[top_use]['tags'] & OLD
        if agreed and by_use[top_use] >= 3 and by_use[top_use] >= 2 * by_use[current] + 1 and by_tables[top_use] >= 8 and by_tables[top_use] >= 2 * by_tables[current] + 1:
            return top_use, 'use'
    return (current, 'label') if current > 0 else None


def said_words(senses, target):
    """Words that make usual-senses.ts find the target sense: its head, or more of its words where that is not enough."""
    text = senses[target]['text']
    head = head_words(text)
    starts = [i for i, sense in enumerate(senses) if head_words(sense['text']) == head]
    if head and len(head) <= 8 and starts == [target]:
        return head
    # At least three words: the dictionary's order online is not always the order here (kaikki puts a verb before a
    # noun), so a single word could find another sense first there.
    own = [w for w in ordered(re.sub(r'\([^)]*\)', ' ', text)) if w not in STOP]
    for size in range(min(len(own), 3), min(len(own), 6) + 1):
        said = own[:size]
        holding = [i for i, sense in enumerate(senses) if set(said) <= set(ordered(re.sub(r'\([^)]*\)', ' ', sense['text'])))]
        if holding and holding[0] == target:
            return said
    return None


def main(path):
    from nltk.corpus import wordnet
    from wordfreq import top_n_list

    top = top_n_list('en', TOP)
    entries = read_entries(path, set(top))
    lines = ['# word<TAB>words of its usual sense: built by tools/build-english-usual-senses.py (WordNet counts, Wiktionary labels and translation tables)']
    for word in top:
        if word in REJECTED or not re.fullmatch(r"[a-z][a-z'-]*", word):
            continue
        if any('form-of' in sense.get('tags', []) for entry in entries.get(word, []) for sense in entry.get('senses', [])):
            continue
        senses = senses_of(word, entries.get(word, []))
        if len(senses) < 2:
            continue
        found = usual(word, senses, entries[word], wordnet)
        if not found:
            continue
        said = said_words(senses, found[0])
        if said:
            lines.append(f'{word}\t{" ".join(said)}')
            print(f'{found[1]:5} {word:14} {senses[0]["text"][:55]!r:58} -> {senses[found[0]]["text"][:70]!r}', file=sys.stderr)
    with open(OUT, 'w') as out:
        out.write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main(sys.argv[1])
