/**
 * Copies of your words (story KW5): the place where copies are saved and opened, and where changes to many words at
 * once are listed with an Undo that lasts (KW4). Opening a copy shows what it would do first (KW3), as a step inside
 * the place.
 */
import { signal } from '@preact/signals';
import type { CopyAnswer, CopyPreview } from './backup';
import { modal } from './state';

/** Where the place says what Save a copy and Open a copy did. */
export const COPY_MESSAGE = { place: 'copies', key: 'copy' } as const;
/** Where it says what an Undo in Changes did. */
export const CHANGES_MESSAGE = { place: 'copies', key: 'changes' } as const;

/** A copy waiting for the reader's answer, shown before anything changes. */
export const copyQuestion = signal<{
  preview: CopyPreview;
  /** How to open it, or null to leave it. */
  answer(open: CopyAnswer | null): void;
} | null>(null);

export function openCopies(): void {
  modal.value = 'copies';
}

/** A change in Recent changes to show with its words, brought into view as the place opens; null for none. */
export const changeShown = signal<string | null>(null);

/** Open Backups at a change in Recent changes, with its words listed (R23 nina-3). */
export function openChange(id: string): void {
  changeShown.value = id;
  modal.value = 'copies';
}

/** Show what opening the copy would do, in the place, and wait for the reader's answer. */
export function askInCopies(preview: CopyPreview): Promise<CopyAnswer | null> {
  copyQuestion.peek()?.answer(null);
  modal.value = 'copies';
  return new Promise((resolve) => {
    copyQuestion.value = {
      preview,
      answer(open) {
        copyQuestion.value = null;
        resolve(open);
      },
    };
  });
}

/** Open a copy the reader chose: shown first, then opened if they say so. */
export async function openCopyFile(file: File, switchLanguage?: (code: string) => Promise<void>): Promise<boolean> {
  modal.value = 'copies';
  const { restoreBackupFile } = await import('./backup');
  return restoreBackupFile(file, switchLanguage, COPY_MESSAGE, askInCopies);
}
