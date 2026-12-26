/** The files of translation on the device, its engine and language models, kept in a store of their own (downloads/file-store.ts). */
import { DownloadError, downloadFailureMessages, type DownloadFailure } from '../downloads/download-failure';
import { createFileStore } from '../downloads/file-store';

export const TRANSLATION_CACHE = 'hilight-translation-data';

/** What the reader is told, per failure of a translation download. */
export const DOWNLOAD_FAILURE_MESSAGES = downloadFailureMessages('translation files');

/** A download of translation files that failed. */
export class TranslationDownloadError extends DownloadError {
  constructor(reason: DownloadFailure, detail: string) {
    super(reason, detail, DOWNLOAD_FAILURE_MESSAGES[reason]);
    this.name = 'TranslationDownloadError';
  }
}

export const translationFiles = createFileStore(TRANSLATION_CACHE, (reason, detail) => new TranslationDownloadError(reason, detail));
export const { storedOf, forget: forgetStored, storedData, removeStored, pruneStored, fetchFiles } = translationFiles;
