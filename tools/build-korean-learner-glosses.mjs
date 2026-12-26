/**
 * English definitions of Korean words English Wiktionary has no entry for, from the National Institute of Korean
 * Language's Korean Learners' Dictionary (한국어기초사전, krdict.korean.go.kr), under CC BY-SA 2.0 KR. Ane, 14 Dec 2026:
 * 고스란히 "intact" showed "caught" and 능청스럽다 "sly" showed "and", read off the sentence's translation, because
 * Wiktionary has neither. The learners' dictionary has about 29,000 such words, with English equivalents written for
 * learners.
 *
 * Writes src/dictionary/glosses/glosses-ko-learners.txt (word, part of speech, then up to three definitions; see
 * src/dictionary/word-glosses.ts). Only single words (not idioms or grammar), and only words Wiktionary has no Korean
 * entry for, so Wiktionary's own definitions stay first wherever it has some.
 *
 *   git clone --depth 1 https://github.com/spellcheck-ko/korean-dict-nikl-krdict /tmp/krd/a
 *   curl -o /tmp/ko.jsonl https://kaikki.org/dictionary/Korean/kaikki.org-dictionary-Korean.jsonl
 *   node tools/build-korean-learner-glosses.mjs /tmp/krd/a /tmp/ko.jsonl
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'src/dictionary/glosses/glosses-ko-learners.txt';
const MOST_SENSES = 3;

/** The dictionary's parts of speech, as the app names them. */
export const PART_OF_SPEECH = {
  명사: 'Noun', '의존 명사': 'Noun', 대명사: 'Pronoun', 수사: 'Numeral', 동사: 'Verb', '보조 동사': 'Verb', 형용사: 'Adjective',
  '보조 형용사': 'Adjective', 부사: 'Adverb', 관형사: 'Determiner', 감탄사: 'Interjection',
};

/** Every entry of the dictionary's files: word, kind of entry, part of speech, and its senses' English. */
export function* learnerEntries(folder) {
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.xml'))) {
    const text = readFileSync(join(folder, file), 'utf8');
    for (const block of text.split('<LexicalEntry').slice(1)) {
      const head = block.split('<Sense ')[0];
      const word = /<Lemma>\s*<feat att="writtenForm" val="([^"]*)"/u.exec(head)?.[1];
      if (!word) continue;
      const unit = /att="lexicalUnit" val="([^"]*)"/u.exec(head)?.[1];
      const partOfSpeech = /att="partOfSpeech" val="([^"]*)"/u.exec(head)?.[1];
      const homonym = Number(/att="homonym_number" val="([^"]*)"/u.exec(head)?.[1] ?? 0);
      const level = /att="vocabularyLevel" val="([^"]*)"/u.exec(head)?.[1] ?? '없음';
      const origin = /att="origin" val="([^"]*)"/u.exec(head)?.[1] ?? null;
      const senses = block.split('<Sense ').slice(1).map((sense) => {
        const english = sense.split('<Equivalent').slice(1).find((part) => /att="language" val="영어"/u.test(part));
        if (!english) return null;
        // The short examples ("벌을 주다."), which show the words a sense goes with.
        const phrases = [...sense.matchAll(/<SenseExample>\s*<feat att="type" val="구" \/>\s*<feat att="example" val="([^"]*)"/gu)].map((match) => decode(match[1]));
        return { lemma: decode(/att="lemma" val="([^"]*)"/u.exec(english)?.[1] ?? ''), definition: decode(/att="definition" val="([^"]*)"/u.exec(english)?.[1] ?? ''), phrases };
      });
      yield { word, unit, partOfSpeech, homonym, level, origin, senses: senses.filter((sense) => sense && (sense.lemma || sense.definition)) };
    }
  }
}

function decode(text) {
  return text.replace(/&quot;/gu, '"').replace(/&apos;/gu, "'").replace(/&lt;/gu, '<').replace(/&gt;/gu, '>').replace(/&amp;/gu, '&').replace(/\s+/gu, ' ').trim();
}

