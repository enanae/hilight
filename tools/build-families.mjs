#!/usr/bin/env node
/**
 * Builds the word-family files of the vocabulary panel's family tree (story
 * V6) from a Wiktextract export of English Wiktionary (https://kaikki.org,
 * one JSON object per line), into public/families/<language>.json.gz.
 *
 *   node tools/build-families.mjs <language> <kaikki-export.jsonl> [<ordbokene-article.json.gz> | <krdict xml folder>]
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
 * Korean also takes the Hanja of the Korean Learners' Dictionary (the third argument: its XML folder, see
 * tools/build-korean-usual-senses.mjs), for the words Wiktionary gives none: about 8,000 words, among them most of
 * the 1,300 words in 적 的 "-ic" (기초적 基礎的 "basic"; Ane, 14 Dec 2026, it had no family). A word met early by learners
 * comes first in its families. A word Wiktionary also has an entry without Hanja for takes the dictionary's Hanja only
 * when every one of the dictionary's entries for it is Sino-Korean (보통 普通 "usually"; not 배, which is also native).
 * Native Korean words, which have no Hanja (구름, cloud), get "root" families
 * like the alphabetic languages: the words their entry lists as derived from
 * them (먹구름, 비구름), and the words whose structured etymology names them as
 * a part ({{com|ko|비|구름}}).
 *
 * Arabic ("letters" families, story WF4): the words of one root, as Wiktionary
 * groups them in its categories "Arabic terms belonging to the root ك ت ب". An
 * entry names its root in its root box ({{ar-rootbox}}, {{ar-root}},
 * {{etymon|ar|:root|…}}); a page that names one root only in its categories
 * takes that one (see categoryRoots for why not more). A word whose entry names no root takes
 * the root of the word it is a form of or made from (كاتب, active participle
 * of كَتَبَ; the verb وَقَّتَ from the noun وَقْت), but only when its letters fit
 * that root (src/families/root-letters.ts). A word Wiktionary files under two
 * roots equally is left out: a wrong root is worse than none.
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
import { ARABIC_MARKS } from '../src/text/arabic-marks.ts';
import { fitsRoot } from '../src/families/root-letters.ts';
import { shortGloss } from './family-gloss.mjs';
import { PARTNER_LANGUAGES, verbPartners } from './verb-partners.mjs';
import { PART_OF_SPEECH, definitionOf as learnerDefinition, learnerEntries } from './build-korean-learner-glosses.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/** The most relatives kept per family, in rank order. A Korean syllable keeps more: the ranking there is weaker. */
const MAX_RELATIVES = 24;
const MAX_SYLLABLE_WORDS = 80;
/** An etymology line longer than this is left out. */
const ETYMOLOGY_MAX = 90;
/** Families smaller than this are left out: one relative is not a tree. */
const MIN_RELATIVES = 1;

/** The third argument: Norwegian, Bokmålsordboka's articles; Korean, the Learners' Dictionary's XML folder. */
const [language, input, compoundsFile] = process.argv.slice(2);

/**
 * Where a language's file would pass 1.5 MB, or fill up with rare words, it keeps less (coverage count WF1, 8 Dec):
 * Finnish and Italian drop families of one relative (fi 1.86 -> 1.37 MB, 80% -> 76% of the starter book;
 * it 1.48 -> 0.99 MB, 83% -> 75%); English keeps its 6,000 most used families with 8 relatives each
 * (8.16 -> 1.32 MB, 95% -> 69%). German, once compounds joined their parts' families (9 Dec), keeps 10 relatives a
 * family: 1.67 -> 1.44 MB, and 71% -> 70% of the starter book's running words open a family. Finnish, whose compounds
 * made 2.85 MB, keeps its 10,000 most used families with 6 relatives each (1.45 MB; 45% -> 48% of running words).
 */
const LIMITS = {
  de: { maxRelatives: 10 },
  fi: { minRelatives: 2, maxRelatives: 6, maxFamilies: 10000 },
  it: { minRelatives: 2 },
  en: { maxRelatives: 8, maxFamilies: 6000 },
};
const limits = { minRelatives: MIN_RELATIVES, maxRelatives: MAX_RELATIVES, maxFamilies: Infinity, ...LIMITS[language] };

