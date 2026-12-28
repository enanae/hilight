/**
 * The reader's word corrections (see text/corrections.ts), kept in
 * localStorage per language. Every change is handed to the tokenizer and
 * bumps wordSplitting, which splits the open section again, and shows an
 * undo toast.
 */
import { signal } from '@preact/signals';
import { isLocalStorage, readStored, writeStored } from '../storage';
import { isEmpty, keepsCase, printedName, setCorrections, type Corrections } from '../text/corrections';
// Not the tokenizer itself: this module is in the start page's first download (main.tsx), the word splitter is not.
import { normalizeWord } from '../text/normalize-word';
import { setSkippedWords } from '../text/skipped-words';
import { needsLanguagePack } from '../languages/words';
import { ignoredForms, ignoredInEveryForm, ignoreInEveryForm, stopIgnoringForms } from '../vocab/ignored-words';
import { levelForms } from '../vocab/level-forms';
import { allNotForMe, notForMeVersion, setNotForMe } from '../vocab/not-for-me';
import { openSettingsAt, showUndo, wordSplitting, type MessagePlace, type WordContext } from './state';

const CORRECTIONS_KEY = 'hilight-corrections';

/** One stored correction, as Settings lists it and removeCorrection takes it. */
export type Correction =
  | { kind: 'join'; text: string }
  | { kind: 'split'; text: string; parts: string[] }
  | { kind: 'form'; printed: string; form: string; at?: readonly [before: string, after: string] }
  | { kind: 'name'; text: string };

const NONE: Corrections = { joins: [], splits: [], forms: [], names: [] };

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** A language's corrections from storage, dropping anything malformed. */
function parseCorrections(value: unknown): Corrections {
  if (typeof value !== 'object' || value === null) return NONE;
  const { joins, splits, forms, names } = value as Record<string, unknown>;
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
  // Stored before names existed: no names.
  const result: Corrections = { joins: list(joins).filter(isText), splits: [], forms: [], names: list(names).filter(isText) };
  for (const item of list(splits)) {
    const { text, parts } = (item ?? {}) as Record<string, unknown>;
    if (isText(text) && Array.isArray(parts) && parts.length > 1 && parts.every(isText) && parts.join('') === text) {
      result.splits.push({ text, parts: [...parts] });
    }
  }
  for (const item of list(forms)) {
    const { printed, form, at } = (item ?? {}) as Record<string, unknown>;
    if (!isText(printed) || !isText(form)) continue;
    // Only here (story FX4): the words right before and after, '' at the edge of a block.
    if (Array.isArray(at) && at.length === 2 && at.every((x) => typeof x === 'string')) result.forms.push({ printed, form, at: [at[0] as string, at[1] as string] });
    else result.forms.push({ printed, form });
  }
  return result;
}

/**
 * Records keyed by language have no prototype, so that a key such as
 * "constructor" or "__proto__" is an entry like any other and a language
 * without one reads as undefined.
 */
function byLanguage(): Record<string, Corrections> {
  return Object.create(null) as Record<string, Corrections>;
}

/** Every language's corrections as stored or as a backup holds them, dropping anything malformed and languages left with none. */
export function parseAllCorrections(value: unknown): Record<string, Corrections> {
  const result = byLanguage();
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return result;
  for (const [language, entry] of Object.entries(value)) {
    const corrections = parseCorrections(entry);
    if (!isEmpty(corrections)) result[language] = corrections;
  }
  return result;
}

function storedCorrections(): Record<string, Corrections> {
  try {
    return parseAllCorrections(JSON.parse(readStored(CORRECTIONS_KEY) ?? '{}'));
  } catch {
    return byLanguage();
  }
}

/** Each language's corrections; a language not listed has none. */
export const corrections = signal<Readonly<Record<string, Corrections>>>(byLanguage());

function splittingChanged(language: string, texts?: readonly string[]): void {
  wordSplitting.value = texts ? { count: wordSplitting.value.count + 1, language, texts } : { count: wordSplitting.value.count + 1, language };
}

/** The printed texts a language's corrections are about. */
function correctedTexts(corrections: Corrections | undefined): Set<string> {
  if (!corrections) return new Set();
  return new Set([...corrections.joins, ...corrections.splits.map((split) => split.text), ...corrections.forms.map((form) => form.printed), ...corrections.names]);
}

