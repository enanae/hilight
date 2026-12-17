#!/usr/bin/env node
/**
 * Builds the character family files of Chinese and Japanese (story WF6) from a Wiktextract export of English
 * Wiktionary (https://kaikki.org), into public/families/<language>.json.gz:
 *
 *   node tools/build-character-families.mjs zh <kaikki-Chinese.jsonl[.gz]> public/words/zh.txt.gz
 *   node tools/build-character-families.mjs ja <kaikki-Japanese.jsonl[.gz]> <ranks.txt>
 *
 * A character's family is the words written with it (学: 学校, 大学, 学生…), most used first. The third argument
 * ranks the words: for Chinese the word counts the app already ships (public/words/zh.txt.gz, jieba's corpus, in
 * Simplified spelling); for Japanese a list of words, most used first, from wordfreq (tools/wordfreq-ranks.py).
 * Only words in that list are kept, so a family holds words a reader may meet.
 *
 * Each word keeps its short gloss, its reading (pinyin, or kana) and, where the export says, the reading of each
 * of its characters in that word (学校: がっ, こう), from the Japanese entry's ruby or by matching the Chinese pinyin
 * against each character's readings.
 *
 * A character's meaning is kept only where it fits the words of its family (readers' rule, word parts round,
 * 8 Dec: a wrong meaning is worse than none; 館 is "hotel" first in the dictionary, but its words are library,
 * embassy and cinema). Each meaning the character's entries give is scored by how many of the family's most used
 * words have one of its words in their own gloss; the best one is kept if at least two do.
 *
 * Chinese words are kept in both their Traditional and Simplified spellings, so a book in either finds them, each
 * marked with its script where the two differ (x: t or s); a Simplified character with no entry of its own takes the
 * meanings of the Traditional characters it stands for.
 *
 * The output is CC BY-SA 4.0, as Wiktionary is (public/families/NOTICE.txt).
 */
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib';
import { shortGloss } from './family-gloss.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [language, input, ranksFile] = process.argv.slice(2);
if (!['zh', 'ja'].includes(language) || !input || !ranksFile) {
  console.error('usage: node tools/build-character-families.mjs <zh|ja> <kaikki-export.jsonl[.gz]> <ranks>');
  process.exit(1);
}

/** The most words a character's family keeps, most used first. */
const MAX_MEMBERS = 30;
/** The longest word kept, in characters: longer ones are phrases and names. */
const MAX_WORD_LENGTH = 4;
/** How many of a family's most used words a character's meaning is checked against. */
const CHECKED_MEMBERS = 30;
/** A meaning is kept only when at least this many of those words share a word with it, and this share of them. */
const MIN_FITTING = 2;
const MIN_FITTING_SHARE = 0.15;
/** What each place further down the entry costs a sense, in fitting words: the first senses are the main ones. */
const LATER_SENSE_COST = 0.5;
/** The most words kept in all, most used first (file size). */
const MAX_WORDS = { zh: 26000, ja: 26000 };