/** Senses tagged like this are insults: a word with no other sense is left out of every family. */
const INSULT_TAGS = new Set(['slur', 'offensive', 'derogatory', 'ethnic', 'vulgar']);
const isInsult = (entry) => (entry.senses ?? []).length > 0 && entry.senses.every((s) => (s.tags ?? []).some((t) => INSULT_TAGS.has(t)));
/** The parts of a compound that make a family: shorter ones ("u", "ut") are prefixes in all but name. */
const MIN_COMPOUND_PART = 3;
if (!language || !input) {
  console.error('Usage: node tools/build-families.mjs <language> <kaikki-export.jsonl>');
  process.exit(1);
}

/** Finnish writes an apostrophe inside words (vaa'an); elsewhere it marks an elided phrase (d'accordo, th'other), which is not a word of its own. */
const APOSTROPHE_IN_WORDS = new Set(['fi']);
const isSingleWord = (word) =>
  typeof word === 'string' &&
  /^[\p{L}\p{M}'-]+$/u.test(word) &&
  !word.startsWith('-') &&
  !word.endsWith('-') &&
  (APOSTROPHE_IN_WORDS.has(language) || !word.includes("'"));
const isAffix = (part) => /^-|-$/.test(part);

/** Entries that are not words a family is built from: names of people and places, letters, symbols. */
const NOT_WORDS = new Set(['name', 'character', 'letter', 'symbol', 'punct', 'romanization']);

/**
 * Glosses that point to another word instead of defining this one: a spelling or inflected form of it, a contraction
 * (desta: de + esta), an Italian verb with its pronoun attached ("compound of fare and mi"), a letter's name.
 * A word with nothing but these is left out of every family (quality check WF3, 8 Dec).
 */
const POINTER_GLOSS = /^(?:[\w-]+ )*(?:form|spelling|plural|inflection|degree|participle|misspelling|initialism|abbreviation|acronym|clipping|contraction|compound) of\b|^only used in\b|^the \w+ letter of\b/i;
/** "Synonym of X": the definition is X's own. */
const SYNONYM_GLOSS = /^synonym of ([^\s,;:(]+)/i;

/**
 * Verbs with a pronoun attached, which Wiktionary lists as entries of their own: Italian legarsi, amarli,
 * Portuguese fazê-lo. They are the same verb, not a relative.
 */
const VERB_WITH_PRONOUN = {
  it: /\p{L}{3,}[aei]r(?:si|mi|ti|ci|vi|lo|la|li|le|ne|gli|glie\p{L}*|[cmstv]el[aeio])$/u,
  pt: /-(?:[lmnst]?[oa]s?|me|te|se|lhes?|nos|vos)$/u,
};
const isVerbWithPronoun = (word) => VERB_WITH_PRONOUN[language]?.test(word) ?? false;

/** Inflectional endings that Wiktionary sometimes lists as parts: German superlatives (freudigst, from freudig + -st). */
const INFLECTION_PARTS = { de: new Set(['-st', '-ste']) };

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
    const clean = parts
      .map((p) => p.replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?(<\/ref>|$)/g, '').replace(/<[^>]*>/g, '').trim())
      .filter(Boolean);
    // A part from another language ("la:deus") is not a word of this one; a part with a book citation in it (Polish -unekBoryś, Wiesław (2005)…) is not a part.
    if (clean.length >= 2 && clean.every((p) => !/^[a-z-]{2,}:/.test(p) && isPart(p))) return clean;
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

/** A part as a word or an affix: letters, with a hyphen at either end, and short. */
const isPart = (part) => part.length <= 30 && /^-?[\p{L}\p{M}' ]+-?$/u.test(part);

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

/** What an entry defines: its first real gloss, else the word its gloss names as a synonym, else nothing (a pointer only). */
function definitionOf(entry) {
  let synonymOf;
  for (const sense of entry.senses ?? []) {
    if ((sense.tags ?? []).includes('form-of') || sense.form_of) continue;
    const gloss = sense.glosses?.at(-1);
    if (!gloss || POINTER_GLOSS.test(gloss)) continue;
    const synonym = SYNONYM_GLOSS.exec(gloss);
    if (synonym) {
      synonymOf ??= synonym[1];
      continue;
    }
    return { gloss };
  }
  return synonymOf ? { synonymOf } : null;
}

/** An entry's own key among a word's homographs: Wiktionary numbers each etymology ("Etymology 2"). */
const etymologyKey = (entry) => `${entry.word}\u0000${entry.etymology_number ?? 0}`;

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
  const synonymOf = new Map(); // word -> the word its gloss names as a synonym
  // Words spelt the same with different origins (Dutch laag "low" and laag "layer"): only the etymology with the most senses gives the word its gloss and its family.
  const sensesOfEtymology = new Map();
  for await (const entry of entries(input)) {
    if (NOT_WORDS.has(entry.pos) || !isSingleWord(entry.word) || !definitionOf(entry)) continue;
    const key = etymologyKey(entry);
    sensesOfEtymology.set(key, (sensesOfEtymology.get(key) ?? 0) + (entry.senses?.length ?? 0));
  }
  const mainEtymology = new Map(); // word -> its main etymology's key
  for (const [key, count] of sensesOfEtymology) {
    const word = key.split('\u0000')[0];
    const current = mainEtymology.get(word);
    if (!current || count > sensesOfEtymology.get(current)) mainEtymology.set(word, key);
  }

  for await (const entry of entries(input)) {
    const word = entry.word;
    if (entry.pos === 'prefix' || entry.pos === 'suffix') {
      const gloss = definitionOf(entry)?.gloss;
      if (gloss && !affixes.has(word)) affixes.set(word, shortGloss(gloss));
      continue;
    }
    if (NOT_WORDS.has(entry.pos) || !isSingleWord(word) || isInsult(entry) || isVerbWithPronoun(word)) continue;
    const definition = definitionOf(entry);
    if (!definition) continue;
    if (mainEtymology.get(word) !== etymologyKey(entry)) continue;
    const gloss = definition.gloss;
    if (definition.synonymOf && !synonymOf.has(word)) synonymOf.set(word, definition.synonymOf);
    const known = info.get(word) ?? {};
    if (!known.g && gloss) known.g = shortGloss(gloss);
    if (!known.e) known.e = etymologyLine(entry.etymology_text);
    const parts = partsOf(entry.etymology_templates, language);
    if (parts && !known.p) {
      known.p = parts;
      const bases = parts.filter((p) => !isAffix(p));
      // A compound belongs to the family of each of its words (sothöna, "coot": sot "soot" and höna "hen"), as
      // Norwegian's compounds from Bokmålsordboka do. Before 9 Dec only a word with one base was linked, so the
      // compounds that make most of a Germanic family were lost: höna, morgon and tårta had no family at all.
      if (bases.length === 1) link(bases[0], word);
      else for (const base of bases) if ([...base].length >= MIN_COMPOUND_PART) link(base, word);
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

  // "Synonym of X": a word with no definition of its own takes X's; a word whose synonym has none is left out.
  for (const [word, target] of synonymOf) {
    const known = info.get(word);
    if (!known || known.g) continue;
    const targetGloss = info.get(target)?.g;
    if (targetGloss) known.g = targetGloss;
    else info.delete(word);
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
    const ownParts = info.get(base).p ?? [];
    const isInflection = (w) => (info.get(w)?.p ?? []).some((part) => INFLECTION_PARTS[language]?.has(part));
    // A compound's own parts are its bases, not words built from it (Wettstreit: Wette, Streit), whether its entry names them or only spells them.
    const isOwnPart = (w) => {
      const stem = w.toLowerCase().replace(/e$/, '');
      return ownParts.includes(w) || (w.length < base.length && stem.length >= 3 && base.toLowerCase().includes(stem));
    };
    const relatives = [...built].filter((w) => info.has(w) && !own.has(w) && !isOwnPart(w) && !isInflection(w)).sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));
    // A root of one letter is a letter's name more often than a word (Russian я, о).
    if (relatives.length < limits.minRelatives || [...base].length < 2) continue;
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

/**
 * The words a Korean entry's etymology says it is built from: the parts of {{com}}/{{af}} ("늙은이" from 늙— + —은),
 * {{ko-compound-verb}} (돌아가다: 돌 + 가다) and a stem that {{ko-l}} links to. A verb or adjective stem ("늙—", "짚-")
 * stands for its dictionary form (늙다); an ending or suffix ("-쟁이", "—은") is no word of its own. A part with its
 * Hanja ("겁(怯)") gives the Hanja too.
 */
function koreanParts(entry) {
  const parts = [];
  const add = (raw, stemOnly = false) => {
    if (typeof raw !== 'string') return;
    const hanja = /\((\p{Script=Han}+)\)$/u.exec(raw)?.[1];
    let part = raw.replace(/\(.*\)$/u, '').trim();
    if (/^[-—–]/u.test(part)) return;
    const stem = /[-—–]$/u.test(part);
    if (stemOnly && !stem) return;
    if (stem) part = `${part.replace(/[-—–]+$/u, '')}다`;
    if (!/^\p{Script=Hangul}+$/u.test(part)) return;
    parts.push({ word: part, hanja: hanja && [...hanja].length === [...part].length ? hanja : undefined });
  };
  for (const t of entry.etymology_templates ?? []) {
    const args = t.args ?? {};
    if (['com', 'compound', 'af', 'affix'].includes(t.name) && args['1'] === 'ko') for (const key of ['2', '3', '4', '5']) add(args[key]);
    else if (t.name === 'ko-compound-verb') {
      add(`${args['1'] ?? ''}-`);
      add(args['3']);
    } else if (t.name === 'ko-l') add(args['1'], true);
  }
  return parts;
}

/** Whether `hanja` writes the Hangul word syllable by syllable, all in Hanja ("歎息" for "탄식"). */
function isHanjaSpelling(word, hanja) {
  return typeof hanja === 'string' && [...hanja].length === [...word].length && /^\p{Script=Han}+$/u.test(hanja) && /^\p{Script=Hangul}+$/u.test(word);
}

/**
 * The first of a word's Hanja spellings where the dictionaries give two (번역 飜譯/翻譯, the second a simpler form of
 * the first): a word with two was left without Hanja, and so without a family.
 */
function firstSpelling(hanja) {
  return typeof hanja === 'string' ? hanja.split('/')[0].trim() : hanja;
}

/** How far up its families a word comes for the learner level the Learners' Dictionary gives it. */
const LEVEL_RANK = { 초급: 30, 중급: 20, 고급: 10 };
const LEARNER_LEVELS = ['초급', '중급', '고급', '없음'];

/**
 * The Learners' Dictionary's words written all in Hanja, syllable by syllable, each with its Hanja, its first English
 * and the earliest level a learner meets it at. A spelling with entries of different Hanja met as early (면 面, 綿 met
 * later is fine) is left out: which one the book means is unknown.
 */
function learnerHanja(folder) {
  const byWord = new Map();
  for (const entry of learnerEntries(folder)) {
    if (entry.unit !== '단어') continue;
    const origin = firstSpelling(entry.origin);
    const list = byWord.get(entry.word) ?? [];
    list.push({ ...entry, origin, sino: isHanjaSpelling(entry.word, origin) });
    byWord.set(entry.word, list);
  }
  const found = new Map();
  for (const [word, all] of byWord) {
    const entries = all.filter((entry) => entry.sino);
    if (entries.length === 0) continue;
    const level = (entry) => LEARNER_LEVELS.indexOf(entry.level);
    const earliest = Math.min(...entries.map(level));
    const first = entries.filter((entry) => level(entry) === earliest);
    if (new Set(first.map((entry) => entry.origin)).size > 1) continue;
    const sense = first[0].senses[0];
    const g = sense ? shortGloss(learnerDefinition(sense, PART_OF_SPEECH[first[0].partOfSpeech])) : undefined;
    // Every entry Sino-Korean: a word Wiktionary also has an entry without Hanja for (보통 普通 "usually") is this one.
    found.set(word, { h: first[0].origin, g, level: first[0].level, allSino: entries.length === all.length });
  }
  return found;
}

async function buildSyllables() {
  const info = new Map(); // word -> { g, h }
  // Words that also have an entry without Hanja: a native word written the same ("우리", we; 牛李 is another word), so which one the book means is unknown.
  const native = new Set();
  const hanja = {};
  const pointedTo = new Map();
  const senses = new Map();
  const listedWithHanja = new Map(); // word -> Hanja, from the Hanja pages' lists
  const glossOf = new Map(); // every single word with an entry -> its short meaning
  const builtFrom = new Map(); // native root -> the words built from it
  const mixedParts = new Map(); // a word that begins with a part written in Hanja (겁쟁이: 겁 怯) -> that part
  const addBuilt = (root, word) => {
    if (root === word || !/^\p{Script=Hangul}+$/u.test(root) || !/^\p{Script=Hangul}+$/u.test(word)) return;
    const list = builtFrom.get(root) ?? new Set();
    list.add(word);
    builtFrom.set(root, list);
  };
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
    const written = firstSpelling(entry.forms?.find((f) => (f.tags ?? []).includes('hanja'))?.form ?? entry.head_templates?.find((t) => t.args?.hanja)?.args?.hanja);
    const gloss = entry.senses?.find((s) => s.glosses?.length)?.glosses?.at(-1);
    const isFormOf = (entry.senses ?? []).every((s) => (s.tags ?? []).includes('form-of') || s.form_of);
    if (!written && !isFormOf) native.add(word);
    if (!isFormOf && !isInsult(entry) && gloss && !glossOf.has(word) && !POINTER_GLOSS.test(gloss)) glossOf.set(word, shortGloss(gloss));
    if (!isFormOf) {
      for (const derived of singles(entry.derived)) addBuilt(word, derived);
      for (const part of koreanParts(entry)) {
        // A part written with Hanja at the start of a mixed word (겁(怯) + -쟁이): the word shares that syllable's family,
        // and not the family of a native word that sounds the same (외 外 "outside" is not 외 "cucumber").
        if (!part.hanja) addBuilt(part.word, word);
        else if (word.startsWith(part.word) && !mixedParts.has(word)) mixedParts.set(word, part);
      }
    }
    if (!written || [...written].length !== [...word].length || info.has(word)) continue;
    info.set(word, { g: gloss ? shortGloss(gloss) : undefined, h: written });
    senses.set(word, entry.senses?.length ?? 0);
    for (const other of [...singles(entry.derived), ...singles(entry.related), ...singles(entry.synonyms)]) pointedTo.set(other, (pointedTo.get(other) ?? 0) + 1);
  }
  for (const [word, written] of listedWithHanja) if (!info.has(word) && !native.has(word)) info.set(word, { h: written });
  for (const word of native) info.delete(word);
  // The Learners' Dictionary's Hanja, for words Wiktionary writes with none: never for a word it has a native entry for.
  const learners = compoundsFile ? learnerHanja(compoundsFile) : new Map();
  for (const [word, learner] of learners) {
    // Where Wiktionary has several words of this spelling, it keeps the first; the dictionary's earliest is the usual
    // one (면 面 "side", not 綿 "cotton", as korean-usual-senses.txt has it).
    const kept = info.get(word);
    if (kept && kept.h !== learner.h && /^\p{Script=Han}+$/u.test(kept.h)) info.set(word, { g: learner.g, h: learner.h });
    if (info.has(word) || (native.has(word) && !learner.allSino) || listedWithHanja.has(word) || mixedParts.has(word)) continue;
    info.set(word, { g: glossOf.get(word) ?? learner.g, h: learner.h });
  }
  // Its spelling with that part in Hanja (怯쟁이), as its own etymology writes it: the part may have homographs (간단 簡單/間斷).
  const mixed = new Map();
  for (const [word, part] of mixedParts) {
    if (info.has(word) || listedWithHanja.has(word)) continue;
    mixed.set(word, part.hanja + word.slice(part.word.length));
    info.set(word, { g: glossOf.get(word), h: mixed.get(word) });
  }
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
  const rank = (word) => (pointedTo.get(word) ?? 0) * 4 + (senses.get(word) ?? 0) - [...word].length + (LEVEL_RANK[learners.get(word)?.level] ?? 0);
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
  // Native words: a root with an entry of its own and no Hanja, and the words with an entry built from it.
  const families = {};
  const roots = {};
  for (const [root, built] of [...builtFrom].sort(([a], [b]) => a.localeCompare(b))) {
    // A word written partly in Hanja (외할머니: 外할머니) belongs both to its Hanja syllable's family and to its native part's.
    const writtenInHanja = (w) => info.has(w) && !mixed.has(w);
    if (!native.has(root) || writtenInHanja(root) || !glossOf.has(root)) continue;
    // A word written with Hanja (물질 物質) is Sino-Korean, not built from the native word that sounds like its syllable.
    const members = [...built].filter((w) => glossOf.has(w) && !writtenInHanja(w) && !listedWithHanja.has(w));
    if (members.length < MIN_RELATIVES) continue;
    families[root] = members.sort((a, b) => rank(b) - rank(a) || [...a].length - [...b].length || a.localeCompare(b)).slice(0, MAX_RELATIVES);
  }
  for (const [root, members] of Object.entries(families)) {
    for (const w of [root, ...members]) if (!words[w]) words[w] = { g: glossOf.get(w) };
    // A word built from two roots (먹구름: 먹, 구름) is found from the first; a root keeps its own family.
    for (const w of members) if (!families[w] && !roots[w]) roots[w] = root;
  }
  return { format: 1, language, kind: 'syllables', words, syllables: kept, hanja: usedHanja, native: { families, roots } };
}

/** A root as Wiktionary names it: three to five Arabic letters with a space between ("ك ت ب"). */
const ROOT_NAME = /^[\u0621-\u064A](?: [\u0621-\u064A]){2,4}$/u;
const ROOT_CATEGORY = 'Arabic terms belonging to the root ';
/** Senses not to take a circle's gloss from: an old or rare sense is seldom the one a reader meets. */
const OLD_SENSE = new Set(['historical', 'obsolete', 'archaic', 'rare', 'dated', 'Classical']);
/** Glosses that name another word the entry is a form of: "active participle of كَتَبَ", "plural of كِتَاب". */
const FORM_OF_GLOSS = /^(?:[\w-]+ )*(?:participle|noun|form|plural|feminine|singulative|collective|diminutive|elative|adjective|verb) of ([\u0600-\u06FF]+)/u;

const arabicKey = (word) => String(word ?? '').replace(ARABIC_MARKS, '').trim();

/**
 * The roots an Arabic entry names in its own templates, which stand in the entry's etymology and so belong to it:
 * the root box ({{ar-rootbox}}) says the entry's root; failing that {{etymon|ar|:root|…}}, then {{ar-root}}, which the
 * etymology's prose also uses for roots it only compares (وقت: root box و ق ت, "compare و ق ط").
 */
function templateRoots(entry) {
  const templates = [...(entry.etymology_templates ?? []), ...(entry.head_templates ?? [])];
  const named = (test, read) => cleanRoots(new Set(templates.filter(test).map((t) => read(t.args ?? {})).filter(Boolean)));
  for (const roots of [
    named((t) => t.name === 'ar-rootbox', (args) => args['1']),
    named((t) => t.name === 'etymon' && t.args?.['2'] === ':root', (args) => args['3']?.replace(/<.*$/u, '')),
    named((t) => t.name === 'ar-root', (args) => args['1']),
  ]) {
    if (roots.length > 0) return roots;
  }
  return [];
}

/**
 * The roots of the categories "Arabic terms belonging to the root …". Wiktionary puts a page in them; the export
 * hands each to one of the page's senses by a guess, often the wrong entry's (قال "to say" got ق ي ل, the root of
 * قال "to nap"), so they count only for a page that names one root in all.
 */
function categoryRoots(entry) {
  const roots = new Set();
  for (const sense of entry.senses ?? []) {
    for (const category of sense.categories ?? []) {
      const name = typeof category === 'string' ? category : category?.name;
      if (name?.startsWith(ROOT_CATEGORY)) roots.add(name.slice(ROOT_CATEGORY.length));
    }
  }
  return cleanRoots(roots);
}

const cleanRoots = (roots) => [...roots].map((root) => root.trim().replace(/\s+/gu, ' ')).filter((root) => ROOT_NAME.test(root));

/**
 * A circle's gloss: the first sense that is neither a form of another word nor old, its first gloss; of a list
 * ("to mark on a surface, to write, to inscribe"), the first item of three words or fewer ("to write").
 */
function arabicGloss(entry) {
  for (const sense of entry.senses ?? []) {
    const tags = sense.tags ?? [];
    if (tags.includes('form-of') || sense.form_of || tags.some((t) => OLD_SENSE.has(t))) continue;
    const gloss = sense.glosses?.[0];
    if (!gloss || POINTER_GLOSS.test(gloss) || FORM_OF_GLOSS.test(gloss) || /\bspelling of\b/u.test(gloss)) continue;
    const items = gloss.replace(/\([^)]*\)/gu, '').split(/[,;]/u).map((item) => item.trim()).filter(Boolean);
    return shortGloss(items.find((item) => item.split(/\s+/u).length <= 3) ?? items[0] ?? gloss);
  }
  return undefined;
}

/** The single root with the most senses behind it, or null when two roots tie (Wiktionary can't tell them apart). */
function clearRoot(counts) {
  const ranked = [...(counts ?? new Map())].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0 || (ranked.length > 1 && ranked[0][1] === ranked[1][1])) return null;
  return ranked[0][0];
}

