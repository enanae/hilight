#!/usr/bin/env python3
"""
Hides words from a simulated reader behind invented ones, for tests of whether the definitions in HiLight can be understood.

Claude reads every language HiLight offers. A simulated reader therefore follows the story even when a definition is
wrong. Here the words that the reader is not meant to know look invented, wherever they are on the screen: "ventana" is
drawn as "lorpana". HiLight itself still works with "ventana", so it finds the same definitions as for a real reader.
This is done in the fonts, which draw other letters for exactly those words.

    python3 -m venv /tmp/fonts && /tmp/fonts/bin/pip install fonttools brotli wordfreq
    /tmp/fonts/bin/python e2e/simulated-reader/invent_words.py --book public/starters/es.epub --language es \\
        --knows 800 --build <folder of the build> --out <folder>

--knows 800   the reader knows the 800 most used words of the language, and words that are the same in English
--seed <n>    other invented words for the same book

<out> gets words.json ({ real: invented }), the fonts, and fonts.conf, for simulated-reader.mjs --invented <out>. The
invented words follow the real ones: they are as long, and forms of one word look like forms of one word ("lorpana",
"lorpanas"). Only for languages with all their letters in the book font's file for Western Europe: Danish, Dutch, English,
Finnish, French, German, Indonesian, Italian, Norwegian, Portuguese, Spanish and Swedish. Others are refused.
"""
import argparse
import gzip
import html
import json
import random
import re
import shutil
import subprocess
import unicodedata
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from itertools import repeat
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables as ot
from wordfreq import top_n_list

ROOT = Path(__file__).resolve().parents[2]
LETTERS = re.compile(r"[^\W\d_]+")
# A form of a word that is rarer than this will not be met.
FORMS_AMONG = 100_000
# English that may be on the screen in definitions and buttons: such a word is never changed.
ENGLISH_AMONG = 60_000
# Words that start with the same letters, this many, are taken as forms of one word.
STEM = 4
# The last letters of a longer word stay: they carry its grammar.
ENDING = 2
SHORTEST = 3
ATTEMPTS = 200
# A language with more words than this, of all, that the font cannot draw is refused.
MOST_UNDRAWN = 0.02

VOWELS = "aeiou"
# Drawn as one of the vowels above. "y" is one of these only where no other vowel stands beside it.
OTHER_VOWELS = "æøœ"
# Two vowels beside each other change together, into another pair that is easy to say.
VOWEL_PAIRS = ["ie", "ue", "ia", "au", "io", "ei", "oi", "ai"]
STOPS = "bcdfgpt"
FLOWING = "lr"
NASALS = "mn"
# Letters that a single consonant may become. "h", "j", "k", "q", "w", "x", "y" and "z" would give an odd word away.
SINGLE = "bcdfglmnprstv"
# Letters that stand for one sound, which half a change would make unreadable. They stay, unless nothing else works.
KEPT = re.compile(r"sch|ch|ck")
# "qu", and "gu" before "e" and "i", are one sound, and change together into two letters that are easy to say.
ONE_SOUND = re.compile(r"qu|gu(?=[eiéí])")
# What two consonants at the start of a word may become too, and a consonant written twice.
DOUBLES = ["ff", "ll", "mm", "nn", "pp", "ss", "tt"]
SOUND_PAIRS = ["br", "cl", "cr", "dr", "fl", "fr", "gl", "gr", "pl", "pr", "tr"]


# ─── Which words ─────────────────────────────────────────────────────

def book_words(path):
    """The words of an epub, as written."""
    with zipfile.ZipFile(path) as book:
        pages = [book.read(name).decode("utf8", "ignore") for name in book.namelist() if re.search(r"\.x?html?$", name)]
    text = html.unescape(re.sub(r"<[^>]*>", " ", re.sub(r"(?s)<(style|script|head)\b.*?</\1>", " ", " ".join(pages))))
    return set(LETTERS.findall(re.sub(r"https?://\S+", " ", unicodedata.normalize("NFC", text))))


def forms_by_word(language):
    """{ word: its forms }, from HiLight's own table: each form is given as the letters kept and what follows them."""
    path = ROOT / "public" / "forms" / f"forms.{language}.txt.gz"
    table = {}
    if path.exists():
        for line in gzip.open(path, "rt", encoding="utf8"):
            word, *edits = line.split()
            matches = [re.match(r"(\d+)([^|]*)", edit) for edit in edits]
            table[word] = {word[: int(m[1])] + m[2] for m in matches if m}
    return table


