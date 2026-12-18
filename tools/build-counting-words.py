"""
Builds public/counting/<lang>.txt.gz for Chinese, Thai and Vietnamese: for each counting word (a measure word or
classifier: Chinese 本, Thai เล่ม, Vietnamese cuốn), the nouns counted with it, the most used first, each with a short
English definition. The Forms tab of a counting word's page lists them (src/vocab/counting-words.ts).

Sources, all already shipped with HiLight under CC BY-SA 4.0:
- the offline dictionaries (public/dictionaries/<lang>/, English Wiktionary through Wiktextract): a sense's
  "(Classifier: 本 m c; 部 m c)" (Chinese, Mandarin ones only) or "(classifier คัน)" (Thai, Vietnamese);
- for Thai and Vietnamese, the Wiktextract export itself, whose noun headings name their classifiers
  ("หนังสือ (classifier เล่ม or ฉบับ)", "sách (classifier cuốn, quyển)"): kaikki.org-dictionary-<Language>.jsonl.

Order, most used first: Chinese by jieba's counts (public/words/zh.txt.gz), Thai by the Thai National Corpus
(public/words/th.txt.gz), Vietnamese by how often the UD Vietnamese VTB treebank (CC BY-SA 4.0) uses the word as a
noun, then, for the many nouns it never has, by the counts of hermitdave's FrequencyWords (OpenSubtitles 2018,
vi_50k.txt, CC BY-SA 4.0; a word of several syllables by its rarest syllable, divided by 50). Those count syllables, not
words: a syllable of many compounds (cẩn of cẩn thận "careful") counts far more than the noun it spells.

    curl -O https://kaikki.org/dictionary/Thai/kaikki.org-dictionary-Thai.jsonl
    curl -O https://kaikki.org/dictionary/Vietnamese/kaikki.org-dictionary-Vietnamese.jsonl
    curl -O https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/vi/vi_50k.txt
    for part in train dev test; do curl -O https://raw.githubusercontent.com/UniversalDependencies/UD_Vietnamese-VTB/master/vi_vtb-ud-$part.conllu; done
    python3 tools/build-counting-words.py kaikki.org-dictionary-Thai.jsonl kaikki.org-dictionary-Vietnamese.jsonl vi_50k.txt vi_vtb-ud-*.conllu

A line of the output: the counting word's spellings (Chinese: Traditional and Simplified, "|" between), then, tab
separated, each noun and its definition in turn. A Chinese noun is its spellings with "|" between.
"""
import gzip
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DICTIONARIES = ROOT / 'public' / 'dictionaries'
WORDS = ROOT / 'public' / 'words'

# The longest definition kept, in characters: one short line beside the noun.
MAX_GLOSS = 48
# A noun whose spelling is mostly another word's is scored by its count divided by this.
OTHER_WORD = 1000
# A noun whose spelling is also another type of word is scored by its count divided by this.
ALSO_OTHER = 30
# A use as a noun in the treebank outweighs any syllable count.
TREEBANK_WEIGHT = 1e9
# A Vietnamese word of several syllables is scored by its rarest syllable, divided by this.
SEVERAL_SYLLABLES = 50

nfc = lambda text: unicodedata.normalize('NFC', text)


def dictionary_lines(lang):
    """Every line of the offline dictionary: word, part of speech, definitions."""
    index = json.loads((DICTIONARIES / lang / 'index.json').read_text())
    for part in index['parts']:
        with gzip.open(DICTIONARIES / lang / part['file'], 'rt', encoding='utf-8') as f:
            for line in f:
                columns = line.rstrip('\n').split('\t')
                if len(columns) >= 3:
                    yield columns


LABELS = re.compile(r'^(\([^)]*\)\s*)+')
POINTER = re.compile(r'^@')


# A definition that only points to another word ("alternative form of โตก", "clipping of bít tất") says nothing here.
POINTS_ELSEWHERE = re.compile(r'\b(form|spelling|clipping|abbreviation|contraction|initialism|acronym) of\b|^short for\b|^synonym of\b', re.I)


def short_gloss(text):
    """The first part of a definition, its labels and examples left out: "(literary) book; codex" is "book"."""
    if POINTS_ELSEWHERE.search(text):
        return ''
    text = LABELS.sub('', text).strip()
    text = re.split(r'[;:]', text)[0].strip()
    text = re.sub(r'\s*\([^)]*\)$', '', text).strip()
    # A bracket the cut above left open: "egg (body housing an embryo" is "egg".
    if text.count('(') > text.count(')'):
        text = text[: text.rindex('(')].strip()
    if len(text) > MAX_GLOSS:
        cut = text[:MAX_GLOSS].rsplit(' ', 1)[0].rstrip(',')
        text = cut + '…'
    return text


