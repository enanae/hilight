#!/usr/bin/env python3
"""
Builds the short, simple definitions of English words (src/dictionary/simple-english.ts) from Simple English
Wiktionary through the Wiktextract export (kaikki.org, CC BY-SA 4.0), a dictionary written for people learning English:

    curl -s https://kaikki.org/simplewiktionary/raw-wiktextract-data.jsonl.gz > simple.jsonl.gz
    python3 tools/build-simple-english.py simple.jsonl.gz
    node tools/language-files.mjs

Run it after tools/build-dictionary.py en, which writes the English index anew. The definitions are cut into small
gzipped parts named by their contents, public/dictionaries/en/simple-<hash>.txt.gz. The parts are listed twice: in
src/dictionary/simple-english-parts.json, for a word looked up on the internet, and as "simple" in the English
dictionary's index.json, so that a downloaded dictionary has them too.

A line is a word, its part of speech as English Wiktionary heads it, then its definitions, separated by tabs; a word's
lines keep the order of its page. Each definition is changed in one way: "A letter is a message written on paper"
becomes "a message written on paper", as dictionaries put it, so that it is short and does not name the word itself.
tools/simple-english-checked.txt says which definition goes first, and which are left out, where the page needed it;
tools/simple-english-written.txt holds definitions written for HiLight, which go first.
A definition nobody has read is shown only if it passes tools/simple_english_check.py, which catches vandalism; the
full dictionary's definitions stand alone where none is left.
"""
import glob
import gzip
import hashlib
import json
import os
import re
import sys

from simple_english_check import FullDictionary

PART_BYTES = 48 * 1024
DEFINITIONS_PER_CLASS = 3
FOLDER = 'public/dictionaries/en'
PARTS_LIST = 'src/dictionary/simple-english-parts.json'
CHECKED = 'tools/simple-english-checked.txt'
WRITTEN = 'tools/simple-english-written.txt'
# Before a definition written for HiLight, which Simple English Wiktionary is not credited for (simple-english.ts).
WRITTEN_MARK = '+'

CLASSES = {
    'noun': 'Noun', 'verb': 'Verb', 'adj': 'Adjective', 'adv': 'Adverb', 'name': 'Proper noun', 'prep': 'Preposition',
    'conj': 'Conjunction', 'pron': 'Pronoun', 'det': 'Determiner', 'intj': 'Interjection', 'phrase': 'Phrase',
}
# Lines that only say which word this is a form or a spelling of; the full dictionary says that already.
FORM_LINE = re.compile(
    r'\b(?:plural|past tense|past participle|present participle|third[- ]person|comparative|superlative|simple past|-ing form|form|spelling) (?:form )?(?:of|and)\b',
    re.I,
)
# Notes to the dictionary's own writers, page code the export could not read, headings and lone formulas.
NOT_A_DEFINITION = re.compile(r'needs someone to|Template:|\{\{|\[\[|:$|^\W*\w{0,2}\W*$')
# A name's line that says no more than that it is one.
ONLY_A_NAME = re.compile(r'\b(?:surname|given name|first name|last name|family name|name for a (?:boy|girl|man|woman))\b', re.I)


def without_the_word(word, definition):
    """'A letter is a symbol' → 'a symbol': the definition without the words that lead up to it."""
    lead = re.match(rf'(?:(?:An?|The|To) )?{re.escape(word)} (?:is|are|means) (?=\S+ \S)', definition, re.I)
    return definition[lead.end():] if lead else definition


def definitions_by_class(export):
    """Each (word, class) in the order of its page, to its definitions."""
    found = {}
    with gzip.open(export, 'rt', encoding='utf8') as lines:
        for line in lines:
            entry = json.loads(line)
            kind = CLASSES.get(entry.get('pos'))
            if entry.get('lang_code') != 'en' or not kind:
                continue
            for sense in entry.get('senses', []):
                if not sense.get('glosses') or sense.get('form_of') or sense.get('alt_of'):
                    continue
                definition = ' '.join(sense['glosses'][-1].split()).lstrip(': ')
                if NOT_A_DEFINITION.search(definition) or FORM_LINE.search(definition) or (kind == 'Proper noun' and ONLY_A_NAME.search(definition)):
                    continue
                definition = without_the_word(entry['word'], definition)
                known = found.setdefault((entry['word'], kind), [])
                if definition and definition not in known:
                    known.append(definition)
    return {key: definitions for key, definitions in found.items() if definitions}


def lines_of(path):
    """The parts of each line written by hand in the file."""
    with open(path, encoding='utf8') as file:
        return [line.rstrip('\n').split('\t') for line in file if line.strip() and not line.startswith('#')]


