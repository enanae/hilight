/**
 * The usual sense of each Korean word spelled like another (Ane, 14 Dec 2026: 면 in 여러 면에서 "in many respects" showed
 * 면(綿) "cotton", 써야 in 써야 할 논술 showed 쓰다 "to wear"). Wiktionary lists such homonyms in no useful order, so
 * before the sentence is translated the panel showed whichever came first. The Korean Learners' Dictionary
 * (한국어기초사전) marks each word with the level a learner meets it at: a word met before the others spelled the same way
 * and of the same class is the one a reader most likely has in front of them (면 面 "side; face", not 綿 "cotton").
 * Where several are met as early, their senses are shown side by side, none claimed as the one meant (쓰다 "to write;
 * to wear; to use"), as the panel does for prepositions, until the sentence's translation picks one.
 *
 * Writes src/text/analysers/korean-usual-senses.txt: word, word class, its hanja (or nothing), its English, for every
 * word with two or more entries in the dictionary. The Korean analyser gives the word that English as its gloss, which the panel
 * shows first, and the hanja that goes with it (see korean-kiwi.ts).
 *
 *   git clone --depth 1 https://github.com/spellcheck-ko/korean-dict-nikl-krdict /tmp/krd/a
 *   node tools/build-korean-usual-senses.mjs /tmp/krd/a
 */
import { writeFileSync } from 'node:fs';
import { PART_OF_SPEECH, definitionOf, learnerEntries } from './build-korean-learner-glosses.mjs';

const OUT = 'src/text/analysers/korean-usual-senses.txt';
/** The dictionary's levels, the one a learner meets first first. */
const LEVELS = ['초급', '중급', '고급', '없음'];
/** Hanja only when the dictionary gives the word's own characters (not a loanword's language or a mixed origin). */
const HANJA = /^\p{Script=Han}+$/u;
/** The most senses shown side by side for words met equally early. */
const MOST = 3;

const folder = process.argv[2];
if (!folder) throw new Error('usage: node tools/build-korean-usual-senses.mjs <krdict xml folder>');

const byWord = new Map();
for (const entry of learnerEntries(folder)) {
  const partOfSpeech = PART_OF_SPEECH[entry.partOfSpeech];
  // A helping verb (갖다 in 가져다 갖다) is the same verb at work as grammar, not a look-alike of another.
  if (entry.unit !== '단어' || !partOfSpeech || entry.partOfSpeech.startsWith('보조') || /[\s^-]/u.test(entry.word) || entry.senses.length === 0) continue;
  const list = byWord.get(entry.word) ?? [];
  list.push({ ...entry, partOfSpeech });
  byWord.set(entry.word, list);
}

const level = (entry) => LEVELS.indexOf(entry.level);
/** A sense's first English equivalent only ("to write" of "to write; to compose; to put down"). */
const firstEnglish = (entry) => definitionOf(entry.senses[0], entry.partOfSpeech).split('; ')[0];
const lines = [];
for (const [word, all] of byWord) {
  for (const partOfSpeech of new Set(all.map((entry) => entry.partOfSpeech))) {
    const entries = all.filter((entry) => entry.partOfSpeech === partOfSpeech);
    // One entry of this class: kept where the word is also of another class (단 determiner 單 "single", noun 段, adverb
    // 但), or is a determiner, which often looks like a verb's form (단 is also 달다 "sweet" before a noun; Ane, 14 Dec
    // 2026: 단 한마디 "not a single word" showed "to be sweet"). Kiwi names the class in the sentence.
    if (entries.length < 2 && all.length < 2 && partOfSpeech !== 'Determiner') continue;
    const earliest = Math.min(...entries.map(level));
    const first = entries.filter((entry) => level(entry) === earliest).sort((a, b) => a.homonym - b.homonym);
    if (first.length === 1) {
      // One word a learner meets before the others: its sense, and its hanja.
      const english = definitionOf(first[0].senses[0], partOfSpeech);
      const hanja = first[0].origin && HANJA.test(first[0].origin) ? first[0].origin : '';
      if (english && english.length <= 60) lines.push([word, partOfSpeech, hanja, english].join('\t'));
    } else {
      // Several met as early: their senses side by side, none of them claimed as the one meant (쓰다 "to write; to wear; to use").
      const english = [...new Set(first.map(firstEnglish))].slice(0, MOST).join('; ');
      if (english && english.length <= 60) lines.push([word, partOfSpeech, '', english].join('\t'));
    }
  }
}
lines.sort();
const header = [
  "# The usual sense of Korean words spelled like another: word, class, hanja, English. From the Korean Learners' Dictionary",
  '# (한국어기초사전, krdict.korean.go.kr, CC BY-SA 2.0 KR): the entry a learner meets first. Built by tools/build-korean-usual-senses.mjs.',
];
writeFileSync(OUT, `${[...header, ...lines].join('\n')}\n`);
console.log(`${lines.length} words`);