def counts_of(path):
    counts = {}
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        for line in f:
            if line.startswith('#'):
                continue
            word, _, count = line.rstrip('\n').partition('\t')
            if count:
                counts[nfc(word)] = float(count)
    return counts


def simplified_table():
    """Traditional characters to Simplified, from HiLight's own table (src/text/simplified-table.ts, CC-CEDICT)."""
    text = (ROOT / 'src' / 'text' / 'simplified-table.ts').read_text()
    pairs = re.search(r"export default '([^']*)'", text).group(1)
    pairs = list(pairs)
    return {pairs[i]: pairs[i + 1] for i in range(0, len(pairs) - 1, 2)}


def in_big5(word):
    try:
        word.encode('big5')
        return True
    except UnicodeEncodeError:
        return False


def main_spellings(words, counts, table):
    """
    The Simplified and Traditional spellings of an entry, of all those it is listed under (the dictionary also lists
    an entry under its variants: 蛇 under 虵, 歷史 under 歴史): the most used spelling, and the one Traditional spelling
    that differs from it most and still turns into it.
    """
    simplify = lambda word: ''.join(table.get(c, c) for c in word)
    simplified = max(words, key=lambda w: (counts.get(w, 0), -len(w), w == simplify(w)))
    simplified = simplify(simplified)
    traditional = [w for w in words if w != simplified and simplify(w) == simplified]
    if traditional:
        # A Japanese form (歴史) turns into the same Simplified as the Traditional one (歷史): Big5 has only the latter.
        best = max(traditional, key=lambda w: (in_big5(w), sum(a != b for a, b in zip(w, simplified))))
        return [best, simplified] if simplified in words or counts.get(simplified) else [best]
    return [simplified]


def chinese():
    """By counting word ("冊|册"), the nouns ("書|书") with a definition, from the dictionary's Mandarin classifiers."""
    counts = counts_of(WORDS / 'zh.txt.gz')
    table = simplified_table()
    # A Chinese entry is listed under each of its spellings with the same definitions: one noun per entry.
    spellings = defaultdict(list)
    entries = {}
    for word, pos, *senses in dictionary_lines('zh'):
        key = (pos, tuple(senses))
        spellings[key].append(word)
        entries[key] = senses
    found = defaultdict(dict)
    for key, senses in entries.items():
        words = main_spellings(spellings[key], counts, table)
        noun = '|'.join(words)
        score = max(counts.get(w, 0) for w in words)
        for at, sense in enumerate(senses):
            if POINTER.match(sense):
                continue
            match = re.search(r'\((?:Classifier|classifier): ([^)]*)\)', sense)
            if not match:
                continue
            gloss = short_gloss(sense.replace(match.group(0), ''))
            if not gloss:
                continue
            for item in match.group(1).split(';'):
                parts = item.strip().split(' ')
                if len(parts) < 2 or 'm' not in parts[1:]:
                    continue
                counter = '|'.join(dict.fromkeys(parts[0].split('／')))
                if noun not in found[counter]:
                    # A character's later sense (它 "snake", after "it"): its count is the first sense's.
                    rare = at > 0 and len(words[-1]) == 1
                    found[counter][noun] = (score / OTHER_WORD if rare else score, gloss)
    return found


def heading_classifiers(path, lang, others_first, also_other):
    """
    By classifier, the nouns of the Wiktextract export whose heading names it, with the noun's first definition.
    `others_first` gets the words whose page has another word type before the noun (Thai ออก "to go out" before ออก
    "sea eagle", Thai วัน "day" before วัน "fly"): their counts are mostly the other word's. `also_other` gets the
    words that are also another type of word further down their page (Vietnamese bị "sack", and "suffers"): their
    counts are often the other word's.
    """
    found = defaultdict(dict)
    seen_first = {}
    with open(path, encoding='utf-8') as f:
        for line in f:
            entry = json.loads(line)
            if entry.get('lang_code') != lang:
                continue
            word = nfc(entry['word'])
            pos = entry.get('pos')
            if pos in ('name', 'character', 'romanization', 'symbol'):
                continue
            # The page's first entry, and whether the word is also another type of word anywhere on it.
            first = seen_first.setdefault(word, id(entry))
            if pos != 'noun':
                also_other.add(word)
                continue
            if first != id(entry):
                others_first.add(word)
            glosses = [g for s in entry.get('senses', []) for g in s.get('glosses', [])[-1:]]
            gloss = next((short_gloss(g) for g in glosses if short_gloss(g)), '')
            if not gloss:
                continue
            for head in entry.get('head_templates', []):
                match = re.search(r'\(classifier ([^)]*)\)', head.get('expansion', ''))
                if not match:
                    continue
                for counter in re.split(r' or |, ', match.group(1)):
                    counter = nfc(counter.strip())
                    if counter and word not in found[counter]:
                        found[counter][word] = gloss
    return found