ACTIONS = ('first', 'keep', 'leave-out')


def with_corrections(definitions_of, corrections):
    """
    The definitions with the corrections made, and the (word, class, definition) of those read by hand. A word's
    'first' lines keep the order they are written in.
    """
    corrected = {key: list(definitions) for key, definitions in definitions_of.items()}
    read = set()
    for action, word, kind, beginning in reversed(corrections):
        definitions = corrected.get((word, kind), [])
        chosen = [each for each in definitions if beginning == '*' or each.startswith(beginning)]
        if action not in ACTIONS or not chosen:
            raise SystemExit(f'{CHECKED}: no definition of "{word}" ({kind}) begins with "{beginning}"')
        others = [each for each in definitions if each not in chosen]
        if action != 'leave-out':
            read.update((word, kind, each) for each in chosen)
        if action != 'keep':
            corrected[word, kind] = chosen + others if action == 'first' else others
    return corrected, read


def without_vandalism(definitions_of, read, dictionary):
    """
    The definitions read by hand and those that pass the check. Where the first of a class is stopped, the whole class
    is left out: the next ones are rarer meanings, and would stand first ("property": a quality that something has).
    """
    def is_shown(word, kind, definition):
        return (word, kind, definition) in read or dictionary.passes(word, definition)

    return {
        (word, kind): [each for each in definitions if is_shown(word, kind, each)]
        for (word, kind), definitions in definitions_of.items()
        if definitions and is_shown(word, kind, definitions[0])
    }


def with_written(shown):
    """The definitions with those written for HiLight first."""
    together = dict(shown)
    for word, kind, definition in lines_of(WRITTEN):
        together[word, kind] = [WRITTEN_MARK + definition, *together.get((word, kind), [])]
    return together


def in_javascript_order(word):
    """Strings as JavaScript compares them, by UTF-16 code unit."""
    return word.encode('utf-16-be')


def cut_into_parts(lines_by_word):
    """The words' lines in order, cut into (first word, text) of about PART_BYTES; a word's lines stay together."""
    parts, first, text = [], None, ''
    for word in sorted(lines_by_word, key=in_javascript_order):
        lines = ''.join(f'{line}\n' for line in lines_by_word[word])
        if first is not None and len((text + lines).encode()) > PART_BYTES:
            parts.append((first, text))
            first, text = None, ''
        first = word if first is None else first
        text += lines
    return parts + [(first, text)] if text else parts


def write_parts(parts):
    for old in glob.glob(f'{FOLDER}/simple-*.txt.gz'):
        os.remove(old)
    listed = []
    for first, text in parts:
        packed = gzip.compress(text.encode(), 9, mtime=0)
        file = f'simple-{hashlib.sha256(packed).hexdigest()[:12]}.txt.gz'
        with open(f'{FOLDER}/{file}', 'wb') as out:
            out.write(packed)
        listed.append({'first': first, 'file': file, 'bytes': len(packed)})
    return listed


def list_in_index(listed):
    path = f'{FOLDER}/index.json'
    with open(path, encoding='utf8') as file:
        index = json.load(file)
    index['bytes'] = sum(part['bytes'] for part in index['parts'] + listed)
    index['simpleSource'] = 'Simple English Wiktionary through Wiktextract (kaikki.org), CC BY-SA 4.0'
    index['simple'] = listed
    write_json(path, index)


def write_json(path, value):
    with open(path, 'w', encoding='utf8') as file:
        json.dump(value, file, ensure_ascii=False, indent=0)
        file.write('\n')


def main():
    corrected, read = with_corrections(definitions_by_class(sys.argv[1]), lines_of(CHECKED))
    shown = without_vandalism(corrected, read, FullDictionary(FOLDER))
    by_word = {}
    for (word, kind), definitions in with_written(shown).items():
        by_word.setdefault(word, []).append('\t'.join([word, kind, *definitions[:DEFINITIONS_PER_CLASS]]))
    listed = write_parts(cut_into_parts(by_word))
    list_in_index(listed)
    write_json(PARTS_LIST, listed)
    left_out = sum(map(len, corrected.values())) - sum(map(len, shown.values()))
    words_without = len({word for (word, _), definitions in corrected.items() if definitions} - by_word.keys())
    print(f'The check stopped {left_out} definitions; {words_without} words have none left')
    print(f'{len(by_word)} words, {len(listed)} parts, {sum(part["bytes"] for part in listed)} bytes')


if __name__ == '__main__':
    main()
