#!/usr/bin/env python3
"""
Builds two Danish files from DanNet, for Danish words English Wiktionary has no entry for (18 Dec 2026: stråle,
kampagne, program and model had none, so their compounds and forms were split into wrong parts, bilagt as bil + agt):

  * src/dictionary/glosses/glosses-da.txt: English definitions from DanNet's English equivalents (the words of the
    Open English Wordnet its senses are linked to), for the DanNet words the downloaded dictionary does not have.
    Format as src/dictionary/word-glosses.ts reads it: "word<TAB>part of speech<TAB>definition<TAB>definition...".
  * public/forms/forms.da.cor.txt.gz: the inflected forms DanNet takes from COR (Det Centrale Ordregister, CC0) of
    every word that has a definition (in the downloaded dictionary or in glosses-da.txt), where Wiktionary's table of
    forms does not know the form (lækkert: lækker, stråler: stråle). Format as src/forms/table.ts reads it; run
    node tools/forms-index.mjs after.

    curl -sO https://wordnet.dk/dannet/data/<release>/dannet-dmlex-en.zip   # the DMLex export, English variant
    unzip dannet-dmlex-en.zip dannet-dmlex-en.json
    python3 tools/build-danish-dannet.py dannet-dmlex-en.json

A sense's English words are ordered by how often English uses them (the wordfreq Python package, only at build time),
and at most three are kept; a sense whose words all appeared in an earlier sense is left out. Verbs read "to ...".
DanNet is CC BY-SA 4.0 (DSL and CST, University of Copenhagen); its English equivalents come from the Open English
Wordnet (CC BY 4.0); both are credited in public/forms/NOTICE.txt and public/licences/README.txt.
"""
import gzip
import json
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

from wordfreq import zipf_frequency

ROOT = Path(__file__).resolve().parent.parent
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
WORD = re.compile(r'^[^\W\d_]+$')
HEADINGS = {'noun': 'Noun', 'verb': 'Verb', 'adjective': 'Adjective'}
MOST_SENSES = 4
MOST_WORDS = 3
# English words rarer than this (Zipf scale: 3 is once per million words) are left out where the sense has others.
RARE = 2.5
SHORT_CONCEPT = 45
SAME_WORD = 0.7
ELSEWHERE = 0.15

# Hand corrections where DanNet's link to English is wrong or misleading, found by reading the most used words and a
# random sample (18 Dec 2026).
CORRECTED = {
    'investor': ['investor'],
    'bestyrelsesmedlem': ['board member'],
    'lodsejer': ['landowner'],
    'selskabsskat': ['corporation tax'],
    'laptop': ['laptop, notebook computer'],
    'repertoire': ['repertoire, selection'],
    'menneskevæsen': ['human being, human'],
    # Read when glosses-da-own.txt let more words in (20 Dec 2026).
    'afskum': ['scum, vermin, lowlife'],
    'afsoner': ['inmate, convict'],
    'drillesyge': ['love of teasing, mischief'],
    'species': ['species'],
}


def dictionary_words():
    """Every headword of the downloaded Danish dictionary (public/dictionaries/da), in lower case."""
    words = set()
    for part in (ROOT / 'public/dictionaries/da').glob('*.txt.gz'):
        for line in gzip.open(part, 'rt', encoding='utf-8'):
            words.add(line.split('\t', 1)[0].lower())
    return words


def own_words():
    """The words of the app's own Danish definitions (glosses-da-own.txt), written where DanNet has no English."""
    path = ROOT / 'src/dictionary/glosses/glosses-da-own.txt'
    if not path.exists(): return set()
    return {line.split('\t', 1)[0] for line in path.read_text(encoding='utf-8').splitlines() if line}


def table_forms(path):
    """Every form Wiktionary's table of Danish forms knows (src/forms/table.ts's format), with its dictionary forms."""
    forms = {}
    lines = gzip.open(path, 'rt', encoding='utf-8').read().split('\n')
    for line in lines[1:]:
        if not line: continue
        lemma, *edits = line.split(' ')
        forms.setdefault(lemma, set()).add(lemma)
        for edit in edits:
            keep = B36.index(edit[0])
            forms.setdefault(lemma[:keep] + edit[1:].split('|')[0], set()).add(lemma)
    return forms


def ili_definition(sense):
    return next((d['text'] for d in sense.get('definitions', []) if d.get('definitionType') == 'ili'), None)


def in_this_sense(word, definition, wordnet):
    """How much English uses the word in this concept: its count in WordNet's tagged texts (SemCor) for the synset
    with the concept's definition, and the share of the word's uses that synset has (1 / its synsets when none are
    counted). "boast" before "gas" for prale; "cola" before "dope" for cola."""
    synsets = wordnet.synsets(word.replace(' ', '_'))
    if not synsets or not definition: return 0, 0.0
    counts = {}
    for synset in synsets:
        counts[synset] = sum(l.count() for l in synset.lemmas() if l.name().lower() == word.replace(' ', '_').lower())
    this = [synset for synset in synsets if synset.definition() == definition.split(';')[0].strip() or definition.startswith(synset.definition())]
    if not this: return 0, 0.0
    total = sum(counts.values())
    count = counts[this[0]]
    return count, (count / total if total else 1 / len(synsets))


def cognate(word, headword):
    """Whether the English word is the Danish one, or nearly (teknologi: technology): DanNet already says it is an
    equivalent, and it is the word a reader expects."""
    return SequenceMatcher(None, word.lower(), headword).ratio() >= SAME_WORD