def sense_classifiers(lang, later_sense):
    """
    By classifier, the nouns of the offline dictionary with "(classifier X) definition" in a sense. `later_sense` gets
    the nouns found by a sense other than their first (ลูก "subordinate", after "child"): the counts are the first's.
    """
    found = defaultdict(dict)
    for word, pos, *senses in dictionary_lines(lang):
        if pos != 'Noun':
            continue
        for at, sense in enumerate(senses):
            match = re.search(r'\(classifier ([^)]*)\)', sense)
            if not match:
                continue
            gloss = short_gloss(sense.replace(match.group(0), ''))
            for counter in re.split(r' or |, ', match.group(1)):
                counter = nfc(counter.strip())
                if counter and gloss and nfc(word) not in found[counter]:
                    found[counter][nfc(word)] = gloss
                    if at > 0:
                        later_sense.add((counter, nfc(word)))
    return found


def merged(*sources):
    out = defaultdict(dict)
    for source in sources:
        for counter, nouns in source.items():
            for noun, gloss in nouns.items():
                out[counter].setdefault(noun, gloss)
    return out


def write(lang, found, score):
    lines = []
    for counter in sorted(found):
        nouns = sorted(found[counter].items(), key=lambda item: (-score(counter, item[0]), item[0]))
        lines.append('\t'.join([counter, *(field for noun, gloss in nouns for field in (noun, gloss.replace('\t', ' ')))]))
    data = ('\n'.join(lines) + '\n').encode('utf-8')
    path = ROOT / 'public' / 'counting' / f'{lang}.txt.gz'
    with open(path, 'wb') as f:
        f.write(gzip.compress(data, mtime=0))
    print(f'{lang}: {len(found)} counting words, {sum(len(n) for n in found.values())} nouns, {path.stat().st_size} bytes')


def main():
    if len(sys.argv) < 5:
        print(__doc__)
        sys.exit(1)
    thai_export, vietnamese_export, vietnamese_counts, *treebank = sys.argv[1:]

    zh = chinese()
    write('zh', {c: {n: g for n, (_, g) in nouns.items()} for c, nouns in zh.items()}, lambda counter, noun: zh[counter][noun][0])

    def ranked(counts, also_counts=True):
        """
        Scores by `counts`, lowered for a noun whose count is mostly or often another word's (see above). Vietnamese
        counts every type of word less: its counts are of syllables, so a noun that is also a verb or a grammar word
        (người "person", nhà "house") would sink below rare nouns.
        """
        others, also, later = set(), set(), set()
        def score(counter, noun):
            count = counts(noun)
            if noun in others or (counter, noun) in later:
                return count / OTHER_WORD
            return count / ALSO_OTHER if also_counts and noun in also else count
        return others, also, later, score

    thai_counts = counts_of(WORDS / 'th.txt.gz')
    others, also, later, score = ranked(lambda noun: thai_counts.get(noun, 0))
    write('th', merged(heading_classifiers(thai_export, 'th', others, also), sense_classifiers('th', later)), score)

    syllables = {}
    with open(vietnamese_counts, encoding='utf-8') as f:
        for line in f:
            word, _, count = line.strip().partition(' ')
            syllables.setdefault(nfc(word), float(count or 0))

    as_noun = defaultdict(int)
    for path in treebank:
        with open(path, encoding='utf-8') as f:
            for line in f:
                columns = line.rstrip('\n').split('\t')
                if len(columns) == 10 and columns[3] == 'NOUN':
                    as_noun[nfc(columns[1].lower().replace('_', ' '))] += 1

    def vietnamese_count(noun):
        parts = noun.lower().split(' ')
        rarest = min(syllables.get(p, 0) for p in parts)
        return as_noun.get(noun.lower(), 0) * TREEBANK_WEIGHT + (rarest if len(parts) == 1 else rarest / SEVERAL_SYLLABLES)

    others, also, later, score = ranked(vietnamese_count, also_counts=False)
    write('vi', merged(heading_classifiers(vietnamese_export, 'vi', others, also), sense_classifiers('vi', later)), score)


if __name__ == '__main__':
    main()
