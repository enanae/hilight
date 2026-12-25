/**
 * The downloadable dictionaries (src/dictionary/offline-dictionary.ts) in the running app: what Settings, Data,
 * "Downloads" shows for the language being read, and its Download and Remove. Nothing is downloaded unless the reader
 * presses Download.
 */
import { signal } from '@preact/signals';
import { isOnline } from '../dictionary/network';
import { availableDictionary, dictionaryBuild, downloadDictionary, leftoverDictionaryBytes, removeDictionary, storedDictionary, type DownloadResult } from '../dictionary/offline-dictionary';
import type { DownloadState } from './download-state';
import languageFiles from './language-files.json';
import { primaryLanguage } from '../text/word-key';

/** Bytes of each language's dictionary stored on this device, as last checked (absent: not checked yet). */
export const dictionaryBytes = signal<Record<string, number>>({});
/** A download running or failed in this session, by language. */
export const dictionaryLoads = signal<Record<string, DownloadState>>({});
/** Bytes of each language's dictionary left by a download that was cut off, as last checked. */
export const dictionaryLeftovers = signal<Record<string, number>>({});

/** The size of the language's dictionary on the site, in bytes (tools/language-files.mjs), or 0 when it has none. */
export function dictionarySize(language: string): number {
  return (languageFiles.dictionaries as Record<string, number>)[language] ?? 0;
}

function setLoad(language: string, load: DownloadState | null): void {
  const next = { ...dictionaryLoads.value };
  if (load) next[language] = load;
  else delete next[language];
  dictionaryLoads.value = next;
}

/** Read how much of the language's dictionary is on this device. */
export async function refreshDictionary(language: string): Promise<void> {
  const index = await storedDictionary(language).catch(() => null);
  dictionaryBytes.value = { ...dictionaryBytes.value, [language]: index?.bytes ?? 0 };
  dictionaryLeftovers.value = { ...dictionaryLeftovers.value, [language]: await leftoverDictionaryBytes(language).catch(() => 0) };
}

/** Which build of the language's dictionary this version of the app came with (tools/language-files.mjs), or null. */
export function dictionaryBuildOnSite(language: string): string | null {
  return (languageFiles.dictionaryBuilds as Record<string, string>)[language] ?? null;
}

/** The downloads running, by language, so that Remove stops one before it stores its index. */
const running = new Map<string, AbortController>();

async function download(language: string, quiet: boolean): Promise<DownloadResult> {
  if (dictionaryLoads.value[language]?.kind === 'loading') return 'cancelled';
  const controller = new AbortController();
  running.set(language, controller);
  setLoad(language, { kind: 'loading', progress: 0 });
  try {
    const result = await downloadDictionary(language, {
      signal: controller.signal,
      progress: (stored, total) => setLoad(language, { kind: 'loading', progress: total > 0 ? stored / total : 0 }),
    });
    setLoad(language, result === 'done' || result === 'cancelled' || quiet ? null : { kind: 'failed', reason: result });
    await refreshDictionary(language);
    return result;
  } finally {
    if (running.get(language) === controller) running.delete(language);
  }
}

/** Download the language's dictionary, showing its progress; a second press while it runs does nothing. */
export function getDictionary(language: string): Promise<DownloadResult> {
  return download(language, false);
}

/**
 * For a book opened in this language: when a dictionary of it is stored and the site has rebuilt it since, download the
 * new build in the background (the format of its lines may have changed too, as Arabic's did on 17 Dec 2026). The
 * stored one answers until the new one is whole (downloadDictionary); a failure says nothing, and the next book opened
 * tries again. Null when nothing was downloaded.
 */
export async function updateDictionary(language: string): Promise<DownloadResult | null> {
  const code = primaryLanguage(language);
  const expected = dictionaryBuildOnSite(code);
  if (!expected || !isOnline() || running.has(code)) return null;
  const stored = await storedDictionary(code).catch(() => null);
  if (!stored || dictionaryBuild(stored) === expected) return null;
  // The site may hold a newer build than this app knows of (a tab not reloaded): download only a build not stored.
  const site = await availableDictionary(code);
  if (!site || dictionaryBuild(site) === dictionaryBuild(stored)) return null;
  return download(code, true);
}

/** Remove the language's dictionary from this device, stopping its download if one runs. */
export async function dropDictionary(language: string): Promise<void> {
  running.get(language)?.abort();
  await removeDictionary(language);
  setLoad(language, null);
  await refreshDictionary(language);
}