def english_words(sense, verb, wordnet, headword):
    """A sense's English equivalents, the ones English most uses for this concept first, at most MOST_WORDS."""
    words = list(dict.fromkeys(t['text'] for t in sense.get('headwordTranslations', []) if t.get('langCode') == 'en'))
    if not words: return []
    used = {word: zipf_frequency(word, 'en') for word in words}
    definition = ili_definition(sense)
    fit = {word: in_this_sense(word, definition, wordnet) for word in words}
    # The Danish word's English twin first; then the words most counted in this concept; a word English mostly uses
    # for something else ("member", "gas", "dope") after the rest; then the most used.
    words.sort(key=lambda word: (word.lower() != headword, not cognate(word, headword), -fit[word][0], fit[word][1] < ELSEWHERE, -used[word], word.count(' '), word))
    common = [word for word in words if used[word] >= RARE] or words[:1]
    # A longer word that holds a kept one adds nothing ("beam of light" after "beam").
    kept = []
    for word in common:
        if any(re.search(rf'\b{re.escape(other)}\b', word) for other in kept): continue
        kept.append(word)
        if len(kept) == MOST_WORDS: break
    return [f'to {word}' if verb else word for word in kept]


def dictionary_order(sense):
    """Den Danske Ordbog's order of a word's senses ("bind §1" before "bind §2a"); synonym groups without one go last."""
    number = re.search(r'§(\d+)([a-z]?)', sense.get('indicator') or '')
    return (int(number.group(1)), number.group(2)) if number else (99, '')


def concept(sense):
    """The English definition of the sense's concept (CILI), when short enough to follow a word in brackets."""
    for definition in sense.get('definitions', []):
        if definition.get('definitionType') == 'ili':
            text = re.sub(r'\s*\([^)]*\)', '', definition['text'].split(';')[0]).strip()
            return text if len(text) <= SHORT_CONCEPT else None
    return None


def definitions(entry, wordnet):
    """One definition per sense, in the dictionary's order: its English words not shown yet; where its first word was
    shown for an earlier sense, its concept's definition follows in brackets, so that the two read apart."""
    verb = 'verb' in entry.get('partsOfSpeech', [])
    seen = set()
    found = []
    for sense in sorted(entry.get('senses', []), key=dictionary_order):
        words = english_words(sense, verb, wordnet, entry['headword'])
        new = [word for word in words if word not in seen]
        if not new: continue
        text = ', '.join(new)
        if words[0] in seen and (described := concept(sense)): text += f' ({described})'
        seen.update(words)
        found.append(text)
        if len(found) == MOST_SENSES: break
    return found


def main():
    from nltk.corpus import wordnet
    entries = json.load(open(sys.argv[1], encoding='utf-8'))['entries']
    known = dictionary_words()
    wiktionary = table_forms(ROOT / 'public/forms/forms.da.txt.gz')
    # A spelling that is also another defined word's form is read as that form in text far more often (koster: koste
    # "to cost", not koster "stolen goods"; samles: samle), and the app's own definitions are asked before the table of
    # forms. Where the other word has no definition (design: designe), the spelling keeps its own.
    own = own_words()
    english = {entry['headword'] for entry in entries if any(s.get('headwordTranslations') for s in entry.get('senses', []))}
    defined_elsewhere = known | english | own
    lemmas_of_form = {form: set(lemmas) - {form} for form, lemmas in wiktionary.items()}
    for entry in entries:
        for form in entry.get('inflectedForms', []):
            if form['text'].lower() != entry['headword']: lemmas_of_form.setdefault(form['text'].lower(), set()).add(entry['headword'])
    other_forms = {form for form, lemmas in lemmas_of_form.items() if lemmas & defined_elsewhere}
    glossed = {}
    lines = []
    for entry in entries:
        word = entry['headword']
        kinds = entry.get('partsOfSpeech', [])
        if not WORD.match(word) or word != word.lower() or word in known or word in own or word in other_forms or not kinds or kinds[0] not in HEADINGS: continue
        found = CORRECTED.get(word) or definitions(entry, wordnet)
        if not found: continue
        glossed[word] = True
        lines.append((word, HEADINGS[kinds[0]], found))
    lines = sorted({(word, heading, tuple(found)) for word, heading, found in lines})
    out = ROOT / 'src/dictionary/glosses/glosses-da.txt'
    out.write_text(''.join('\t'.join([word, heading, *found]) + '\n' for word, heading, found in lines), encoding='utf-8')
    print(len(lines), 'definitions of', len(glossed), 'words', file=sys.stderr)

    defined = known | set(glossed) | own
    lemmas_of = {}
    for entry in entries:
        lemma = entry['headword']
        if not WORD.match(lemma) or lemma != lemma.lower() or lemma not in defined: continue
        for form in entry.get('inflectedForms', []):
            text = form['text'].lower()
            if text == lemma or text in wiktionary or not WORD.match(text): continue
            lemmas_of.setdefault(text, [])
            if lemma not in lemmas_of[text]: lemmas_of[text].append(lemma)
    edits = {}
    for form, found in lemmas_of.items():
        for place, lemma in enumerate(found):
            keep = 0
            while keep < min(len(form), len(lemma), 35) and form[keep] == lemma[keep]: keep += 1
            edits.setdefault(lemma, []).append(B36[keep] + form[keep:] + (f'|{place}' if len(found) > 1 else ''))
    table = ['#hilight-forms 1 lemma-edits'] + [' '.join([lemma] + sorted(set(e))) for lemma, e in sorted(edits.items())]
    with open(ROOT / 'public/forms/forms.da.cor.txt.gz', 'wb') as fh:
        fh.write(gzip.compress(('\n'.join(table) + '\n').encode(), 9, mtime=0))
    print(len(table) - 1, 'words with', len(lemmas_of), 'new forms', file=sys.stderr)


if __name__ == '__main__':
    main()
