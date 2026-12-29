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
from itertools import chain

B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
SKIP = {'table-tags', 'inflection-template', 'class', 'romanization', 'obsolete', 'archaic', 'dated', 'rare', 'nonstandard',
        'misspelling', 'dialectal', 'canonical', 'poetic', 'literary', 'abbreviation', 'error-unrecognized-form',
        'multiword-construction', 'auxiliary', 'diminutive', 'augmentative', 'alternative'}
# A mark for a table's cell whose heading Wiktextract could not read in full. Where the rest of its heading says singular or
# plural, the cell fills a gap (see fill_gaps): nineteen in twenty Polish adjectives lost "popularna" and "popularni" for
# this mark, as their first row is headed "nominative, vocative" (29 Dec 2026).
UNREAD_HEADING = 'error-unrecognized-form'
NUMBERS = {'singular', 'plural'}
# Letters only: forms with an apostrophe, a hyphen or a space ("dell'", "dar-se", "ha fatto") are not one printed word.
WORD = re.compile(r'^[^\W\d_]+$')
# Hindi vowel signs and the nasal marks are combining marks, which [^\W\d_] leaves out: Devanagari letters and signs,
# without the danda (।) and the digits.
# Indonesian writes doubled words with a hyphen, many of them words of their own (tiba-tiba "suddenly", laba-laba "spider").
WORD_OF = {'hi': re.compile('^[\u0900-\u0963\u0971-\u097F]+$'), 'id': re.compile(r'^[^\W\d_]+(?:-[^\W\d_]+)*$'),
           # Ukrainian writes an apostrophe inside many words (здоров'я "health", м'яч "ball"), and joins others with a hyphen.
           'uk': re.compile(r"^[^\W\d_]+(?:['-][^\W\d_]+)*$")}
# Hindi books often print the nasal dot (ं) where Wiktionary writes the moon-dot (ँ): पहुंचेंगे is पहुँचना's.
NASAL_DOT = {'hi': ('\u0901', '\u0902')}
# Words some exports put in a form's place (a table's label).
NOT_FORMS = SKIP | {'archaic', 'regional', 'imperative', 'participle', 'gerund', 'infinitive', 'subjunctive', 'indicative',
                    'conditional', 'present', 'past', 'future', 'imperfect', 'preterite', 'singular', 'plural', 'masculine',
                    'feminine', 'personal', 'impersonal', 'auxiliary'}
