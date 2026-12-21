/**
 * Kindle books (MOBI, AZW, AZW3) without a lock, read on the device with foliate-js's MOBI reader (MIT licence),
 * loaded only when a reader opens one. Each part of the book becomes a chapter, named from the book's own contents
 * list. Pictures are left out: HiLight reads the words.
 */
import { unzlibSync } from 'fflate';
import { loadCode } from './code-load';
import type { DraftBook, DraftChapter } from './book-file';
import { titleFromFileName } from './book-file';

/** A Kindle book a shop has locked (DRM), so that only its own app can read it. */
export class LockedKindleError extends Error {
  constructor() {
    super('The Kindle book is locked (DRM)');
    this.name = 'LockedKindleError';
  }
}

/** Whether the book's text is locked: a Topaz book, or one whose first record's header (PalmDOC) sets its encryption field. */
export async function kindleLocked(file: Blob): Promise<boolean> {
  const head = new DataView(await file.slice(0, 86).arrayBuffer());
  // A Topaz book (an older Kindle format, "TPZ"), which Amazon only ever sold locked.
  if (head.byteLength >= 3 && String.fromCharCode(head.getUint8(0), head.getUint8(1), head.getUint8(2)) === 'TPZ') return true;
  if (head.byteLength < 86) return false;
  const firstRecord = head.getUint32(78);
  const header = new DataView(await file.slice(firstRecord, firstRecord + 16).arrayBuffer());
  return header.byteLength >= 14 && header.getUint16(12) !== 0;
}

interface MobiSection {
  linear?: string;
  createDocument(): Promise<Document>;
}

interface TocItem {
  label: string;
  href: string;
  subitems?: TocItem[];
}

interface MobiBook {
  metadata: { title?: string; author?: string[] | string; language?: string[] | string };
  toc?: TocItem[];
  sections: MobiSection[];
  resolveHref(href: string): Resolved | Promise<Resolved>;
}

/** Where a contents entry leads: a part of the book and, inside it, the place its chapter starts. */
interface Resolved {
  index: number;
  anchor?: (doc: Document) => Element | null;
}

/** A block of text, or the place where a chapter of the contents list starts. */
type Block = { text: string; heading: boolean } | { chapter: string };

/** The attribute that marks where a contents entry leads inside a part's document. */
const CHAPTER_MARK = 'data-hilight-chapter';

const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'TD', 'TH', 'DT', 'DD', 'PRE', 'CENTER']);
const HEADINGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

/** An element's text, with a space where a line break (<br>) is: older Kindle books break lines that way. */
function textOf(element: Element): string {
  let text = '';
  const walk = (node: Node) => {
    if (node.nodeType === 3) text += node.nodeValue ?? '';
    else if (node.nodeName.toUpperCase() === 'BR') text += ' ';
    else for (const child of node.childNodes) walk(child);
  };
  walk(element);
  return text.replace(/\s+/gu, ' ').trim();
}

/**
 * The section's blocks of text in order, each marked when it is a heading, with the places the contents list leads to
 * (marked with CHAPTER_MARK) in between. Blocks inside blocks are read on their own.
 */
function blocksOf(doc: Document): Block[] {
  const blocks: Block[] = [];
  const walk = (element: Element) => {
    const mark = element.getAttribute(CHAPTER_MARK);
    if (mark !== null) blocks.push({ chapter: mark });
    const inner = [...element.children].some((child) => BLOCKS.has(child.tagName.toUpperCase()) || child.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,blockquote'));
    if (BLOCKS.has(element.tagName.toUpperCase()) && !inner) {
      // A place the contents list leads to inside the block starts its chapter before it.
      for (const marked of element.querySelectorAll(`[${CHAPTER_MARK}]`)) blocks.push({ chapter: marked.getAttribute(CHAPTER_MARK)! });
      const text = textOf(element);
      if (text) blocks.push({ text, heading: HEADINGS.has(element.tagName.toUpperCase()) });
      return;
    }
    for (const child of element.children) walk(child);
  };
  const body = doc.body ?? doc.documentElement;
  if (body) walk(body);
  return blocks;
}

/** The contents list's entries, those inside others too, in order. */
const tocEntries = (items: TocItem[] = []): TocItem[] => items.flatMap((item) => [item, ...tocEntries(item.subitems)]);

/**
 * Whether a block reads as a chapter's title: a heading, or a short first line that does not end a sentence
 * ("Capítulo primero. Que trata de la condición…"), as older Kindle books set their titles in bold paragraphs.
 */
const titleLike = (block: { text: string; heading: boolean }, more: boolean): boolean =>
  block.heading || (more && block.text.length <= 120 && !/[.!?…:;,]$/u.test(block.text));

/** Open the Kindle file as a book. Throws LockedKindleError for a locked one. */
export async function kindleBook(file: Blob, fileName: string): Promise<DraftBook> {
  if (await kindleLocked(file)) throw new LockedKindleError();
  const { MOBI } = await loadCode(() => import('foliate-js/mobi.js'));
  const book = (await new MOBI({ unzlib: (data: Uint8Array) => unzlibSync(data) }).open(file)) as MobiBook;
  // Where each entry of the contents list leads: a part of the book, and the place inside it.
  const entries: { label: string; at: Resolved }[] = [];
  for (const item of tocEntries(book.toc)) {
    try {
      if (item.label.trim()) entries.push({ label: item.label.trim(), at: await book.resolveHref(item.href) });
    } catch {
      // An entry that leads nowhere is left out.
    }
  }
  const title = book.metadata.title?.trim() || titleFromFileName(fileName);
  // A chapter starts at each place the contents list leads to. A part of the book (the book's own page break) the
  // list does not lead into goes on with the chapter before it; with no list, each part is a chapter, named by its
  // title line, else numbered.
  const chapters: DraftChapter[] = [];
  const named = entries.length >= 2;
  for (const [index, section] of book.sections.entries()) {
    if (section.linear === 'no') continue;
    const doc = await section.createDocument();
    for (const entry of entries.filter((e) => e.at.index === index)) {
      const place = entry.at.anchor?.(doc) ?? doc.body?.firstElementChild ?? null;
      if (place && !place.hasAttribute(CHAPTER_MARK)) place.setAttribute(CHAPTER_MARK, entry.label);
    }
    const blocks = blocksOf(doc);
    const texts = blocks.filter((block) => 'text' in block);
    if (!named && texts.length) {
      const first = texts[0]!;
      const heading = titleLike(first, texts.length > 1) ? first.text : null;
      chapters.push({ title: heading ?? `Part ${chapters.length + 1}`, paragraphs: (heading !== null ? texts.slice(1) : texts).map((block) => block.text) });
      continue;
    }
    for (const block of blocks) {
      if ('chapter' in block) chapters.push({ title: block.chapter, paragraphs: [] });
      else {
        if (!chapters.length) chapters.push({ title, paragraphs: [] });
        const chapter = chapters[chapters.length - 1]!;
        // The chapter's own title line, right after the place the list leads to, is its name already.
        if (!(chapter.paragraphs.length === 0 && block.text === chapter.title)) chapter.paragraphs.push(block.text);
      }
    }
  }
  const author = Array.isArray(book.metadata.author) ? book.metadata.author.join(', ') : (book.metadata.author ?? '');
  // The language the book's record names (EXTH 524), kept as an epub's would be (red team 21 Dec, F2).
  const language = [book.metadata.language].flat().find((tag) => typeof tag === 'string' && tag.trim())?.trim();
  return { title, author, chapters, ...(language && { language }) };
}
