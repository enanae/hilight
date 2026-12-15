/**
 * Korean verbs made of a verb's -어 form and another verb, written as one word: 뛰어다니다 "to run about", 잃어버리다
 * "to lose", 들여다보다 "to look into", 떠들다 "to make a noise". Inside a sentence Kiwi often reads them as their two
 * verbs (뛰 + 어 + 다니), and the word was saved as the first one, 뛰다 "to run" (14 Dec 2026). korean-headwords.ts
 * puts the two back together and keeps the result where it is one of these words.
 *
 * Writes src/text/analysers/korean-compound-verbs.txt, one word a line: the verbs and adjectives of English Wiktionary
 * (through Kaikki) and of the Korean Learners' Dictionary (한국어기초사전, CC BY-SA 2.0 KR) whose stem is a -어 form
 * (ending in 아, 어, 여, 와, 워..., or such a form and 다) followed by a verb of either dictionary.
 *
 *   node tools/build-korean-compound-verbs.mjs /tmp/krd/a /tmp/ko.jsonl
 * (the folders and files as in tools/build-korean-learner-glosses.mjs)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { learnerEntries } from './build-korean-learner-glosses.mjs';

const [dictionaryFolder, kaikkiFile] = process.argv.slice(2);
if (!dictionaryFolder || !kaikkiFile) throw new Error('usage: node tools/build-korean-compound-verbs.mjs <krdict xml folder> <kaikki ko.jsonl>');

const OUT = 'src/text/analysers/korean-compound-verbs.txt';
/** The vowels a -어 form ends in (ㅏ ㅓ ㅕ ㅐ ㅘ ㅝ ㅙ ㅔ), as the jamo of a decomposed syllable. */
const FORM_VOWELS = new Set(['ᅡ', 'ᅥ', 'ᅧ', 'ᅢ', 'ᅪ', 'ᅯ', 'ᅫ', 'ᅦ']);
/** Second parts that make verbs of nouns (휴대하다, 강화되다), never a -어 form's verb. */
const NOT_SECOND = new Set(['하', '되', '시키', '받', '당하', '드리', '스럽', '롭', '답']);

const verbs = new Set();
for (const line of readFileSync(kaikkiFile, 'utf8').split('\n')) {
  if (!line) continue;
  const entry = JSON.parse(line);
  if (entry.pos === 'verb' || entry.pos === 'adj') verbs.add(entry.word);
}
for (const entry of learnerEntries(dictionaryFolder)) {
  if (entry.unit === '단어' && ['동사', '형용사', '보조 동사'].includes(entry.partOfSpeech)) verbs.add(entry.word);
}
const hangulVerbs = [...verbs].filter((word) => /^[가-힣]{3,}$/u.test(word) && word.endsWith('다'));
const known = new Set([...verbs].filter((word) => /^[가-힣]+다$/u.test(word)));

/** Whether the syllable has no last sound and one of a -어 form's vowels. */
function endsAsForm(syllable) {
  const jamo = syllable.normalize('NFD');
  return jamo.length === 2 && FORM_VOWELS.has(jamo[1]);
}

function isCompound(word) {
  const stem = word.slice(0, -1);
  for (let cut = 1; cut < stem.length; cut++) {
    const first = stem.slice(0, cut);
    const second = stem.slice(cut);
    if (NOT_SECOND.has(second) || !known.has(`${second}다`)) continue;
    const form = first.endsWith('다') && first.length > 1 ? first.slice(0, -1) : first;
    if (endsAsForm(form.at(-1))) return true;
  }
  return false;
}

const compounds = hangulVerbs.filter(isCompound).sort();
const header = [
  "# Korean verbs of a -어 form and a verb (뛰어다니다, 잃어버리다), from English Wiktionary (CC BY-SA 4.0, through Kaikki) and the Korean",
  "# Learners' Dictionary (한국어기초사전, National Institute of Korean Language, CC BY-SA 2.0 KR). Built by tools/build-korean-compound-verbs.mjs.",
];
writeFileSync(OUT, `${[...header, ...compounds].join('\n')}\n`);
console.log(`${compounds.length} verbs`);