/** The texts whose corrections differ between two versions: only blocks that hold them are split again. */
function changedTexts(before: Corrections | undefined, after: Corrections | undefined): string[] {
  const a = correctedTexts(before);
  const b = correctedTexts(after);
  const changed = [...a].filter((text) => !b.has(text) || JSON.stringify(entryOf(before!, text)) !== JSON.stringify(entryOf(after!, text)));
  return [...changed, ...[...b].filter((text) => !a.has(text))];
}

function entryOf(corrections: Corrections, text: string): unknown {
  return [corrections.joins.includes(text), corrections.splits.find((split) => split.text === text), corrections.forms.filter((form) => form.printed === text), corrections.names.includes(text)];
}

/** Show these corrections: each language that changed is handed to the tokenizer and its text split again. */
function follow(all: Record<string, Corrections>): void {
  const before = corrections.value;
  corrections.value = all;
  for (const language of new Set([...Object.keys(before), ...Object.keys(all)])) {
    if (JSON.stringify(before[language]) === JSON.stringify(all[language])) continue;
    setCorrections(language, all[language] ?? null);
    splittingChanged(language, changedTexts(before[language], all[language]));
  }
}

follow(storedCorrections());

/** The words ignored in every form, by language, as last handed to the tokenizer. */
const ignoredShown = new Map<string, ReadonlySet<string>>();
const NO_WORDS: ReadonlySet<string> = new Set();

/** Hand a language's ignored words and their forms to the tokenizer, and split again the text that holds one that changed. */
function followIgnored(language: string): void {
  const shown = ignoredShown.get(language) ?? NO_WORDS;
  const now = ignoredForms(language);
  const changed = [...[...shown].filter((word) => !now.has(word)), ...[...now].filter((word) => !shown.has(word))];
  if (changed.length === 0) return;
  ignoredShown.set(language, now);
  setSkippedWords(language, now);
  splittingChanged(language, changed);
}

notForMeVersion.subscribe(() => {
  for (const language of new Set([...ignoredShown.keys(), ...Object.keys(allNotForMe())])) followIgnored(language);
});
// The forms of an ignored word are known once the language's table of forms is in, or a word was looked up.
levelForms.subscribe((language, words, all) => {
  if (ignoredShown.has(language) && (all || words.some(ignoredInEveryForm(language)))) followIgnored(language);
});

/** Show what is stored now, for a change made in another tab. */
function refreshCorrections(): void {
  follow(storedCorrections());
}

// A correction made in another tab.
window.addEventListener('storage', (event) => {
  if (isLocalStorage(event.storageArea) && (event.key === CORRECTIONS_KEY || event.key === null)) refreshCorrections();
});

export function correctionsOf(language: string): Corrections {
  return corrections.value[language] ?? NONE;
}

/** Open Settings at "When something looks wrong", where the word corrections are. */
export function openCorrectionSettings(): void {
  openSettingsAt({ page: 'edits' });
}

function toList({ joins, splits, forms, names }: Corrections): Correction[] {
  return [
    ...joins.map((text): Correction => ({ kind: 'join', text })),
    ...splits.map(({ text, parts }): Correction => ({ kind: 'split', text, parts })),
    ...forms.map(({ printed, form, at }): Correction => (at ? { kind: 'form', printed, form, at } : { kind: 'form', printed, form })),
    ...names.map((text): Correction => ({ kind: 'name', text })),
  ];
}

function fromList(list: Correction[]): Corrections {
  const result: Corrections = { joins: [], splits: [], forms: [], names: [] };
  for (const c of list) {
    if (c.kind === 'join') result.joins.push(c.text);
    else if (c.kind === 'split') result.splits.push({ text: c.text, parts: c.parts });
    else if (c.kind === 'form') result.forms.push(c.at ? { printed: c.printed, form: c.form, at: c.at } : { printed: c.printed, form: c.form });
    else result.names.push(c.text);
  }
  return result;
}

/** A language's corrections as a list: joins, then splits, then forms, then names. */
export function correctionList(language: string): Correction[] {
  return toList(correctionsOf(language));
}

