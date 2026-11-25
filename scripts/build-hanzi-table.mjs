#!/usr/bin/env node
/**
 * Build src/text/analysers/hanzi-table.ts, the single-character table the
 * Chinese analyser uses, from a CC-CEDICT text file:
 *
 *   curl -sSfL https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz | gunzip > cedict.txt
 *   node scripts/build-hanzi-table.mjs cedict.txt
 *
 * Every CC-CEDICT entry of one character is filed under its traditional and
 * its simplified form. A character's entries are grouped by pinyin; each group
 * becomes one reading with a short gloss (the first senses, worded as
 * glossOf in chinese.ts words them, but shorter).
 *
 * CC-CEDICT gives no frequencies, so the readings are ordered by what the
 * dictionary itself shows of their use:
 *   1. A reading whose senses are all minor ("variant of ...", "surname ...",
 *      "used in ...", "see ...", "also pr. ...") goes last. A reading that is
 *      only "variant of ..." is dropped when the character has other readings.
 *   2. A neutral-tone reading goes first: for a single character it is a
 *      grammatical particle or suffix (了 le, 着 zhe, 的 de, 子 zi), and those
 *      are the commonest uses of the characters that have one.
 *   3. A capitalised reading (a surname or a proper name, 朝 Cháo "Korea")
 *      after the lower-case ones.
 *   4. Then by the number of words of two or more characters in CC-CEDICT
 *      that use the character with that reading (好 hǎo is in far more
 *      words than hào), then by the number of senses, then in file order.
 * A handful of function words, listed in PREFERRED, have their first reading
 * set by hand, because rule 4 gets them wrong.
 *
 * The pinyin and gloss functions below mirror pinyinWithToneMarks and glossOf
 * in src/text/analysers/chinese.ts; keep them in step.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SOURCE_URL = 'https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz';
const OUT = fileURLToPath(new URL('../src/text/analysers/hanzi-table.ts', import.meta.url));
const MAX_SENSES = 3;
const MAX_GLOSS = 80;

// ---- pinyin and gloss, mirroring chinese.ts ----

const MARKS = {
  a: ['ā', 'á', 'ǎ', 'à'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

function markVowel(syllable, i, tone) {
  const vowel = syllable[i];
  const lower = vowel.toLowerCase();
  let marked = MARKS[lower][tone - 1];
  if (vowel !== lower) marked = marked.toUpperCase();
  return syllable.slice(0, i) + marked + syllable.slice(i + 1);
}

function markSyllable(numbered) {
  const match = /^([A-Za-züÜ:]+)([1-5])$/.exec(numbered.replace(/u:|v/g, 'ü').replace(/U:|V/g, 'Ü'));
  if (!match) return numbered.replace(/u:/g, 'ü').replace(/U:/g, 'Ü');
  const letters = match[1];
  const tone = Number(match[2]);
  if (tone === 5) return letters;
  const lower = letters.toLowerCase();
  let at = lower.search(/[ae]/);
  if (at < 0) at = lower.indexOf('ou');
  if (at < 0) {
    for (let i = lower.length - 1; i >= 0; i--) {
      if ('iouü'.includes(lower[i])) {
        at = i;
        break;
      }
    }
  }
  return at < 0 ? letters : markVowel(letters, at, tone);
}

function pinyinWithToneMarks(numbered) {
  let out = '';
  for (const part of numbered.trim().split(/\s+/)) {
    const syllable = markSyllable(part);
    if (out !== '' && /^[aoeāáǎàōóǒòēéěè]/i.test(syllable) && /\p{L}$/u.test(out)) out += "'";
    out += syllable;
  }
  return out;
}

/** Like glossOf in chinese.ts, over a list of senses, with tighter limits. */
function glossOf(senses) {
  const cleaned = senses
    .map((sense) => sense.trim())
    .filter((sense) => sense !== '' && !sense.startsWith('CL:'))
    .map((sense) => sense.replace(/\[([^\]]+)\]/g, (_, pinyin) => `[${pinyinWithToneMarks(pinyin)}]`));
  const kept = [];
  let length = 0;
  for (const sense of cleaned) {
    if (kept.length === MAX_SENSES) break;
    const added = (kept.length > 0 ? 2 : 0) + sense.length;
    if (kept.length > 0 && length + added > MAX_GLOSS) break;
    kept.push(sense);
    length += added;
  }
  return kept.length > 0 ? kept.join('; ') : undefined;
}

// ---- reading the dictionary ----

const VARIANT = /^(\w+ )*variant of /i;
const MINOR = /^((\w+ )*variant of |surname |used in |see |also pr\.|\(old\) variant|erhua variant|Taiwan pr\.)/i;
const isVariant = (sense) => VARIANT.test(sense);
const isMinor = (sense) => MINOR.test(sense) || sense.startsWith('CL:');

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/build-hanzi-table.mjs <cedict_ts.u8>');
  process.exit(1);
}
const text = readFileSync(file, 'utf8');
const date = /^#! date=(\S+)/m.exec(text)?.[1] ?? 'unknown';

const LINE = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/;
/** char → entries of that one character, filed under both forms. */
const entries = new Map();
/** "char syllable" (syllable lower-case, numbered) → number of longer words using it. */
const inWords = new Map();
let order = 0;