const HAN = /\p{Script=Han}/u;
const isHan = (char) => HAN.test(char);
/** Parts of speech that are not words a reader saves (names, single characters, symbols). */
const NOT_WORDS = new Set(['name', 'character', 'letter', 'symbol', 'punct', 'romanization', 'soft-redirect', 'proverb', 'suffix', 'prefix', 'affix', 'infix', 'interfix', 'counter']);
/** Senses that are not today's standard language. */
const NOT_STANDARD = new Set(['obsolete', 'archaic', 'historical', 'Classical-Chinese', 'Classical', 'literary', 'dialectal', 'Cantonese', 'Hokkien', 'Teochew', 'Hakka', 'Wu', 'Min', 'Gan', 'Xiang', 'Jin', 'Taiwanese-Hokkien', 'rare', 'vulgar', 'derogatory', 'offensive', 'slur', 'humble', 'Internet', 'slang', 'Hong-Kong', 'Singapore', 'Malaysia']);
/** A gloss that only points elsewhere ("used in 學鳩", "alternative form of 斆"), not a meaning. */
const POINTER = /^(?:used in|only used in|used other than|alternative form|variant|obsolete form|simplified form|traditional form|short for|abbreviation|surname|a surname|synonym of|same as|see\b|Classifier|\(|phonetic|component|radical)|\bforms? of\b|\b(?:tense|aspect|mood) of\b/i;
/** Tags a Standard Mandarin pinyin reading may carry; a reading with any other (Chengdu, Xi'an…) is a dialect's. */
const MANDARIN_TAGS = new Set(['Mandarin', 'Pinyin', 'Standard', 'Taiwan', 'Mainland', 'Beijing', 'Standard-Chinese']);

const words = new Map(); // word -> { g, r, c, rank }
const meaningsOf = new Map(); // character -> candidate meanings, in the entries' order
const readingsOf = new Map(); // character -> its readings (Chinese pinyin)

const ranks = readRanks(ranksFile);
const simplifiedOf = language === 'zh' ? readSimplifiedTable() : new Map();

/**
 * A family's first MAX_MEMBERS words as a reader of each script sees them: a Chinese family holds both spellings of
 * a word written differently in the two, and shows only one of them.
 */
function mostUsedPerScript(members) {
  const shown = { t: 0, s: 0 };
  return members.filter((word) => {
    const x = words.get(word).x;
    const scripts = x ? [x] : ['t', 's'];
    if (scripts.every((script) => shown[script] >= MAX_MEMBERS)) return false;
    for (const script of scripts) shown[script]++;
    return true;
  });
}

/** The export's entries, from a plain or gzipped file. */
async function* entries(file) {
  const stream = file.endsWith('.gz') ? createReadStream(file).pipe(createGunzip()) : createReadStream(file);
  for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
    if (!line) continue;
    const entry = JSON.parse(line);
    if (entry.lang_code === undefined || entry.lang_code === language) yield entry;
  }
}

/** Each word's place in the ranking, from 0 (most used): Chinese from the counts file, Japanese from a list in order. */
function readRanks(file) {
  const raw = file.endsWith('.gz') ? gunzipSync(readFileSync(file)).toString('utf8') : readFileSync(file, 'utf8');
  const lines = raw.split('\n').filter((line) => line && !line.startsWith('#'));
  const pairs = lines.map((line, i) => {
    const [word, count] = line.split('\t');
    return [word, count === undefined ? -i : Number(count)];
  });
  pairs.sort((a, b) => b[1] - a[1]);
  return new Map(pairs.map(([word], i) => [word, i]));
}

/** Traditional characters and the Simplified ones they become, from the app's own table (src/text/simplified-table.ts). */
function readSimplifiedTable() {
  const source = readFileSync(join(ROOT, 'src', 'text', 'simplified-table.ts'), 'utf8');
  const pairs = [...source.match(/export default '([^']*)'/u)[1]];
  const map = new Map();
  for (let i = 0; i + 1 < pairs.length; i += 2) map.set(pairs[i], pairs[i + 1]);
  return map;
}

function toSimplified(word) {
  return [...word].map((char) => simplifiedOf.get(char) ?? char).join('');
}

/** The standard senses' glosses of an entry, pointers left out. */
function standardGlosses(entry) {
  const glosses = [];
  for (const sense of entry.senses ?? []) {
    const tags = sense.tags ?? [];
    if (sense.form_of || sense.alt_of || tags.includes('form-of') || tags.includes('alt-of') || tags.some((t) => NOT_STANDARD.has(t))) continue;
    const gloss = sense.glosses?.at(-1);
    if (gloss && !POINTER.test(gloss)) glosses.push(gloss);
  }
  return glosses;
}

/**
 * Whether a piece of a gloss is a name: every word capitalised, as "Yellow River" and "Huang He" are. A name is no
 * meaning its family can share: 河's first sense is the Yellow River, and its family's "riverside" and "river water"
 * made the family say 河 means "Yellow River" (Ane, 17 Dec 2026). Its sense "river" is the one they share.
 */
function isName(piece) {
  const own = piece.replace(/^(?:the|a|an) /u, '').split(' ');
  return own.length >= 2 && own.every((word) => /^\p{Lu}/u.test(word));
}

