/**
 * English definitions of Korean words that neither English Wiktionary nor the Korean Learners' Dictionary has, from
 * Kengdic, the open Korean-English dictionary started by Joe Speigle at ezcorean.com (MPL 2.0 or LGPL 2.0 or later;
 * HiLight takes it under the MPL 2.0). Ane, 15 Dec 2026: 천운 "heaven's luck" showed "good", read off the sentence's
 * translation, and 부지하다 "to barely keep (one's life)" showed "No definition found": both dictionaries lack them.
 *
 * Kengdic is uneven, so only its hand-written rows are taken, cleaned and checked (no definition beats a wrong one):
 *  - Rows from "engdic" are left out. They were made by turning an English-Korean dictionary around and are often
 *    wrong for the Korean word (보여주다 "approve", 헌옷 "schmear").
 *  - A row whose Hanja does not read as the word is left out (중장기 given as 重裝備, which is 중장비).
 *  - A definition that is a name alone ("Gordon"), holds Korean letters, or talks to the reader ("your lips feel dry")
 *    is left out; "sth" and "sb" are written out.
 *
 * Writes src/dictionary/glosses/glosses-ko-kengdic.txt (word, part of speech, then up to three definitions; see
 * src/dictionary/word-glosses.ts).
 *
 *   git clone --depth 1 https://github.com/garfieldnate/kengdic /tmp/keng/a
 *   git clone --depth 1 https://github.com/spellcheck-ko/korean-dict-nikl-krdict /tmp/krd/a
 *   curl -o /tmp/ko.jsonl https://kaikki.org/dictionary/Korean/kaikki.org-dictionary-Korean.jsonl
 *   node tools/build-korean-kengdic-glosses.mjs /tmp/keng/a/kengdic.tsv /tmp/krd/a /tmp/ko.jsonl
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { learnerEntries } from './build-korean-learner-glosses.mjs';

const OUT = 'src/dictionary/glosses/glosses-ko-kengdic.txt';
const MOST_SENSES = 3;
const HANGUL_WORD = /^[가-힣]{2,}$/u;
const HAN = /\p{Script=Han}/u;

/** Each Hanja's readings, from the learners' dictionary's words written in Hanja (校閱 교열: 校 교, 閱 열). */
export function hanjaReadings(entries) {
  const readings = new Map();
  for (const { word, origin } of entries) {
    const hanja = (origin ?? '').replace(/\s*하다$/u, '').replace(/\s+/gu, '');
    const hangul = word.replace(/하다$/u, '');
    if (!hanja || [...hanja].length !== [...hangul].length || ![...hanja].every((c) => HAN.test(c))) continue;
    [...hanja].forEach((c, i) => {
      const set = readings.get(c) ?? new Set();
      set.add([...hangul][i]);
      readings.set(c, set);
    });
  }
  return readings;
}

/** Whether a Hanja spelling reads as the Hangul word, where the readings know its characters (天運: 천운). */
export function readsAs(hanja, word, readings) {
  const characters = [...hanja.replace(/하다$|하$/u, '')].filter((c) => HAN.test(c) || /[가-힣]/u.test(c));
  const syllables = [...word];
  if (characters.length > syllables.length) return false;
  return characters.every((c, i) => {
    if (!HAN.test(c)) return c === syllables[i];
    const known = readings.get(c);
    return !known || [syllables[i], ...insideSpellings(syllables[i])].some((s) => known.has(s));
  });
}

/** Korean's initial-sound rule backwards: a syllable at a word's start may be spelled otherwise inside one (역 is 력; 여 is 녀 or 려; 노 is 로). */
function insideSpellings(syllable) {
  const code = syllable.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return [];
  const initial = Math.floor(code / 588);
  const rest = code % 588;
  // Initials: ㄴ 2, ㄹ 5, ㅇ 11.
  const others = initial === 11 ? [2, 5] : initial === 2 ? [5] : [];
  return others.map((other) => String.fromCharCode(0xac00 + other * 588 + rest));
}