/** "骆闻舟 is treated as one word", "대학생이 is split into 대학생 + 이", "팔을 is looked up as 팔", "albus is marked as a name". */
export function describeCorrection(correction: Correction): string {
  switch (correction.kind) {
    case 'join':
      return `${correction.text} is treated as one word`;
    case 'split':
      return `${correction.text} is split into ${correction.parts.join(' + ')}`;
    case 'form':
      return `${correction.printed} is looked up as ${correction.form}${correction.at ? ` in “${placeText(correction.printed, correction.at)}”` : ''}`;
    case 'name':
      return `${correction.text} is ignored`;
  }
}

/** A form's place as the reader reads it: the word between its two neighbours ("noche fue una"). */
function placeText(printed: string, [before, after]: readonly [string, string]): string {
  return [before, printed, after].filter(Boolean).join(' ');
}

/** What one action did to a language's corrections: the items it took out, then the ones it put in. */
interface Edit {
  removed: Correction[];
  added: Correction[];
}

/** Tells corrections apart, parts and form included. */
const identity = (c: Correction): string => `${c.kind}:${describeCorrection(c)}`;
/**
 * What a correction is about: a join and a split of the same text exclude each other, as do two forms of one word.
 * A name stands beside a join of the same text (a joined name).
 */
const subject = (c: Correction): string =>
  c.kind === 'form' ? `form:${c.printed}${c.at ? `\n${c.at[0]}\n${c.at[1]}` : ''}` : c.kind === 'name' ? `name:${c.text}` : `text:${c.text}`;

/**
 * Apply an edit to a list. An added item replaces any item about the same
 * text; when `restoring` (an undo puts back what its action removed), it is
 * left out instead if something about the same text is there now.
 */
function applyEdit(current: Corrections, { removed, added }: Edit, restoring: boolean): Corrections {
  const gone = new Set(removed.map(identity));
  let list = toList(current).filter((c) => !gone.has(identity(c)));
  for (const item of added) {
    const taken = list.some((c) => subject(c) === subject(item));
    if (taken && restoring) continue;
    list = [...list.filter((c) => subject(c) !== subject(item)), item];
  }
  return fromList(list);
}

/**
 * Apply an edit to what is stored now, which another tab may have changed,
 * keep the result, and show it.
 */
function store(language: string, edit: Edit, restoring = false): void {
  storeEach([[language, edit]], restoring);
}

/** store() for several languages at once. */
function storeEach(edits: [language: string, edit: Edit][], restoring: boolean): void {
  const all = storedCorrections();
  for (const [language, edit] of edits) {
    const next = applyEdit(all[language] ?? NONE, edit, restoring);
    if (isEmpty(next)) delete all[language];
    else all[language] = next;
  }
  // Not kept when storage is refused: the correction holds until the page is closed.
  writeStored(CORRECTIONS_KEY, JSON.stringify(all));
  follow(all);
}

/**
 * Add corrections from a backup (see parseAllCorrections) to the stored ones,
 * language by language: each restored item replaces a stored one about the
 * same text, as a new correction does, and nothing is removed.
 */
export function mergeCorrections(restored: Readonly<Record<string, Corrections>>): void {
  const edits = Object.entries(restored).map(([language, list]): [string, Edit] => [language, { removed: [], added: toList(list) }]);
  if (edits.length > 0) storeEach(edits, false);
}

/** How many corrections there are in all, for the notice of a restore. */
export function countCorrections(all: Readonly<Record<string, Corrections>>): number {
  return Object.values(all).reduce((sum, list) => sum + toList(list).length, 0);
}

/**
 * Make the edit and offer an undo that reverses only it: what it added goes, what it removed comes back. The message
 * names the word first, then what happened to it ("骆闻舟: one word"), short enough for the panel's top row (MA2).
 */
function change(language: string, edit: Edit, message: string, quiet = false, at?: { place: MessagePlace; key: string }): void {
  store(language, edit);
  if (!quiet) showUndo(message, async () => store(language, { removed: edit.added, added: edit.removed }, true), at);
}

/**
 * Make printed text one word. A shorter join inside it is replaced; a split of the same text is undone instead.
 * `quiet` leaves out the undo toast, for joins made from a list that shows them with Remove,
 * so that the undo toast of an earlier correction stays (see joinName).
 */
export function joinWords(language: string, text: string, { quiet = false } = {}): void {
  const joined = normalizeWord(text, language);
  if (!joined) return;
  const current = correctionList(language);
  const message = `${joined} is now one word`;
  const split = current.find((c) => c.kind === 'split' && c.text === joined);
  if (split) {
    change(language, { removed: [split], added: [] }, message, quiet);
    return;
  }
  const inside = current.filter((c) => c.kind === 'join' && joined.includes(c.text));
  change(language, { removed: inside, added: [{ kind: 'join', text: joined }] }, message, quiet);
}

