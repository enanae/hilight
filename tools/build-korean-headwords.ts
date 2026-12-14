/**
 * Writes src/text/analysers/korean-headwords.txt: Korean verbs and adjectives that the dictionary lists whole and that
 * both Korean analysers cut into shorter words, so that a reader tapping one is shown the right entry (Ane, 14 Dec
 * 2026: 듯싶은 "seeming" was shown as 싶다 "to want", the word inside it).
 *
 * The analysers cut a printed word into morphemes and the word is saved under its first stem with 다 (koreanLemma in
 * korean.ts): 가벼워졌다 is 가볍 + 어 + 지 + 었 + 다, saved as 가볍다 "light", where the dictionary has 가벼워지다
 * "to become lighter". So each of Wiktionary's Korean verbs and adjectives (Kaikki's extract of English Wiktionary) is
 * read by Kiwi and by ko-dic, and where the saved word is not the headword, the morphemes up to the headword's last
 * stem are written with it: "가볍+어+지	가벼워지다	Verb". korean.ts saves a word whose morphemes start that way
 * under the headword.
 *
 * Kept only when the morphemes are two or more and end on a verb or adjective stem: a headword that the analysers read
 * as one stem plus an ending (가시다, 가 + the honorific 시) would otherwise take every 가시고 "went (polite)".
 *
 *   curl -o /tmp/ko.jsonl https://kaikki.org/dictionary/Korean/kaikki.org-dictionary-Korean.jsonl
 *   TOOL=build-korean-headwords npx rolldown -c tools/rolldown-tool.config.mjs && node /tmp/build-korean-headwords.mjs /tmp/ko.jsonl
 *
 * It also writes src/dictionary/glosses/glosses-ko.txt: the adjectives said twice with 디 between (크디크다 "very big"),
 * defined from the adjective said once with "very" (see veryOf), for those Wiktionary does not have.
 *
 * Needs the Kiwi model files (npm run kiwi-model).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { KiwiBuilder } from 'kiwi-nlp';
import kiwiFiles from '../src/text/analysers/kiwi-files.json';
import { koreanLemma, morphemes, type Morpheme } from '../src/text/analysers/korean';
import { readPieces, type LinderaTokenizer } from '../src/text/analysers/lindera';

const OUT = 'src/text/analysers/korean-headwords.txt';
const GLOSSES = 'src/dictionary/glosses/glosses-ko.txt';
/** The most definitions kept for each adjective said twice. */
const MOST_GLOSSES = 3;
const STEM_TAGS = new Set(['VV', 'VA', 'VX', 'XSV', 'XSA']);
const CLASSES: Record<string, string> = { verb: 'Verb', adj: 'Adjective' };

 /** Sense tags of a word a reader of standard modern Korean does not meet as itself: a spelling of another word, old or regional. */
const NOT_STANDARD = new Set(['alt-of', 'form-of', 'alternative', 'dialectal', 'obsolete', 'archaic', 'misspelling', 'nonstandard', 'rare']);

interface Sense {
  tags?: string[];
  glosses?: string[];
}

/** Adjectives said twice with 디 between, from each standard adjective of one or two syllables: 크다 → 크디크다. */
const twiceSaid = new Map<string, string[]>();

/**
 * Whether a sense is standard modern Korean: none of the tags above, and no region (Wiktionary's region tags are the
 * only capitalised ones: Gyeongsang, North-Korea). 구찮다, a regional spelling of 귀찮다, read as 구하 + 지 + 않,
 * would otherwise take every 구하지 않았다 "did not seek".
 */
const standard = (sense: Sense) => (sense.glosses?.length ?? 0) > 0 && !(sense.tags ?? []).some((tag) => NOT_STANDARD.has(tag) || /^\p{Lu}/u.test(tag));

/** Wiktionary's standard Korean verbs and adjectives written as one word, with their class. */
function headwords(path: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line) continue;
    const entry = JSON.parse(line) as { word?: string; pos?: string; senses?: Sense[] };
    const word = entry.word ?? '';
    const wordClass = CLASSES[entry.pos ?? ''];
 if (entry.pos === 'adj' && /^\p{Script=Hangul}{1,2}다$/u.test(word)) {
      const glosses = (entry.senses ?? []).filter(standard).flatMap((sense) => sense.glosses!.slice(0, 1)).map(veryOf).filter((gloss) => gloss !== null);
      const stem = word.slice(0, -1);
      if (glosses.length > 0 && !twiceSaid.has(`${stem}디${stem}다`)) twiceSaid.set(`${stem}디${stem}다`, glosses.slice(0, MOST_GLOSSES));
    }
    if (wordClass && (entry.senses ?? []).some(standard) && /^\p{Script=Hangul}{3,}$/u.test(word) && word.endsWith('다') && !found.has(word)) found.set(word, wordClass);
  }
  return found;
}

async function kiwiReader(): Promise<(text: string) => Morpheme[]> {
  const builder = await KiwiBuilder.create('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm');
  const modelFiles = Object.fromEntries(kiwiFiles.files.map((f) => [f.name, readFileSync(`public/kiwi/${kiwiFiles.version}/${f.name}`)]));
  const kiwi = await builder.build({ modelFiles, modelType: kiwiFiles.modelType as 'knlm', loadMultiDict: false, loadTypoDict: false });
  return (text) =>
    kiwi
      .tokenize(text)
      .map((m) => ({ surface: m.str, tag: m.tag.replace(/-[A-Z]$/u, '') }))
      .filter((m) => !m.tag.startsWith('Z'));
}

