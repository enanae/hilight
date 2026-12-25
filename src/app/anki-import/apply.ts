/** Doing what an import from Anki planned (plan.ts), and taking it back: at once, or within 30 days in Undo recent changes. */
import { forgetImported, keepImported } from '../../anki/db';
import { ownGuid } from '../../anki/own-card';
import { cleanNoteText, type NoteRow } from '../../notes/store';
import { notes } from '../../notes/notes';
import { phraseStore, type SavedPhrase } from '../../phrases/store';
import { KNOWN, type Level } from '../../types';
import { forgetChange, recordChange, type ChangeCause } from '../../vocab/changes';
import { undoSet, vocabulary } from '../../vocab/vocabulary';
import { unnoted } from '../diary';
import type { ImportPlan } from './plan';

/** The phrases and notes an import added, kept with its change so that they can be undone later. */
export type Added = Pick<Extract<ChangeCause, { kind: 'anki' }>, 'phrases' | 'notes'>;

/** Import what the plan says; `raise`: the words that Anki counts as known become Known too. Returns what takes all of it back. */
export async function importPlan(language: string, plan: ImportPlan, raise: boolean): Promise<() => Promise<void>> {
  const levels = new Map<string, Level>([...plan.words].map(([word, { level }]) => [word, level]));
  if (raise) for (const word of plan.knownInAnki.keys()) levels.set(word, KNOWN);
  // Without a date, so that Practice asks for the words marked while reading before these; and not as marks of today's reading.
  const previous = await unnoted(() => vocabulary.set(language, [...levels].map(([word, level]) => ({ word, level })), { dated: true }));
  const undoLevels = undoSet(vocabulary, language, previous);
  const added: Added = {
    ...(plan.phrases.size > 0 && { phrases: [...plan.phrases.values()].map(({ id, level, note }) => ({ id, level, ...(note && { note }) })) }),
    ...(plan.notes.size > 0 && { notes: [...plan.notes].map(([word, text]) => ({ word, text })) }),
  };
  // The levels are read back, since one of two forms of a word may have been saved under the other.
  const [change] = await Promise.all([
    recordChange(language, { kind: 'anki', ...added }, previous, (word) => vocabulary.level(language, word)),
    unnoted(() => phraseStore.restore(language, [...plan.phrases])),
    addNotes(language, plan.notes),
    keepTexts(plan),
  ]);
  return async () => {
    await takeBack(language, added);
    await forgetTexts(language, await unnoted(undoLevels));
    if (change) await forgetChange(change);
  };
}

const addNotes = (language: string, texts: ReadonlyMap<string, string>): Promise<void> =>
  notes.restore(language, [...texts].map(([word, text]): [string, NoteRow] => [notes.keyOf(language, word), { language, word: notes.keyOf(language, word), text: cleanNoteText(text), updated: new Date().toISOString() }]));

/** Without the cards' texts, the next export writes them anew: no reason to stop the import. */
const keepTexts = ({ cards }: ImportPlan): Promise<void> => keepImported(cards).catch((error: unknown) => console.error('[anki] the texts of the cards could not be kept:', error));

/** Forget the texts that came with words whose import is undone, so that no later export writes them. */
export const forgetTexts = (language: string, undone: readonly { word: string }[]): Promise<void> =>
  forgetImported(undone.map(({ word }) => ownGuid({ language, kind: 'word', id: word }))).catch(notForgotten);

const notForgotten = (error: unknown): void => console.error('[anki] the texts of an undone import could not be forgotten:', error);

/** Whether the reader has done nothing with a phrase since it was imported: a note or a definition they wrote stays, with its phrase. */
function isAsImported(phrase: SavedPhrase | null | undefined, { level, note = '' }: { level: Level; note?: string }): boolean {
  if (!phrase || phrase.level !== level || (phrase.note ?? '') !== note) return false;
  return phrase.definition?.from !== 'yours' && !phrase.variants && !phrase.notSame && !phrase.aside;
}

/** The phrases and notes of an import that are still as it added them. */
export async function stillAsAdded(language: string, { phrases = [], notes: added = [] }: Added): Promise<Required<Added>> {
  await Promise.all([phraseStore.load(language), notes.load(language)]);
  return {
    phrases: phrases.filter((phrase) => isAsImported(phraseStore.get(language, phrase.id), phrase)),
    notes: added.filter(({ word, text }) => notes.get(language, word) === cleanNoteText(text)),
  };
}

/** Take back the phrases and notes an import added, but not those the reader changed since. Returns what was taken back. */
export async function takeBack(language: string, added: Added): Promise<Required<Added>> {
  const left = await stillAsAdded(language, added);
  await Promise.all([phraseStore.restore(language, left.phrases.map(({ id }) => [id, null])), notes.restore(language, left.notes.map(({ word }) => [notes.keyOf(language, word), null]))]);
  await forgetImported(left.phrases.map(({ id }) => ownGuid({ language, kind: 'phrase', id }))).catch(notForgotten);
  return left;
}
