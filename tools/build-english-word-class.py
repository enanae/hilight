#!/usr/bin/env python3
"""
Builds the table src/text/english-word-class.ts reads an English word's class by in its sentence ("spoke" a verb in
"she spoke", a noun in "a broken spoke"): an averaged perceptron trained on the Universal Dependencies English Web
Treebank (CC BY-SA 4.0), and the classes each of its words was counted in.

    git clone --depth 1 https://github.com/UniversalDependencies/UD_English-EWT
    python3 tools/build-english-word-class.py UD_English-EWT

It prints how often the class is right in the treebank's dev part, which it is not trained on. The clues of a word
(`clues`) are written here and in english-word-class.ts alike: a change to one is a change to both.
"""
import collections
import random
import sys

OUT = 'src/text/word-class/en.txt'
ROUNDS = 5
# A word met fewer times than this tells no class: it is read by its letters, as a word the treebank has not.
KNOWN_FROM = 2
# A clue whose weight is smaller than this for a class says too little to keep.
KEPT_FROM = 1
# A class counted in less than this share of a word's uses is not listed for it.
LISTED_FROM = 0.1
# Words this common that nearly always have one class are not weighed at all.
CERTAIN_FROM, CERTAIN_SHARE = 15, 0.98

LETTER_OF = {
    'NOUN': 'N', 'PROPN': 'P', 'VERB': 'V', 'ADJ': 'J', 'ADV': 'R', 'AUX': 'X', 'DET': 'D', 'PRON': 'O', 'ADP': 'I',
    'SCONJ': 'I', 'CCONJ': 'C', 'PART': 'T', 'NUM': 'M',
}
OTHER = 'U'
CONTENT = set('NVJR')
EDGE = '-'


def sentences(path):
    found, words = [], []
    with open(path, encoding='utf8') as lines:
        for line in lines:
            cells = line.rstrip('\n').split('\t')
            if len(cells) == 10 and cells[0].isdigit():
                words.append((cells[1], LETTER_OF.get(cells[3], OTHER)))
            elif len(cells) < 10 and words:
                found.append(words)
                words = []
    return found + [words] if words else found


def listed_classes(training):
    """Each word's classes, the letters in alphabetical order; '!' before the one of a word that is certain."""
    counted = collections.defaultdict(collections.Counter)
    for sentence in training:
        for word, letter in sentence:
            counted[word.lower()][letter] += 1
    listed = {}
    for word, letters in counted.items():
        uses = sum(letters.values())
        commonest, times = letters.most_common(1)[0]
        if uses >= CERTAIN_FROM and times / uses > CERTAIN_SHARE:
            listed[word] = f'!{commonest}'
        elif uses >= KNOWN_FROM:
            listed[word] = ''.join(sorted(letter for letter, count in letters.items() if count / uses > LISTED_FROM))
    return listed


def shape(word):
    if word[:1].isdigit():
        return '9'
    if word[:1].isupper():
        return 'AA' if len(word) > 1 and word.isupper() else 'Aa'
    return 'a'


def kind(words, i, listed):
    """What is known of the word at `i` without its sentence: its classes, else its shape and last letters."""
    if not 0 <= i < len(words):
        return EDGE
    word = words[i].lower()
    return listed[word].lstrip('!') if word in listed else f'?{shape(words[i])}{word[-2:] if len(word) > 3 else ""}'


def clues(words, i, before, earlier, listed):
    word = words[i].lower()
    own = kind(words, i, listed)
    following = kind(words, i + 1, listed)
    last = words[i - 1].lower() if i > 0 else EDGE
    after = words[i + 1].lower() if i + 1 < len(words) else EDGE
    looks = shape(words[i]) + ('^' if i == 0 else '')
    found = [
        f'k {own}', f'p {before} {own}', f'q {earlier}{before} {own}', f'n {following} {own}',
        f'm {following} {kind(words, i + 2, listed)} {own}', f'b {before} {following} {own}',
        f'l {last} {own}', f'a {after} {own}', f'L {last}', f'A {after}', f'P {before}', f's {looks} {before}',
        f'S {looks} {shape(words[i + 1]) if i + 1 < len(words) else EDGE} {shape(words[i - 1]) if i > 0 else EDGE}',
    ]
    if word in listed:
        return found + [f'w {word}', f'v {before} {word}']
    return found + [f'3 {word[-3:]}', f'2 {word[-2:]}', f'4 {word[-4:]}', f'e {before} {word[-2:]}']