/** Long vowels and endings that a root never has in these places. */
const LONG_VOWEL = /^[اوي]$/u;
const NOT_ROOT_LETTER = /^[اىةآ]$/u;

/**
 * The root a word's own letters spell, for a word no entry gives one: a word of three letters is its root (كلب: ك ل
 * ب), and a word of four with one long vowel where a pattern puts it is its root without it (حمار: ح م ر, طريق:
 * ط ر ق, صغير: ص غ ر, حارق: ح ر ق), a feminine ة taken off first (دجاجة is not: four letters left). Null for any other shape. The
 * builder takes it only when other words already have that root, so a guess never makes a family of its own.
 */
function shapeRoot(word) {
  const letters = [...word.replace(/ة$/u, '')];
  if (letters.length === 4) {
    // Long vowels where Arabic's patterns put them: ا second (فاعل: كاتب), ا ي و third (فعال فعيل فعول: طعام صغير).
    // A و or ي second is most often a root letter or a borrowing (زورق "boat" is Persian, not ز ر ق "blue").
    const at = [letters[1] === 'ا' ? 1 : -1, LONG_VOWEL.test(letters[2]) ? 2 : -1].filter((i) => i >= 0);
    if (at.length !== 1) return null;
    letters.splice(at[0], 1);
  }
  if (letters.length !== 3 || letters.some((l) => NOT_ROOT_LETTER.test(l))) return null;
  return letters.join(' ');
}