# Italian dictionaries mark the stress inside a word ("fàccio", "avére"); a book does only on its last letter (città).
INNER_STRESS = {'it': re.compile(r'[àèéìíòóùú].')}
# Stress marks dictionaries write and books do not (Russian сто́л is стол, Ukrainian кни́га is книга, as the app keys it: src/text/word-key.ts).
STRESS_MARKS = {'ru': re.compile('[\u0300\u0301]'), 'uk': re.compile('[\u0300\u0301]')}
# Languages whose tables would be too big to download (Turkish nouns have a hundred forms each: 3.8 MB): only the
# forms of words in the wordfreq list are kept, which still holds every word readers meet often.
RANKED_WORDS_ONLY = {'tr', 'en'}
# Finnish words have hundreds of forms each (44 MB in all): only spellings real text uses (the wordfreq list) are kept.
SEEN_FORMS_ONLY = {'fi', 'en'}
# Languages where every comparative and superlative follows its word: English "older" is also a noun, and "better" a verb
# and a noun, but a reader who looks one up is shown "comparative of old" and "comparative of good".
COMPARATIVES_ARE_FORMS = {'en'}
# Languages where a word with no other dictionary form names itself, so that no lookup takes its level elsewhere: English
# pages open with abbreviations, and "be" was looked up as BE.
NAMES_ITS_OWN_WORDS = {'en'}
# Languages that write their nouns with a capital.
CAPITAL_NOUNS = {'de'}
# How many times rarer than a spelling every other word it is a form of must be for the spelling's own word to come first.
RARER = 5
# Forms Wiktionary lists that are words of their own to a reader, or that the app reads by a rule, per language:
# Indonesian "terbalik" (upside down) under balik, "pelajari" (to study) under ajar; a plural is the word written twice
# (anak-anak: src/forms/indonesian-words.ts).
SKIP_OF = {'id': {'causative', 'reflexive', 'plural', 'equative'}}
# Tags of the related words a page's heading lists beside a word, when a form has no others: Ukrainian сказати (perfective)
# beside казати, кішка (feminine) beside кіт, книжний (relational adjective) beside книга. Each is a word of its own.
RELATED_WORD_TAGS = {'uk': {'perfective', 'imperfective', 'feminine', 'masculine', 'relational', 'adjective', 'noun-from-verb', 'abstract-noun'}}
RELATED_WORDS = RELATED_WORD_TAGS['uk'] | {'comparative', 'superlative', 'adverb', 'derived'}
# Glosses that name the word another one was made from, though it has a table of its own and its own place in a dictionary:
# Ukrainian затримання "verbal noun of затримати", хлопчик "diminutive of хлопець", лікарка "female equivalent of лікар".
# Its forms are its own. Any other page that only names another word (a participle, a second spelling: вчитель for
# учитель) gives its forms to that word, so that вчителя is found under учитель.
MADE_FROM = {'uk': re.compile(r'^(?:verbal noun|female equivalent|(?:endearing )?(?:diminutive|form)|augmentative|ellipsis|masculine possessive)\b')}
# The label Wiktionary's Ukrainian verb tables print before the form in -но ("impersonal: створено", was created).
IMPERSONAL = 'impersonal: '
KINDS = {'verb', 'noun', 'adj', 'pron', 'det', 'adv', 'num', 'article', 'prep', 'conj', 'particle'}


# A gloss that names a verb form without Wiktextract's form_of ("first-person plural present indicative of potere").
INFLECTION_GLOSS = re.compile(r'^(?:(?:first|second|third)-person|singular|plural|past|present|gerund|infinitive|imperative)\b.* of ([^\W\d_]+)$')
# Tags that make a spelling variant ("far": apocopic form of fare; "muß": the spelling before 1996 of muss) no word.
# A variant of one region or register is left out, as other forms of those are: Quebec's colloquial "a" for elle
# made the French "a" (has) a pronoun.
ALT_SKIP = {'misspelling', 'error-unrecognized-form', 'nonstandard', 'dialectal', 'romanization', 'colloquial',
            'informal', 'slang', 'regional', 'rare', 'obsolete', 'eye-dialect', 'pronunciation-spelling'}


# Languages whose own definitions (src/dictionary/glosses/) hold dictionary words Wiktionary has no page for, which the
# table should know too: Indonesian menentukan "to decide", so that ditentukan and ditentukannya are read as its forms.
OWN_WORDS = {'id': 'src/dictionary/glosses/glosses-id.txt'}

# The same for a language whose own words change form: the word, then its forms (Ukrainian поєдинок: поєдинку, поєдинки).
OWN_FORMS = {'uk': 'tools/own-forms-uk.txt'}


# An Indonesian verb with a front written onto it, which may take the verb's first letter (membuat: buat, menulis: tulis).
INDONESIAN_FRONT = re.compile(r'^(?:me(?:ng?|ny|m)?|di|be[rl]?|ter?|se)')


def indonesian_built_on(form, lemma):
    """Whether an Indonesian word is its lemma with a front or -nya written onto it."""
    front = INDONESIAN_FRONT.match(form)
    if form == f'{lemma}nya': return True
    if not front or len(form) <= len(lemma): return False
    return form.endswith(lemma) or (form.startswith('me') and form.endswith(lemma[1:]) and front.end() >= len(form) - len(lemma) + 1)


# Languages where a dictionary word is another's form only when it is built on that word. Indonesian words have no
# endings to share a spelling by, and Wiktionary's shortenings are not theirs: "kelas" (class) is no form of ruang
# (short for ruang kelas), nor "rapat" (meeting) of kayu.
BUILT_ON = {'id': indonesian_built_on}