/** A definition as the app shows it, or null when it is not one to show. */
export function cleanDefinition(text) {
  let gloss = text
    .replace(/`/gu, "'")
    .replace(/\bsth\b\.?/gu, 'something')
    .replace(/\b(?:sb|s\.o\.)(?=\W|$)\.?/gu, 'someone')
    .replace(/\s+([,;)])/gu, '$1')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/[,;.\s]+$/u, '');
  if (!gloss || /[가-힣ㄱ-ㆎ]|\p{Script=Han}/u.test(gloss)) return null;
  if (/\b(?:you|your)\b/iu.test(gloss)) return null;
  // A name alone ("Gordon", "Romeo"): the app shows names as names.
  if (/^(?:[A-Z][\p{Ll}'-]*\s?)+$/u.test(gloss)) return null;
  // A sentence's capital at the start ("Tourist area"), unless the word after it has one too ("Incheon International").
  if (/^[A-Z][a-z]+(?:\s[a-z]|$|[,;])/u.test(gloss)) gloss = gloss[0].toLowerCase() + gloss.slice(1);
  // The same words twice ("mid- to long-term, mid- to long-term").
  const pieces = [...new Set(gloss.split(/,\s*/u))];
  return pieces.join(', ');
}

/**
 * Whether Kengdic knows two different words spelled this way, so that its definition may be the other one's: the rows
 * are spelled with different Hanja (도가 道家 and 都家), or two hand-written rows share no word (마이크로 "micro" and
 * "with a microphone"). Such a word is left out.
 */
export function twoMeanings(rows, kept, definitions) {
  const hanja = new Set(rows.flatMap((row) => row.hanja));
  if (hanja.size > 1) return true;
  if (definitions.length < 2) return false;
  const words = definitions.map((d) => new Set(d.toLowerCase().match(/\p{L}{3,}/gu) ?? []));
  return words.some((a, i) => words.some((b, j) => j > i && ![...a].some((w) => b.has(w))));
}

/** The word's part of speech, where its ending and definition show it: "Verb" for 부지하다 "to endure"; else ''. */
function partOfSpeechOf(word, definitions) {
  if (!word.endsWith('다')) return '';
  if (definitions.every((d) => /^to be\b/u.test(d))) return 'Adjective';
  if (definitions.every((d) => /^(?:to|be)\b/u.test(d))) return 'Verb';
  return '';
}

// Run as a script (not when another tool imports the helpers).
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) build(...process.argv.slice(2));

function build(kengdicFile, dictionaryFolder, kaikkiFile) {
  if (!kengdicFile || !dictionaryFolder || !kaikkiFile) throw new Error('usage: node tools/build-korean-kengdic-glosses.mjs <kengdic.tsv> <krdict xml folder> <kaikki ko.jsonl>');
  const onWiktionary = new Set();
  for (const line of readFileSync(kaikkiFile, 'utf8').split('\n')) if (line) onWiktionary.add(JSON.parse(line).word);
  const entries = [...learnerEntries(dictionaryFolder)];
  const inLearners = new Set(entries.map((entry) => entry.word));
  const readings = hanjaReadings(entries);

  // Every row of each word, to see which words Kengdic knows two meanings of.
  const rows = new Map();
  for (const row of readFileSync(kengdicFile, 'utf8').split('\n').slice(1)) {
    const [, surface = '', hanja = '', gloss = '', , , source = ''] = row.split('\t');
    const word = surface.trim();
    if (!HANGUL_WORD.test(word) || onWiktionary.has(word) || inLearners.has(word)) continue;
    const spellings = hanja.split(',').map((h) => h.trim()).filter((h) => readsAs(h, word, readings));
    const list = rows.get(word) ?? [];
    list.push({ hanja: spellings, wrongHanja: hanja.trim() !== '' && spellings.length === 0, gloss, handWritten: source !== '' && !source.startsWith('engdic') });
    rows.set(word, list);
  }

  const lines = new Map();
  const left = { engdic: 0, hanja: 0, definition: 0, twoMeanings: 0 };
  for (const [word, list] of rows) {
    const kept = list.filter((row) => row.handWritten && !row.wrongHanja && row.gloss);
    if (kept.length === 0) {
      if (list.some((row) => row.wrongHanja)) left.hanja++;
      else left.engdic++;
      continue;
    }
    const definitions = [...new Set(kept.map((row) => cleanDefinition(row.gloss)).filter(Boolean))].slice(0, MOST_SENSES);
    if (definitions.length === 0) {
      left.definition++;
      continue;
    }
    if (twoMeanings(list, kept, definitions)) {
      left.twoMeanings++;
      continue;
    }
    lines.set(word, definitions);
  }

  const header = [
    "# Korean words neither English Wiktionary nor the Korean Learners' Dictionary has, with English from Kengdic, the open",
    '# Korean-English dictionary by Joe Speigle and its contributors (https://github.com/garfieldnate/kengdic), used under the',
    '# Mozilla Public License 2.0 (https://www.mozilla.org/MPL/2.0/). Hand-written rows only, cleaned: built by',
    '# tools/build-korean-kengdic-glosses.mjs.',
  ];
  const body = [...lines].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([word, definitions]) => [word, partOfSpeechOf(word, definitions), ...definitions].join('\t'));
  writeFileSync(OUT, `${[...header, ...body].join('\n')}\n`);
  console.log(`${body.length} words; left out: ${JSON.stringify(left)}`);
}