/** Endings that only make nouns: -ness, a feeling, a wish, a beauty, an -ism, a colour of light. */
const ONLY_NOUNS = /(?:성|심|감|욕|미|주의|빛)$/u;

/**
 * The dictionary words an adjective that Korean counts as a noun as "being political" (정치적) or "being famous" (유명): here
 * "political", "famous", as other dictionaries have it (25 Dec 2026). Something done to someone keeps its "being"
 * (당선 "being elected"), as does a longer explanation, except after 적, which only makes adjectives. A word that is a noun
 * in English too keeps it (공공성 "being public", publicness).
 */
export function plainAdjectives(english, word) {
  if (ONLY_NOUNS.test(word)) return english;
  const adjective = word.endsWith('적') ? /^being (?=\S)/u : /^being (?=\S+$)(?!\S+(?<!sacr)ed$)/u;
  return [...new Set(english.split('; ').map((piece) => piece.replace(adjective, '')))].join('; ');
}

/** A sense of the word as a short definition: its English equivalents ("sly"; a verb's "to steal; to rob"), else its explanation.
 * Given the word, an adjective among the nouns is worded as one (plainAdjectives). */
export function definitionOf(sense, partOfSpeech, word) {
  const english = sense.lemma.replace(/\s*;\s*/gu, '; ').trim();
  const lemma = word ? plainAdjectives(english, word) : english;
  // A word with no English equivalent is given its romanised spelling instead (번 "beon"): its explanation then.
  if (!lemma || (/^[a-z'-]+$/u.test(lemma) && /^(A|An) (bound noun|ending|postpositional|suffix|prefix)/u.test(sense.definition))) return sense.definition;
  if (partOfSpeech !== 'Verb') return lemma;
  return lemma.split('; ').map((part) => (/^(to|be) /u.test(part) ? part : `to ${part}`)).join('; ');
}

// Run as a script (not when another tool imports learnerEntries).
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) build(...process.argv.slice(2));

function build(dictionaryFolder, kaikkiFile) {
  if (!dictionaryFolder || !kaikkiFile) throw new Error('usage: node tools/build-korean-learner-glosses.mjs <krdict xml folder> <kaikki ko.jsonl>');
  const onWiktionary = new Set();
  for (const line of readFileSync(kaikkiFile, 'utf8').split('\n')) {
    if (!line) continue;
    onWiktionary.add(JSON.parse(line).word);
  }

  const lines = new Map();
  for (const entry of learnerEntries(dictionaryFolder)) {
    const partOfSpeech = PART_OF_SPEECH[entry.partOfSpeech];
    if (entry.unit !== '단어' || !partOfSpeech || onWiktionary.has(entry.word) || /[\s^-]/u.test(entry.word)) continue;
    const definitions = [...new Set(entry.senses.map((sense) => definitionOf(sense, partOfSpeech, entry.word)))].filter((d) => d && !d.includes('\t'));
    if (definitions.length === 0) continue;
    // Words spelled alike (homonyms) are kept as they come, the dictionary's commonest first, up to the limit in all.
    const line = lines.get(entry.word) ?? { partOfSpeech, definitions: [] };
    for (const definition of definitions) if (line.definitions.length < MOST_SENSES && !line.definitions.includes(definition)) line.definitions.push(definition);
    lines.set(entry.word, line);
  }

  const header = [
    '# Korean words English Wiktionary has no entry for, with English from the Korean Learners\' Dictionary (한국어기초사전) of the',
    '# National Institute of Korean Language (krdict.korean.go.kr), CC BY-SA 2.0 KR. Built by tools/build-korean-learner-glosses.mjs.',
  ];
  const body = [...lines].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([word, { partOfSpeech, definitions }]) => [word, partOfSpeech, ...definitions].join('\t'));
  writeFileSync(OUT, `${[...header, ...body].join('\n')}\n`);
  console.log(`${body.length} words`);
}