def one_word(names, language):
    """The words named, each without what follows it. English names phrases here ("dogman" is a second spelling of dog man), which are no word's form."""
    words = [name.get('word', '') for name in names or []]
    return [word for word in words if ' ' not in word] if language == 'en' else [word.split(' ')[0] for word in words]


def form_of(sense, language):
    """The dictionary forms a sense says its word is a form of, unless the sense is old, rare or misspelt; a spelling
    variant's word too ("far" is fare, "muß" muss). Wiktextract sometimes takes a word after the lemma along ("avere
    and" for "ha"): only the first word counts."""
    tags = set(sense.get('tags') or [])
    # English lists hundreds of abbreviations as second spellings ("y": year, "n": and): not a word's forms.
    if language == 'en' and tags & {'abbreviation', 'initialism', 'clipping', 'contraction', 'ellipsis'}: return []
    if sense.get('alt_of') and not tags & ALT_SKIP and not any(tag[:1].isupper() for tag in tags): return one_word(sense['alt_of'], language)
    if tags & SKIP: return []
    if 'form-of' in tags or sense.get('form_of'): return one_word(sense.get('form_of'), language)
    found = INFLECTION_GLOSS.match((sense.get('glosses') or [''])[0])
    return [found.group(1)] if found else []


def names_in(sense, language):
    """The words a sense says its word is a form of, each whole where it is a phrase."""
    whole = [name.get('word', '') for name in sense.get('form_of') or sense.get('alt_of') or []]
    return whole if any(' ' in name for name in whole) and form_of(sense, language) else form_of(sense, language)


def seldom(tags):
    """Whether a form's tags name a person or mood seldom met in books: I, you, a command, a subjunctive."""
    tags = set(tags)
    if not tags: return False
    return bool({'imperative', 'subjunctive', 'second-person'} & tags) or {'first-person', 'singular'} <= tags