/**
 * Make each printed text one word, for words the reader marked as one where the pack splits them (marked-without-pack.ts).
 * The reader's own corrections of the same text stay, a split included; listed in Settings, each can be removed there.
 */
export function keepAsOneWord(language: string, texts: readonly string[]): void {
  const about = new Set(correctionList(language).flatMap((c) => (c.kind === 'join' || c.kind === 'split' ? [c.text] : [])));
  const joined = new Set(texts.map((text) => normalizeWord(text, language)).filter((text) => text !== '' && !about.has(text)));
  if (joined.size > 0) store(language, { removed: [], added: [...joined].map((text): Correction => ({ kind: 'join', text })) });
}

/** Make a printed word several words; the parts must join to it. Splitting a stored join removes the join instead. */
export function splitWord(language: string, text: string, parts: string[]): void {
  const whole = normalizeWord(text, language);
  const pieces = parts.map((part) => normalizeWord(part, language)).filter(Boolean);
  if (pieces.length < 2 || pieces.join('') !== whole) return;
  const current = correctionList(language);
  const join = current.find((c) => c.kind === 'join' && c.text === whole);
  if (join) {
    change(language, { removed: [join], added: [] }, `${whole} is no longer one word`);
    return;
  }
  const replaced = current.filter((c) => c.kind === 'split' && c.text === whole);
  change(language, { removed: replaced, added: [{ kind: 'split', text: whole, parts: pieces }] }, `${whole}: split into ${pieces.join(' + ')}`);
}

/**
 * Save and look a printed word up under a form the reader typed or picked; the printed word itself, or nothing,
 * removes the form. `at` (story FX4): only between these two words (as printed; '' at the edge of a block), else
 * everywhere.
 */
export function setDictionaryForm(
  language: string,
  printed: string,
  form: string,
  { itself = false, at }: { itself?: boolean; at?: readonly [before: string, after: string] } = {},
): void {
  const word = normalizeWord(printed, language);
  const lemma = normalizeWord(form, language);
  if (!word) return;
  const place = at ? ([normalizeWord(at[0], language), normalizeWord(at[1], language)] as const) : undefined;
  const samePlace = (c: Extract<Correction, { kind: 'form' }>) => (place ? c.at?.[0] === place[0] && c.at?.[1] === place[1] : !c.at);
  const existing = correctionList(language).find((c): c is Extract<Correction, { kind: 'form' }> => c.kind === 'form' && c.printed === word && samePlace(c));
  const removed = existing ? [existing] : [];
  const where = place ? ' here' : '';
  const make = (to: string): Correction => (place ? { kind: 'form', printed: word, form: to, at: place } : { kind: 'form', printed: word, form: to });
  // Chosen over the other dictionary forms a table of forms gives: the word keeps a status of its own (src/vocab/level-forms.ts).
  if (itself && lemma === word) {
    if (existing?.form === word) return;
    change(language, { removed, added: [make(word)] }, place ? `${word} is now looked up as it is written, but only here` : `${word} now has its own level`);
    return;
  }
  if (!lemma || lemma === word) {
    if (existing) change(language, { removed, added: [] }, `${word}: not looked up as ${existing.form}${where}`);
    return;
  }
  if (existing?.form === lemma) return;
  change(language, { removed, added: [make(lemma)] }, `${word}: looked up as ${lemma}${where}`);
}

/**
 * A dictionary form already chosen, moved to another reach: from this sentence to every time the word is printed, or
 * back (promise A-012: changing "Change it for" after picking a form changed nothing). One change, one Undo.
 */
