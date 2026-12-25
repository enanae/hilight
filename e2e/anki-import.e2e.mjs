/**
 * Import from Anki (Vocabulary's ⋯, src/app/components/vocab/AnkiImportSheet.tsx) with files made by Anki itself
 * (tests/fixtures/anki): the words get their levels in the book, marked words keep theirs, and Undo takes it back. A
 * file HiLight exported gives a new reader's device the same words, phrases and notes.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESKTOP, open, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

const SHEET = '.practice-definitions-sheet';
const FILE_INPUT = `${SHEET} input[aria-label="Choose an Anki file"]`;
const fixture = (name) => fileURLToPath(new URL(`../tests/fixtures/anki/${name}`, import.meta.url));

async function openImport(page) {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-search-row'), { message: 'Vocabulary' });
  await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
  await page.clickButton('Import from Anki', { within: '#vocab-panel', partial: true });
  await page.waitFor((input) => document.querySelector(input), { message: 'the sheet' }, FILE_INPUT);
}

async function chooseFile(page, path) {
  await page.setInputFiles(FILE_INPUT, [path]);
  await page.waitFor(() => document.querySelector('.anki-import-now, .anki-trouble'), { message: 'what is in the file' });
}

const sheetText = (page) => page.evaluate((sheet) => document.querySelector(sheet).textContent, SHEET);

export async function phoneImportsAndUndoes(ctx) {
  const page = await open(ctx);
  await page.markWord('casa');
  await page.key('Escape');
  await openImport(page);
  await shot(page, 'anki-import-phone-start');
  await chooseFile(page, fixture('today.apkg'));
  await shot(page, 'anki-import-phone-choices');
  const text = await sheetText(page);
  // casa is Learning here and stays so; the sentence is no word; ventana was never studied.
  assert.match(text, /3 words to import/);
  assert.match(text, /1 word you have marked keeps its level/);
  assert.match(text, /1 phrase or sentence is not imported/);
  assert.match(text, /Import the 1 word you have not studied yet, as Learning/);
  await page.clickButton('Import 3 words', { within: SHEET });
  await page.waitFor(() => document.querySelector('.anki-exported'), { message: 'the words imported' });
  assert.match(await sheetText(page), /3 words imported\. 1 Known and 2 Learning, in all your Spanish books\./);
  await shot(page, 'anki-import-phone-done');
  await page.clickButton('Undo the import', { within: SHEET });
  await page.waitFor((sheet) => document.querySelector(sheet).textContent.includes('The import was undone.'), { message: 'the import undone' }, SHEET);
}

export async function laptopMarksKnownOnlyWhenAsked(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  await page.markWord('casa');
  await page.key('Escape');
  await openImport(page);
  await chooseFile(page, fixture('today.apkg'));
  await shot(page, 'anki-import-laptop-choices');
  await page.evaluate((sheet) => [...document.querySelectorAll(`${sheet} label`)].find((label) => label.textContent.startsWith('Mark 1 word Known')).click(), SHEET);
  await page.clickButton('Import 3 words, mark 1 Known', { within: SHEET });
  await page.waitFor(() => document.querySelector('.anki-exported'), { message: 'the words imported' });
  assert.match(await sheetText(page), /1 word you were learning is now Known\./);
}

export async function phoneSaysWhyAFileGivesNoWords(ctx) {
  const page = await open(ctx);
  await openImport(page);
  const other = join(ctx.tempDir('anki-other'), 'tickets.pdf');
  writeFileSync(other, '%PDF-1.4');
  await chooseFile(page, other);
  assert.match(await sheetText(page), /This is not a file from Anki\./);
  await shot(page, 'anki-import-phone-other-file');
}

/** An Anki file chosen where books are opened is not called a broken book: its words can be imported from there. */
export async function phoneOpensAnAnkiFileAsABook(ctx) {
  const page = await open(ctx);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [fixture('whole.colpkg')]);
  await page.waitFor(() => document.querySelector('.open-failure-heading')?.textContent === 'This file is from Anki, and is not a book', { message: 'what the file is' });
  await shot(page, 'anki-import-phone-as-book');
  await page.clickButton('Import the words', { within: '.open-failure' });
  await page.waitFor(() => document.querySelector('.anki-import-now'), { message: 'what is in the file' });
  assert.match(await sheetText(page), /Capitals/);
}
