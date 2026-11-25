/**
 * The reader's word corrections (see text/corrections.ts), kept in
 * localStorage per language. Every change is handed to the tokenizer and
 * bumps wordSplitting, which splits the open section again, and shows an
 * undo toast.
 */
import { signal } from '@preact/signals';
import { isEmpty, setCorrections, type Corrections } from '../text/corrections';
import { normalizeWord } from '../text/tokenizer';
import { showUndo, wordSplitting, type WordContext } from './state';

const CORRECTIONS_KEY = 'hilight-corrections';

/** One stored correction, as Settings lists it and removeCorrection takes it. */
export type Correction =
  | { kind: 'join'; text: string }
  | { kind: 'split'; text: string; parts: string[] }
  | { kind: 'form'; printed: string; form: string };

const NONE: Corrections = { joins: [], splits: [], forms: [] };

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** A language's corrections from storage, dropping anything malformed. */
function parseCorrections(value: unknown): Corrections {
  if (typeof value !== 'object' || value === null) return NONE;
  const { joins, splits, forms } = value as Record<string, unknown>;
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
  const result: Corrections = { joins: list(joins).filter(isText), splits: [], forms: [] };
  for (const item of list(splits)) {
    const { text, parts } = (item ?? {}) as Record<string, unknown>;
    if (isText(text) && Array.isArray(parts) && parts.length > 1 && parts.every(isText) && parts.join('') === text) {
      result.splits.push({ text, parts: [...parts] });
    }
  }
  for (const item of list(forms)) {
    const { printed, form } = (item ?? {}) as Record<string, unknown>;
    if (isText(printed) && isText(form)) result.forms.push({ printed, form });
  }
  return result;
}

function storedCorrections(): Record<string, Corrections> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CORRECTIONS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const result: Record<string, Corrections> = {};
    for (const [language, value] of Object.entries(parsed)) {
      const corrections = parseCorrections(value);
      if (!isEmpty(corrections)) result[language] = corrections;
    }
    return result;
  } catch {
    return {};
  }
}

/** Each language's corrections; a language not listed has none. */
export const corrections = signal<Readonly<Record<string, Corrections>>>({});

function splittingChanged(language: string): void {
  wordSplitting.value = { count: wordSplitting.value.count + 1, language };
}

/** Show these corrections: each language that changed is handed to the tokenizer and its text split again. */
function follow(all: Record<string, Corrections>): void {
  const before = corrections.value;
  corrections.value = all;
  for (const language of new Set([...Object.keys(before), ...Object.keys(all)])) {
    if (JSON.stringify(before[language]) === JSON.stringify(all[language])) continue;
    setCorrections(language, all[language] ?? null);
    splittingChanged(language);
  }
}

follow(storedCorrections());

// A correction made in another tab.
window.addEventListener('storage', (event) => {
  if (event.storageArea === localStorage && (event.key === CORRECTIONS_KEY || event.key === null)) follow(storedCorrections());
});

export function correctionsOf(language: string): Corrections {
  return corrections.value[language] ?? NONE;
}

function toList({ joins, splits, forms }: Corrections): Correction[] {
  return [
    ...joins.map((text): Correction => ({ kind: 'join', text })),
    ...splits.map(({ text, parts }): Correction => ({ kind: 'split', text, parts })),
    ...forms.map(({ printed, form }): Correction => ({ kind: 'form', printed, form })),
  ];
}

function fromList(list: Correction[]): Corrections {
  const result: Corrections = { joins: [], splits: [], forms: [] };
  for (const c of list) {
    if (c.kind === 'join') result.joins.push(c.text);
    else if (c.kind === 'split') result.splits.push({ text: c.text, parts: c.parts });
    else result.forms.push({ printed: c.printed, form: c.form });
  }
  return result;
}

/** A language's corrections as a list: joins, then splits, then forms. */
export function correctionList(language: string): Correction[] {
  return toList(correctionsOf(language));
}

