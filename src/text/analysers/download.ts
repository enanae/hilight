/**
 * The files of the language packs, kept in a store of their own (downloads/file-store.ts). The cache is keyed by URL;
 * the build gives each file a hashed name, or its address holds its version, so a file from an older version of the app
 * is never used for a new URL.
 */
import { downloadFailed } from '../../downloads/download-failure';
import type { ExpectedFile } from '../../downloads/fetch-checked';
import { createFileStore } from '../../downloads/file-store';

export const PACK_CACHE = 'hilight-word-data';

export const packFiles = createFileStore(PACK_CACHE, downloadFailed('language pack'));

/** Whether every one of the files is stored on this device. By name only: their size is checked when they are read. */
export async function arePackFilesStored(files: readonly ExpectedFile[]): Promise<boolean> {
  const urls = files.map((file) => file.url);
  return (await packFiles.storedOf(urls)).size === urls.length;
}

/** The bytes of those of the files that are stored on this device. */
export async function storedPackBytes(files: readonly ExpectedFile[]): Promise<number> {
  const stored = await packFiles.storedOf(files.map((file) => file.url));
  return files.filter((file) => stored.has(file.url)).reduce((sum, file) => sum + file.size, 0);
}

/**
 * A language pack's files, in order, each from this device or downloaded (all of them at once) and then stored.
 * `onProgress` gets the fraction 0..1 of the bytes to download that have arrived, and ends with 1 in any case, also
 * when nothing had to be downloaded.
 */
export async function readPackFiles(files: readonly ExpectedFile[], onProgress?: (fraction: number) => void): Promise<Uint8Array[]> {
  let told = 0;
  const bytes = await packFiles.fetchFiles(files, (fraction) => onProgress?.((told = fraction)), undefined, files.length);
  if (told < 1) onProgress?.(1);
  return bytes.map((file) => new Uint8Array(file));
}