async function koDicReader(): Promise<(text: string) => Morpheme[]> {
  const lib = await import('lindera-wasm-ko-dic-web');
  await lib.default({ module_or_path: readFileSync('node_modules/lindera-wasm-ko-dic-web/lindera_wasm_bg.wasm') });
  const builder = new lib.TokenizerBuilder();
  builder.setDictionary('embedded://ko-dic');
  builder.setMode('normal');
  const tokenizer = builder.build() as unknown as LinderaTokenizer;
  return (text) => readPieces(tokenizer, text).flatMap(morphemes);
}

/** The morphemes of the headword's stem as the analyser reads them ("가볍+어+지"), or null when nothing is to be joined. */
function keyOf(headword: string, read: Morpheme[]): string | null {
  if (koreanLemma(read) === headword) return null;
  let end = read.length;
  while (end > 0 && !STEM_TAGS.has(read[end - 1]!.tag)) end--;
  const stem = read.slice(0, end);
  if (stem.length < 2) return null;
  // The stem must spell the whole headword but its 다, morpheme by morpheme, as far as the letters show.
  if (read.slice(end).map((m) => m.surface).join('') !== '다') return null;
  if (!spells(headword.slice(0, -1), stem)) return null;
  return stem.map((m) => m.surface).join('+');
}

const FIRST_SYLLABLE = 0xac00;
const LAST_SYLLABLE = 0xd7a3;
/** The first consonant of a Hangul syllable (its index among the 19), or null for any other character. */
function initialOf(syllable: string): number | null {
  const code = syllable.codePointAt(0) ?? 0;
  return code >= FIRST_SYLLABLE && code <= LAST_SYLLABLE ? Math.floor((code - FIRST_SYLLABLE) / 588) : null;
}

/**
 * Whether the morphemes can spell the headword's stem: Korean only ever shortens a stem where its morphemes meet (기쁘
 * + 어 + 하 is 기뻐하, 가볍 + 어 + 지 is 가벼워지), by one syllable at most, and the last morpheme keeps its first
 * consonant. ko-dic reads 불리다 as 불리 + 하 and 편찮다 as 편 + 하 + 지 + 않, which would put 불리하다 "unfavourable"
 * under 불리다 and every 편하지 않다 "not comfortable" under 편찮다. A stem that starts with the verb 하 alone (해지다 as
 * 하 + 어 + 지, "became") is left out too: that is 하다 with a helping verb far more often than the headword.
 */
function spells(stem: string, morphemes: readonly Morpheme[]): boolean {
  const written = morphemes.map((m) => m.surface).join('');
  const syllables = [...written].filter((c) => initialOf(c) !== null).length;
  const lastStem = [...stem].at(-1) ?? '';
  const lastMorpheme = morphemes.at(-1)!.surface;
  if (morphemes[0]!.surface === '하') return false;
  if (syllables < [...stem].length || syllables > [...stem].length + 1) return false;
  return initialOf(lastStem) === initialOf(lastMorpheme);
}

/**
 * An adjective's definition said with "very", for the adjective said twice (크다 "to be big, large" → 크디크다 "to be
 * very big, large"): Korean says an adjective twice with 디 between to mean "very", and the dictionary defines such a
 * word so (표준국어대사전: 크디크다 "매우 크다"). Null for a definition that is not "to be …" in plain words, which
 * "very" cannot go before; what follows a semicolon is left out.
 */
function veryOf(gloss: string): string | null {
  // The part before a semicolon: what follows is a note ("to be young, to be youthful; usually upper teens …").
  const plain = gloss.replace(/\s*\([^)]*\)\s*/gu, ' ').split(';')[0]!.trim();
  if (!/^to be [a-z]/u.test(plain) || plain.includes(':')) return null;
  return plain.replace(/\bto be /gu, 'to be very ');
}

const [input] = process.argv.slice(2);
if (!input) throw new Error('usage: build-korean-headwords <kaikki Korean .jsonl>');
const words = headwords(input);
const readers = [await kiwiReader(), await koDicReader()];
const lines = new Set<string>();
for (const [word, wordClass] of words) {
  for (const read of readers) {
    const key = keyOf(word, read(word));
    if (key) lines.add(`${key}\t${word}\t${wordClass}`);
  }
}
const header = '# Korean verbs and adjectives the analysers cut short: morphemes, headword, class. Written by tools/build-korean-headwords.ts from English Wiktionary (CC BY-SA) via Kaikki.\n';
writeFileSync(OUT, header + [...lines].sort().join('\n') + '\n');
console.log(`${words.size} headwords, ${lines.size} lines written to ${OUT}`);
// Wiktionary's own entries for some (푸르디푸르다) come first in a lookup; these stand in for the rest (word-glosses.ts).
const said = [...twiceSaid].filter(([word]) => !words.has(word)).sort(([a], [b]) => a.localeCompare(b));
const glossesHeader = '# Korean adjectives said twice, defined with "very" from the adjective said once. Written by tools/build-korean-headwords.ts from English Wiktionary (CC BY-SA) via Kaikki.\n';
writeFileSync(GLOSSES, glossesHeader + said.map(([word, glosses]) => [word, 'Adjective', ...glosses].join('\t')).join('\n') + '\n');
console.log(`${said.length} adjectives said twice written to ${GLOSSES}`);
