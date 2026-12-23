/** What is said when something could not be saved on this device (see storage.ts). */
import { signal } from '@preact/signals';
import { RETRY_SAVING_MS, onSavingRecovered, onStorageProblem, storageFull, unsavedThings, type SavedThing, type StorageProblem } from '../storage';
import { actionToast, showNotice } from './toasts';

/** What each storage problem says; a change that could not be saved is said by unsavedMessage instead. */
export const STORAGE_MESSAGES: Record<Exclude<StorageProblem, `${SavedThing}-not-saved`>, string> = {
  unavailable: "HiLight can't save on this device right now, so changes you make now may be lost when you close it. To keep your words, back them up in Settings, on the Data tab.",
  full: 'This device is full, so new changes may not be saved. Back up now, then make room in Settings, on the Data tab.',
  blocked: 'HiLight is open in another tab, so this tab cannot load your saved words. Close the other HiLight tabs, then reload this page.',
  'book-not-kept': 'There is no room in the browser to keep this book for next time. Your words are saved; open the file again to keep reading later.',
};

/** How the message names each thing that could not be saved. */
const UNSAVED_NAMES: Record<SavedThing, string> = {
  words: 'words',
  phrases: 'phrases',
  notes: 'notes',
  practice: 'practice results',
  diary: 'reading log',
  place: 'place in the book',
  settings: 'settings',
};

/**
 * The one message for changes that could not be saved (R22 mats-1): what was not saved (the first two by name, so that
 * the line stays short), why when it is known, and what to do. "Your words and notes are not saved."
 */
export function unsavedMessage(things: readonly SavedThing[], full: boolean): { message: string; detail: string } {
  const names = things.map((thing) => UNSAVED_NAMES[thing]);
  const list = names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and other changes`;
  return {
    message: `Your ${list || 'changes'} ${names.length === 1 && (things[0] === 'diary' || things[0] === 'place') ? 'is' : 'are'} not saved.`,
    // What happened, what HiLight does about it and when, and what the reader can do (Ane, 15 Dec: "HiLight will try
    // again" said neither what nor when).
    detail: full
      ? 'This device is full. Back up now, then make room in Settings, on the Data tab.'
      : `HiLight could not write to this device's storage. It tries again every ${RETRY_SAVING_MS / 1000} seconds. If this message stays, back up now, then reload the page.`,
  };
}

/**
 * Changes wait unsaved (storage.ts, saveFailed): the message that says so, at once and wherever the reader is (the
 * page's message line, an open window's, the line above a word's panel), until saving works again or the reader puts
 * it away. A thing not named yet that fails later brings it back. Null when nothing waits or it was put away.
 */
export interface UnsavedWarning {
  things: SavedThing[];
  full: boolean;
  message: string;
  detail: string;
}
export const unsavedWarning = signal<UnsavedWarning | null>(null);
/** The things named when the reader put the message away. */
let putAwayFor = new Set<SavedThing>();

/** Show the message again for what waits now, unless the reader put it away and nothing new failed since. */
function sayUnsaved(): void {
  const things = unsavedThings();
  if (things.length === 0 || things.every((thing) => putAwayFor.has(thing))) return;
  const full = storageFull();
  unsavedWarning.value = { things, full, ...unsavedMessage(things, full) };
}

/** The reader put the message away with ×: it stays away until something else fails. */
export function putAwayUnsaved(): void {
  putAwayFor = new Set(unsavedWarning.peek()?.things ?? []);
  unsavedWarning.value = null;
}

/** Back up now, from the message: a backup holds every change that waits (the stores' memory is read). */
export function backUpUnsaved(): void {
  void import('./backup').then((m) => m.downloadBackup());
}

// Registered here, after the toasts: the reads above may already have reported a problem, which is passed on now.
onStorageProblem((problem) => {
  if (problem.endsWith('-not-saved')) return sayUnsaved();
  const message = STORAGE_MESSAGES[problem as keyof typeof STORAGE_MESSAGES];
  // A full device: the step the message names is one press away.
  if (problem === 'full') actionToast.value = { message, label: 'Back up now', run: backUpUnsaved };
  else showNotice(message);
});

/** Said once changes that waited for room have all been stored (storage.ts retries them). */
export const SAVED_AGAIN = 'All your changes are saved now.';

onSavingRecovered(() => {
  unsavedWarning.value = null;
  putAwayFor = new Set();
  showNotice(SAVED_AGAIN);
});