async function buildLetterRoots() {
  const etymologies = new Map(); // word and etymology number -> { key, roots its entries' templates name, senses }
  const categorised = new Map(); // key -> Set of roots its page's categories name
  const lemmas = new Map(); // key -> { v, g, senses, verb }
  const formOf = new Map(); // key -> Set of keys it is a form of
  const pointedTo = new Map();
  const add = (map, key, value) => (map.get(key) ?? map.set(key, new Set()).get(key)).add(value);
  for await (const entry of entries(input)) {
    const key = arabicKey(entry.word);
    if (NOT_WORDS.has(entry.pos) || entry.pos === 'root' || !isSingleWord(key) || isInsult(entry)) continue;
    const senses = entry.senses?.length ?? 0;
    // A page's etymologies (Etymology 1, 2…; 1.1, 1.2 are parts of the first), each with its root and its senses.
    const group = `${key}\u0000${String(entry.etymology_number ?? 0).split('.')[0]}`;
    const etymology = etymologies.get(group) ?? etymologies.set(group, { key, roots: new Set(), senses: 0 }).get(group);
    etymology.senses += Math.max(1, senses);
    for (const root of templateRoots(entry)) etymology.roots.add(root);
    for (const root of categoryRoots(entry)) add(categorised, key, root);
    // A verb made from a noun (وَقَّتَ from وَقْت) has the noun's root.
    for (const t of entry.etymology_templates ?? []) {
      if (t.name === 'ety' && /^:(?:denominal|deverbal)$/u.test(t.args?.['2'] ?? '') && t.args['3']) add(formOf, key, arabicKey(t.args['3']));
    }
    for (const sense of entry.senses ?? []) {
      for (const target of sense.form_of ?? []) add(formOf, key, arabicKey(target.word));
      const pointer = FORM_OF_GLOSS.exec(sense.glosses?.at(-1) ?? '');
      if (pointer) add(formOf, key, arabicKey(pointer[1]));
    }
    for (const item of entry.derived ?? []) {
      const derived = arabicKey(item.word);
      if (isSingleWord(derived)) pointedTo.set(derived, (pointedTo.get(derived) ?? 0) + 1);
    }
    const gloss = arabicGloss(entry);
    const vowelled = entry.forms?.find((f) => (f.tags ?? []).includes('canonical'))?.form;
    const known = lemmas.get(key);
    // Of words spelt the same without vowels (كاتب: كَاتِب writer, كَاتَبَ to correspond), the one with the most senses.
    if (gloss && (!known || senses > known.senses)) lemmas.set(key, { v: vowelled, g: gloss, senses, verb: entry.pos === 'verb' });
  }

  // The root of the etymology with the most senses wins; an etymology naming two roots names none for sure.
  const named = new Map(); // key -> Map(root -> senses)
  for (const { key, roots: found, senses } of etymologies.values()) {
    if (found.size !== 1) continue;
    const [root] = found;
    const counts = named.get(key) ?? named.set(key, new Map()).get(key);
    counts.set(root, (counts.get(root) ?? 0) + senses);
  }
  const roots = {};
  for (const [key, counts] of named) {
    const root = clearRoot(counts);
    if (root) roots[key] = root;
  }
  for (const [key, found] of categorised) {
    const [root] = found;
    if (!named.has(key) && found.size === 1) roots[key] = root;
  }
  // Words whose entry names no root: the root of the word they are a form of, if their letters fit it. (A word's list
  // of derived terms is not used: it lists compounds and borrowings too, such as كعلبة under كلب.)
  for (const [key, others] of formOf) {
    if (roots[key] || named.has(key) || categorised.has(key)) continue;
    const found = new Set([...others].map((other) => roots[other]).filter(Boolean));
    const [root] = found;
    if (found.size === 1 && fitsRoot(key, root)) roots[key] = root;
  }

  // Words no entry gives a root (most old nouns: كلب dog, نهر river, حمار donkey, inherited from Proto-Semitic): the
  // root their letters spell, when other words already have that root. See shapeRoot.
  const known = new Set(Object.values(roots));
  for (const key of lemmas.keys()) {
    if (roots[key] || named.has(key) || categorised.has(key)) continue;
    const root = shapeRoot(key);
    if (root && known.has(root) && fitsRoot(key, root)) roots[key] = root;
  }

  const rank = (word) => (pointedTo.get(word) ?? 0) * 4 + (lemmas.get(word)?.senses ?? 0);
  const members = new Map();
  for (const [key, root] of Object.entries(roots)) if (lemmas.has(key)) add(members, root, key);
  const families = {};
  const basics = {};
  for (const [root, words] of members) {
    if (words.size < limits.minRelatives + 1) continue;
    const ranked = [...words].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));
    families[root] = ranked.slice(0, limits.maxRelatives + 1);
    // The root's plain word, for "as in كَتَبَ to write": its verb spelt with just the root's letters, else its most used word.
    const letters = root.replace(/ /gu, '');
    basics[root] = ranked.find((w) => w === letters && lemmas.get(w).verb) ?? ranked.find((w) => w === letters) ?? ranked[0];
  }
  const kept = {};
  for (const [key, root] of Object.entries(roots)) if (families[root]) kept[key] = root;
  const words = {};
  for (const word of Object.values(families).flat().sort()) {
    const { v, g } = lemmas.get(word);
    words[word] = v && v !== word ? { g, v } : { g };
  }
  return { format: 1, language, kind: 'letters', words, families, roots: kept, basics };
}

const BUILDERS = { ko: buildSyllables, ar: buildLetterRoots };
const data = await (BUILDERS[language] ?? buildRoots)();
if (PARTNER_LANGUAGES.includes(language)) Object.assign(data, await verbPartners(language, input));
const out = join(ROOT, 'public', 'families', `${language}.json.gz`);
mkdirSync(dirname(out), { recursive: true });
const zipped = gzipSync(JSON.stringify(data), { level: 9 });
writeFileSync(out, zipped);
const count = Object.keys(data.families ?? data.syllables).length + Object.keys(data.native?.families ?? {}).length;
console.log(`${language}: ${count} families, ${Object.keys(data.words).length} words, ${(zipped.length / 1024).toFixed(0)} KB -> ${out}`);