def words_apart_from_names(written, of_the_language):
    """The words in small letters, without those that are only met with a capital and that the language does not know."""
    return {word.lower() for word in written if word.islower() or word.lower() in of_the_language}


def hidden_words(book, language, knows):
    """The words of the book the reader is not meant to know, with the forms of each that they may meet."""
    known = set(top_n_list(language, knows)) | set(top_n_list("en", ENGLISH_AMONG))
    may_be_met = set(top_n_list(language, FORMS_AMONG))
    table = forms_by_word(language)
    in_book = words_apart_from_names(book_words(book), may_be_met | set(table) | {form for forms in table.values() for form in forms})
    # A form of a known word is known too: "casas" with "casa".
    of_known = {form for word in known if word in table for form in table[word]}
    hidden = {word for word in in_book if word not in known and word not in of_known and len(word) >= SHORTEST}
    for word, forms in table.items():
        if word in known or hidden.isdisjoint(forms | {word}):
            continue
        hidden |= {form for form in forms | {word} if form in may_be_met and form not in known and len(form) >= SHORTEST}
    return hidden


# ─── Inventing ───────────────────────────────────────────────────────

def bare(letter):
    return unicodedata.normalize("NFD", letter)[0]


def like(letter, new, alphabet):
    """`new` with the accent of `letter`, if the language has such a letter."""
    accented = unicodedata.normalize("NFC", new + unicodedata.normalize("NFD", letter)[1:])
    return accented if accented in alphabet else new


def is_vowel(word, i):
    if not 0 <= i < len(word):
        return False
    letter = bare(word[i])
    if letter == "y":
        return not any(0 <= j < len(word) and bare(word[j]) in VOWELS for j in (i - 1, i + 1))
    return letter in VOWELS + OTHER_VOWELS


def replacements(word, i):
    """What may take the place of word[i], or of the two letters that start there, and leave a word that can be said."""
    letter = bare(word[i])
    before, after = is_vowel(word, i - 1), is_vowel(word, i + 1)
    if ONE_SOUND.match(word, i) and (i == 0 or before):
        return SOUND_PAIRS
    if is_vowel(word, i):
        # After "q" and "g" the "u" belongs to the letter before it.
        if i > 0 and bare(word[i - 1]) in "qg" and letter == "u":
            return []
        if after:
            return [pair for pair in VOWEL_PAIRS if pair != letter + bare(word[i + 1])]
        return [vowel for vowel in VOWELS if vowel != letter]
    if letter == "q":
        return []
    if not after and is_vowel(word, i + 2):
        pair = word[i : i + 2]
        if i == 0:
            return [other for other in SOUND_PAIRS if other != pair]
        if pair in DOUBLES:
            return [other for other in DOUBLES if other != pair]
    if (before or i == 0) and (after or i == len(word) - 1):
        return [other for other in SINGLE if other != letter]
    for group in (STOPS, FLOWING, NASALS):
        if letter in group:
            return [other for other in group if other != letter]
    return []


def invent(words, language, seed):
    """{ word: invented word }. Words that start alike change alike, as far as that gives words that do not exist."""
    taken = set(top_n_list(language, 1_000_000)) | set(top_n_list("en", 1_000_000)) | words
    alphabet = set("".join(words))
    invented = {}
    groups = defaultdict(list)
    for word in sorted(words):
        groups[word[:STEM]].append(word)
    for start, group in sorted(groups.items()):
        left = group
        for attempt in range(ATTEMPTS):
            keeps = attempt < ATTEMPTS * 3 // 4
            # The whole family at once when possible. After half of the attempts, whichever words can be had.
            tried = {word: changed_word(word, letters_to_change(word, group, attempt), f"{seed} {start} {attempt}", alphabet, keeps) for word in left}
            times = Counter(tried.values())
            good = {word: new for word, new in tried.items() if looks_other(word, new) and new not in taken and times[new] == 1}
            if len(good) == len(left) or attempt >= ATTEMPTS // 2:
                invented |= good
                taken |= set(good.values())
                left = [word for word in left if word not in good]
            if not left:
                break
    return invented


