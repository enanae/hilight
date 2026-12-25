/**
 * Export to Anki (Vocabulary's ⋯, src/app/components/vocab/AnkiSheet.tsx): the words chosen are in the file as cards,
 * with the definition and the sentence, and a second export leaves alone what has not changed. That Anki itself opens
 * the file is checked by hand (tests/anki-package.test.ts checks its form). ANKI_FILES=<dir> keeps the files made.
 */
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { unzipSync } from 'fflate';
import { downloadedFile } from './lib/downloads.mjs';
import { DESKTOP, open, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

const KEEP = process.env.ANKI_FILES ?? '';
const SHEET = '.practice-definitions-sheet';
const FIELDS = ['word', 'reading', 'definition', 'sentence', 'note', 'book'];

async function openVocabulary(page) {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list'), { message: 'the list of words' });
}

async function openSheet(page) {
  await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
  await page.clickButton('Export to Anki', { within: '#vocab-panel', partial: true });
  await page.waitFor(() => document.querySelector('.anki-card-front')?.textContent, { message: 'the sample card' });
}

/** Press Export and read the notes in the file it saves. */
async function exportCards(page, ctx, button, keptAs) {
  const dir = ctx.tempDir(`anki-${keptAs}`);
  await page.allowDownloads(dir);
  await page.clickButton(button, { within: '.anki-export' });
  const { name, path } = await downloadedFile(dir, '.apkg');
  await page.waitFor(() => document.querySelector('.anki-exported'), { message: 'what to do with the file' });
  if (KEEP) {
    mkdirSync(KEEP, { recursive: true });
    copyFileSync(path, join(KEEP, `${keptAs}.apkg`));
  }
  const collection = join(dir, 'collection.db');
  writeFileSync(collection, unzipSync(readFileSync(path))['collection.anki2']);
  const db = new DatabaseSync(collection);
  const notes = db.prepare('SELECT guid, mod, flds FROM notes ORDER BY id').all();
  db.close();
  rmSync(path);
  return { name, notes: notes.map(({ guid, mod, flds }) => ({ guid, mod, ...Object.fromEntries(flds.split('\u001f').map((text, i) => [FIELDS[i], text])) })) };
}

const buttonIn = (page) => page.evaluate(() => document.querySelector('.anki-export button').textContent);
const closeSheet = (page) => page.clickButton('Close', { within: SHEET });

export async function phoneExportsTheWordsChosen(ctx) {
  const page = await open(ctx);
  await page.markWord('casa');
  await page.markWord('puerta', 'Known');
  await page.key('Escape');
  await openVocabulary(page);
  await openSheet(page);
  assert.equal(await buttonIn(page), 'Export 1 word');
  await shot(page, 'anki-phone-word');
  await page.clickButton('Sentence', { within: SHEET });
  await page.waitFor(() => document.querySelector('.anki-card-front mark')?.textContent === 'casa', { message: 'the sentence on the front' });
  await shot(page, 'anki-phone-sentence');
  await page.clickButton('Word', { within: SHEET });
  await page.clickButton('Learning and Known', { within: SHEET });
  await page.waitFor(() => document.querySelector('.anki-export button')?.textContent === 'Export 2 words', { message: 'the words read' });
  assert.equal(await buttonIn(page), 'Export 2 words');

  const first = await exportCards(page, ctx, 'Export 2 words', 'first');
  await shot(page, 'anki-phone-done');
  assert.equal(first.name, 'HiLight Spanish.apkg');
  assert.deepEqual(first.notes.map(({ guid }) => guid), ['hilight-es-word-casa', 'hilight-es-word-puerta']);
  const [casa] = first.notes;
  assert.match(casa.definition, /house/);
  assert.match(casa.sentence, /<b>casa<\/b>/);
  assert.notEqual(casa.book, '');

  await closeSheet(page);
  await openSheet(page);
  // Anki tells newer from older by the second.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const second = await exportCards(page, ctx, 'Export 1 word', 'second');
  assert.deepEqual(second.notes, [casa], 'an unchanged card keeps its date, so that Anki leaves it alone');
}

/** Mark a word while its panel still says "Looking up…", and close the panel. */
async function markBeforeTheDefinition(page, word, level) {
  const { x, y } = await page.wordRect(word, 0, { scroll: true });
  await page.click(x, y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('Looking up'), { message: 'the panel without its definition' });
  await page.clickButton(level, { within: '.hl-popup .level-band', partial: true });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
}

/** A word marked and left before its definition came: one being learned gets it all the same, and a card without one is named. */
export async function phoneNamesTheWordsWithoutADefinition(ctx) {
  const page = await open(ctx);
  await page.evaluate(() => void (window.__dict.hold = true));
  await markBeforeTheDefinition(page, 'casa', 'Learning');
  await markBeforeTheDefinition(page, 'puerta', 'Known');
  await page.evaluate(() => window.__release());
  await openVocabulary(page);
  await openSheet(page);
  await page.clickButton('Learning and Known', { within: SHEET });
  await page.waitFor(() => document.querySelector('.anki-export button')?.textContent === 'Export 2 words', { message: 'the words read' });
  const { notes } = await exportCards(page, ctx, 'Export 2 words', 'without-definition');
  await shot(page, 'anki-phone-without-definition');
  assert.deepEqual(notes.map(({ definition }) => definition !== ''), [true, false]);

}

export async function laptopSheetClosesWithEscapeAndLeavesTheList(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  await page.markWord('casa');
  await page.key('Escape');
  await openVocabulary(page);
  await openSheet(page);
  await shot(page, 'anki-laptop');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.anki-card'), { message: 'the sheet closed' });
  assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null), 'Vocabulary is still open');
}
