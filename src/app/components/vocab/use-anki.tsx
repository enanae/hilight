/** Export to Anki and Import from Anki, the two sheets that Vocabulary's ⋯ opens over it. */
import type { JSX } from 'preact';
import { useAnkiImport } from './AnkiImportSheet';
import { useAnkiSheet } from './AnkiSheet';

/** `sheetOpen`: one of them lies over the list, whose keys then wait. `onImported`: words were given a level, or an import was undone. */
export function useAnki(vocabularyOpen: boolean, language: string, onImported: () => void): { ankiSheets: JSX.Element; sheetOpen: boolean; fromMenu: { exportToAnki(): void; importFromAnki(): void } } {
  const { ankiSheet, exportToAnki } = useAnkiSheet(vocabularyOpen, language);
  const { ankiImport, importFromAnki } = useAnkiImport(vocabularyOpen, language, onImported);
  return {
    ankiSheets: (
      <>
        {ankiSheet}
        {ankiImport}
      </>
    ),
    sheetOpen: ankiSheet !== null || ankiImport !== null,
    fromMenu: { exportToAnki, importFromAnki },
  };
}