def letters_to_change(word, group, attempt):
    """At first as many for the whole family, so that its endings stay. A word that is hard to change may lose its ending."""
    if attempt < ATTEMPTS // 2:
        return max(2, min(map(len, group)) - ENDING)
    return len(word)


def looks_other(word, other):
    """Whether someone who knows `word` would not see it in `other`."""
    changed = sum(a != b for a, b in zip(word, other))
    return changed >= 3 or 2 * changed >= len(word)


def changed_word(word, changed, seed, alphabet, keeps):
    letters = list(word)
    i = 0
    while i < min(changed, len(word)):
        kept = keeps and KEPT.match(word, i)
        if kept:
            i = kept.end()
            continue
        choices = replacements(word, i)
        # Drawn from the letters so far, so that words change alike for as long as they are alike.
        new = random.Random(f"{seed} {word[: i + 1]}").choice(choices) if choices else word[i]
        for j, letter in enumerate(new if choices else ""):
            letters[i + j] = like(word[i + j], letter, alphabet)
        i += len(new)
    return "".join(letters)


# ─── Fonts ───────────────────────────────────────────────────────────

class InventingFont:
    """
    A font that draws the invented words. Three steps come before everything else the font does:
      1. a letter with no letter after it takes the place of its "end" twin, so that a rule can name where a word ends;
      2. each hidden word, letter by letter, gets the letters of its invented one;
      3. the end twins become ordinary letters again.
    The twins are empty glyphs, gone before anything is drawn.
    """

    def __init__(self, path):
        self.font = TTFont(path)
        # Read whole, because some tables cannot be read once there are more glyphs.
        self.font.ensureDecompiled()
        cmap = self.font.getBestCmap()
        self.glyph = {chr(code): name for code, name in cmap.items() if chr(code).isalpha()}

    def draws(self, word):
        return all(letter in self.glyph for letter in word)

    def change(self, invented):
        rules = [(self.names(word), self.names(other)) for word, other in self.as_written(invented) if self.draws(word + other)]
        if not rules:
            return False
        self.add_twins()
        lookups = self.lookups(rules)
        self.add_lookups(lookups)
        return True

    @staticmethod
    def as_written(invented):
        for word, other in invented.items():
            for written in (str.lower, str.capitalize, str.upper):
                if len(written(word)) == len(written(other)) == len(word):
                    yield written(word), written(other)

    def names(self, word):
        return [self.glyph[letter] for letter in word]

    def add_twins(self):
        font = self.font
        letters = sorted(set(self.glyph.values()), key=font.getGlyphID)
        self.twin = {name: f"{name}.wordend" for name in letters}
        order = font.getGlyphOrder() + list(self.twin.values())
        if "glyf" in font:
            from fontTools.ttLib.tables._g_l_y_f import Glyph

            for name in self.twin.values():
                font["glyf"][name] = Glyph()
        else:
            top = font["CFF "].cff.topDictIndex[0]
            for name in self.twin.values():
                from fontTools.misc.psCharStrings import T2CharString

                empty = T2CharString(program=["endchar"], private=top.Private if hasattr(top, "Private") else top.FDArray[0].Private, globalSubrs=top.GlobalSubrs)
                top.CharStrings.charStringsIndex.append(empty)
                top.CharStrings.charStrings[name] = len(top.CharStrings.charStringsIndex) - 1
                if hasattr(top, "FDSelect"):
                    top.FDSelect.append(0)
            top.charset = order
        for name in self.twin.values():
            font["hmtx"][name] = (0, 0)
        if "vmtx" in font:
            for name in self.twin.values():
                font["vmtx"][name] = (0, 0)
        if "gvar" in font:
            for name in self.twin.values():
                font["gvar"].variations[name] = []
        font.setGlyphOrder(order)
        font["maxp"].numGlyphs = len(order)
        for widths in ("HVAR", "VVAR"):
            # Without them, the widths at other weights come from the outlines, which gives the same result.
            if widths in font:
                del font[widths]

    # Each builder answers with a lookup; the numbers in `after` are set once all lookups have their place.

    def single(self, mapping):
        table = ot.SingleSubst()
        table.mapping = mapping
        return self.lookup(1, [table])

    @staticmethod
    def lookup(kind, tables):
        lookup = ot.Lookup()
        lookup.LookupType, lookup.LookupFlag, lookup.SubTable, lookup.SubTableCount = kind, 0, tables, len(tables)
        return lookup

    def coverage(self, names):
        coverage = ot.Coverage()
        coverage.glyphs = sorted(names, key=self.font.getGlyphID)
        return coverage

    @staticmethod
    def action(at, lookup):
        record = ot.SubstLookupRecord()
        record.SequenceIndex, record.LookupListIndex = at, lookup
        return record

    def in_context(self, before, letter, after, actions):
        """A rule for one glyph by the kind of glyph before and after it."""
        table = ot.ChainContextSubst()
        table.Format = 3
        table.BacktrackCoverage = [self.coverage(before)] if before else []
        table.InputCoverage = [self.coverage(letter)]
        table.LookAheadCoverage = [self.coverage(after)] if after else []
        table.SubstLookupRecord = actions
        table.BacktrackGlyphCount, table.InputGlyphCount = len(table.BacktrackCoverage), 1
        table.LookAheadGlyphCount, table.SubstCount = len(table.LookAheadCoverage), len(actions)
        return table

    def lookups(self, rules):
        letters, twins = list(self.twin), list(self.twin.values())
        first_alphabet = 4
        alphabets, words = self.alphabets(rules, first_alphabet)
        return [
            self.lookup(6, [self.in_context(None, letters, letters, []), self.in_context(None, letters, None, [self.action(0, 3)])]),
            self.lookup(6, [self.in_context(letters, letters + twins, None, []), *words]),
            self.single({twin: name for name, twin in self.twin.items()}),
            # From here on, used only by the two rules above.
            self.single(dict(self.twin)),
            *alphabets,
        ]

    def alphabets(self, rules, first):
        """
        The rules for the words, and the lookups that change one letter into another. One lookup can hold one change per
        letter, so the changes are divided over as many as the most-changed letter needs.
        """
        place = {}
        maps = []
        for word, other in rules:
            for old, new in zip(word, other):
                if old == new or (old, new) in place:
                    continue
                n = next((i for i, mapping in enumerate(maps) if old not in mapping), len(maps))
                if n == len(maps):
                    maps.append({})
                maps[n] |= {old: new, self.twin[old]: self.twin[new]}
                place[(old, new)] = n
        by_first = defaultdict(list)
        for word, other in rules:
            by_first[word[0]].append((word, other))
        tables = []
        batch, size = {}, 0
        for name, group in sorted(by_first.items(), key=lambda item: self.font.getGlyphID(item[0])):
            for word, other in group:
                rule = ot.ChainSubRule()
                rule.Backtrack, rule.LookAhead = [], []
                rule.Input = word[1:-1] + [self.twin[word[-1]]]
                rule.SubstLookupRecord = [self.action(i, first + place[(old, new)]) for i, (old, new) in enumerate(zip(word, other)) if old != new]
                rule.BacktrackGlyphCount, rule.LookAheadGlyphCount = 0, 0
                rule.InputGlyphCount, rule.SubstCount = len(word), len(rule.SubstLookupRecord)
                # Offsets in a table have 16 bits.
                bytes_needed = 12 + 2 * len(word) + 4 * rule.SubstCount
                if size + bytes_needed > 50_000:
                    tables.append(self.table_of(batch))
                    batch, size = {}, 0
                batch.setdefault(name, []).append(rule)
                size += bytes_needed
        tables.append(self.table_of(batch))
        return [self.single(mapping) for mapping in maps], tables

    def table_of(self, rules_by_first):
        table = ot.ChainContextSubst()
        table.Format = 1
        table.Coverage = self.coverage(rules_by_first)
        table.ChainSubRuleSet = []
        for name in table.Coverage.glyphs:
            rules = ot.ChainSubRuleSet()
            rules.ChainSubRule = rules_by_first[name]
            rules.ChainSubRuleCount = len(rules.ChainSubRule)
            table.ChainSubRuleSet.append(rules)
        table.ChainSubRuleSetCount = len(table.ChainSubRuleSet)
        return table

    def add_lookups(self, lookups):
        """Adds them to the font, run by the feature that text always goes through first ("rvrn")."""
        if "GSUB" not in self.font:
            raise ValueError("a font without letter rules (GSUB) cannot be changed")
        gsub = self.font["GSUB"].table
        start = len(gsub.LookupList.Lookup)
        for lookup in lookups:
            for table in lookup.SubTable:
                for record in self.actions_of(table):
                    record.LookupListIndex += start
        gsub.LookupList.Lookup += lookups
        gsub.LookupList.LookupCount = len(gsub.LookupList.Lookup)
        always = range(start, start + 3)
        for script in gsub.ScriptList.ScriptRecord:
            languages = [script.Script.DefaultLangSys, *(record.LangSys for record in script.Script.LangSysRecord)]
            for language in filter(None, languages):
                self.run_first(gsub, language, always)

    @staticmethod
    def actions_of(table):
        if isinstance(table, ot.SingleSubst):
            return []
        if table.Format == 3:
            return table.SubstLookupRecord
        return [record for rules in table.ChainSubRuleSet for rule in rules.ChainSubRule for record in rule.SubstLookupRecord]

    @staticmethod
    def run_first(gsub, language, lookups):
        features = gsub.FeatureList.FeatureRecord
        for index in language.FeatureIndex:
            if features[index].FeatureTag == "rvrn":
                own = features[index].Feature
                own.LookupListIndex = sorted({*own.LookupListIndex, *lookups})
                own.LookupCount = len(own.LookupListIndex)
                return
        record = ot.FeatureRecord()
        record.FeatureTag, record.Feature = "rvrn", ot.Feature()
        record.Feature.FeatureParams = None
        record.Feature.LookupListIndex, record.Feature.LookupCount = list(lookups), len(lookups)
        features.append(record)
        gsub.FeatureList.FeatureCount = len(features)
        language.FeatureIndex.append(len(features) - 1)
        language.FeatureCount = len(language.FeatureIndex)


