/**
 * What the reader saves, counted toward "changed since your last backup" (backup-reminder.ts): words, phrases, and notes on
 * either. Every change made here counts, also one taken from another backup: the last backup saved here lacks it (step 1
 * walk, Priya). A change another tab stored is counted there (the tallies are shared).
 */
import { computed, effect, untracked } from '@preact/signals';
import { notes } from '../notes/notes';
import { storedNotes } from '../notes/store';
import { phraseStore, storedPhrases, type SavedPhrase } from '../phrases/store';
import { textHash } from '../text/text-hash';
import { vocabulary } from '../vocab/vocabulary';
import { countEarlier, countSaved, remindIfDue, type SavedChange } from './backup-reminder';
import { changesSinceBackup, type SavedKind, type Stamp } from './backup-tally';
import { keptHereMessage, tellKeptHereNow } from './kept-here';
import { ask, type RequestAnswerAt } from './requests';
import { definition, modal } from './state';

/** Not while a dialog is open or a word's definition (the word-by-word mode). */
const defining = computed(() => definition.value !== null);
const reminderBusy = () => modal.value !== null || defining.value;
/** The backup code is fetched with the vocabulary panel's; the reminder's button fetches it if needed. */
const backUpNow = (at?: RequestAnswerAt) => void import('./backup').then((m) => m.downloadBackup(undefined, at));

function count(kind: SavedKind, language: string, changes: readonly SavedChange[]): void {
  countSaved(kind, language, changes);
  remindIfDue(reminderBusy, backUpNow);
  // Once, with no backup yet, the next chapter end says where the words are kept.
  if (tellKeptHereNow(changesSinceBackup())) ask({ id: 'kept-here', message: keptHereMessage(), label: 'Back up now', run: backUpNow, atRisk: false });
}

const NOT_SAVED: Stamp = [-1, 0];
const noteStamp = (text: string | undefined): Stamp => (text ? [0, textHash(text)] : NOT_SAVED);

/** What the reader decided about a phrase. Definitions and translations that HiLight finds by itself are left out, and its note is counted as a note. */
function phraseStamp(row: SavedPhrase | undefined): Stamp {
  if (!row) return NOT_SAVED;
  const { level, definition: shown, variants, notSame, aside } = row;
  return [level, textHash(JSON.stringify([shown?.from === 'yours' ? shown.text : null, variants, notSame, aside]))];
}

// Only levels moved to their dictionary form are not new words.
vocabulary.subscribe(({ language, entries, before, moved, merged, elsewhere }) => {
  if (moved || merged || elsewhere) return;
  const stamp = (level: number, changed: number | undefined): Stamp => [level, level === 0 ? 0 : (changed ?? 0)];
  const was = new Map((before ?? []).map((b) => [b.word, stamp(b.level, b.changed)]));
  count(
    'words',
    language,
    entries.map(({ word, level }) => ({ key: word, before: was.get(word), after: stamp(level, vocabulary.changedAt(language, word)) })),
  );
});

phraseStore.subscribe(({ language, ids, before }) => {
  if (!before) return;
  const rows = ids.map((id, i) => ({ id, was: before[i], now: phraseStore.get(language, id) }));
  count('phrases', language, rows.map(({ id, was, now }) => ({ key: id, before: phraseStamp(was), after: phraseStamp(now) })));
  count('notes', language, rows.map(({ id, was, now }) => ({ key: id, before: noteStamp(was?.note), after: noteStamp(now?.note) })));
});

notes.subscribe(({ language, words, before }) => {
  if (!before) return;
  const textOf = new Map(notes.list(language).map(({ word, text }) => [word, text]));
  count('notes', language, words.map((word, i) => ({ key: word, before: noteStamp(before[i]), after: noteStamp(textOf.get(word)) })));
});

/** The phrases and notes on this device saved after a time (ms). */
async function savedAfter(time: number): Promise<{ kind: SavedKind; language: string; change: SavedChange }[]> {
  const [phrases, wordNotes] = await Promise.all([storedPhrases(), storedNotes()]);
  const recent = phrases.filter(({ saved }) => Date.parse(saved) > time);
  return [
    ...recent.map((row) => ({ kind: 'phrases' as const, language: row.language, change: { key: row.id, before: NOT_SAVED, after: phraseStamp(row) } })),
    ...recent.flatMap((row) => (row.note ? [{ kind: 'notes' as const, language: row.language, change: { key: row.id, before: NOT_SAVED, after: noteStamp(row.note) } }] : [])),
    ...wordNotes.filter(({ updated }) => Date.parse(updated) > time).map((row) => ({ kind: 'notes' as const, language: row.language, change: { key: row.word, before: NOT_SAVED, after: noteStamp(row.text) } })),
  ];
}
// Tried again at the next start where the database could not be read.
void countEarlier(savedAfter).catch((error) => console.error('[hilight] could not count earlier phrases and notes:', error));

// A reminder held back by a dialog or the word-by-word mode comes when both are over.
effect(() => {
  void modal.value;
  void defining.value;
  untracked(() => remindIfDue(reminderBusy, backUpNow));
});