def main():
    language, path, ranks = sys.argv[1:4]
    rank = {}
    with open(ranks, encoding='utf-8') as fh:
        for i, line in enumerate(fh): rank.setdefault(line.strip(), i)
    far = len(rank) + 1
    skip = SKIP | SKIP_OF.get(language, set())
    lemmas_of = defaultdict(list)
    lemmas = set()
    # Spellings that are a pronoun of their own: such a word keeps its own level ("je" is not a form of nous, "mon" not
    # of je), so it comes first, and its entry's table of persons (je, nous...) and possessives (mon) makes none of them
    # its forms: those are words of their own. An article's or determiner's table stays: "die" is der, "una" uno.
    closed = set()
    # A comparative or superlative's word, per spelling: none where the spelling is a word of its own too ("melhor" is
    # better, not a form of bem; "größer" stays groß, having no entry of its own).
    compared = defaultdict(set)

    # Spellings that are some word's form only as a person seldom met in books (first person singular, second person,
    # imperative, subjunctive): "attacco" is I attack, "cera" let him wax. Where such a spelling is a word of its own
    # too, that word comes first (the noun attack, wax).
    common_reading = set()

    stress = INNER_STRESS.get(language)

    def add(form, lemma, tags=(), words_of=lemmas_of):
        if words_of is lemmas_of and not seldom(tags): common_reading.add((form, lemma))
        if language == 'uk': form = form.removeprefix(IMPERSONAL).replace('’', "'").replace('ʼ', "'")
        word = WORD_OF.get(language, WORD)
        if form in NOT_FORMS or not word.match(form) or not word.match(lemma) or lemma in words_of[form]: return
        if stress and (stress.search(form) or stress.search(lemma)): return
        words_of[form].append(lemma)
        # Russian books mostly print ё as е (еще, режиссера), which dictionaries write ё (ещё, режиссёра).
        if language == 'ru' and 'ё' in form: add(form.replace('ё', 'е'), lemma, tags, words_of)
        moon, dot = NASAL_DOT.get(language, ('', ''))
        if moon and moon in form: add(form.replace(moon, dot), lemma, tags, words_of)

    def table_of(page, related, skip=skip):
        """The forms the page's own table lists, with their tags; not the related words its heading names."""
        for listed in page.get('forms', []):
            tags = set(listed.get('tags') or [])
            if not tags & skip and not (tags and tags <= related): yield (listed.get('form') or '').lower(), tags

    def for_gaps(page):
        """The forms of a page's table that a number is given for, those with an unread heading too."""
        return [(form, tags) for form, tags in table_of(page, RELATED_WORDS, skip - {UNREAD_HEADING}) if tags & NUMBERS]

    def add_table_to(words, page):
        """The page's own table, given to the words it is a form or a second spelling of."""
        for form, tags in table_of(page, RELATED_WORD_TAGS[language]):
            for word in words: add(form, word, tags)

    def dictionary_forms(found, words):
        """The dictionary words among those found. A variant's word that is itself only a form ("muß": muss, a form of müssen) is that form's words."""
        return list(dict.fromkeys(word for lemma in found for word in ([lemma] if lemma in words else lemmas_of.get(lemma.lower(), [])) if word in words))

    # Forms used last, where no page has them, with the page's word and the words it names (see fill_gaps).
    left_over = []
    # Words with a page of another kind than those a form is taken from: names, exclamations, short forms.
    other_pages = set()

    def fill_gaps():
        """
        Gives a form that is still no word's to the word of its table, or to the word that word's page only names: Polish
        pisaniem is pisanie's, "verbal noun of pisać", and łatwiejsze is łatwiejszy's, "comparative of łatwy". Where the
        word named is no dictionary word here (Internet, written with a capital; प्रधानमंत्री for the two words प्रधान मंत्री),
        the page's own word is the dictionary word. Forms already known keep their words, so no level a reader has saved
        moves to another word, and a word with a page of its own (the surname शर्मा) is no form (29 Dec 2026).
        Only the Polish table has been built with it so far. In Russian, Dutch, Hindi and German it hardly helped, and Turkish
        got worse: count the words without a definition before and after when another table is built.
        """
        known = {form for form, words in lemmas_of.items() if dictionary_forms(words, lemmas)}
        filled = defaultdict(list)
        own_words = set()
        for named, word, table in left_over:
            words = [lemma for lemma in named if lemma in lemmas]
            if not words and word not in known and any(' ' in lemma or lemma != word and lemma.lower() == word for lemma in named):
                own_words.add(word)
                words = [word]
                add(word, word, (), filled)
            for form, tags in table:
                for lemma in words: add(form, lemma, tags, filled)
        gaps = {form: words for form, words in filled.items() if words and form not in known and form not in other_pages}
        return gaps, own_words

    with open(path, encoding='utf-8') as fh:
        marks = STRESS_MARKS.get(language)
        for line in fh:
            d = json.loads(marks.sub('', line) if marks else line)
            if d.get('lang_code') != language: continue
            if d.get('pos') not in KINDS:
                if not all(form_of(sense, language) for sense in d.get('senses', [])): other_pages.add(d.get('word', ''))
                continue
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
            # An irregular comparative is a word of its own ("melhor" is better, not a form of bem; "mejor", "meilleur");
            # a regular one, which begins as its word does, stays a form ("größer": groß).
            def own_comparative(sense):
                return bool({'comparative', 'superlative'} & set(sense.get('tags') or [])) and any(lemma[:3].lower() != key[:3] for lemma in form_of(sense, language))
            made_from = MADE_FROM.get(language)
            own_word = made_from and any(made_from.match((s.get('glosses') or [''])[0]) for s in senses) and len(d.get('forms', [])) > 1
            only_form = senses and not own_word and all(('form-of' in (s.get('tags') or []) or s.get('form_of') or s.get('alt_of')) and not own_comparative(s) for s in senses)
            for sense in senses:
                if (own_comparative(sense) and language not in COMPARATIVES_ARE_FORMS) or own_word: continue
                for lemma in form_of(sense, language):
                    if {'comparative', 'superlative'} & set(sense.get('tags') or []): compared[key].add(lemma)
                    add(key, lemma, set(sense.get('tags') or []))
            if only_form:
                if made_from: add_table_to(form_of(senses[0], language), d)
                elif d.get('pos') != 'pron': left_over.append((names_in(senses[0], language), word, for_gaps(d)))
                continue
            lemmas.add(word)
            add(key, word)
            if d.get('pos') == 'pron':
                closed.add(key)
                continue
            for form, tags in table_of(d, RELATED_WORD_TAGS.get(language, set())):
                # A table of the personal pronouns printed on a possessive's page (Swedish din lists jag, mig, min,
                # sina...) holds other words, not its forms: "sina" was read as din.
                if d.get('pos') != 'verb' and 'pronoun' in tags: continue
                add(form, word, tags)
            left_over.append(([word], word, for_gaps(d)))

    if language in OWN_WORDS:
        with open(OWN_WORDS[language], encoding='utf-8') as fh:
            for word in dict.fromkeys(line.split('\t')[0] for line in fh):
                lemmas.add(word)
                add(word, word)

    if language in OWN_FORMS:
        with open(OWN_FORMS[language], encoding='utf-8') as fh:
            for word, *forms in (line.split() for line in fh if not line.startswith('#')):
                lemmas.add(word)
                for form in (word, *forms): add(form, word)

    # A form's dictionary forms, most used first; a dictionary form that is only some other word's form gets no line
    # of its own (its first word would become a dictionary form).
    edits = defaultdict(list)
    gaps, own_words = fill_gaps()
    # The forms that fill a gap come after the known ones, which they leave as they are.
    all_words = lemmas | own_words
    known_and_new = chain(((form, found, lemmas) for form, found in lemmas_of.items()), ((form, found, all_words) for form, found in gaps.items()))
    for form, found, dictionary_words in known_and_new:
        if form in dictionary_words and language not in COMPARATIVES_ARE_FORMS: found = [lemma for lemma in found if lemma not in compared[form]]
        found = dictionary_forms(found, dictionary_words)
        if language in SEEN_FORMS_ONLY and form not in rank and (form not in dictionary_words or language in RANKED_WORDS_ONLY): continue
        if language in RANKED_WORDS_ONLY: found = [lemma for lemma in found if lemma.lower() == form or lemma.lower() in rank]
        built_on = BUILT_ON.get(language)
        if built_on and form in dictionary_words: found = [lemma for lemma in found if lemma == form or built_on(form, lemma)]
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
            # Another word comes before the spelling's own only when that word is used more than the spelling
            # itself ("weiß" is wissen before the colour, "hast" haben before Hast).
            own = rank.get(form, far)
            def german(lemma):
                used = rank.get(lemma.lower(), far)
                if lemma.lower() != form: return (0, used) if used < own else (2, used)
                return (1, lemma != lemma.lower())
            found.sort(key=german)
        elif form in closed:
            found.sort(key=lambda lemma: (lemma != form, rank.get(lemma, far)))
        else:
            # Unless every other word is much rarer than the spelling itself, whose uses it then cannot be ("queijo"
            # is cheese, not a form of the rare queijar; "breve" is short, not the plural of breva).
            own = rank.get(form, far)
            others = [lemma for lemma in found if lemma != form]
            if form in found and (all(rank.get(lemma, far) > RARER * own for lemma in others) or not any((form, lemma) in common_reading for lemma in others)):
                found.sort(key=lambda lemma: (lemma != form, rank.get(lemma, far)))
            else:
                found.sort(key=lambda lemma: (lemma.lower() == form, rank.get(lemma.lower(), far)))
        for place, lemma in enumerate(found):
            if form == lemma and len(found) == 1:
                edits.setdefault(lemma, [])
                if language in NAMES_ITS_OWN_WORDS: edits[lemma].append(B36[min(len(form), 35)] + form[35:])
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
