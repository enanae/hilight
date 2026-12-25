/** An Anki file the reader chose where books are opened: the import in Vocabulary takes it from here. */
import { signal } from '@preact/signals';
import { openVocabulary } from '../what-is-open';

export const askedAnkiFile = signal<File | null>(null);

export function importAnkiFile(file: File): void {
  askedAnkiFile.value = file;
  openVocabulary();
}
