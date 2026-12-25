/** When the reader last backed up and what is only on this device since, in sentences (Settings, Data). */
import { useEffect, useState } from 'preact/hooks';
import { deviceNoun } from '../device-kind';
import { storedNotes } from '../notes/store';
import { changesSinceBackup, lastCopySaved } from './backup-reminder';
import { backupNotes } from './backup-settings';
import { longDay } from './day-text';
import { formatCount } from './format';

/** "Your last backup was on Wednesday 16 December." */
export function lastBackupLine(now = Date.now()): string {
  const saved = lastCopySaved();
  if (saved === undefined) return 'You have not backed up yet.';
  if (new Date(saved).toDateString() === new Date(now).toDateString()) return 'You backed up your words today.';
  return `Your last backup was on ${longDay(saved, now)}.`;
}

/** What is only on this device; `words` is how many words the reader has, needed only before the first backup (null while counted). */
export function sinceBackupLine(words: number | null): string | null {
  const here = `this ${deviceNoun()}`;
  if (lastCopySaved() === undefined) {
    if (words === null) return null;
    if (words === 0) return 'You have no words to back up yet.';
    return `Your ${formatCount(words)} ${words === 1 ? 'word is' : 'words are'} saved only on ${here}.`;
  }
  const changed = changesSinceBackup();
  if (changed === 0) return `Keep the backup file somewhere else too, in case you lose ${here}.`;
  return changed === 1 ? `You have changed 1 word since then. That change is only on ${here}.` : `You have changed ${formatCount(changed)} words since then. Those changes are only on ${here}.`;
}

/** How many notes the reader has written, or null while they are counted. */
export function useNoteCount(): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void storedNotes().then(
      (notes) => live && setCount(notes.length),
      () => live && setCount(0),
    );
    return () => {
      live = false;
    };
  }, []);
  return count;
}

/** What a backup made now would hold, for the sentences that promise it: notes only when there are some and they are included. */
export function backupHolds(notes: number | null): string {
  return notes && backupNotes.value ? 'words, notes and books' : 'words and books';
}
