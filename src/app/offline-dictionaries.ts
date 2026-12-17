/**
 * The downloadable dictionaries (src/dictionary/offline-dictionary.ts) in the running app: what Settings, Data,
 * "Downloads" shows for the language being read, and its Download and Remove. Nothing is downloaded unless the reader
 * presses Download.
 */
import { signal } from '@preact/signals';
import { downloadDictionary, removeDictionary, storedDictionary, type DownloadResult } from '../dictionary/offline-dictionary';
import languageFiles from './language-files.json';

export type DictionaryLoad = { kind: 'loading'; progress: number } | { kind: 'failed'; reason: Exclude<DownloadResult, 'done' | 'cancelled'> };

/** Bytes of each language's dictionary stored on this device, as last checked (absent: not checked yet). */
export const dictionaryBytes = signal<Record<string, number>>({});
/** A download running or failed in this session, by language. */
export const dictionaryLoads = signal<Record<string, DictionaryLoad>>({});

/** The size of the language's dictionary on the site, in bytes (tools/language-files.mjs), or 0 when it has none. */
export function dictionarySize(language: string): number {
  return (languageFiles.dictionaries as Record<string, number>)[language] ?? 0;
}

function setLoad(language: string, load: DictionaryLoad | null): void {
  const next = { ...dictionaryLoads.value };
  if (load) next[language] = load;
  else delete next[language];
  dictionaryLoads.value = next;
}

/** Read how much of the language's dictionary is on this device. */
export async function refreshDictionary(language: string): Promise<void> {
  const index = await storedDictionary(language).catch(() => null);
  dictionaryBytes.value = { ...dictionaryBytes.value, [language]: index?.bytes ?? 0 };
}

/** Download the language's dictionary, showing its progress; a second press while it runs does nothing. */
export async function getDictionary(language: string): Promise<DownloadResult> {
  if (dictionaryLoads.value[language]?.kind === 'loading') return 'cancelled';
  setLoad(language, { kind: 'loading', progress: 0 });
  const result = await downloadDictionary(language, { progress: (stored, total) => setLoad(language, { kind: 'loading', progress: total > 0 ? stored / total : 0 }) });
  setLoad(language, result === 'done' || result === 'cancelled' ? null : { kind: 'failed', reason: result });
  await refreshDictionary(language);
  return result;
}

/** Remove the language's dictionary from this device. */
export async function dropDictionary(language: string): Promise<void> {
  await removeDictionary(language);
  setLoad(language, null);
  await refreshDictionary(language);
}
