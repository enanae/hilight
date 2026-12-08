#!/usr/bin/env node
/**
 * Builds the word-family files of the vocabulary panel's family tree (story
 * V6) from a Wiktextract export of English Wiktionary (https://kaikki.org,
 * one JSON object per line), into public/families/<language>.json.gz.
 *
 *   node tools/build-families.mjs <language> <kaikki-export.jsonl> [<ordbokene-article.json.gz>]
 *
 * Spanish and other languages written with an alphabet ("root" families):
 * a word's family is the words built from the same dictionary word. A word is
 * built from another when its structured etymology says so ({{af|es|des-|hacer}},
 * {{ety|es|:af|re-|hacer}}, a deverbal noun), or when that word's entry lists it
 * among its derived or related single words (a related word counts both ways, so each finds the other). Idioms (anything with a space)
 * and the word's own inflected forms are left out. Unmet relatives are ranked
 * by how often other entries point to them, as a stand-in for how common
 * they are.
 *
 * Norwegian Bokmål adds the compounds of Bokmålsordboka (the third argument,
 * https://ord.uib.no/bm/fil/article.json.gz, open data from Språkrådet and the
 * University of Bergen): a compound belongs to the family of each of its two
 * parts (rådhus: råd, hus) of at least three letters.
 *
 * Korean ("syllable" families): Sino-Korean words share a syllable when they
 * share a Hanja character read the same way (학교 學校 and 대학 大學 share 학 學).
 * Each word's Hanja comes from its entry; each character's reading and
 * meaning from the character's own entry.
 *
 * Nothing is made up: a word the export says nothing about gets no family.
 * The output is CC BY-SA 4.0, as Wiktionary is (public/families/NOTICE.txt).
 */
import { createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/** The most relatives kept per family, in rank order. A Korean syllable keeps more: the ranking there is weaker. */
const MAX_RELATIVES = 24;
const MAX_SYLLABLE_WORDS = 80;
/** A gloss longer than this is cut at a comma or a space. */
const GLOSS_MAX = 40;
/** An etymology line longer than this is left out. */
const ETYMOLOGY_MAX = 90;
/** Families smaller than this are left out: one relative is not a tree. */
const MIN_RELATIVES = 1;

const [language, input, compoundsFile] = process.argv.slice(2);

/**
 * Where a language's file would pass 1.5 MB, or fill up with rare words, it keeps less (coverage count WF1, 8 Dec):
 * Finnish and Italian drop families of one relative (fi 1.86 -> 1.37 MB, 80% -> 76% of the starter book;
 * it 1.48 -> 0.99 MB, 83% -> 75%); English keeps its 6,000 most used families with 8 relatives each
 * (8.16 -> 1.32 MB, 95% -> 69%).
 */
const LIMITS = {
  fi: { minRelatives: 2 },
  it: { minRelatives: 2 },
  en: { maxRelatives: 8, maxFamilies: 6000 },
};
const limits = { minRelatives: MIN_RELATIVES, maxRelatives: MAX_RELATIVES, maxFamilies: Infinity, ...LIMITS[language] };

/** Senses tagged like this are insults: a word with no other sense is left out of every family. */
const INSULT_TAGS = new Set(['slur', 'offensive', 'derogatory', 'ethnic']);
const isInsult = (entry) => (entry.senses ?? []).length > 0 && entry.senses.every((s) => (s.tags ?? []).some((t) => INSULT_TAGS.has(t)));
/** The parts of a compound that make a family: shorter ones ("u", "ut") are prefixes in all but name. */
const MIN_COMPOUND_PART = 3;
if (!language || !input) {
  console.error('Usage: node tools/build-families.mjs <language> <kaikki-export.jsonl>');
  process.exit(1);
}

const isSingleWord = (word) => typeof word === 'string' && /^[\p{L}\p{M}'-]+$/u.test(word) && !word.startsWith('-') && !word.endsWith('-');
const isAffix = (part) => /^-|-$/.test(part);

/** A gloss for a circle: the first sense's, without brackets, cut short. */
export function shortGloss(text) {
  const plain = String(text ?? '')
    .replace(/\([^)]*\)/g, '')
    .split(/[;:.]/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= GLOSS_MAX) return plain;
  const cut = plain.slice(0, GLOSS_MAX);
  const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return `${cut.slice(0, at > 0 ? at : GLOSS_MAX).replace(/[,\s]+$/, '')}…`;
}

/** "From Latin facere": the etymology's first step back, when it says one in a few words. */
export function etymologyLine(text) {
  const lines = String(text ?? '').split('\n').filter((line) => /^(Inherited from|From|Learned borrowing from|Borrowed from|Semi-learned borrowing from)\b/.test(line));
  const first = lines[0]?.split(/[,.;(]/)[0]?.trim();
  if (!first || first.length > ETYMOLOGY_MAX) return undefined;
  return first.replace(/^(Inherited|Learned borrowing|Borrowed|Semi-learned borrowing) from/, 'From');
}

/** The parts a structured etymology builds the word from, in this language, or null: ["des-", "hacer"]. */
export function partsOf(templates, lang) {
  for (const t of templates ?? []) {
    const args = t.args ?? {};
    let parts = null;
    if (t.name === 'ety' && /^:af\b/.test(args['2'] ?? '')) parts = numbered(args, 3);
    else if (['af', 'affix', 'prefix', 'suffix', 'compound', 'confix'].includes(t.name) && args['1'] === lang) parts = numbered(args, 2);
    if (t.name === 'prefix' && parts?.[0] && !parts[0].endsWith('-')) parts[0] = `${parts[0]}-`;
    if (t.name === 'suffix' && parts?.[1] && !parts[1].startsWith('-')) parts[1] = `-${parts[1]}`;
    if (!parts) continue;
    const clean = parts.map((p) => p.replace(/<[^>]*>/g, '').trim()).filter(Boolean);
    // A part from another language ("la:deus") is not a word of this one.
    if (clean.length >= 2 && clean.every((p) => !/^[a-z-]{2,}:/.test(p))) return clean;
  }
  return null;
}

/** The word a deverbal noun comes from ({{ety|es|:deverbal|rapar}}), or null. */
function deverbalOf(templates) {
  for (const t of templates ?? []) {
    if (t.name === 'ety' && t.args?.['2'] === ':deverbal' && isSingleWord(t.args['3'])) return t.args['3'];
  }
  return null;
}

function numbered(args, from) {
  const parts = [];
  for (let i = from; args[String(i)] !== undefined; i++) parts.push(String(args[String(i)]));
  return parts;
}

/**
 * Whether two words share the stem of either: "hacer" and "deshacer" do, "vann"
 * and "sjø" do not. Accents aside, and with Spanish's stressed ie and ue read
 * as the e and o they alternate with ("diente" and "dentista").
 */
export function sharesStem(a, b) {
  const plain = (word) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ie/g, 'e').replace(/ue/g, 'o');
  const [x, y] = [plain(a), plain(b)];
  const sx = stemOf(x);
  const sy = stemOf(y);
  return (sx !== null && y.includes(sx)) || (sy !== null && x.includes(sy));
}

/** The stem shared by a family, when it is sure: the base without a verb ending or a final vowel, at least three letters. */
export function stemOf(base) {
  const stem = base.replace(/(ar|er|ir|ír|o|a|e)$/u, '');
  return stem.length >= 3 ? stem : base.length >= 3 ? base : null;
}

/** Languages whose Wiktionary lists mark the stressed vowel (молоко́), which the headwords and the app's word keys do not. */
const STRESS_MARKED = new Set(['ru', 'uk', 'be']);

/**
 * A line of the export without stress marks (the combining acute and grave accents), in a language that writes them
 * only as a reading aid. Without this, 26,205 of Russian's 28,400 derived words never matched a headword (WF1, 8 Dec).
 */
function withoutStressMarks(line) {
  return STRESS_MARKED.has(language) ? line.replace(/[̀́]/g, '') : line;
}

async function* entries(path) {
  const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line) continue;
    const entry = JSON.parse(withoutStressMarks(line));
    if (entry.lang_code === language) yield entry;
  }
}

/** The words of an entry's list (derived, related) that are single words. */
const singles = (list) => (list ?? []).map((item) => item.word).filter(isSingleWord);