/** "骆闻舟 is one word", "대학생이 is split into 대학생 + 이", "팔을 is looked up as 팔". */
export function describeCorrection(correction: Correction): string {
  switch (correction.kind) {
    case 'join':
      return `${correction.text} is one word`;
    case 'split':
      return `${correction.text} is split into ${correction.parts.join(' + ')}`;
    case 'form':
      return `${correction.printed} is looked up as ${correction.form}`;
  }
}

/** What one action did to a language's corrections: the items it took out, then the ones it put in. */
interface Edit {
  removed: Correction[];
  added: Correction[];
}

/** Tells corrections apart, parts and form included. */
const identity = (c: Correction): string => `${c.kind}:${describeCorrection(c)}`;
/** What a correction is about: a join and a split of the same text exclude each other, as do two forms of one word. */
const subject = (c: Correction): string => (c.kind === 'form' ? `form:${c.printed}` : `text:${c.text}`);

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
  const all = storedCorrections();
  const next = applyEdit(all[language] ?? NONE, edit, restoring);
  if (isEmpty(next)) delete all[language];
  else all[language] = next;
  try {
    localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(all));
  } catch {
    // Not kept (no space, or no permission): the correction holds until the page is reloaded.
  }
  follow(all);
}

/** Make the edit and offer an undo that reverses only it: what it added goes, what it removed comes back. */
function change(language: string, edit: Edit, message: string, quiet = false): void {
  store(language, edit);
  if (!quiet) showUndo(message, async () => store(language, { removed: edit.added, added: edit.removed }, true));
}

/**
 * Make printed text one word. A shorter join inside it is replaced; a split of the same text is undone instead.
 * `quiet` leaves out the undo toast, for joins made from a list that shows them with Remove (name suggestions),
 * so that the undo toast of an earlier correction stays.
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
  change(language, { removed: replaced, added: [{ kind: 'split', text: whole, parts: pieces }] }, `${whole} is now split into ${pieces.join(' + ')}`);
}

/** Save and look a printed word up under a form the reader typed; the printed word itself, or nothing, removes the form. */
export function setDictionaryForm(language: string, printed: string, form: string): void {
  const word = normalizeWord(printed, language);
  const lemma = normalizeWord(form, language);
  if (!word) return;
  const existing = correctionList(language).find((c): c is Extract<Correction, { kind: 'form' }> => c.kind === 'form' && c.printed === word);
  const removed = existing ? [existing] : [];
  if (!lemma || lemma === word) {
    if (existing) change(language, { removed, added: [] }, `${word} is no longer looked up as ${existing.form}`);
    return;
  }
  if (existing?.form === lemma) return;
  change(language, { removed, added: [{ kind: 'form', printed: word, form: lemma }] }, `${word} is now looked up as ${lemma}`);
}

export function removeCorrection(language: string, correction: Correction): void {
  const message =
    correction.kind === 'join'
      ? `${correction.text} is no longer one word`
      : correction.kind === 'split'
        ? `${correction.text} is no longer split`
        : `${correction.printed} is no longer looked up as ${correction.form}`;
  change(language, { removed: [correction], added: [] }, message);
}

/**
 * The stored correction a tapped word came from: a join equal to the word, a
 * form for the word, or a split that has the word as a part with the other
 * parts printed right around it. Null when there is none.
 */
export function correctionBehind(language: string, context: WordContext): Correction | null {
  const { joins, splits, forms } = correctionsOf(language);
  const word = normalizeWord(context.printed, language);
  if (joins.includes(word)) return { kind: 'join', text: word };
  const form = forms.find((f) => f.printed === word);
  if (form) return { kind: 'form', ...form };
  const before = normalizeWord(context.before, language);
  const after = normalizeWord(context.after, language);
  for (const split of splits) {
    for (const [i, part] of split.parts.entries()) {
      if (part !== word) continue;
      const head = split.parts.slice(0, i).join('');
      const tail = split.parts.slice(i + 1).join('');
      // A space next to the word means it was printed apart, not cut from a longer word.
      const fitsBefore = head === '' || (!/\s$/u.test(context.before) && before.endsWith(head));
      const fitsAfter = tail === '' || (!/^\s/u.test(context.after) && after.startsWith(tail));
      if (fitsBefore && fitsAfter) return { kind: 'split', ...split };
    }
  }
  return null;
}
