/**
 * Kindle books (MOBI, AZW, AZW3) without a lock, read on the device with foliate-js's MOBI reader (MIT licence),
 * loaded only when a reader opens one. Each part of the book becomes a chapter, named from the book's own contents
 * list. Pictures are left out: HiLight reads the words.
 */
import { unzlibSync } from 'fflate';
import type { DraftBook, DraftChapter } from './book-file';
import { titleFromFileName } from './book-file';

/** A Kindle book a shop has locked (DRM), so that only its own app can read it. */
export class LockedKindleError extends Error {
  constructor() {
    super('The Kindle book is locked (DRM)');
    this.name = 'LockedKindleError';
  }
}

/** Whether the book's text is locked: the encryption field of its first record's header (PalmDOC) is set. */
export async function kindleLocked(file: Blob): Promise<boolean> {
  const head = new DataView(await file.slice(0, 86).arrayBuffer());
  if (head.byteLength < 86) return false;
  const firstRecord = head.getUint32(78);
  const header = new DataView(await file.slice(firstRecord, firstRecord + 16).arrayBuffer());
  return header.byteLength >= 14 && header.getUint16(12) !== 0;
}

interface MobiSection {
  linear?: string;
  createDocument(): Promise<Document>;
}

interface MobiBook {
  metadata: { title?: string; author?: string[] | string };
  toc?: { label: string; href: string }[];
  sections: MobiSection[];
  resolveHref(href: string): { index: number } | Promise<{ index: number }>;
}

const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'TD', 'TH', 'DT', 'DD', 'PRE', 'CENTER']);
const HEADINGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

/** The section's blocks of text in order, each marked when it is a heading. Blocks inside blocks are read on their own. */
function blocksOf(doc: Document): { text: string; heading: boolean }[] {
  const blocks: { text: string; heading: boolean }[] = [];
  const walk = (element: Element) => {
    const inner = [...element.children].some((child) => BLOCKS.has(child.tagName.toUpperCase()) || child.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,blockquote'));
    if (BLOCKS.has(element.tagName.toUpperCase()) && !inner) {
      const text = (element.textContent ?? '').replace(/\s+/gu, ' ').trim();
      if (text) blocks.push({ text, heading: HEADINGS.has(element.tagName.toUpperCase()) });
      return;
    }
    for (const child of element.children) walk(child);
  };
  const body = doc.body ?? doc.documentElement;
  if (body) walk(body);
  return blocks;
}

/** Open the Kindle file as a book. Throws LockedKindleError for a locked one. */
export async function kindleBook(file: Blob, fileName: string): Promise<DraftBook> {
  if (await kindleLocked(file)) throw new LockedKindleError();
  const { MOBI } = await import('foliate-js/mobi.js');
  const book = (await new MOBI({ unzlib: (data: Uint8Array) => unzlibSync(data) }).open(file)) as MobiBook;
  // The contents list names the sections it leads to.
  const names = new Map<number, string>();
  for (const item of book.toc ?? []) {
    try {
      const { index } = await book.resolveHref(item.href);
      if (!names.has(index) && item.label.trim()) names.set(index, item.label.trim());
    } catch {
      // An entry that leads nowhere is left out.
    }
  }
  const title = book.metadata.title?.trim() || titleFromFileName(fileName);
  const chapters: DraftChapter[] = [];
  for (const [index, section] of book.sections.entries()) {
    if (section.linear === 'no') continue;
    const blocks = blocksOf(await section.createDocument());
    if (!blocks.length) continue;
    const named = names.get(index) ?? (blocks[0]!.heading ? blocks[0]!.text : null);
    if (named !== null || !chapters.length) chapters.push({ title: named ?? title, paragraphs: [] });
    const paragraphs = blocks[0]!.heading && blocks[0]!.text === named ? blocks.slice(1) : blocks;
    chapters[chapters.length - 1]!.paragraphs.push(...paragraphs.map((block) => block.text));
  }
  const author = Array.isArray(book.metadata.author) ? book.metadata.author.join(', ') : (book.metadata.author ?? '');
  return { title, author, chapters };
}