for (const line of text.split('\n')) {
  if (line.startsWith('#')) continue;
  const match = LINE.exec(line);
  if (!match) continue;
  const [, traditional, simplified, pinyin, senseText] = match;
  const trad = [...traditional];
  const simp = [...simplified];
  const syllables = pinyin.trim().split(/\s+/);
  if (trad.length === 1) {
    const entry = { traditional, simplified, pinyin: pinyin.trim(), senses: senseText.split('/'), order: order++ };
    for (const key of new Set([traditional, simplified])) {
      if (!/\p{Script=Han}/u.test(key)) continue;
      if (!entries.has(key)) entries.set(key, []);
      entries.get(key).push(entry);
    }
  } else if (syllables.length === trad.length && simp.length === trad.length) {
    for (let i = 0; i < trad.length; i++) {
      const syllable = syllables[i].toLowerCase();
      for (const ch of new Set([trad[i], simp[i]])) {
        const key = `${ch} ${syllable}`;
        inWords.set(key, (inWords.get(key) ?? 0) + 1);
      }
    }
  }
}

const isNeutral = (pinyin) => /5$/.test(pinyin);
const isCapital = (pinyin) => /^[A-Z]/.test(pinyin);

/**
 * Function words whose commonest reading is in few longer words, so the word
 * count puts it second: 都 dōu "all" is in fewer words than dū "capital".
 * Their commonest reading is set here instead.
 */
const PREFERRED = {
  都: 'dou1',
  还: 'hai2',
  還: 'hai2',
  将: 'jiang1',
  將: 'jiang1',
  应: 'ying1',
  應: 'ying1',
};

/** The readings of one character in order, each { pinyin, gloss }, and its unambiguous traditional form. */
function readingsOf(key, list) {
  const groups = new Map();
  // Within one reading, the senses of the entry whose traditional form is in
  // the most words come first: 当 dāng is 當 "to be" before 噹 "ding dong".
  const weight = (e) => inWords.get(`${e.traditional} ${e.pinyin.toLowerCase()}`) ?? 0;
  for (const entry of [...list].sort((a, b) => weight(b) - weight(a) || a.order - b.order)) {
    if (!groups.has(entry.pinyin)) groups.set(entry.pinyin, { pinyin: entry.pinyin, senses: [], order: entry.order });
    groups.get(entry.pinyin).senses.push(...entry.senses.map((s) => s.trim()).filter((s) => s !== ''));
  }
  let readings = [...groups.values()].map((group) => {
    const senses = [...new Set(group.senses)];
    // A reading with real senses shows only those; one without shows its pointers.
    const major = senses.filter((s) => !isMinor(s));
    return {
      ...group,
      senses: major.length > 0 ? major : senses,
      major: major.length,
      allVariant: senses.every(isVariant),
      words: inWords.get(`${key} ${group.pinyin.toLowerCase()}`) ?? 0,
    };
  });
  if (readings.some((r) => !r.allVariant)) readings = readings.filter((r) => !r.allVariant);
  const preferred = PREFERRED[key];
  readings.sort(
    (a, b) =>
      Number(a.major === 0) - Number(b.major === 0) ||
      Number(b.pinyin === preferred) - Number(a.pinyin === preferred) ||
      Number(isNeutral(b.pinyin)) - Number(isNeutral(a.pinyin)) ||
      Number(isCapital(a.pinyin)) - Number(isCapital(b.pinyin)) ||
      b.words - a.words ||
      b.major - a.major ||
      a.order - b.order,
  );
  const out = [];
  for (const r of readings) {
    const gloss = glossOf(r.senses);
    if (gloss) out.push({ pinyin: pinyinWithToneMarks(r.pinyin), gloss, words: r.words });
  }

  // The traditional form for Wiktionary: the one traditional character this
  // one stands for, not counting forms that are only variants.
  const traditional = new Set(
    list.filter((e) => e.simplified === key && !e.senses.every((s) => s.trim() === '' || isVariant(s))).map((e) => e.traditional),
  );
  const lookup = traditional.size === 1 ? [...traditional][0] : undefined;
  return { readings: out, lookup: lookup !== key ? lookup : undefined };
}

const table = [];
for (const [key, list] of entries) {
  const { readings, lookup } = readingsOf(key, list);
  if (readings.length === 0) continue;
  const words = readings.reduce((n, r) => n + r.words, 0);
  table.push({ key, lookup, readings, words });
}

// Rows: key, lookup form ('' for none), then pinyin and gloss per reading, tab-separated.
const rows = table.map((row) => [row.key, row.lookup ?? '', ...row.readings.flatMap((r) => [r.pinyin, r.gloss])].join('\t'));
const data = rows.join('\n');
if (/[`\\]|\$\{/.test(data)) throw new Error('table text needs escaping');

const header = `/**
 * Generated by scripts/build-hanzi-table.mjs; do not edit by hand.
 *
 * Every single-character entry of CC-CEDICT, release ${date}, from
 * ${SOURCE_URL}
 * CC-CEDICT is licensed under the Creative Commons Attribution-ShareAlike 4.0
 * International License, https://creativecommons.org/licenses/by-sa/4.0/
 * (CEDICT copyright (C) 1997, 1998 Paul Andrew Denisowski; published by MDBG).
 *
 * One row per character (${table.length} rows), fields separated by tabs: the character,
 * its traditional form when that differs and is unambiguous (else empty), then
 * pinyin and gloss for each reading, commonest first.
 */
`;
writeFileSync(OUT, `${header}export default \`${data}\`;\n`);
const bytes = Buffer.byteLength(readFileSync(OUT));
console.log(`${table.length} characters, ${bytes} bytes → ${OUT}`);

if (process.env.SHOW) {
  for (const ch of process.env.SHOW) {
    const row = table.find((r) => r.key === ch);
    console.log(ch, row ? `${row.lookup ?? ''} | ${row.readings.map((r) => `${r.pinyin}(${r.words}) ${r.gloss}`).join(' || ')}` : '-');
  }
}