def change_font(source, target, invented):
    font = InventingFont(source)
    if not font.change(invented):
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    font.font.save(target)
    return True


def undrawable(words, font):
    letters = {chr(code) for code in TTFont(font).getBestCmap()}
    return {word for word in words if not letters.issuperset(word)}


def system_fonts():
    """The files of the fonts HiLight's own text is drawn in on this computer."""
    lines = subprocess.run(["fc-list", "Inter", "file"], capture_output=True, text=True, check=True).stdout.splitlines()
    return [Path(line.rstrip(": ")) for line in lines]


FONTS_CONF = """<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <dir>{folder}</dir>
  <selectfont><rejectfont>{rejected}</rejectfont></selectfont>
</fontconfig>
"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--book", required=True, type=Path)
    parser.add_argument("--language", required=True)
    parser.add_argument("--knows", type=int, default=800)
    parser.add_argument("--build", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--seed", default="1")
    args = parser.parse_args()

    web_fonts = sorted((args.build / "assets").glob("*latin-opsz*.woff2"))
    hidden = hidden_words(args.book, args.language, args.knows)
    undrawn = undrawable(hidden, web_fonts[0])
    if len(undrawn) > len(hidden) * MOST_UNDRAWN:
        raise SystemExit(f"too many words of this language have letters that are not in {web_fonts[0].name}, such as {', '.join(sorted(undrawn)[:3])}")
    invented = invent(hidden - undrawn, args.language, args.seed)
    shutil.rmtree(args.out / "fonts", ignore_errors=True)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "words.json").write_text(json.dumps(invented, ensure_ascii=False, indent=1), encoding="utf8")

    own = system_fonts()
    fonts = [(path, args.out / "fonts" / "web" / path.name) for path in web_fonts]
    fonts += [(path, args.out / "fonts" / "system" / path.name) for path in own]
    with ProcessPoolExecutor() as pool:
        changed = sum(pool.map(change_font, *zip(*fonts), repeat(invented)))
    rejected = "".join(f"<glob>{path}</glob>" for path in own)
    (args.out / "fonts.conf").write_text(FONTS_CONF.format(folder=(args.out / "fonts" / "system").resolve(), rejected=rejected), encoding="utf8")
    in_book = {word.lower() for word in book_words(args.book)}
    print(f"{len(invented)} invented words in {changed} fonts, in {args.out}")
    print(f"Still as they are in the book, because nothing could take their place: {', '.join(sorted((hidden - set(invented)) & in_book)) or 'none'}")


if __name__ == "__main__":
    main()