export function moveDictionaryForm(
  language: string,
  printed: string,
  form: string,
  from: readonly [before: string, after: string] | undefined,
  to: readonly [before: string, after: string] | undefined,
): void {
  const word = normalizeWord(printed, language);
  const lemma = normalizeWord(form, language);
  if (!word || !lemma) return;
  const placeOf = (at: typeof from) => (at ? ([normalizeWord(at[0], language), normalizeWord(at[1], language)] as const) : undefined);
  const fromPlace = placeOf(from);
  const toPlace = placeOf(to);
  const at = (c: Extract<Correction, { kind: 'form' }>, place: typeof fromPlace) => (place ? c.at?.[0] === place[0] && c.at?.[1] === place[1] : !c.at);
  const forms = correctionList(language).filter((c): c is Extract<Correction, { kind: 'form' }> => c.kind === 'form' && c.printed === word);
  const removed = forms.filter((c) => at(c, fromPlace) || at(c, toPlace));
  const added: Correction = toPlace ? { kind: 'form', printed: word, form: lemma, at: toPlace } : { kind: 'form', printed: word, form: lemma };
  change(language, { removed, added: [added] }, toPlace ? `${word}: looked up as ${lemma} here` : `${word}: looked up as ${lemma} every time`);
}

/** The popup's Undo of the correction a word came from; the message says which kind is gone. */
export function removeCorrection(language: string, correction: Correction): void {
  const message =
    correction.kind === 'join'
      ? `${correction.text} is no longer one word`
      : correction.kind === 'split'
        ? `${correction.text} is no longer split`
        : correction.kind === 'form'
          ? `${correction.printed}: not looked up as ${correction.form}${correction.at ? ' here' : ''}`
          : `${correction.text} is no longer ignored`;
  change(language, { removed: [correction], added: [] }, message);
}

/**
 * Settings' Remove: several corrections as one change, with one undo that
 * brings them all back; the message names the first one's text ("Removed word
 * correction for 骆闻舟" for a name stored with its join, the name first).
 */
export function removeCorrections(language: string, corrections: Correction[]): void {
  const [first] = corrections;
  if (!first) return;
  // Said in Settings under the list the row left (MA4).
  change(language, { removed: corrections, added: [] }, `Removed word correction for ${first.kind === 'form' ? first.printed : first.text}`, false, {
    place: 'corrections',
    key: language,
  });
}

/**
 * The text a word is kept under as a name: as printed when it has a capital
 * letter (story NM1: Rosa is a name, rosa the colour stays a word); else its
 * key when the printed word starts with it (Korean 해리는, key 해리: 해리, which
 * covers 해리가 too), else the normalised printed word, so that an analyser's
 * guess at another dictionary word for a name never makes that word a name.
 */
export function nameText(language: string, printed: string, key: string): string {
  const exact = printedName(printed);
  if (keepsCase(exact)) return exact;
  const word = normalizeWord(printed, language);
  return key !== '' && word.startsWith(key) ? key : word;
}

/** The stored names that make a word a name: its key, its normalised printed form, its printed form with its capital (NM1). */
function namesOf(language: string, printed: string, key: string): string[] {
  const word = normalizeWord(printed, language);
  const exact = printedName(printed);
  return correctionsOf(language).names.filter((name) => (keepsCase(name) ? name === exact : name === key || name === word));
}

/**
 * Whether a word known only by its key (the sorting pile's words) is a name: a name with its capital counts for every
 * case of it here, as the key has none.
 */
export function isNameKey(language: string, key: string): boolean {
  return correctionsOf(language).names.some((name) => name === key || (keepsCase(name) && normalizeWord(name, language) === key));
}

/** Whether a word (printed form and key) is a stored name. */
export function isName(language: string, printed: string, key: string): boolean {
  return namesOf(language, printed, key).length > 0;
}

/** A name as the reader sees it: as printed ("Albus") when that is what is stored, else as stored ("해리"). */
export function shownName(language: string, printed: string, name: string): string {
  return !keepsCase(name) && normalizeWord(printed, language) === name ? printed.trim() : name;
}

/** Whether the word pressed is ignored: this spelling of it as a name, or the word in every form. */
export function isIgnoredHere(language: string, printed: string, key: string): boolean {
  return isName(language, printed, key) || ignoredInEveryForm(language)(key);
}

/** Whether a word of Sort, known only by its key, is ignored: as a name, whatever its capitals, or in every form. */
export function ignoredInSort(language: string): (key: string) => boolean {
  const inEveryForm = ignoredInEveryForm(language);
  return (key) => isNameKey(language, key) || inEveryForm(key);
}

