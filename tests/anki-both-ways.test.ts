/** Words exported on one device and imported on another, with Anki in between: nothing on the cards in Anki is lost by the next export. */
import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FIRST_EXPORT } from '../src/anki/kept-cards';
import { readAnkiPackage } from '../src/anki/read-package';
import { ankiItems } from '../src/app/anki-cards';
import { importPlan } from '../src/app/anki-import/apply';
import { planImport } from '../src/app/anki-import/plan';
import { notes } from '../src/notes/notes';
import { phraseStore } from '../src/phrases/store';
import { KNOWN } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const files: File[] = [];
vi.mock('../src/app/hand-over-file', () => ({ shareFile: async () => 'not-shared', download: (file: File) => void files.push(file) }));
const { cardsToExport, exportToAnki } = await import('../src/app/anki-export');

const FIELDS = ['Word', 'Reading', 'Definition', 'Sentence', 'Note', 'Book'];
const inAnki = {
  guid: 'hilight-es-word-casa', kind: 1, fields: ['casa', '', 'house, as I wrote it in Anki', 'La <b>casa</b>.', '', 'Uno'], days: 30, studied: true, deck: 'HiLight Spanish', tags: [], changed: 1_700_000_000_000,
};

describe('a device that has the words from Anki only', () => {
  beforeAll(async () => {
    await Promise.all([vocabulary.load('es'), phraseStore.load('es'), notes.load('es')]);
    const plan = await planImport('es', [{ deck: 'HiLight Spanish', kind: 1, notes: [inAnki], fields: FIELDS, field: 0, share: 1 }], 'hilight', { levelForAll: null, notStudied: false });
    await importPlan('es', plan, false);
  });

  it('exports the card as it is in Anki, with the level it has now', async () => {
    const made = await cardsToExport('es', ankiItems('es', 'learning-and-known'));
    await exportToAnki('es', made);
    expect(made).toMatchObject({ words: 1, noDefinition: [], leftOut: [] });
    const [card] = (await readAnkiPackage(files.at(-1)!)).notes;
    expect(vocabulary.level('es', 'casa')).toBe(KNOWN);
    expect(card).toMatchObject({ guid: inAnki.guid, fields: inAnki.fields, changed: FIRST_EXPORT, tags: ['HiLight-Known'] });
  });
});