def best(weights, found, letters):
    scores = dict.fromkeys(letters, 0)
    for clue in found:
        for letter, weight in weights.get(clue, {}).items():
            scores[letter] += weight
    return max(letters, key=lambda letter: scores[letter])


class Perceptron:
    """Weights that are averaged over the whole training, so that the last sentences count no more than the first."""

    def __init__(self, letters):
        self.letters = letters
        self.weights, self.sums, self.since = {}, collections.Counter(), collections.Counter()
        self.step = 0

    def learn(self, found, right, guessed):
        self.step += 1
        if right == guessed:
            return
        for clue in found:
            weights = self.weights.setdefault(clue, {})
            for letter, change in ((right, 1), (guessed, -1)):
                key = clue, letter
                self.sums[key] += (self.step - self.since[key]) * weights.get(letter, 0)
                self.since[key] = self.step
                weights[letter] = weights.get(letter, 0) + change

    def averaged(self):
        kept = {}
        for clue, weights in self.weights.items():
            averages = {letter: (self.sums[clue, letter] + (self.step - self.since[clue, letter]) * weight) / self.step for letter, weight in weights.items()}
            large = {letter: round(average) for letter, average in averages.items() if abs(average) >= KEPT_FROM}
            if large:
                kept[clue] = large
        return kept


def classes_of(words, choose, listed):
    """The letter of each word in turn; `choose(clues, place)` weighs a word that is not certain."""
    before = earlier = EDGE
    for i, word in enumerate(words):
        known = listed.get(word.lower(), '')
        letter = known[1] if known.startswith('!') else choose(clues(words, i, before, earlier, listed), i)
        yield letter
        earlier, before = before, letter


def train(training, listed, letters):
    model = Perceptron(letters)
    order = list(training)
    random.seed(1)
    for _ in range(ROUNDS):
        random.shuffle(order)
        for sentence in order:
            def choose(found, i, sentence=sentence):
                guessed = best(model.weights, found, letters)
                model.learn(found, sentence[i][1], guessed)
                return guessed
            for _ in classes_of([word for word, _ in sentence], choose, listed):
                pass
    return model.averaged()


def share_right(tested, weights, listed, letters):
    """The share of all words given the right class, and of the words that can be several of noun, verb, adjective and adverb."""
    right = collections.Counter()
    for sentence in tested:
        words = [word for word, _ in sentence]
        for (word, letter), given in zip(sentence, classes_of(words, lambda found, _: best(weights, found, letters), listed)):
            right['all', letter == given] += 1
            if letter in CONTENT and len(CONTENT & set(listed.get(word.lower(), ''))) > 1:
                right['several', letter == given] += 1
    return [right[which, True] / (right[which, True] + right[which, False]) for which in ('all', 'several')]


def write_table(listed, weights):
    """
    One line for each word ("=spoke", its classes) and each clue (its weight for each class), in the order of their
    letters, so that a line is found without reading the whole table.
    """
    lines = {f'={word}': classes for word, classes in listed.items()}
    lines.update((clue, ' '.join(f'{letter}{weight}' for letter, weight in sorted(kept.items()))) for clue, kept in weights.items())
    with open(OUT, 'w', encoding='utf8') as out:
        for key in sorted(lines, key=in_javascript_order):
            out.write(f'{key}\t{lines[key]}\n')


def in_javascript_order(key):
    """Strings as JavaScript compares them, by UTF-16 code unit."""
    return key.encode('utf-16-be')


def main():
    folder = sys.argv[1]
    training = sentences(f'{folder}/en_ewt-ud-train.conllu')
    listed = listed_classes(training)
    letters = sorted({letter for sentence in training for _, letter in sentence})
    weights = train(training, listed, letters)
    write_table(listed, weights)
    for path in [f'{folder}/en_ewt-ud-dev.conllu', *sys.argv[2:]]:
        every, several = share_right(sentences(path), weights, listed, letters)
        print(f'{path}: {every:.1%} of all words, {several:.1%} of the words that can be several')


if __name__ == '__main__':
    main()
