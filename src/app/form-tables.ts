/**
 * Tables of word forms in the running app (src/forms/): when a book opens in
 * a language that has one, it is fetched in the background without asking
 * (about 1 MB), kept on the device, and used: every printed form the table
 * knows shows its word's level at once (src/phrases/forms.ts).
 *
 * Settings shows per language whether the table is on the device and its
 * size, with a switch that turns its use off and a button that removes it.
 * Without a table, or with it off, everything works as before. A failed or
 * interrupted download stores nothing and is tried again at the next book
 * opened in the language; only the Storage page says that it failed.
 */
import { signal } from '@preact/signals';
import { defaultStorage, downloadTables, filesFor, loadTableBytes, readManifest, removeTableFiles, storedBytes, type FormsManifest, type FormsStorage, type TableFile } from '../forms/download';
import { answersFor, keepAnswers, readKeptAnswers, removeKeptAnswers } from '../forms/kept-answers';
import { formTable, formTableSettled, setFormTable, settleFormTable, tableAnswer, useKeptAnswers } from '../forms/registry';
import { readTablesAside } from '../forms/index-aside';
import { joinTables, parseFormTableInSlices, type FormTable } from '../forms/table';
import { loadUsualForms, tableInUse } from '../forms/usual';
import { loadWordPairs } from '../forms/word-pairs';
import { forms } from '../phrases/forms';
import { readStored, writeStored } from '../storage';
import { loadGrammarLists } from '../text/grammar-lists';
import { primaryLanguage } from '../text/word-key';
import { inTime } from '../in-time';
import { failedWith, type DownloadState } from './download-state';
import { beforeFirstTable } from './first-table';
import { keptShownLevels } from './keep-shown-levels';

/** localStorage: the languages whose table the reader turned off, { "es": "off" }. */
export const FORM_TABLES_KEY = 'hilight-form-tables';

export type FormTableLoad = DownloadState | { kind: 'on' };

function storedOff(): Record<string, true> {
  try {
    const parsed: unknown = JSON.parse(readStored(FORM_TABLES_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => v === 'off').map(([k]) => [k, true as const]));
  } catch {
    return {};
  }
}

/** Languages whose table is turned off. */
export const formTablesOff = signal<Record<string, true>>(storedOff());
/** What each language's table is doing in this session (absent: nothing yet). */
export const formTableLoads = signal<Record<string, FormTableLoad>>({});
/** Bytes of each language's table stored on this device, as last checked. */
export const formTableBytes = signal<Record<string, number>>({});
/** The list of tables, as last read (null: none known). */
export const formTablesManifest = signal<FormsManifest | null>(null);
/** How long the last load of each language's table took from the device or the network until it was in use, ms. */
export const formTableTimes: Record<string, number> = {};

let storage: FormsStorage | null = null;
const store = () => (storage ??= defaultStorage());

/** For tests: the cache, network and decompression to use. */
export function useFormsStorage(replacement: FormsStorage | null): void {
  storage = replacement;
  attempts.clear();
}

function setLoad(language: string, load: FormTableLoad | null): void {
  const next = { ...formTableLoads.value };
  if (load) next[language] = load;
  else delete next[language];
  formTableLoads.value = next;
}

/** The load under way of each language's table, and what stops it. */
const attempts = new Map<string, { done: Promise<void>; stop: AbortController }>();

/** What stops each download the reader asked for, of a table that no book open needs (getFormTable). */
const asked = new Map<string, AbortController>();

function stopLoading(language: string): void {
  attempts.get(language)?.stop.abort();
  attempts.delete(language);
  asked.get(language)?.abort();
  asked.delete(language);
}

/** Whether the reader has the language's table turned on (the default). */
export function formTablesEnabled(language: string): boolean {
  return !formTablesOff.value[primaryLanguage(language)];
}

/**
 * For a book shown in this language: fetch and use its table, unless it is in
 * use already, turned off, or the language has none. Does not wait. Returns
 * the attempt, for tests.
 */
export function offerFormTable(language: string): Promise<void> {
  const lang = primaryLanguage(language);
  if (!formTablesEnabled(lang)) settleFormTable(lang);
  if (!formTablesEnabled(lang) || formTable(lang)) return Promise.resolve();
  const running = attempts.get(lang);
  if (running) return running.done;
  const stop = new AbortController();
  // However the load ends, the language's dictionary forms are final after it: levels may move to them (vocabulary.ts).
  // One that was stopped has settled them already (setFormTablesEnabled), and another may have begun since.
  const done = loadFormTable(lang, stop.signal).finally(() => {
    if (stop.signal.aborted) return;
    attempts.delete(lang);
    settleFormTable(lang);
  });
  attempts.set(lang, { done, stop });
  return done;
}

/** How long a book waits for the answers kept from its language's table before it is shown without them, ms. */
const KEPT_ANSWERS_WAIT_MS = 1000;

/**
 * Before a book in this language is drawn: put what its table said last time in place, so that the page shows its
 * words' levels from the start. Answers that come late are left: the table changes the page only once.
 */
export async function bringKeptAnswers(language: string): Promise<void> {
  const lang = primaryLanguage(language);
  if (!formTablesEnabled(lang) || formTableSettled(lang)) return;
  const answers = await inTime(readKeptAnswers(store(), lang), KEPT_ANSWERS_WAIT_MS);
  if (!answers || answers.size === 0) return;
  useKeptAnswers(lang, answers);
  forms.askAgain(language);
}

