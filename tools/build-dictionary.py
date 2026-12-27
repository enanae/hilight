#!/usr/bin/env python3
"""
Builds public/dictionaries/<lang>/, the dictionary a reader can download to look words up offline, from English
Wiktionary through the Wiktextract export (kaikki.org, CC BY-SA 4.0): the same dictionary the app asks online, so
an answer offline reads like the answer online (src/dictionary/offline-dictionary.ts reads it).

    curl -s https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl > es.jsonl
    python3 tools/build-dictionary.py es es.jsonl

Norwegian Bokmål also takes the Nynorsk words that have no Bokmål entry, as the app does online (secondNameOnWiktionary in src/languages/norwegian.ts):

    python3 tools/build-dictionary.py nb nb.jsonl nn.jsonl

The words are sorted as JavaScript compares strings (by UTF-16 code units) and cut into parts of about PART_BYTES, so
that a lookup reads one small part, not the whole dictionary. Each part is a gzipped text file named by its contents;
index.json lists the parts with the first word of each. A line is one entry: the word, its part of speech as
Wiktionary heads it, then its definitions, each one of:

    text                    a definition ("house")
    (labels) text           a definition with Wiktionary's labels ("(music) bass")
    @lemma@text             a form of another word ("first-person singular present indicative of bajar")

separated by tabs (a definition never holds a tab or a line break).

Format 2 (Arabic, HEADWORD_LANGUAGES) puts the headword as the page prints it third, before the definitions, or
nothing when it is the word itself: "كتب<tab>Noun<tab>كُتُب<tab>@كِتَاب@plural of كِتَاب (kitāb)". A word printed with its
vowels takes only the lines whose headword agrees with the print, as online (src/dictionary/arabic-vowels.ts).

Chinese: Wiktionary defines a word under one spelling, mostly the Traditional one, and its page in the other spelling
only points there ("see 說"), as an entry with no definitions. Each word's lines are also written under its other
spellings (the pointers and the entry's Simplified and Traditional forms), so that a book in either finds them.

Japanese: the same pointers lead from 飲む to のむ and from キリン to 麒麟 (43,000 words, 27 Dec 2026). A line that names the
spellings it is for ("飲む, 呑む: to drink") goes only to those of them that point to it, and without the names.
"""
import gzip
import hashlib
import json
import os
import re
import sys

PART_BYTES = 192 * 1024
MAX_DEFINITIONS = 12
FORMAT = 1
# Languages whose lines carry their headword (format 2): Arabic prints the vowels that tell its words apart.
HEADWORD_LANGUAGES = {'ar'}
# The tags of a Chinese entry's forms in the other script.
OTHER_SCRIPT_TAGS = {'Simplified-Chinese', 'Traditional-Chinese'}

HEADINGS = {
    'noun': 'Noun', 'verb': 'Verb', 'adj': 'Adjective', 'adv': 'Adverb', 'name': 'Proper noun', 'pron': 'Pronoun',
    'det': 'Determiner', 'prep': 'Preposition', 'postp': 'Postposition', 'conj': 'Conjunction', 'intj': 'Interjection',
    'num': 'Numeral', 'article': 'Article', 'particle': 'Particle', 'phrase': 'Phrase', 'prep_phrase': 'Prepositional phrase',
    'proverb': 'Proverb', 'suffix': 'Suffix', 'prefix': 'Prefix', 'infix': 'Infix', 'interfix': 'Interfix',
    'affix': 'Affix', 'contraction': 'Contraction', 'character': 'Han character', 'symbol': 'Symbol',
    'counter': 'Counter', 'classifier': 'Classifier', 'abbrev': 'Abbreviation', 'adnominal': 'Adnominal',
    'romanization': 'Romanization', 'punct': 'Punctuation mark', 'root': 'Root', 'combining_form': 'Combining form',
}
# Entries no reader looks up from a book.
SKIP_POS = {'romanization', 'punct', 'symbol'}
SKIP_TAGS = {'misspelling'}
INFLECTION_OF = re.compile(r'^(?:inflection|conjugation|declension) of (.+?):?$')
SPACES = re.compile(r'\s+')


def clean(text):
    return SPACES.sub(' ', text).strip()


def definition(sense):
    """A sense as one definition of the format above, or None."""
    glosses = sense.get('glosses') or []
    if not glosses or SKIP_TAGS & set(sense.get('tags', [])):
        return None
    target = (sense.get('form_of') or sense.get('alt_of') or [{}])[0].get('word')
    if target:
        first = INFLECTION_OF.match(clean(glosses[0]))
        # "inflection of casar:" over "third-person singular present indicative" reads as one line.
        text = f'{clean(glosses[-1])} of {target}' if first and len(glosses) > 1 else clean(glosses[-1])
        return f'@{clean(target)}@{text}' if '@' not in target else None
    raw = sense.get('raw_glosses') or glosses
    text = clean(raw[-1])
    return text or None


