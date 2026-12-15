/**
 * Reading a PDF's text on the device with Mozilla's pdf.js, loaded only when a reader opens a PDF. The positions it
 * gives go to pdf-layout.ts, which puts the text back into paragraphs and chapters.
 */
import type { DraftBook } from './book-file';
import { titleFromFileName } from './book-file';
import { hasText, pdfChapters, readableText, type PdfBookmark, type PdfItem, type PdfPage } from './pdf-layout';

/** The part of pdf.js used here; the browser and the tests each load their own build of it. */
export interface PdfJs {
  getDocument(options: Record<string, unknown>): { promise: Promise<PdfDocument>; destroy(): Promise<void> };
}

interface PdfDocument {
  numPages: number;
  getPage(number: number): Promise<{
    getViewport(options: { scale: number }): { width: number; height: number };
    getTextContent(): Promise<{ items: unknown[]; styles: Record<string, { vertical?: boolean }> }>;
    cleanup(): void;
  }>;
  getOutline(): Promise<{ title: string; dest: string | unknown[] | null }[] | null>;
  getDestination(id: string): Promise<unknown[] | null>;
  getPageIndex(ref: unknown): Promise<number>;
  getMetadata(): Promise<{ info: unknown }>;
}

interface TextItem {
  str: string;
  dir: string;
  transform: number[];
  width: number;
  height: number;
  fontName: string;
}

/** A PDF whose pages are pictures of text (a scan): HiLight has no text to read in it. */
export class NoTextError extends Error {
  constructor() {
    super('The PDF has no text, only pictures of its pages');
    this.name = 'NoTextError';
  }
}

/**
 * A PDF whose text is stored in a way that cannot be turned back into letters (its fonts have no map from their
 * shapes to letters): what comes out is mostly symbols.
 */
export class GarbledTextError extends Error {
  constructor() {
    super("The PDF's text cannot be turned back into letters");
    this.name = 'GarbledTextError';
  }
}

function itemOf(raw: TextItem, vertical: boolean): PdfItem {
  const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = raw.transform;
  if (vertical) return { text: raw.str, x, y, width: raw.height, size: raw.width || Math.hypot(a, b), vertical: true };
  // Text turned a quarter round, as Latin letters and numbers in a vertical line are.
  if (Math.abs(b) > Math.abs(a)) return { text: raw.str, x, y, width: raw.width, size: Math.hypot(a, b), vertical: true };
  return { text: raw.str, x, y, width: raw.width, size: Math.hypot(c, d) || raw.height, rtl: raw.dir === 'rtl' };
}

/** The top level of the PDF's bookmarks, with the page each leads to. Bookmarks that lead nowhere are left out. */
async function bookmarksOf(pdf: PdfDocument): Promise<PdfBookmark[]> {
  const outline = (await pdf.getOutline().catch(() => null)) ?? [];
  const marks: PdfBookmark[] = [];
  for (const entry of outline) {
    try {
      const dest = typeof entry.dest === 'string' ? await pdf.getDestination(entry.dest) : entry.dest;
      const target = dest?.[0];
      const page = typeof target === 'number' ? target : target ? await pdf.getPageIndex(target) : -1;
      if (page >= 0 && entry.title.trim()) marks.push({ title: entry.title.trim(), page });
    } catch {
      // A broken bookmark is left out.
    }
  }
  return marks;
}

/** The document's own title and author, when they are real ones: not empty, and not a file name a tool put there. */
function infoOf(info: unknown): { title: string; author: string } {
  const record = (info ?? {}) as Record<string, unknown>;
  const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const title = clean(record.Title);
  const fileLike = /\.(docx?|pdf|indd|tex|odt|rtf|pages)$/iu.test(title) || /^(microsoft word|untitled)/iu.test(title);
  const author = clean(record.Author);
  // Some tools write their own placeholder ("ARRAY(0x2c7cf020)", "Unknown") where the author goes.
  const realAuthor = /^(array\(0x[\da-f]+\)|unknown|author|administrator|user)$/iu.test(author) ? '' : author;
  return { title: fileLike ? '' : title, author: realAuthor };
}

/** The PDF's pages as positioned text, its bookmarks, title and author. */
export async function readPdf(pdfjs: PdfJs, data: Uint8Array, options: Record<string, unknown> = {}): Promise<{ pages: PdfPage[]; bookmarks: PdfBookmark[]; title: string; author: string }> {
  const task = pdfjs.getDocument({ data, isEvalSupported: false, ...options });
  const pdf = await task.promise;
  try {
    const pages: PdfPage[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = (content.items as TextItem[])
        .filter((item) => typeof item.str === 'string' && item.str !== '')
        .map((item) => itemOf(item, content.styles[item.fontName]?.vertical === true));
      pages.push({ width, height, items });
      page.cleanup();
    }
    const { info } = await pdf.getMetadata().catch(() => ({ info: {} }));
    return { pages, bookmarks: await bookmarksOf(pdf), ...infoOf(info) };
  } finally {
    await task.destroy();
  }
}

/** The PDF as a book. Throws NoTextError for a PDF of pictures only. */
export async function pdfBook(pdfjs: PdfJs, data: Uint8Array, fileName: string, options: Record<string, unknown> = {}): Promise<DraftBook> {
  const read = await readPdf(pdfjs, data, options);
  if (!hasText(read.pages)) throw new NoTextError();
  if (!readableText(read.pages)) throw new GarbledTextError();
  const title = read.title || titleFromFileName(fileName);
  return { title, author: read.author, chapters: pdfChapters(read.pages, read.bookmarks, title) };
}