/**
 * Ignore on the word pressed (one Ignore, Ane, 6 Dec). A name (`looksLikeAName`: by the sentence, app/name-guess.ts, or
 * by the rest of the book, isMostlyName) is ignored only as it is printed, and any other word in every form (Ane, 28 Dec
 * 2026), also where it has a capital only as the first word of a sentence. In a language whose analyser gives the dictionary words (해리는, 해리), each word is kept as a name, which also
 * helps to divide the text. No message: the panel goes on to the next word.
 */
export function ignoreWord(language: string, printed: string, key: string, looksLikeAName: boolean): void {
  if (needsLanguagePack(language) || (looksLikeAName && keepsCase(printed))) addName(language, printed, key, { quiet: true });
  else ignoreInEveryForm(language, [key]);
}

/** Stop ignoring on the word pressed, however it was ignored, with an Undo. */
export function stopIgnoring(language: string, printed: string, key: string): void {
  if (isName(language, printed, key)) {
    removeName(language, printed, key);
    return;
  }
  const words = stopIgnoringForms(language, [key]);
  showUndo(`${printed.trim()} is no longer ignored`, async () => setNotForMe(language, words, true));
}

/** Ignore a word, kept as a name with its capital (one Ignore, Ane 6 Dec): "Albus: Ignored". */
export function addName(language: string, printed: string, key: string, { quiet = false } = {}): void {
  const name = nameText(language, printed, key);
  if (!name || isName(language, printed, key)) return;
  change(language, { removed: [], added: [{ kind: 'name', text: name }] }, `${shownName(language, printed, name)}: Ignored`, quiet);
}

/**
 * The word is no longer a name, whichever of its forms made it one. A name of several words made one word to be a
 * name (see addNameRun) goes back to its words too (story NM5).
 */
export function removeName(language: string, printed: string, key: string, { quiet = false } = {}): void {
  const names = namesOf(language, printed, key);
  const first = names[0];
  if (first === undefined) return;
  const removed = names.map((text): Correction => ({ kind: 'name', text }));
  const joined = normalizeWord(printed, language);
  if (/\s/u.test(joined) && correctionsOf(language).joins.includes(joined)) removed.push({ kind: 'join', text: joined });
  change(language, { removed, added: [] }, `${shownName(language, printed, first)} is no longer ignored`, quiet);
}

/**
 * Words printed one after the other (Tomás Ruiz, 山田太郎) kept as one name: one word, and a name with its capitals
 * (stories NM3 and NM4). A split of the same text or a shorter join inside it gives way, as in joinWords.
 */
export function addNameRun(language: string, printed: string, { quiet = false } = {}): void {
  const joined = normalizeWord(printed, language);
  const name = nameText(language, printed, joined);
  if (!joined || !name) return;
  const current = correctionList(language);
  const removed = current.filter((c) => (c.kind === 'split' && c.text === joined) || (c.kind === 'join' && joined.includes(c.text) && c.text !== joined));
  const added: Correction[] = [];
  if (!current.some((c) => c.kind === 'join' && c.text === joined)) added.push({ kind: 'join', text: joined });
  if (!current.some((c) => c.kind === 'name' && c.text === name)) added.push({ kind: 'name', text: name });
  if (removed.length === 0 && added.length === 0) return;
  change(language, { removed, added }, `${shownName(language, printed, name)}: Ignored`, quiet);
}

/**
 * Mark each of `texts` as a name (one word, not vocabulary), in one change and
 * without an undo toast: the names found in a book, listed in Settings with a
 * way to cross each one out (FixPage.tsx).
 */
export function joinNames(language: string, texts: readonly string[]): void {
  const current = correctionList(language);
  const has = (kind: 'join' | 'name', text: string) => current.some((c) => c.kind === kind && c.text === text);
  const added: Correction[] = [];
  for (const text of new Set(texts.map((t) => normalizeWord(t, language)).filter(Boolean))) {
    if (!has('join', text)) added.push({ kind: 'join', text });
    if (!has('name', text)) added.push({ kind: 'name', text });
  }
  if (added.length > 0) change(language, { removed: [], added }, '', true);
}

/** A name found in a book crossed out: it is no longer one word nor a name. No undo toast: tapping it again gives it back. */
export function unjoinName(language: string, text: string): void {
  const word = normalizeWord(text, language);
  const removed = correctionList(language).filter((c) => (c.kind === 'join' || c.kind === 'name') && c.text === word);
  if (removed.length > 0) change(language, { removed, added: [] }, '', true);
}