def over_group(sense):
    """
    The words over a group of senses ("day" over "period between sunrise and sunset", Portuguese dia), which the export
    repeats with each of them: a definition of its own, as on the page. The app leaves out those that only name a use
    ("As an auxiliary verb:", src/dictionary/wiktionary.ts). None for a sense that stands alone, or a form's line.
    """
    glosses = sense.get('glosses') or []
    if len(glosses) < 2 or sense.get('form_of') or sense.get('alt_of') or SKIP_TAGS & set(sense.get('tags', [])):
        return None
    return clean(glosses[0]) or None


def headword(entry):
    """The headword as the page prints it (with its vowels), or '' when it is the word itself."""
    for form in entry.get('forms', []):
        if 'canonical' in form.get('tags', []):
            head = clean(form.get('form', ''))
            return head if head != entry['word'] and '\t' not in head else ''
    return ''


def entries(paths, only_missing_from=None, spellings=None):
    """(word, part of speech, headword, definitions) of each entry. `spellings`, when given, hears each word's other
    spellings: other spelling -> words whose lines it takes."""
    for path in paths:
        with open(path, encoding='utf-8') as lines:
            for line in lines:
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue
                word = entry.get('word')
                pos = entry.get('pos', '')
                if not word or '\t' in word or '\n' in word or pos in SKIP_POS:
                    continue
                if only_missing_from is not None and word in only_missing_from:
                    continue
                if spellings is not None:
                    # "see 說": the page of the other spelling, which takes the lines of the words it points to.
                    for target in entry.get('redirects', []):
                        target = target.split('#', 1)[0]
                        if target and target != word:
                            spellings.setdefault(word, []).append(target)
                    for form in entry.get('forms', []):
                        other = form.get('form', '')
                        # The same word in the other script, not another word it may be written as ("alternative").
                        if set(form.get('tags', [])) in ({tag} for tag in OTHER_SCRIPT_TAGS) and other and other != word and '\t' not in other:
                            spellings.setdefault(other, []).append(word)
                definitions = []
                for sense in entry.get('senses', []):
                    for found in (over_group(sense), definition(sense)):
                        if found and found not in definitions:
                            definitions.append(found.replace('\t', ' '))
                if definitions:
                    yield word, HEADINGS.get(pos, pos.replace('_', ' ').capitalize()), headword(entry), definitions[:MAX_DEFINITIONS]


def pointers(path):
    """Japanese: the words each word's page points to ("see のむ"), in the page's order."""
    found = {}
    with open(path, encoding='utf-8') as lines:
        for line in lines:
            entry = json.loads(line)
            for target in entry.get('redirects', []):
                target = target.split('#', 1)[0]
                if target and target != entry['word'] and '\t' not in entry['word']:
                    found.setdefault(entry['word'], []).append(target)
    return {word: list(dict.fromkeys(targets)) for word, targets in found.items()}


# The spellings a Japanese definition is for: "飲む, 呑む: to drink". Labels stand in brackets, so they are no spelling.
SPELLINGS_FIRST = re.compile(r'^([^\sA-Za-z(),:;]+(?:, [^\sA-Za-z(),:;]+)*): (.+)$')
KANA_ONLY = re.compile(r'^[\u3040-\u30ffー]+$')


def for_spelling(spellings, definitions):
    """
    The definitions that hold for one of `spellings`: those that name it, without the names. Where none does, those
    that name no spelling at all (入る is いる "to go in", not "要る: to be necessary").
    """
    named = [(match.group(1).split(', '), match.group(2)) if (match := SPELLINGS_FIRST.match(text)) else (None, text) for text in definitions]
    ours = [text for names, text in named if names and spellings & set(names)]
    return ours or [text for names, text in named if not names] or definitions


def names_one_of(spellings, definitions):
    return any((match := SPELLINGS_FIRST.match(text)) and spellings & set(match.group(1).split(', ')) for text in definitions)


