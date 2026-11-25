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
export const corrections = signal<Readonly<Record<string, Corrections>>>(storedCorrections());

function splittingChanged(language: string): void {
  wordSplitting.value = { count: wordSplitting.value.count + 1, language };
}

for (const [language, stored] of Object.entries(corrections.value)) {
  setCorrections(language, stored);
  splittingChanged(language);
}

export function correctionsOf(language: string): Corrections {
  return corrections.value[language] ?? NONE;
}

/** A language's corrections as a list: joins, then splits, then forms. */
export function correctionList(language: string): Correction[] {
  const { joins, splits, forms } = correctionsOf(language);
  return [
    ...joins.map((text): Correction => ({ kind: 'join', text })),
    ...splits.map(({ text, parts }): Correction => ({ kind: 'split', text, parts })),
    ...forms.map(({ printed, form }): Correction => ({ kind: 'form', printed, form })),
  ];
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

/** Keep a language's corrections, hand them to the tokenizer and split the text again. */
function store(language: string, next: Corrections): void {
  const all = { ...corrections.value };
  if (isEmpty(next)) delete all[language];
  else all[language] = next;
  corrections.value = all;
  try {
    localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(all));
  } catch {
    // Not kept (no space, or no permission): the correction holds until the page is reloaded.
  }
  setCorrections(language, isEmpty(next) ? null : next);
  splittingChanged(language);
}

function change(language: string, next: Corrections, message: string, quiet = false): void {
  const previous = correctionsOf(language);
  store(language, next);
  if (!quiet) showUndo(message, async () => store(language, previous));
}

/**
 * Make printed text one word. A shorter join inside it is replaced; a split of the same text is undone instead.
 * `quiet` leaves out the undo toast, for joins made from a list that shows them with Remove (name suggestions).
 */
export function joinWords(language: string, text: string, { quiet = false } = {}): void {
  const joined = normalizeWord(text, language);
  if (!joined) return;
  const current = correctionsOf(language);
  const message = `${joined} is now one word`;
  if (current.splits.some((split) => split.text === joined)) {
    change(language, { ...current, splits: current.splits.filter((split) => split.text !== joined) }, message, quiet);
    return;
  }
  change(language, { ...current, joins: [...current.joins.filter((join) => !joined.includes(join)), joined] }, message, quiet);
}

/** Make a printed word several words; the parts must join to it. Splitting a stored join removes the join instead. */
export function splitWord(language: string, text: string, parts: string[]): void {
  const whole = normalizeWord(text, language);
  const pieces = parts.map((part) => normalizeWord(part, language)).filter(Boolean);
  if (pieces.length < 2 || pieces.join('') !== whole) return;
  const current = correctionsOf(language);
  if (current.joins.includes(whole)) {
    change(language, { ...current, joins: current.joins.filter((join) => join !== whole) }, `${whole} is no longer one word`);
    return;
  }
  const splits = [...current.splits.filter((split) => split.text !== whole), { text: whole, parts: pieces }];
  change(language, { ...current, splits }, `${whole} is now split into ${pieces.join(' + ')}`);
}

/** Save and look a printed word up under a form the reader typed; the printed word itself, or nothing, removes the form. */
export function setDictionaryForm(language: string, printed: string, form: string): void {
  const word = normalizeWord(printed, language);
  const lemma = normalizeWord(form, language);
  if (!word) return;
  const current = correctionsOf(language);
  const existing = current.forms.find((f) => f.printed === word);
  const forms = current.forms.filter((f) => f.printed !== word);
  if (!lemma || lemma === word) {
    if (existing) change(language, { ...current, forms }, `${word} is no longer looked up as ${existing.form}`);
    return;
  }
  if (existing?.form === lemma) return;
  change(language, { ...current, forms: [...forms, { printed: word, form: lemma }] }, `${word} is now looked up as ${lemma}`);
}

export function removeCorrection(language: string, correction: Correction): void {
  const current = correctionsOf(language);
  switch (correction.kind) {
    case 'join':
      change(language, { ...current, joins: current.joins.filter((j) => j !== correction.text) }, `${correction.text} is no longer one word`);
      return;
    case 'split':
      change(language, { ...current, splits: current.splits.filter((s) => s.text !== correction.text) }, `${correction.text} is no longer split`);
      return;
    case 'form':
      change(
        language,
        { ...current, forms: current.forms.filter((f) => f.printed !== correction.printed) },
        `${correction.printed} is no longer looked up as ${correction.form}`,
      );
  }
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