/**
 * The stored correction a tapped word came from: a join equal to the word, a
 * form for the word, or a split that has the word as a part with the other
 * parts printed right around it. Null when there is none.
 */
export function correctionBehind(language: string, context: WordContext): Correction | null {
  // Names are left out: WordFix offers to undo them on their own.
  const { joins, splits, forms } = correctionsOf(language);
  const word = normalizeWord(context.printed, language);
  if (joins.includes(word)) return { kind: 'join', text: word };
  // A form for this place (story FX4) before one for everywhere.
  const before = normalizeWord(context.previous?.printed ?? '', language);
  const after = normalizeWord(context.next?.printed ?? '', language);
  const form = forms.find((f) => f.printed === word && f.at?.[0] === before && f.at?.[1] === after) ?? forms.find((f) => f.printed === word && !f.at);
  if (form) return { kind: 'form', ...form };
  const textBefore = normalizeWord(context.before, language);
  const textAfter = normalizeWord(context.after, language);
  for (const split of splits) {
    for (const [i, part] of split.parts.entries()) {
      if (part !== word) continue;
      const head = split.parts.slice(0, i).join('');
      const tail = split.parts.slice(i + 1).join('');
      // A space next to the word means it was printed apart, not cut from a longer word.
      const fitsBefore = head === '' || (!/\s$/u.test(context.before) && textBefore.endsWith(head));
      const fitsAfter = tail === '' || (!/^\s/u.test(context.after) && textAfter.startsWith(tail));
      if (fitsBefore && fitsAfter) return { kind: 'split', ...split };
    }
  }
  return null;
}

/**
 * Names of several words that hold both ordinary words of the language and words it doesn't have ("Ginny Ahora", from
 * a book that left out a full stop) go back to their words: the ordinary words are words again, and each other word
 * stays ignored as a name of its own. The names an earlier version guessed glued ordinary words onto names (Ane,
 * 13 Dec 2026; see nameRun in text/name-guess.ts). A name with one of the language's `linking` words inside (Terrenos
 * de Hogwarts) is left as it is: there, both kinds may stand in one name. Returns the ordinary words given back, as stored, with an Undo for all of it.
 */
export function splitMixedNames(language: string, isOrdinary: (word: string) => boolean, linking: ReadonlySet<string>): string[] {
  const current = correctionList(language);
  const removed: Correction[] = [];
  const added: Correction[] = [];
  const givenBack: string[] = [];
  const kept: string[] = [];
  const names: string[] = [];
  for (const name of correctionsOf(language).names) {
    const words = name.split(/\s+/u).filter((word) => word !== '');
    if (words.length < 2 || words.some((word) => linking.has(word.toLowerCase()))) continue;
    const ordinary = words.filter(isOrdinary);
    if (ordinary.length === 0 || ordinary.length === words.length) continue;
    const joined = normalizeWord(name, language);
    removed.push({ kind: 'name', text: name }, ...current.filter((c) => c.kind === 'join' && c.text === joined));
    for (const word of words.filter((word) => !isOrdinary(word))) {
      if (!added.some((c) => c.kind === 'name' && c.text === word)) added.push({ kind: 'name', text: word });
      kept.push(word);
    }
    givenBack.push(...ordinary);
    names.push(name);
  }
  if (givenBack.length === 0) return [];
  change(language, { removed, added }, givenBackMessage(givenBack, kept, names), false, { place: 'what-changed', key: `${language}-names-split` });
  return givenBack;
}

const quoted = (words: readonly string[]) => words.slice(0, 3).map((word) => `“${word}”`).join(', ');

/** Which ordinary words were ignored as part of a name, and are not any more. */
function givenBackMessage(givenBack: readonly string[], kept: readonly string[], names: readonly string[]): string {
  if (givenBack.length === 1 && kept.length === 1) {
    return `“${givenBack[0]}” was ignored as part of the name “${names[0]}”. It is no longer ignored, and “${kept[0]}” still is.`;
  }
  const one = givenBack.length === 1;
  const oneName = names.length === 1;
  return `${one ? '1 ordinary word was' : `${givenBack.length} ordinary words were`} ignored as part of ${oneName ? 'a name' : 'names'} (${quoted(givenBack)}). ${one ? 'It is' : 'They are'} no longer ignored, and the rest of ${oneName ? 'the name' : 'each name'} still is.`;
}