async function buildRoots() {
  const info = new Map(); // word -> { g, e, p }
  const forms = new Map(); // word -> Set of its inflected forms
  const links = new Map(); // base -> Set of words built from it
  const pointedTo = new Map(); // word -> how many entries point to it
  const affixes = new Map();
  const senses = new Map(); // word -> its number of senses
  const point = (word) => pointedTo.set(word, (pointedTo.get(word) ?? 0) + 1);
  const link = (base, word) => {
    if (base === word || !isSingleWord(base) || !isSingleWord(word)) return;
    if (!links.has(base)) links.set(base, new Set());
    links.get(base).add(word);
  };
  for await (const entry of entries(input)) {
    const word = entry.word;
    const gloss = entry.senses?.find((s) => s.glosses?.length && !(s.tags ?? []).includes('form-of'))?.glosses?.at(-1);
    if (entry.pos === 'prefix' || entry.pos === 'suffix') {
      if (gloss && !affixes.has(word)) affixes.set(word, shortGloss(gloss));
      continue;
    }
    if (!isSingleWord(word) || isInsult(entry)) continue;
    const isFormOf = (entry.senses ?? []).every((s) => (s.tags ?? []).includes('form-of') || s.form_of);
    if (isFormOf) continue;
    const known = info.get(word) ?? {};
    if (!known.g && gloss) known.g = shortGloss(gloss);
    if (!known.e) known.e = etymologyLine(entry.etymology_text);
    const parts = partsOf(entry.etymology_templates, language);
    if (parts && !known.p) {
      known.p = parts;
      const bases = parts.filter((p) => !isAffix(p));
      if (bases.length === 1) link(bases[0], word);
    }
    const deverbal = deverbalOf(entry.etymology_templates);
    if (deverbal) link(deverbal, word);
    info.set(word, known);
    for (const derived of singles(entry.derived)) {
      link(word, derived);
      point(derived);
    }
    // "Related terms" can be related in meaning only (vann: sjø): kept when they share the word's stem.
    for (const related of singles(entry.related)) {
      if (sharesStem(word, related)) link(word, related);
      point(related);
    }
    senses.set(word, Math.max(senses.get(word) ?? 0, entry.senses?.length ?? 0));
    if (!forms.has(word)) forms.set(word, new Set());
    for (const form of entry.forms ?? []) if (form.form) forms.get(word).add(form.form);
    for (const part of parts ?? []) point(part);
  }

  if (compoundsFile) {
    for (const [compound, parts] of readCompounds(compoundsFile)) {
      const known = info.get(compound) ?? {};
      if (!known.p) known.p = parts;
      info.set(compound, known);
      for (const part of parts) {
        if ([...part].length < MIN_COMPOUND_PART) continue;
        if (!info.has(part)) info.set(part, {});
        link(part, compound);
      }
    }
  }

  // A word's root: the base it is built from, else itself.
  const roots = {};
  const families = {};
  const rank = (word) => (pointedTo.get(word) ?? 0) * 4 + (senses.get(word) ?? 0) + (info.get(word)?.g ? 1 : 0);
  for (const [base, built] of links) {
    if (!info.has(base)) continue;
    const own = forms.get(base) ?? new Set();
    const relatives = [...built].filter((w) => info.has(w) && !own.has(w)).sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));
    if (relatives.length < limits.minRelatives) continue;
    families[base] = relatives.slice(0, limits.maxRelatives);
  }
  if (Object.keys(families).length > limits.maxFamilies) {
    const kept = new Set(Object.keys(families).sort((a, b) => rank(b) - rank(a) || a.localeCompare(b)).slice(0, limits.maxFamilies));
    for (const base of Object.keys(families)) if (!kept.has(base)) delete families[base];
  }
  for (const [base, relatives] of Object.entries(families)) {
    for (const word of relatives) {
      // A word's root is the base its own parts name (rehacer: re- + hacer); else, of two bases, the one with the larger family.
      const named = (info.get(word)?.p ?? []).filter((part) => families[part]);
      if (named.length > 0) {
        if (named.includes(base) && (!named.includes(roots[word]) || families[roots[word]].length < relatives.length)) roots[word] = base;
        continue;
      }
      const current = roots[word];
      if (!current || (families[current]?.length ?? 0) < relatives.length) roots[word] = base;
    }
  }
  const used = new Set(Object.keys(families));
  for (const relatives of Object.values(families)) relatives.forEach((w) => used.add(w));
  const words = {};
  for (const word of [...used].sort()) {
    const known = info.get(word);
    if (!known) continue;
    const row = {};
    if (known.g) row.g = known.g;
    if (known.e && families[word]) row.e = known.e;
    if (known.p) row.p = known.p;
    words[word] = row;
  }
  const stems = {};
  for (const base of Object.keys(families)) {
    const stem = stemOf(base);
    if (stem) stems[base] = stem;
  }
  const usedAffixes = {};
  for (const row of Object.values(words)) for (const part of row.p ?? []) if (isAffix(part) && affixes.has(part)) usedAffixes[part] = affixes.get(part);
  return { format: 1, language, kind: 'roots', words, families, roots, stems, affixes: usedAffixes };
}

/** Bokmålsordboka's compounds: each lemma split into its first and last part ("rådhus": ["råd", "hus"]). */
function* readCompounds(path) {
  const articles = JSON.parse(gunzipSync(readFileSync(path)).toString('utf8'));
  for (const article of Object.values(articles)) {
    for (const lemma of article.lemmas ?? []) {
      const { lemma: word, initial_lexeme: first, final_lexeme: last } = lemma;
      if (isSingleWord(word) && isSingleWord(first) && isSingleWord(last) && first + last === word) yield [word, [first, last]];
    }
  }
}

/** Whether `hanja` writes the Hangul word syllable by syllable, all in Hanja ("歎息" for "탄식"). */
function isHanjaSpelling(word, hanja) {
  return typeof hanja === 'string' && [...hanja].length === [...word].length && /^\p{Script=Han}+$/u.test(hanja) && /^\p{Script=Hangul}+$/u.test(word);
}

