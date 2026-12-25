"""The stressed vowel of each common Ukrainian word, for the Ukrainian voice of Listen (src/voice/stress.ts).

  python3 -I tools/build-voice-stress.py <kaikki Ukrainian.jsonl> <ranked words> > scripts/voice-stress/uk.txt

Every form in Wiktionary's tables carries its stress mark (кни́га, книжки́). A word goes on the list when its spelling is
among the ranked words (one a line, wordfreq's 300,000), has two vowels or more, and its stress is known: one place in all
tables, the place most tables give, or the place written by hand below. Other words with two stresses (за́мок "castle",
замо́к "lock") are left to espeak-ng, as the spelling alone does not tell.
"""
import collections, json, re, sys

VOWELS = set('аеєиіїоуюя')
ACUTE = '\u0301'
WORD = re.compile(r"[абвгґдеєжзиіїйклмнопрстуфхцчшщьюя'-]+")
# Everyday words whose tables also give the stress they have after a preposition only (до ме́не), or a rarer one.
BY_HAND = 'мене́ мені́ тебе́ тобі́ себе́ собі́ його́ йому́ її́ всього́ всьому́ усього́ усьому́ цього́ цьому́ того́ тому́ свого́ своєму́ мого́ моєму́ твого́ твоєму́ чого́ чому́ кого́ кому́ нічо́го ніко́го одного́ одному́ вона́ воно́ вони́ коли́ була́ було́ були́'.split()


def stressed_vowel(form):
    return sum(letter in VOWELS for letter in form[:form.index(ACUTE)]) - 1


def main(export, ranked):
    with open(ranked, encoding='utf-8') as lines:
        common = {line.split('\t')[0].strip() for line in lines}
    places = collections.defaultdict(collections.Counter)
    with open(export, encoding='utf-8') as pages:
        for page in pages:
            for listed in json.loads(page).get('forms', []):
                for form in re.split(r'[ ,/()]+', (listed.get('form') or '').lower().replace('’', "'").replace('ʼ', "'")):
                    word = form.replace(ACUTE, '')
                    if form.count(ACUTE) != 1 or form[0] == ACUTE or word not in common or not WORD.fullmatch(word): continue
                    if sum(letter in VOWELS for letter in word) > 1: places[word][stressed_vowel(form)] += 1
    for form in BY_HAND: places[form.replace(ACUTE, '')] = collections.Counter([stressed_vowel(form)])
    words_at = collections.defaultdict(list)
    for word, counts in places.items():
        (place, most), *others = counts.most_common()
        if not others or most > others[0][1]: words_at[place].append(word)
    print('# Stressed vowels of Ukrainian words, from Wiktionary (en.wiktionary.org, through kaikki.org), CC BY-SA 4.0. Written by tools/build-voice-stress.py.')
    for place in sorted(words_at): print(f'{place}\t{" ".join(sorted(words_at[place]))}')


main(*sys.argv[1:])