/** A character's entry: its meanings as candidates, and for Chinese its readings. */
function addCharacter(entry) {
  const char = entry.word;
  // Each sense is a candidate, as its pieces ("to learn; to study" → "to learn", "to study").
  const list = meaningsOf.get(char) ?? [];
  for (const gloss of standardGlosses(entry)) {
    const pieces = gloss
      .replace(/\([^)]*\)?/gu, '')
      .replace(/["“”]/gu, '')
      .split(/[;,]/u)
      .map((piece) => piece.replace(/\s+/gu, ' ').trim())
      .filter((piece) => piece && piece.length <= 24 && !isName(piece));
    if (pieces.length > 0) list.push(pieces);
  }
  meaningsOf.set(char, list);
  if (language === 'zh') {
    const readings = readingsOf.get(char) ?? new Set();
    for (const reading of mandarinReadings(entry)) readings.add(reading);
    readingsOf.set(char, readings);
  }
}

/** The Standard Mandarin pinyin readings of an entry ("xué"), first token only ("xiáo (xue², xiao²)" → "xiáo"). */
function mandarinReadings(entry) {
  return (entry.sounds ?? [])
    .filter((sound) => sound.zh_pron && ['Mandarin', 'Pinyin'].every((tag) => (sound.tags ?? []).includes(tag)) && sound.tags.every((tag) => MANDARIN_TAGS.has(tag)))
    .map((sound) => sound.zh_pron.split(/[\s(]/u)[0].normalize('NFC').toLowerCase())
    .filter(Boolean);
}

/** A word's entry: its gloss, reading and rank, under each of its spellings. The first entry with a gloss wins. */
function addWord(entry) {
  const word = entry.word;
  const length = [...word].length;
  if (length < 1 || length > MAX_WORD_LENGTH || !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(word)) return;
  const [gloss] = standardGlosses(entry);
  if (!gloss) return;
  const spellings = language === 'zh' ? chineseSpellings(entry) : [word];
  const rank = Math.min(...spellings.map((spelling) => rankOf(spelling, entry.pos)));
  if (!Number.isFinite(rank)) return;
  const reading = language === 'zh' ? chineseReading(entry) : japaneseReading(entry);
  // A Chinese word written differently in the two scripts says which spelling is which (x), so that a family shows
  // the reader's script only; a word written the same in both has no x.
  const script = (spelling) => (spellings.length < 2 ? undefined : spelling === entry.word ? 't' : 's');
  for (const spelling of spellings) {
    // A Chinese word's reading is cut per character once every character's readings are in (withCharacterReadings).
    if (!words.has(spelling)) words.set(spelling, { g: shortGloss(gloss), r: reading?.whole, c: reading?.characters, x: script(spelling), rank });
  }
}

/**
 * A word's place in the ranking: Chinese by its Simplified spelling. A Japanese verb or adjective also by its stem,
 * which the list counts more often (食べる: 食べ, from 食べた, 食べます…), a little behind.
 */
function rankOf(word, pos) {
  if (language === 'zh') return ranks.get(toSimplified(word)) ?? Infinity;
  const stem = (pos === 'verb' || pos === 'adj') && /\p{Script=Hiragana}$/u.test(word) ? [...word].slice(0, -1).join('') : null;
  const asStem = stem && [...stem].length > 1 ? (ranks.get(stem) ?? Infinity) + 500 : Infinity;
  return Math.min(ranks.get(word) ?? Infinity, asStem);
}

/** A Chinese entry's spellings: its own, and its Simplified one (from the entry, else from the app's table). */
function chineseSpellings(entry) {
  const simplified = (entry.forms ?? []).find((form) => {
    const tags = form.tags ?? [];
    return tags.includes('Simplified-Chinese') && !tags.includes('alternative') && !tags.includes('obsolete');
  })?.form;
  return [...new Set([entry.word, simplified ?? toSimplified(entry.word)])].filter((spelling) => [...spelling].length === [...entry.word].length);
}

function chineseReading(entry) {
  const [whole] = mandarinReadings(entry);
  return whole ? { whole } : null;
}

/**
 * The pinyin of each character of a word ("xuéxiào" → ["xué", "xiào"]), matched against each character's own
 * readings; tones are matched loosely where the word's reading changes them (一 yī in 一定 yídìng). Null when the
 * reading cannot be cut so.
 */
function pinyinByCharacter(word, reading) {
  const chars = [...word];
  const target = reading.whole.replace(/['’\s-]/gu, '');
  const toneless = (text) => text.normalize('NFD').replace(/[̀-ͯ]/gu, '').normalize('NFC');
  const cut = (i, at) => {
    if (i === chars.length) return at === target.length ? [] : null;
    const options = [...(readingsOf.get(chars[i]) ?? readingsOf.get(traditionalOf(chars[i])) ?? [])];
    for (const loose of [false, true]) {
      for (const option of options) {
        const piece = target.slice(at, at + option.length);
        if (piece.length !== option.length || (loose ? toneless(piece) !== toneless(option) : piece !== option)) continue;
        const rest = cut(i + 1, at + option.length);
        if (rest) return [piece, ...rest];
      }
    }
    return null;
  };
  return cut(0, 0);
}

let traditional;
/** A Simplified character's Traditional one, where only one becomes it. */
function traditionalOf(char) {
  if (!traditional) {
    const many = new Map();
    for (const [trad, simp] of simplifiedOf) many.set(simp, [...(many.get(simp) ?? []), trad]);
    traditional = new Map([...many].filter(([, list]) => list.length === 1).map(([simp, [trad]]) => [simp, trad]));
  }
  return traditional.get(char);
}

/**
 * A Japanese entry's reading, whole (がっこう) and character by character from its ruby (学: がっ, 校: こう; a kana
 * character reads as itself). A ruby over two characters at once (今日: きょう) gives no reading per character.
 */
function japaneseReading(entry) {
  const canonical = (entry.forms ?? []).find((form) => (form.tags ?? []).includes('canonical') && form.ruby && form.form === entry.word);
  if (!canonical) return null;
  const chars = [...entry.word];
  const characters = [];
  let at = 0;
  for (const [base, kana] of canonical.ruby) {
    const span = [...base].length;
    while (at < chars.length && chars.slice(at, at + span).join('') !== base) characters.push(chars[at++]);
    if (at >= chars.length) return null;
    if (span === 1) characters.push(kana);
    else for (let i = 0; i < span; i++) characters.push('');
    at += span;
  }
  while (at < chars.length) characters.push(chars[at++]);
  const whole = characters.every(Boolean) ? characters.join('') : null;
  const fromTemplate = entry.head_templates?.find((t) => /^ja-/u.test(t.name))?.args;
  const reading = whole ?? (fromTemplate?.['1'] && /^[\p{Script=Hiragana}ー]+$/u.test(fromTemplate['1']) ? fromTemplate['1'] : null);
  return reading ? { whole: reading, characters: characters.map((c, i) => (isHan(chars[i]) ? c : '')) } : null;
}

/** Each Chinese word's pinyin cut per character, now that every character's readings are known. */
function withCharacterReadings() {
  for (const [word, facts] of words) if (facts.r) facts.c = pinyinByCharacter(word, { whole: facts.r }) ?? undefined;
}

/** A Simplified character with no entry of its own (学) takes the meanings and readings of its Traditional one (學). */
function lendTraditionalMeanings() {
  for (const [trad, simp] of simplifiedOf) {
    if (trad === simp) continue;
    if (!(meaningsOf.get(simp)?.length) && meaningsOf.get(trad)?.length) meaningsOf.set(simp, [...(meaningsOf.get(simp) ?? []), ...meaningsOf.get(trad)]);
    if (!readingsOf.get(simp)?.size && readingsOf.get(trad)?.size) readingsOf.set(simp, new Set(readingsOf.get(trad)));
  }
}

const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'or', 'and', 'in', 'on', 'at', 'for', 'with', 'by', 'be', 'is', 'as', 'one', 'some', 'something', 'someone', 'person', 'thing', 'make', 'do', 'used', 'kind', 'type', 'that', 'which', 'from', 'it', 'up', 'out']);

/** The words of a gloss, plural and verb endings taken off: "studies, studying" → study, study. */
function stems(text) {
  return String(text)
    .toLowerCase()
    .split(/[^a-z]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.replace(/(ies)$/u, 'y').replace(/(ing|ed|es|s)$/u, '') || w);
}

/** Whether two stems are one word: the same, or one the other with an ending of up to three letters (learn, learner). */
function sameWord(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short === long || (short.length >= 4 && long.startsWith(short) && long.length - short.length <= 3 && !/^y/u.test(long.slice(short.length)));
}

/**
 * The character's sense that most of its family's glosses share a word with, if at least MIN_FITTING do, said by
 * its pieces that fit (at most two: "to learn, to study"); else null. A sense further down the entry needs more
 * fitting words to win (LATER_SENSE_COST), and on a tie the one listed first wins.
 */
function fittingMeaning(senses, glosses) {
  const glossStems = glosses.map((gloss) => stems(gloss));
  const shares = (piece, words) => stems(piece).some((w) => words.some((other) => sameWord(w, other)));
  const fits = (piece) => glossStems.filter((words) => shares(piece, words)).length;
  let best = null;
  let bestScore = 0;
  let bestWeight = -Infinity;
  senses.forEach((pieces, place) => {
    const score = glossStems.filter((words) => pieces.some((piece) => shares(piece, words))).length;
    const weight = score - place * LATER_SENSE_COST;
    if (score > 0 && weight > bestWeight) [best, bestScore, bestWeight] = [pieces, score, weight];
  });
  if (!best || bestScore < Math.max(MIN_FITTING, Math.ceil(glosses.length * MIN_FITTING_SHARE))) return null;
  return best.filter((piece) => fits(piece) > 0).slice(0, 2).join(', ');
}

/**
 * A Chinese character's usual sense, for src/dictionary/usual-senses (usual-senses.ts): the meaning its family shares.
 * Wiktionary's entry of a character lists its senses by their history, so its oldest comes first: 河 is "Yellow River"
 * before "river" (Ane, 17 Dec 2026). The meaning the words written with it share is the one a reader of today meets.
 * Each line names the meaning's first piece; the app moves the definition that starts with it, or holds it, first.
 */
function writeUsualSenses(meanings) {
  const lines = Object.entries(meanings)
    .map(([char, meaning]) => [char, meaning.split(', ')[0]])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([char, said]) => `${char}\t${said}`);
  const header = '# Usual senses of Chinese characters: the meaning each one\'s family shares (tools/build-character-families.mjs).';
  const path = join(ROOT, 'src', 'dictionary', 'usual-senses', 'zh-characters.txt');
  writeFileSync(path, `${header}\n${lines.join('\n')}\n`);
  console.log(`zh: ${lines.length} characters' usual senses -> ${path}`);
}

await main();

async function main() {
  for await (const entry of entries(input)) {
    if (entry.pos === 'character' || ([...entry.word].length === 1 && isHan(entry.word))) addCharacter(entry);
    if (!NOT_WORDS.has(entry.pos)) addWord(entry);
  }
  if (language === 'zh') {
    lendTraditionalMeanings();
    withCharacterReadings();
  }

  const kept = [...words.entries()]
    .filter(([word]) => [...word].length >= 2 && [...word].some(isHan))
    .sort((a, b) => a[1].rank - b[1].rank || a[0].localeCompare(b[0]))
    .slice(0, MAX_WORDS[language]);

  const families = {};
  for (const [word] of kept) {
    for (const char of new Set([...word].filter(isHan))) (families[char] ??= []).push(word);
  }
  for (const [char, members] of Object.entries(families)) {
    if (members.length < 2) delete families[char];
    else families[char] = mostUsedPerScript(members);
  }

  const out = { format: 1, language, kind: 'characters', words: {}, characters: families, meanings: {} };
  for (const word of new Set(Object.values(families).flat())) {
    const { g, r, c, x } = words.get(word);
    out.words[word] = { ...(g ? { g } : {}), ...(r ? { r } : {}), ...(c ? { c } : {}), ...(x ? { x } : {}) };
  }
  for (const [char, members] of Object.entries(families)) {
    // A Chinese word in both its spellings counts once.
    const checked = [...new Map(members.map((w) => [language === 'zh' ? toSimplified(w) : w, out.words[w].g ?? ''])).values()].slice(0, CHECKED_MEMBERS);
    const meaning = fittingMeaning(meaningsOf.get(char) ?? [], checked);
    if (meaning) out.meanings[char] = meaning;
  }

  if (language === 'zh') writeUsualSenses(out.meanings);

  const path = join(ROOT, 'public', 'families', `${language}.json.gz`);
  mkdirSync(dirname(path), { recursive: true });
  const zipped = gzipSync(JSON.stringify(out), { level: 9 });
  writeFileSync(path, zipped);
  console.log(
    `${language}: ${Object.keys(families).length} characters, ${Object.keys(out.meanings).length} with a meaning, ${Object.keys(out.words).length} words, ${(zipped.length / 1024).toFixed(0)} KB -> ${path}`,
  );
}
