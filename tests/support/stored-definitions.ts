/**
 * The definitions kept on the device after some words of each language are looked up, with recorded answers from
 * Wiktionary (tools/compare-lookups/). See stored-samples.ts.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { openDB } from 'idb';
import { vi } from 'vitest';
import { offerFormTable, useFormsStorage } from '../../src/app/form-tables';
import { lookupWord } from '../../src/dictionary/lookup';
import { loadReworded } from '../../src/dictionary/reworded-definitions';
import { Answers, readRecorded } from '../../tools/compare-lookups/answers';
import { digestOf } from './stored-samples';

interface SampleWord {
  word: string;
  printed?: string;
  opening?: boolean;
  before?: string;
}

const RECORDED = readRecorded(['tools/first-page-check/recorded/wiktionary.json.gz', 'tools/compare-lookups/recorded.json.gz']);
/** Of each language's list, whose first words are those that are each found in a way of their own. */
const WORDS = 25;

const nothingKept = { match: async () => undefined, put: async () => {}, delete: async () => false, keys: async () => [] } as unknown as Cache;

function samplesOf(language: string): SampleWord[] {
  return (JSON.parse(readFileSync(`tools/compare-lookups/words/${language}.json`, 'utf8')) as { words: SampleWord[] }).words.slice(0, WORDS);
}

/** Everything kept for the words, and for the words they led to (a dictionary form, a compound's parts). */
export async function keptDefinitions(language: string): Promise<unknown[]> {
  const answers = new Answers(language, RECORDED);
  vi.stubGlobal('fetch', answers.fetch);
  useFormsStorage({ base: 'http://localhost/forms/', open: async () => nothingKept, gunzip: async (bytes) => gunzipSync(bytes).toString('utf8'), fetch: answers.fetch as typeof fetch });
  await offerFormTable(language);
  // A lookup waits 150 ms at most for the reworded texts: on a busy computer it kept the earlier ones, and the record differed.
  await loadReworded(language);
  for (const { word, ...print } of samplesOf(language)) await lookupWord(language, word, print);
  const database = await openDB('hilight-vocab');
  const rows = (await database.getAll('definition-cache')) as { language: string; word: string; source: string; definition: unknown }[];
  database.close();
  // Without the key they are kept under: raising the number alone changes nothing that is kept.
  return rows.filter((row) => row.language === language).map(({ word, definition }) => [word, definition]);
}

export const definitionsDigest = async (language: string): Promise<string> => digestOf(await keptDefinitions(language));