async function buildSyllables() {
  const info = new Map(); // word -> { g, h }
  // Words that also have an entry without Hanja: a native word written the same ("우리", we; 牛李 is another word), so which one the book means is unknown.
  const native = new Set();
  const hanja = {};
  const pointedTo = new Map();
  const senses = new Map();
  const listedWithHanja = new Map(); // word -> Hanja, from the Hanja pages' lists
  for await (const entry of entries(input)) {
    const word = entry.word;
    if (entry.pos === 'character') {
      // {{ko-hanja|meaning|reading}}, with the reading after an initial ㄹ/ㄴ change as a fourth argument, or named "hangeul": the last one given.
      const args = entry.head_templates?.find((t) => t.name.startsWith('ko-hanja'))?.args ?? {};
      const reading = [args['4'], args['3'], args['2'], args.hangeul].find((value) => value && /^\p{Script=Hangul}$/u.test(value));
      const meanings = (entry.senses ?? []).map((s) => /“([^”]+)”/.exec(s.glosses?.join(' ') ?? '')?.[1]).filter(Boolean);
      const gloss = [...new Set(meanings.map(shortGloss))].slice(0, 2).join(', ');
      if (reading && gloss && !hanja[word]) hanja[word] = [reading, shortGloss(gloss)];
      for (const derived of singles(entry.derived)) pointedTo.set(derived, (pointedTo.get(derived) ?? 0) + 1);
      // A Hanja's page lists words written with it, each with its Hanja ("탄식", 歎息): some have no page of their own.
      for (const item of [...(entry.derived ?? []), ...(entry.senses ?? []).flatMap((sense) => sense.derived ?? [])]) {
        const listed = item.word;
        if (isSingleWord(listed) && isHanjaSpelling(listed, item.alt) && !listedWithHanja.has(listed)) listedWithHanja.set(listed, item.alt);
      }
      continue;
    }
    if (!isSingleWord(word) || entry.pos === 'name') continue;
    const written = entry.forms?.find((f) => (f.tags ?? []).includes('hanja'))?.form ?? entry.head_templates?.find((t) => t.args?.hanja)?.args?.hanja;
    const gloss = entry.senses?.find((s) => s.glosses?.length)?.glosses?.at(-1);
    const isFormOf = (entry.senses ?? []).every((s) => (s.tags ?? []).includes('form-of') || s.form_of);
    if (!written && !isFormOf) native.add(word);
    if (!written || [...written].length !== [...word].length || info.has(word)) continue;
    info.set(word, { g: gloss ? shortGloss(gloss) : undefined, h: written });
    senses.set(word, entry.senses?.length ?? 0);
    for (const other of [...singles(entry.derived), ...singles(entry.related), ...singles(entry.synonyms)]) pointedTo.set(other, (pointedTo.get(other) ?? 0) + 1);
  }
  for (const [word, written] of listedWithHanja) if (!info.has(word) && !native.has(word)) info.set(word, { h: written });
  for (const word of native) info.delete(word);
  const syllables = {};
  for (const [word, { h }] of info) {
    const sounds = [...word];
    [...h].forEach((char, i) => {
      if (!/\p{Script=Han}/u.test(char)) return;
      const key = `${sounds[i]}${char}`;
      const list = (syllables[key] ??= []);
      if (!list.includes(word)) list.push(word);
    });
  }
  const rank = (word) => (pointedTo.get(word) ?? 0) * 4 + (senses.get(word) ?? 0) - [...word].length;
  const kept = {};
  const used = new Set();
  for (const [key, members] of Object.entries(syllables)) {
    if (members.length < MIN_RELATIVES + 1) continue;
    kept[key] = members.sort((a, b) => rank(b) - rank(a) || a.localeCompare(b)).slice(0, MAX_SYLLABLE_WORDS);
    kept[key].forEach((w) => used.add(w));
  }
  const words = {};
  for (const word of [...used].sort()) {
    const { g, h } = info.get(word);
    words[word] = g ? { g, h } : { h };
  }
  const usedHanja = {};
  for (const key of Object.keys(kept)) {
    const char = [...key][1];
    if (hanja[char]) usedHanja[char] = hanja[char];
  }
  return { format: 1, language, kind: 'syllables', words, syllables: kept, hanja: usedHanja };
}

const data = language === 'ko' ? await buildSyllables() : await buildRoots();
const out = join(ROOT, 'public', 'families', `${language}.json.gz`);
mkdirSync(dirname(out), { recursive: true });
const zipped = gzipSync(JSON.stringify(data), { level: 9 });
writeFileSync(out, zipped);
const count = Object.keys(data.families ?? data.syllables).length;
console.log(`${language}: ${count} families, ${Object.keys(data.words).length} words, ${(zipped.length / 1024).toFixed(0)} KB -> ${out}`);
