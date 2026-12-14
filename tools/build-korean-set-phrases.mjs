/**
 * Korean set phrases of a noun, its particle and 없다, 있다, 나다 or 들다, which the dictionaries list as one word
 * written together: 어이없다 "dumbfounded" is 어이가 없다 in a book, 재미있다 "interesting" 재미가 있다, 화나다 "to get
 * angry" 화가 나다, 힘들다 "hard" 힘이 들다. Ane, 14 Dec 2026: 어이 in 어이가 없었는지 showed "a way", an old meaning
 * of the noun alone. Written apart, the page reads them as their two words; these lines let the panel read them as
 * the phrase (grammar-patterns.ts reads them; a line with no ending in it is a set phrase, saved as a phrase).
 *
 * Writes src/phrases/patterns/patterns-ko-phrases.txt from the words of English Wiktionary (through Kaikki) and the
 * Korean Learners' Dictionary (한국어기초사전, CC BY-SA 2.0 KR): each such word whose noun is a noun of the learners' dictionary (of one syllable, only those in SHORT_NOUNS), with
 * the noun's particles for "is", "too", "even" and "only" (이/가, 은/는, 도, 조차, 만).
 *
 *   node tools/build-korean-set-phrases.mjs /tmp/krd/a /tmp/ko.jsonl
 * (the folders and files as in tools/build-korean-learner-glosses.mjs; after tools/build-korean-compound-verbs.mjs)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { learnerEntries } from './build-korean-learner-glosses.mjs';

const [dictionaryFolder, kaikkiFile] = process.argv.slice(2);
if (!dictionaryFolder || !kaikkiFile) throw new Error('usage: node tools/build-korean-set-phrases.mjs <krdict xml folder> <kaikki ko.jsonl>');

const OUT = 'src/phrases/patterns/patterns-ko-phrases.txt';
/** The verbs a noun is written together with, which a book may write apart with a particle between. */
const VERBS = ['없다', '있다', '나다', '들다'];
/** Wiktionary tags of senses that are not today's standard Korean. */
const NOT_STANDARD = /^(alt-of|form-of|alternative|dialectal|obsolete|archaic|misspelling|nonstandard|rare)$/u;

/** Nouns of one syllable that do make such words: 화가 나다, 겁이 나다, 힘이 들다; others are too often a word of their own here. */
const SHORT_NOUNS = new Set(['화', '겁', '맛', '멋', '힘', '성', '신', '잠', '정', '철', '피', '빛', '병', '끝', '골', '혼', '틈', '불', '한', '턱', '뜻', '맥', '탈', '흠', '숨', '땀', '탐', '동']);
/**
 * Written apart, these are mostly their own words: 물이 드는 (water goes in), not 물들다 "to be dyed"; 길이 (the length),
 * 수가 없다 (-을 수 없다, grammar-patterns.ts), 일이 없다 "nothing happens", 바람이 나다 "a wind rises".
 */
const NOT_SET = new Set(['수가 없다', '일이 없다', '물이 들다', '길이 들다', '실이 없다', '열이 없다', '속이 없다', '손이 들다', '구경이 나다', '바람이 나다', '시중이 들다']);

const nouns = new Set();
/** A word's definition: Wiktionary's first standard sense, else the learners' dictionary's English. */
const definitions = new Map();
const kinds = new Map();
for (const line of readFileSync(kaikkiFile, 'utf8').split('\n')) {
  if (!line) continue;
  const entry = JSON.parse(line);
  if (entry.pos !== 'adj' && entry.pos !== 'verb') continue;
  const sense = (entry.senses ?? []).find((s) => s.glosses?.length && !(s.tags ?? []).some((tag) => NOT_STANDARD.test(tag)));
  if (sense && !definitions.has(entry.word)) {
    definitions.set(entry.word, sense.glosses.at(-1));
    kinds.set(entry.word, entry.pos);
  }
}
for (const entry of learnerEntries(dictionaryFolder)) {
  if (entry.unit !== '단어') continue;
  if (entry.partOfSpeech === '명사') nouns.add(entry.word);
  if ((entry.partOfSpeech === '형용사' || entry.partOfSpeech === '동사') && !definitions.has(entry.word)) {
    const english = entry.senses[0]?.lemma;
    if (english) {
      definitions.set(entry.word, entry.partOfSpeech === '동사' && !/^(to|be) /u.test(english) ? `to ${english}` : english);
      kinds.set(entry.word, entry.partOfSpeech === '동사' ? 'verb' : 'adj');
    }
  }
}

/**
 * Whether a "noun" of two syllables or more is a verb's -어 form: 일어나다 is 일어 (일다) + 나다, never 일어 "Japanese" +
 * 나다; 자라나다 is 자라 (자라다) + 나다.
 */
function isVerbForm(noun) {
  if ([...noun].length < 2) return false;
  return definitions.has(`${noun}다`) || (/[아어여]$/u.test(noun) && definitions.has(`${noun.slice(0, -1)}다`));
}

/** Whether the syllable has a last sound (밥, not 바). */
const hasFinal = (syllable) => (syllable.charCodeAt(0) - 0xac00) % 28 !== 0;

const lines = [];
for (const [word, definition] of [...definitions].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
  const verb = VERBS.find((v) => word.endsWith(v));
  if (!verb) continue;
  const noun = word.slice(0, -verb.length);
  if (!nouns.has(noun) || ([...noun].length === 1 && !SHORT_NOUNS.has(noun)) || !/^[가-힣]+$/u.test(noun) || /\t/u.test(definition)) continue;
  const closed = hasFinal(noun.at(-1));
  const subject = `${noun}${closed ? '이' : '가'}`;
  const printed = [subject, `${noun}${closed ? '은' : '는'}`, `${noun}도`, `${noun}조차`, `${noun}만`];
  if (NOT_SET.has(`${subject} ${verb}`) || isVerbForm(noun)) continue;
  lines.push([`${subject} ${verb}`, definition, `${printed.join('|')} =${verb}`].join('\t'));
}

const header = [
  '# Korean set phrases: a noun, its particle and 없다, 있다, 나다 or 들다, the words the dictionaries write together (어이없다,',
  '# 재미있다, 화나다, 힘들다). From English Wiktionary (CC BY-SA 4.0, through Kaikki) and the Korean Learners\' Dictionary',
  '# (한국어기초사전, National Institute of Korean Language, CC BY-SA 2.0 KR). Built by tools/build-korean-set-phrases.mjs.',
];
writeFileSync(OUT, `${[...header, ...lines].join('\n')}\n`);
console.log(`${lines.length} set phrases`);
