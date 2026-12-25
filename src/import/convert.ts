/**
 * Turning a file that is not an epub into one, on the device: a PDF, a Kindle book without a lock, a plain text file
 * or subtitles. Loaded only when such a file is opened, and each reader (pdf.js, the Kindle reader) only when its
 * kind of file is. The epub made goes on into HiLight like any other book.
 */
import { epubFile, type DraftBook } from './book-file';
import { withoutGutenbergNotice } from './gutenberg';
import { kindleBook, LockedKindleError } from './kindle';
import { GarbledTextError, NoTextError, pdfBook } from './pdf';
import { subtitlesBook, textBook } from './plain-text';
import { isCodeLoadFailure, loadCode } from './code-load';
import { deviceSaysOffline } from '../dictionary/network';

export type MadeFrom = 'pdf' | 'kindle' | 'text' | 'subtitles';

/** Why a file could not be made into a book; 'offline': the code that reads its kind of file could not be loaded. */
export type NotMade = 'scanned' | 'unreadable' | 'password' | 'locked' | 'empty' | 'damaged' | 'offline';

/** pdf.js and its worker, served from the app's own address so that nothing leaves the device. */
async function loadPdfJs() {
  const [pdfjs, worker] = await loadCode(() => Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]));
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

/**
 * Adobe's character maps, which pdf.js needs to turn the text of many Chinese, Japanese and Korean PDFs back into
 * letters: about 170 small files, 1.7 MB in all, built into the app as files of their own. Only their addresses are
 * in the code; a PDF fetches the one or two it needs, and none is stored for offline use up front.
 */
const CHARACTER_MAPS = import.meta.glob<string>('/node_modules/pdfjs-dist/cmaps/*.bcmap', { query: '?url', import: 'default', eager: true });

/** What pdf.js asks for by name, from the app's own files: a character map. Fonts are not needed to read text. */
class AppFiles {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const url = kind === 'cMapUrl' ? CHARACTER_MAPS[`/node_modules/pdfjs-dist/cmaps/${filename}`] : undefined;
    if (!url) throw new Error(`pdf.js asked for ${kind} ${filename}, which HiLight does not have`);
    return new Uint8Array(await (await fetch(url)).arrayBuffer());
  }
}

/** pdf.js's options: files it asks for come from AppFiles, on the page, not from the worker. */
const PDF_OPTIONS = { BinaryDataFactory: AppFiles, useWorkerFetch: false, cMapUrl: 'app:/', cMapPacked: true };

async function draftOf(file: File, kind: MadeFrom): Promise<DraftBook> {
  const bytes = () => file.arrayBuffer().then((buffer) => new Uint8Array(buffer));
  if (kind === 'pdf') return pdfBook(await loadPdfJs(), await bytes(), file.name, PDF_OPTIONS);
  if (kind === 'kindle') return kindleBook(file, file.name);
  if (kind === 'subtitles') return subtitlesBook(await bytes(), file.name);
  return textBook(await bytes(), file.name);
}

/** The file as an epub, or why it could not be made one. */
export async function fileAsEpub(file: File, kind: MadeFrom): Promise<File | NotMade> {
  try {
    const draft = withoutGutenbergNotice(await draftOf(file, kind));
    if (!draft.chapters.some((chapter) => chapter.paragraphs.length > 0)) return kind === 'pdf' ? 'scanned' : 'empty';
    return epubFile(draft, file.name);
  } catch (error) {
    if (error instanceof NoTextError) return 'scanned';
    if (error instanceof GarbledTextError) return 'unreadable';
    if (error instanceof LockedKindleError) return 'locked';
    // pdf.js's error for a PDF that needs a password to open.
    if ((error as Error | null)?.name === 'PasswordException') return 'password';
    console.error('[hilight] could not read the file:', error);
    // The reader for PDFs or Kindle books did not load: the file is fine (N-reading-02). Offline, the first PDF or
    // Kindle book cannot load its reader, whatever the error says.
    if (isCodeLoadFailure(error) || (kind !== 'text' && kind !== 'subtitles' && deviceSaysOffline())) return 'offline';
    return 'damaged';
  }
}