/** Keep what the language's table says about these words for the next time a book is opened; nothing without a table. */
export async function keepTableAnswers(language: string, words: Iterable<string>): Promise<void> {
  const lang = primaryLanguage(language);
  if (!formTable(lang)) return;
  await keepAnswers(store(), lang, answersFor(lang, words, (word) => tableAnswer(lang, word)));
}

/** Show the download as begun, and then how far it has got, until it is stopped. */
function showProgress(language: string, signal: AbortSignal): (fraction: number) => void {
  setLoad(language, { kind: 'loading', progress: null });
  return (fraction) => {
    if (!signal.aborted) setLoad(language, { kind: 'loading', progress: fraction });
  };
}

/**
 * The reader asked for the language's table: turn it on and download it now. It is put to use when `showing`, the
 * language of the book open, is its language, and otherwise kept for the next book in it.
 */
export async function getFormTable(language: string, showing?: string): Promise<void> {
  const lang = primaryLanguage(language);
  setFormTablesEnabled(lang, true, showing);
  const files = filesFor(formTablesManifest.value, lang);
  if (attempts.has(lang) || asked.has(lang) || !files) return attempts.get(lang)?.done;
  const stop = new AbortController();
  asked.set(lang, stop);
  await keepFormTable(lang, files, stop.signal);
  if (asked.get(lang) === stop) asked.delete(lang);
}

async function keepFormTable(language: string, files: TableFile[], signal: AbortSignal): Promise<void> {
  try {
    await downloadTables(store(), files, showProgress(language, signal), signal);
    // A book in it was opened meanwhile: what is said of the table follows that.
    if (!attempts.has(language) && !formTable(language)) setLoad(language, null);
  } catch (error) {
    if (signal.aborted) return;
    console.warn('[hilight] the table of word forms could not be downloaded:', error);
    setLoad(language, failedWith(error));
  }
  await refreshFormTableBytes(language, files);
}

async function loadFormTable(language: string, signal: AbortSignal): Promise<void> {
  const manifest = await readManifest(store());
  if (manifest) formTablesManifest.value = manifest;
  const files = filesFor(manifest, language);
  if (!files || signal.aborted) return;
  const started = performance.now();
  const progress = showProgress(language, signal);
  try {
    const bytes = await loadTableBytes(store(), files, { download: true, signal, progress });
    if (!bytes || signal.aborted) return;
    const parts = (await readTablesAside(bytes)) ?? (await readTablesHere(bytes));
    const [usual, pairs] = await Promise.all([loadUsualForms(language), loadWordPairs(language)]);
    const table = tableInUse(joinTables(parts), language, usual, pairs);
    // The table's answers follow these lists (a pronoun is a word of its own): in use before them, a level given to "них" was saved under они.
    await loadGrammarLists(language);
    if (!keptShownLevels(language)) await beforeFirstTable(language, table);
    if (signal.aborted) return;
    formTableTimes[language] = performance.now() - started;
    try {
      performance.measure(`hilight forms ${language}`, { start: started });
    } catch {
      // Only for measuring.
    }
    setFormTable(language, table);
    setLoad(language, { kind: 'on' });
  } catch (error) {
    if (signal.aborted) return;
    // Said on the Storage page only: offline, or the download was cut. The next book opened in the language tries again.
    console.warn('[hilight] the table of word forms could not be loaded:', error);
    setLoad(language, failedWith(error));
  }
  await refreshFormTableBytes(language, files);
}

/**
 * Where no worker could read the tables: unpacked and indexed in the page, in slices, so that it stays responsive
 * while a book's first section is being marked (though over a second of a phone's time goes to it).
 */
async function readTablesHere(bytes: Uint8Array[]): Promise<FormTable[]> {
  const parts = [];
  for (const file of bytes) parts.push(await parseFormTableInSlices(await store().gunzip(file)));
  return parts;
}

async function refreshFormTableBytes(language: string, files: TableFile[]): Promise<void> {
  const bytes = await storedBytes(store(), files);
  formTableBytes.value = { ...formTableBytes.value, [language]: bytes };
}

/** For Settings: read the list of tables (the server's, else the kept copy) and how much of each is on the device. */
export async function refreshFormTables(): Promise<void> {
  const manifest = await readManifest(store());
  if (manifest) formTablesManifest.value = manifest;
  const known = manifest ?? formTablesManifest.value;
  if (!known) return;
  await Promise.all(Object.entries(known.languages).map(([language, { files }]) => refreshFormTableBytes(language, files)));
}

/** The switch: keep the answer; off stops using the table at once (its file stays), on loads it now when `showing` is its language. */
export function setFormTablesEnabled(language: string, enabled: boolean, showing?: string): void {
  const lang = primaryLanguage(language);
  const off = { ...formTablesOff.value };
  if (enabled) delete off[lang];
  else off[lang] = true;
  formTablesOff.value = off;
  const stored = Object.fromEntries(Object.keys(off).map((k) => [k, 'off']));
  writeStored(FORM_TABLES_KEY, JSON.stringify(stored));
  if (!enabled) {
    stopLoading(lang);
    setFormTable(lang, null);
    settleFormTable(lang);
    setLoad(lang, null);
  } else if (showing !== undefined && primaryLanguage(showing) === lang) {
    void offerFormTable(lang);
  }
}

/** Remove a language's table from the device; its use is turned off too, so that the next book does not fetch it again. */
export async function removeFormTableData(language: string): Promise<void> {
  const lang = primaryLanguage(language);
  setFormTablesEnabled(lang, false);
  const files = filesFor(formTablesManifest.value, lang);
  if (!files) return;
  await Promise.all([removeTableFiles(store(), files), removeKeptAnswers(store(), lang)]);
  await refreshFormTableBytes(lang, files);
}
