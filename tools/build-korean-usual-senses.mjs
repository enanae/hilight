/**
 * The usual sense of each Korean word spelled like another (Ane, 14 Dec 2026: 면 in 여러 면에서 "in many respects" showed
 * 면(綿) "cotton", 써야 in 써야 할 논술 showed 쓰다 "to wear"). Wiktionary lists such homonyms in no useful order, so
 * before the sentence is translated the panel showed whichever came first. The Korean Learners' Dictionary
 * (한국어기초사전) marks each word with the level a learner meets it at: a word met before the others spelled the same way
 * and of the same class is the one a reader most likely has in front of them (면 面 "side; face", not 綿 "cotton").
 * Where several are met as early, their senses are shown side by side, none claimed as the one meant (쓰다 "to write;
 * to wear; to use"), as the panel does for prepositions, until the sentence's translation picks one.
 *
 * So is one Wiktionary has in other classes only (쾅, an adverb in sentences, is only a noun there).
 *
 * Writes src/text/analysers/korean-usual-senses.txt: word, word class, its hanja (or nothing), its English, for every
 * word with two or more entries in the dictionary. The Korean analyser gives the word that English as its gloss, which the panel
 * shows first, and the hanja that goes with it (see korean-kiwi.ts).
 *
 * A word with one entry in the dictionary is kept too where Wiktionary has others spelled the same way (당장 當場
 * "right now", where Wiktionary also has 黨章 "emblem of a political party"; Ane, 14 Dec 2026). A bound noun (벌, a
 * counter for clothes) does not compete with the nouns spelled like it (벌 "bee", 벌 罰 "punishment"): Kiwi tells it
 * apart (NNB), and korean-bound-nouns.ts glosses it.
 *
 * Also writes src/text/analysers/korean-collocations.txt: for words spelled like another of the same class, the verbs
 * each one goes with in the dictionary's short examples (벌 罰 "punishment": 벌을 주다, 벌을 받다; 벌 "bee": 벌에 쏘이다),
 * so that the word before such a verb takes that sense (Ane, 14 Dec 2026: 벌을 줄 showed "bee").
 *
 *   git clone --depth 1 https://github.com/spellcheck-ko/korean-dict-nikl-krdict /tmp/krd/a
 *   curl -o /tmp/kaikki/ko.jsonl https://kaikki.org/dictionary/Korean/kaikki.org-dictionary-Korean.jsonl
 *   node tools/build-korean-usual-senses.mjs /tmp/krd/a /tmp/kaikki/ko.jsonl
 */
import { readFileSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { PART_OF_SPEECH, definitionOf, learnerEntries } from './build-korean-learner-glosses.mjs';

const OUT = 'src/text/analysers/korean-usual-senses.txt';
/** Lines checked and written by hand, which replace the ones made here. */
const CHECKED = 'tools/korean-usual-senses-checked.txt';
const COLLOCATIONS = 'src/text/analysers/korean-collocations.txt';
/** The dictionary's levels, the one a learner meets first first. */
const LEVELS = ['초급', '중급', '고급', '없음'];
/** Hanja only when the dictionary gives the word's own characters (not a loanword's language or a mixed origin). */
const HANJA = /^\p{Script=Han}+$/u;
/** The most senses shown side by side for words met equally early. */
const MOST = 3;

const [folder, kaikkiFile] = process.argv.slice(2);
if (!folder || !kaikkiFile) throw new Error('usage: node tools/build-korean-usual-senses.mjs <krdict xml folder> <kaikki ko.jsonl>');

/** How many entries Wiktionary has for each word (a word as a piece of the writing system aside). */
const onWiktionary = new Map();
/** The word classes Wiktionary has each word in, named as the learners' dictionary's are (see PART_OF_SPEECH). */
const wiktionaryClasses = new Map();
const KAIKKI_CLASS = { noun: 'Noun', pron: 'Pronoun', num: 'Numeral', verb: 'Verb', adj: 'Adjective', adv: 'Adverb', det: 'Determiner', intj: 'Interjection' };
/** Each word's spelling in Latin letters, which the learners' dictionary gives as a bound noun's English (벌: beol). */
const romanized = new Set();
for (const line of readFileSync(kaikkiFile, 'utf8').split('\n')) {
  if (!line) continue;
  const { word, pos, forms = [] } = JSON.parse(line);
  for (const form of forms) if (form.tags?.includes('romanization')) romanized.add(`${word}\t${form.form}`);
  if (pos === 'character' || pos === 'syllable' || pos === 'romanization') continue;
  onWiktionary.set(word, (onWiktionary.get(word) ?? 0) + 1);
  const classes = wiktionaryClasses.get(word) ?? new Set();
  classes.add(KAIKKI_CLASS[pos] ?? pos);
  wiktionaryClasses.set(word, classes);
}

const byWord = new Map();
for (const entry of learnerEntries(folder)) {
  const partOfSpeech = PART_OF_SPEECH[entry.partOfSpeech];
  // A helping verb (갖다 in 가져다 갖다) is the same verb at work as grammar, not a look-alike of another.
  if (entry.unit !== '단어' || !partOfSpeech || entry.partOfSpeech.startsWith('보조') || /[\s^-]/u.test(entry.word) || entry.senses.length === 0) continue;
  const list = byWord.get(entry.word) ?? [];
  list.push({ ...entry, partOfSpeech, bound: entry.partOfSpeech === '의존 명사' });
  byWord.set(entry.word, list);
}

const level = (entry) => LEVELS.indexOf(entry.level);
/** A sense's first English equivalent only ("to write" of "to write; to compose; to put down"). */
const firstEnglish = (entry) => definitionOf(entry.senses[0], entry.partOfSpeech, entry.word).split('; ')[0];
const lines = [];
for (const [word, all] of byWord) {
  for (const partOfSpeech of new Set(all.map((entry) => entry.partOfSpeech))) {
    const ofClass = all.filter((entry) => entry.partOfSpeech === partOfSpeech);
    const ordinary = ofClass.filter((entry) => !entry.bound);
    const entries = ordinary.length > 0 ? ordinary : ofClass;
    // One entry of this class: kept where the word is also of another class (단 determiner 單 "single", noun 段, adverb
    // 但), or is a determiner, which often looks like a verb's form (단 is also 달다 "sweet" before a noun; Ane, 14 Dec
    // 2026: 단 한마디 "not a single word" showed "to be sweet"). Kiwi names the class in the sentence.
    // So is one Wiktionary has only in another class: 쾅 is there a noun "bang, boom", where a sentence has the adverb
    // (Ane, 14 Dec 2026: 쾅 got a machine translation in place of a definition).
    const otherClassOnly = wiktionaryClasses.has(word) && !wiktionaryClasses.get(word).has(partOfSpeech);
    if (entries.length < 2 && all.length < 2 && partOfSpeech !== 'Determiner' && (onWiktionary.get(word) ?? 0) < 2 && !otherClassOnly) continue;
    const earliest = Math.min(...entries.map(level));
    const first = entries.filter((entry) => level(entry) === earliest).sort((a, b) => a.homonym - b.homonym);
    if (first.length === 1) {
      // One word a learner meets before the others: its sense, and its hanja.
      const english = definitionOf(first[0].senses[0], partOfSpeech, word);
      const hanja = first[0].origin && HANJA.test(first[0].origin) ? first[0].origin : '';
      if (english && english.length <= 60) lines.push([word, partOfSpeech, hanja, english].join('\t'));
    } else {
      // Several met as early: their senses side by side, none of them claimed as the one meant (쓰다 "to write; to wear; to use").
      const english = [...new Set(first.map(firstEnglish))].slice(0, MOST).join('; ');
      if (english && english.length <= 60) lines.push([word, partOfSpeech, '', english].join('\t'));
    }
  }
}
// Bound nouns on their own: the counter a word is when Kiwi reads it as one (달 "month" in 한 달, not 달 "moon"), for
// the bound nouns korean-bound-nouns.ts does not gloss itself.
// Verbs whose stem ends in ㄹ drop it before ㄴ, ㄹ, ㅂ, 오 and 시, and then look like a verb without it: 날 is 날다
// "to fly" + -ㄹ, or 나다 "to come out" + -ㄹ (Ane's readiness check, 14 Dec 2026: 날 수 없어요 "cannot fly" showed
// "to be born"). Kiwi picks one by the sentence, not always well: for such a form the panel shows both, and names the
// other verb. One line per verb without ㄹ that has a learners'-dictionary verb with ㄹ beside it.
const verbs = new Map();
for (const [word, all] of byWord) {
  const entry = all.filter((e) => e.partOfSpeech === 'Verb' || e.partOfSpeech === 'Adjective').sort((a, b) => level(a) - level(b) || a.homonym - b.homonym)[0];
  if (entry && word.endsWith('다')) verbs.set(word, entry);
}
for (const [word, entry] of verbs) {
  const stem = word.slice(0, -1);
  const last = stem.codePointAt(stem.length - 1) - 0xac00;
  if (last < 0 || last % 28 !== 0) continue;
  const withRieul = `${stem.slice(0, -1)}${String.fromCodePoint(0xac00 + last + 8)}다`;
  const other = verbs.get(withRieul);
  // Only where both are beginner's words: 간 is 가다 "went", hardly ever 갈다 "to change"; and 준 is 주다 "gave"
  // far more often than 줄다 "shrank", too often to name the other each time.
  if (!other || level(entry) > 0 || level(other) > 0 || word === '주다') continue;
  const mine = firstEnglish(entry);
  const theirs = firstEnglish(other);
  if (mine && theirs && mine !== theirs) {
    lines.push([word, 'RieulPair', '', `${mine}; or ${withRieul} ${theirs}`].join('\t'));
    lines.push([withRieul, 'RieulPair', '', `${theirs}; or ${word} ${mine}`].join('\t'));
  }
}

/** Bound nouns that follow a noun, never a number: 末 "end" (학기 말), so 한 말 stays "a word". */
const NOT_COUNTERS = new Set(['말']);
for (const [word, all] of byWord) {
  if (NOT_COUNTERS.has(word)) continue;
  // Not a counter the dictionary gives no level, which a beginner's noun spelled the same way outweighs (세 배 "three
  // times", not 杯 "glass").
  const bound = all.filter((entry) => entry.bound && entry.level !== '없음').sort((a, b) => level(a) - level(b) || a.homonym - b.homonym)[0];
  const lemma = bound?.senses[0]?.lemma;
  const spelled = !lemma || romanized.has(`${word}\t${lemma}`) || lemma.replace(/[-\s]/gu, '') === romanize(word);
  const english = spelled ? undefined : lemma;
  if (english && english.length <= 60 && !/^A bound noun/u.test(english)) lines.push([word, 'Bound', bound.origin && HANJA.test(bound.origin) ? bound.origin : '', english].join('\t'));
}
/** The English the usual-sense list gives each word and class, which a verb need not pick again: as made here, before the lines written by hand. */
const usual = new Map(lines.filter((line) => !line.includes('\tBound\t')).map((line) => line.split('\t')).map(([word, partOfSpeech, , english]) => [`${word}\t${partOfSpeech}`, english]));
// Lines written by hand come in the place of those made here.
const checked = readFileSync(CHECKED, 'utf8').split('\n').filter((line) => line && !line.startsWith('#'));
const wordAndClass = (line) => line.split('\t', 2).join('\t');
const byHand = new Set(checked.map(wordAndClass));
// Nor is the word in Latin letters (국 "guk") English, unless it is a name (울산 "Ulsan"): Wiktionary's sense says more.
const inLatinLetters = (line) => {
  const [word, , , english] = line.split('\t');
  return !/^\p{Lu}/u.test(english) && (english === romanize(word) || romanized.has(`${word}\t${english}`));
};
const made = lines.filter((line) => !byHand.has(wordAndClass(line)) && !inLatinLetters(line));
lines.splice(0, lines.length, ...made, ...checked);
lines.sort();

/** A word in the Revised Romanization, letter by letter (no sound changes between syllables): 나위 → nawi. */
function romanize(word) {
  const FIRST = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
  const VOWEL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
  const LAST = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
  return [...word].map((ch) => {
    const code = ch.codePointAt(0) - 0xac00;
    if (code < 0 || code > 11171) return ch;
    return FIRST[Math.floor(code / 588)] + VOWEL[Math.floor((code % 588) / 28)] + LAST[code % 28];
  }).join('');
}
const header = [
  "# The usual sense of Korean words spelled like another: word, class, hanja, English. From the Korean Learners' Dictionary",
  '# (한국어기초사전, krdict.korean.go.kr, CC BY-SA 2.0 KR): the entry a learner meets first. Built by tools/build-korean-usual-senses.mjs.',
];
writeFileSync(OUT, `${[...header, ...lines].join('\n')}\n`);
console.log(`${lines.length} words`);

/** The verb a short example puts after the word: its last word, said in its dictionary form (벌을 주다. → 주다). */
function verbAfter(phrase, word) {
  const words = phrase.replace(/[.!?]+$/u, '').split(/\s+/u);
  const at = words.findIndex((w) => w.startsWith(word));
  const last = words.at(-1);
  return at >= 0 && at < words.length - 1 && last && /^[가-힣]+다$/u.test(last) ? last : null;
}

/** Verbs that go with almost any noun, so they tell no sense apart. */
const ANY_NOUN = new Set(['하다', '되다', '있다', '없다', '같다', '이다', '아니다']);

const collocations = [];
for (const [word, all] of byWord) {
  for (const partOfSpeech of new Set(all.map((entry) => entry.partOfSpeech))) {
    const entries = all.filter((entry) => entry.partOfSpeech === partOfSpeech && !entry.bound);
    if (entries.length < 2) continue;
    const verbs = entries.map((entry) => new Set(entry.senses.flatMap((sense) => (sense.phrases ?? []).map((phrase) => verbAfter(phrase, word))).filter(Boolean)));
    entries.forEach((entry, i) => {
      const english = definitionOf(entry.senses[0], partOfSpeech);
      if (!english || english.length > 60) return;
      const hanja = entry.origin && HANJA.test(entry.origin) ? entry.origin : '';
      // Only a verb no other entry of the word goes with tells them apart.
      if (usual.get(`${word}\t${partOfSpeech}`) === definitionOf(entry.senses[0], partOfSpeech, word)) return;
      // A sense met later than a beginner's word spelled the same way is seldom the one meant, verb or not (일 日
      // "Sunday" in 일을 쉬다 "take a rest from work").
      const earliest = Math.min(...entries.map(level));
      if (earliest === 0 && level(entry) > 0) return;
      const own = [...verbs[i]].filter((verb) => !ANY_NOUN.has(verb) && verbs.every((other, j) => j === i || !other.has(verb)));
      if (own.length > 0) collocations.push([word, partOfSpeech, hanja, english, own.sort().join(' ')].join('\t'));
    });
  }
}
collocations.sort();
writeFileSync(
  COLLOCATIONS,
  `${[
    "# Words spelled like another, and the verbs that go with one of them: word, class, hanja, English, verbs. From the Korean",
    "# Learners' Dictionary's short examples (한국어기초사전, CC BY-SA 2.0 KR). Built by tools/build-korean-usual-senses.mjs.",
    ...collocations,
  ].join('\n')}\n`,
);
console.log(`${collocations.length} senses picked by the verb after them`);