def with_pointed_to(found, pointing):
    """
    The entries, and under each word whose page only points on, the entries of the words it points to. A word in kana
    that stands for several others (すむ: 住む, 済む, 澄む) shows with each definition which of them it is of, in the
    brackets the page has online (【住む】, src/dictionary/wiktionary-see.ts). A word in kanji with lines of its own
    keeps to them: its pointer leads to a rare reading (僕: やつがれ).
    """
    by_word = {}
    for item in found:
        by_word.setdefault(item[0], []).append(item)

    def defined(word, seen):
        if word in by_word:
            return [word]
        return [end for target in pointing.get(word, []) if target not in seen and len(seen) < 4 for end in defined(target, seen | {target})]

    added = []
    for word, targets in pointing.items():
        if word in by_word and not KANA_ONLY.match(word):
            continue
        ends = [(target, end) for target in targets for end in defined(target, {word, target})]
        several = KANA_ONLY.match(word) and len({end for _, end in ends}) > 1
        for target, end in ends:
            # A kanji's own section repeats the meanings of its words.
            lines = [item for item in by_word[end] if item[1] != 'Han character'] or by_word[end]
            # A line that names the word itself (キリン: "a giraffe") before those of the spelling it points to (麒麟: "a qilin").
            spellings = {word} if any(names_one_of({word}, item[3]) for item in lines) else {target}
            for _, pos, head, definitions in [item for item in lines if names_one_of(spellings, item[3])] or lines:
                definitions = for_spelling(spellings, definitions)
                if several:
                    definitions = [text if text.startswith('@') else f'【{target}】 {text}' for text in definitions]
                entry = (word, pos, head, definitions)
                if entry not in by_word.get(word, []) and entry not in added[-MAX_DEFINITIONS:]:
                    added.append(entry)
    return found + added


def js_order(word):
    """How JavaScript's < orders strings: by UTF-16 code units."""
    return word.encode('utf-16-be')


def write_parts(language, lines, out_dir, format=FORMAT):
    os.makedirs(out_dir, exist_ok=True)
    for old in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, old))
    parts, chunk, size = [], [], 0

    def flush():
        nonlocal chunk, size
        if not chunk:
            return
        data = gzip.compress(''.join(chunk).encode('utf-8'), compresslevel=9, mtime=0)
        name = hashlib.sha256(data).hexdigest()[:12] + '.txt.gz'
        with open(os.path.join(out_dir, name), 'wb') as f:
            f.write(data)
        parts.append({'first': chunk[0].split('\t', 1)[0], 'file': name, 'bytes': len(data)})
        chunk, size = [], 0

    previous = None
    for word, line in lines:
        # One word's lines stay in one part, so that a lookup reads them all.
        if size >= PART_BYTES and word != previous:
            flush()
        chunk.append(line)
        size += len(line.encode('utf-8'))
        previous = word
    flush()
    index = {
        'format': format,
        'language': language,
        'source': 'English Wiktionary through Wiktextract (kaikki.org), CC BY-SA 4.0',
        'entries': len(lines),
        'bytes': sum(part['bytes'] for part in parts),
        'parts': parts,
    }
    with open(os.path.join(out_dir, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, indent=0)
    return index


def with_other_spellings(found, spellings):
    """The entries, and under each other spelling the entries of the words it stands for, after its own."""
    by_word = {}
    for item in found:
        by_word.setdefault(item[0], []).append(item)
    def defined(word, seen):
        """The words with lines that `word` stands for: itself, or through pointers to pointers (线 → 綫 → 線)."""
        if word in by_word:
            return [word]
        found = []
        for target in spellings.get(word, []):
            if target not in seen and len(seen) < 4:
                found += defined(target, seen | {target})
        return found

    added = []
    for other, words in spellings.items():
        have = {(pos, tuple(definitions)) for _, pos, _, definitions in by_word.get(other, [])}
        for word in dict.fromkeys(w for target in words for w in defined(target, {other, target})):
            for _, pos, head, definitions in by_word.get(word, []):
                if (pos, tuple(definitions)) not in have:
                    have.add((pos, tuple(definitions)))
                    added.append((other, pos, head, definitions))
    return found + added


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    language, own, *sisters = sys.argv[1:]
    spellings = {} if language == 'zh' else None
    found = list(entries([own], spellings=spellings))
    words = {word for word, _, _, _ in found}
    if sisters:
        found += entries(sisters, only_missing_from=words)
    if spellings:
        found = with_other_spellings(found, spellings)
    if language == 'ja':
        found = with_pointed_to(found, pointers(own))
    format = 2 if language in HEADWORD_LANGUAGES else FORMAT
    fields = (lambda word, pos, head, definitions: [word, pos, head, *definitions]) if format == 2 else (lambda word, pos, head, definitions: [word, pos, *definitions])
    lines = sorted(((item[0], '\t'.join(fields(*item)) + '\n') for item in found), key=lambda pair: js_order(pair[0]))
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'dictionaries', language)
    index = write_parts(language, lines, root, format)
    print(f"{language}: {index['entries']} entries, {len(index['parts'])} parts, {index['bytes'] / 1e6:.1f} MB")


if __name__ == '__main__':
    main()
