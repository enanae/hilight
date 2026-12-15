/**
 * How the text of a PDF is put back into paragraphs and chapters. A PDF only says where each piece of text sits on
 * its page; this works out the lines, the columns, the reading order, the running heads and page numbers to leave
 * out, the words broken at line ends, the paragraphs and the headings. It works on positions only, so it is tested
 * without a PDF (tests/pdf-layout.test.ts); src/import/pdf.ts reads the positions out of the file.
 */
import type { DraftChapter } from './book-file';
import { hyphenatedWords, joinLines } from './join-lines';

/** A piece of text on a page, as the PDF places it. x and y are its start, PDF style: y grows up the page. */
export interface PdfItem {
  text: string;
  x: number;
  y: number;
  width: number;
  /** The font size, in the same units. */
  size: number;
  /** The text runs right to left (Arabic, Hebrew). */
  rtl?: boolean;
  /** The text runs down the page (vertical Japanese or Chinese). */
  vertical?: boolean;
}

export interface PdfPage {
  width: number;
  height: number;
  items: PdfItem[];
}

/** A bookmark of the PDF (its outline): a chapter's title and the page it starts on, counted from 0. */
export interface PdfBookmark {
  title: string;
  page: number;
  /** How deep in the outline it sits: 0 for the top level, 1 for a bookmark inside one, and so on. */
  depth?: number;
}

/** A chapter of a long book covers at most about this many pages: fewer bookmarks than that means they are parts. */
const PAGES_PER_CHAPTER = 40;

/**
 * The bookmarks that start chapters. The top level, unless it is too few for the book's length (a book in two parts
 * with its chapters inside them): then the levels below it too, as long as no level gives more chapters than pages.
 */
export function chapterBookmarks(bookmarks: PdfBookmark[], pageCount: number): PdfBookmark[] {
  const deepest = Math.max(0, ...bookmarks.map((mark) => mark.depth ?? 0));
  let chosen = bookmarks.filter((mark) => (mark.depth ?? 0) === 0);
  for (let depth = 1; depth <= deepest && chosen.length < pageCount / PAGES_PER_CHAPTER; depth++) {
    const deeper = bookmarks.filter((mark) => (mark.depth ?? 0) <= depth);
    if (deeper.length > pageCount) break;
    chosen = deeper;
  }
  return chosen;
}

/** A line of text, in the page's reading direction: `line` grows towards the start of the page, `along` along the line. */
export interface Line {
  text: string;
  page: number;
  /** Where the line sits across the page: higher comes first (higher on the page, or further right in vertical text). */
  line: number;
  start: number;
  end: number;
  size: number;
  /** Which column of its page the line is in: 0 for one column or a line across both. */
  column: number;
}

interface Placed {
  text: string;
  line: number;
  start: number;
  end: number;
  size: number;
  rtl: boolean;
}

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}　-〿＀-￯]/u;

/** An item in the page's own reading terms. Vertical text reads in columns from right to left, each from the top. */
/**
 * Letters a PDF may hold in their printed shapes, made plain letters: Latin ligatures (ﬁ), Arabic letter forms (ﻣ),
 * the punctuation of vertical text (︑ for 、, ﹁ for 「), and Chinese characters that a font maps to the look-alike
 * radical signs (⼀ for 一, ⾛ for 走), as Japanese fonts in PDFs printed from a browser often do.
 */
const PRINTED_FORMS = /[\u2f00-\u2fdf\ufb00-\ufb06\ufb50-\ufdff\ufe10-\ufe19\ufe30-\ufe4f\ufe70-\ufefc]+/gu;
export const plainLetters = (text: string): string => text.replace(PRINTED_FORMS, (forms) => forms.normalize('NFKC'));

function placed(item: PdfItem, vertical: boolean): Placed {
  item = { ...item, text: plainLetters(item.text) };
  if (vertical) {
    // Turned text (Latin letters and numbers in a column) runs down from its start; upright characters sit above it.
    if (item.vertical) return { text: item.text, line: item.x + item.size / 2, start: -item.y, end: -item.y + item.width, size: item.size, rtl: false };
    return { text: item.text, line: item.x + item.size / 2, start: -(item.y + item.size), end: -item.y, size: item.size, rtl: false };
  }
  return { text: item.text, line: item.y, start: item.x, end: item.x + item.width, size: item.size, rtl: item.rtl ?? false };
}

/**
 * The pieces of a right-to-left line in reading order: from the right, except that a run of left-to-right pieces
 * inside it (a number, a Latin name) still reads from its left.
 */
const MIRRORED: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '«': '»', '»': '«' };

function rightToLeft(pieces: Placed[]): Placed[] {
  const sorted = [...pieces].sort((a, b) => b.start - a.start);
  const ordered: Placed[] = [];
  let run: Placed[] = [];
  const flush = () => {
    ordered.push(...run.sort((a, b) => a.start - b.start));
    run = [];
  };
  for (const piece of sorted) {
    if (piece.rtl || !/[\p{L}\p{N}]/u.test(piece.text)) {
      flush();
      // A bracket set on its own is its printed shape: read from the right, "(" closes.
      ordered.push(piece.rtl ? piece : { ...piece, text: piece.text.replace(/[()[\]{}«»]/gu, (c) => MIRRORED[c] ?? c) });
    } else run.push(piece);
  }
  flush();
  return ordered;
}

/** Pieces of text on one line put together in order, with a space where the gap between them is wide. */
function lineText(pieces: Placed[]): string {
  const rtl = pieces.filter((p) => p.rtl).length * 2 > pieces.filter((p) => p.text.trim()).length;
  const ordered = rtl ? rightToLeft(pieces) : [...pieces].sort((a, b) => a.start - b.start);
  let text = '';
  let lastEnd = Number.NaN;
  for (const piece of ordered) {
    const gap = rtl ? lastEnd - piece.end : piece.start - lastEnd;
    // pdf.js may start a piece with a space of its own where the pieces touch (a word set in parts): the gap decides.
    const own = text && gap < piece.size * 0.1 ? piece.text.replace(/^\s+/u, '') : piece.text;
    const wide = gap > piece.size * 0.18;
    const spaced = /\s$/u.test(text) || /^\s/u.test(own);
    const joinsWithout = NO_SPACES.test(text.slice(-1)) && NO_SPACES.test(own[0] ?? '');
    if (text && wide && !spaced && !joinsWithout) text += ' ';
    text += own;
    lastEnd = rtl ? piece.start : piece.end;
  }
  return text.replace(/\s+/gu, ' ').trim();
}

/** Group pieces whose lines are within half a font size of each other into lines, first line first. */
function groupLines(pieces: Placed[], page: number, column: number): Line[] {
  const sorted = [...pieces].sort((a, b) => b.line - a.line || a.start - b.start);
  const groups: Placed[][] = [];
  for (const piece of sorted) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(last[0]!.line - piece.line) < Math.max(last[0]!.size, piece.size) * 0.5) last.push(piece);
    else groups.push([piece]);
  }
  return groups
    .map((group) => ({
      text: lineText(group),
      page,
      line: group[0]!.line,
      start: Math.min(...group.map((p) => p.start)),
      end: Math.max(...group.map((p) => p.end)),
      size: median(group.map((p) => p.size)),
      column,
    }))
    .filter((line) => line.text !== '');
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/**
 * Where a page of two columns divides: a line down the middle part of the page with a clear band around it that
 * nearly every line of text leaves empty, while many lines have text on both sides. Null for a page of one column.
 */
function gutter(pieces: Placed[], pageWidth: number): number | null {
  const rows = groupLines(pieces, 0, 0).length;
  if (rows < 6) return null;
  // Rough lines: the pieces at about the same height, wherever they are across the page.
  const byRow = new Map<number, Placed[]>();
  for (const piece of pieces) {
    const key = Math.round(piece.line / Math.max(1, piece.size * 0.5));
    byRow.set(key, [...(byRow.get(key) ?? []), piece]);
  }
  const lines = [...byRow.values()];
  let best: { at: number; crossing: number } | null = null;
  for (let at = pageWidth * 0.3; at <= pageWidth * 0.7; at += pageWidth / 200) {
    const crossing = lines.filter((line) => line.some((p) => p.start < at + p.size * 0.6 && p.end > at - p.size * 0.6)).length;
    if (!best || crossing < best.crossing) best = { at, crossing };
  }
  if (!best || best.crossing > lines.length * 0.1) return null;
  // Columns side by side may not share their lines' heights: each side needs many lines of its own.
  const left = lines.filter((line) => line.some((p) => p.end <= best.at)).length;
  const right = lines.filter((line) => line.some((p) => p.start >= best.at)).length;
  return left >= lines.length * 0.3 && right >= lines.length * 0.3 ? best.at : null;
}

/** The page's lines in reading order: lines across the page as they come; between them, the left column, then the right. */
/**
 * Whether the page is set in vertical lines (Japanese, Chinese): most of its text is turned, or its characters, set
 * upright one by one, follow each other down the page more often than across it.
 */
function isVertical(items: PdfItem[]): boolean {
  const shown = items.filter((item) => item.text.trim() !== '');
  if (shown.filter((item) => item.vertical).length * 2 > shown.length) return true;
  const single = shown.filter((item) => [...item.text.trim()].length === 1 && NO_SPACES.test(item.text.trim()));
  if (single.length < shown.length * 0.5 || single.length < 10) return false;
  // The characters by where they sit, in cells of about a character, so that finding a neighbour does not mean
  // looking at every character on the page (a page of Chinese can hold thousands).
  const cell = Math.max(1, median(single.map((item) => item.size)));
  const grid = new Map<string, PdfItem[]>();
  const key = (x: number, y: number) => `${Math.round(x / cell)},${Math.round(y / cell)}`;
  for (const item of single) grid.set(key(item.x, item.y), [...(grid.get(key(item.x, item.y)) ?? []), item]);
  const neighbour = (item: PdfItem, dx: number, dy: number): boolean => {
    const x = item.x + dx;
    const y = item.y + dy;
    for (const ox of [-1, 0, 1]) {
      for (const oy of [-1, 0, 1]) {
        const near = grid.get(key(x + ox * cell, y + oy * cell)) ?? [];
        if (near.some((other) => other !== item && Math.abs(other.x - x) < item.size * 0.4 && Math.abs(other.y - y) < item.size * 0.4)) return true;
      }
    }
    return false;
  };
  let down = 0;
  let across = 0;
  for (const item of single) {
    if (neighbour(item, 0, -item.size * 1.1)) down++;
    if (neighbour(item, item.size * 1.05, 0)) across++;
  }
  return down > across * 2;
}

function pageLines(page: PdfPage, index: number): Line[] {
  const vertical = isVertical(page.items);
  const pieces = page.items.filter((item) => item.text.trim() !== '').map((item) => placed(item, vertical));
  const middle = vertical ? null : gutter(pieces, page.width);
  if (middle === null) return groupLines(pieces, index, 0);
  const across = groupLines(pieces.filter((p) => p.start < middle && p.end > middle), index, 0);
  const left = groupLines(pieces.filter((p) => p.end <= middle), index, 1);
  const right = groupLines(pieces.filter((p) => p.start >= middle), index, 2);
  const rtl = pieces.filter((p) => p.rtl).length * 2 > pieces.length;
  const [first, second] = rtl ? [right, left] : [left, right];
  const ordered: Line[] = [];
  let a = 0;
  let b = 0;
  for (const line of [...across, { line: -Infinity } as Line]) {
    // Each line across the page closes the columns above it.
    while (a < first.length && first[a]!.line > line.line) ordered.push(first[a++]!);
    while (b < second.length && second[b]!.line > line.line) ordered.push(second[b++]!);
    if (line.line !== -Infinity) ordered.push(line);
  }
  return ordered;
}

/** A line's text with its numbers made alike, to find the running heads that repeat with a new page number. */
const shape = (text: string): string => text.replace(/\d+/gu, '#').replace(/\s+/gu, ' ').trim().toLowerCase();

/** A page number on its own: "12", "- 12 -", "xii", "Page 12", "12 / 300", "12 of 300". */
const PAGE_NUMBER = /^[\s\-–—|]*(?:page\s*|p\.\s*|s\.\s*|side\s*|seite\s*|página\s*)?(?:\d{1,4}|[ivxlcdm]{1,7})(?:\s*(?:\/|of|av|von|de)\s*\d{1,4})?[\s\-–—|]*$/iu;

/** How many lines at the top and at the bottom of a page are looked at as possible running heads or feet. */
const EDGE_LINES = 2;

/**
 * The lines that are not the book's text: page numbers, and running heads and feet (the book's or chapter's name at
 * the top of each page, a copyright line at the foot). They sit at a page's top or bottom, in a size no bigger than
 * the text, and repeat over many pages, their numbers aside.
 */
function pageFurniture(pages: Line[][], bodySize: number): Set<Line> {
  const edges = pages.map((lines) => {
    const byPlace = [...lines].sort((a, b) => b.line - a.line);
    return [...new Set([...byPlace.slice(0, EDGE_LINES), ...byPlace.slice(-EDGE_LINES)])].filter((line) => line.size <= bodySize * 1.05);
  });
  const counts = new Map<string, number>();
  for (const lines of edges) for (const key of new Set(lines.map((line) => shape(line.text)))) counts.set(key, (counts.get(key) ?? 0) + 1);
  // On every page of a short document, or on a quarter of a long one's pages.
  const repeats = pages.length < 2 ? Infinity : pages.length < 4 ? pages.length : Math.max(3, pages.length * 0.25);
  const furniture = new Set<Line>();
  for (const lines of edges) {
    for (const line of lines) if (PAGE_NUMBER.test(line.text) || (counts.get(shape(line.text)) ?? 0) >= repeats) furniture.add(line);
  }
  return furniture;
}

/** Text that ends a sentence: a paragraph may end after it. */
const SENTENCE_END = /[.!?…:;。！？」』"”»)\]]$/u;

interface Paragraph {
  lines: string[];
  page: number;
  /** The page its last line is on. */
  lastPage: number;
  /** Set for a heading: its font size. */
  heading?: number;
}

/** How lines run in each column: the usual gap between lines, and where lines start and end. */
interface ColumnShape {
  gap: number;
  start: number;
  end: number;
}

function columnShapes(lines: Line[]): Map<string, ColumnShape> {
  const byColumn = new Map<string, Line[]>();
  for (const line of lines) {
    const key = `${line.page}:${line.column}`;
    byColumn.set(key, [...(byColumn.get(key) ?? []), line]);
  }
  const shapes = new Map<string, ColumnShape>();
  for (const [key, column] of byColumn) {
    const gaps = column.slice(1).map((line, i) => column[i]!.line - line.line).filter((gap) => gap > 0);
    const ends = column.map((line) => line.end).sort((a, b) => a - b);
    shapes.set(key, {
      gap: median(gaps) || median(column.map((line) => line.size)) * 1.2,
      start: median(column.map((line) => line.start)),
      end: ends[Math.floor(ends.length * 0.9)] ?? 0,
    });
  }
  return shapes;
}

/** A line that starts with a list item's label: (1), 1., a), i), or a bullet or dash, then its text. */
const LIST_LABEL = /^(?:\(?(?:\d{1,3}|[a-z]|[ivx]{1,4})[.)]|[•·▪–—-])\s+\S/u;

/** The lines in paragraphs: a new one after a wide gap, an indented line, a short line that ends a sentence, or a heading. */
function paragraphs(lines: Line[], bodySize: number, chapterPages: Set<number> = new Set()): Paragraph[] {
  const shapes = columnShapes(lines);
  const result: Paragraph[] = [];
  let previous: Line | null = null;
  for (const line of lines) {
    const heading = line.size >= bodySize * 1.25 && line.text.length < 120 ? line.size : undefined;
    const current = result[result.length - 1];
    const shape = shapes.get(`${line.page}:${line.column}`)!;
    let starts = true;
    // A chapter the bookmarks start on this page starts with its first line.
    const chapterStart = previous !== null && previous.page !== line.page && chapterPages.has(line.page);
    if (previous && current && !chapterStart) {
      const sameColumn = previous.page === line.page && previous.column === line.column;
      const prevShape = shapes.get(`${previous.page}:${previous.column}`)!;
      const endedShort = previous.end < prevShape.end - previous.size * 2.5 && SENTENCE_END.test(previous.text);
      if (current.heading !== undefined || heading !== undefined) {
        // A heading on two lines stays one heading.
        starts = !(current.heading !== undefined && heading !== undefined && sameColumn && Math.abs(current.heading - heading) < 0.5);
      } else if (sameColumn) {
        const gap = previous.line - line.line;
        const indented = line.start > shape.start + line.size * 0.8 && previous.start <= shape.start + line.size * 0.4;
        // A numbered point's own lines are indented under its text, past its number: they carry on the point.
        const hanging = indented && LIST_LABEL.test(previous.text);
        starts = gap > shape.gap * 1.45 || (indented && !hanging) || endedShort;
      } else {
        // A new column or page carries on the paragraph, unless the last line ended one.
        const indented = line.start > shape.start + line.size * 0.8;
        starts = endedShort || indented;
      }
    }
    if (starts || !current) result.push({ lines: [line.text], page: line.page, lastPage: line.page, ...(heading !== undefined ? { heading } : {}) });
    else {
      current.lines.push(line.text);
      current.lastPage = line.page;
    }
    previous = line;
  }
  return result;
}

/** About how many words a chapter has when the PDF gives no chapters: a few minutes' reading. */
const WORDS_PER_PART = 2500;

const wordCount = (text: string): number => {
  const spaced = text.split(/\s+/u).filter(Boolean).length;
  // Text without spaces between words counts its characters, two to a word.
  const unspaced = (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu) ?? []).length;
  return spaced + unspaced / 2;
};

/** The paragraphs in parts of about WORDS_PER_PART words, broken at a paragraph, each named by its pages. */
function partsByLength(paras: { text: string; page: number; lastPage: number }[]): DraftChapter[] {
  const chapters: DraftChapter[] = [];
  let current: { text: string; page: number; lastPage: number }[] = [];
  let words = 0;
  const close = () => {
    if (!current.length) return;
    const first = current[0]!.page + 1;
    const last = current[current.length - 1]!.lastPage + 1;
    chapters.push({ title: first === last ? `Page ${first}` : `Pages ${first}–${last}`, paragraphs: current.map((p) => p.text) });
    current = [];
    words = 0;
  };
  for (const para of paras) {
    current.push(para);
    words += wordCount(para.text);
    if (words >= WORDS_PER_PART) close();
  }
  close();
  return chapters;
}

/** The paragraphs split where `starts` says a chapter begins; text before the first is a chapter named `title`. */
function splitAt(paras: { text: string; page: number; heading?: number }[], startsChapter: (index: number) => string | null, title: string): DraftChapter[] {
  const chapters: DraftChapter[] = [];
  paras.forEach((para, index) => {
    const name = startsChapter(index);
    if (name !== null) chapters.push({ title: name, paragraphs: [] });
    else if (!chapters.length) chapters.push({ title, paragraphs: [] });
    if (name === null || name !== para.text) chapters[chapters.length - 1]!.paragraphs.push(para.text);
  });
  return chapters.filter((chapter) => chapter.paragraphs.length > 0);
}

/** Whether the PDF has text to read at all: a scanned book has pictures of pages and next to no text. */
export function hasText(pages: PdfPage[]): boolean {
  const characters = pages.reduce((sum, page) => sum + page.items.reduce((n, item) => n + item.text.trim().length, 0), 0);
  return characters >= Math.max(50, pages.length * 20);
}

/** Whether a page's text is mostly letters: a page whose fonts cannot be turned back into letters gives symbols. */
function readablePage(page: PdfPage): boolean {
  let characters = 0;
  let letters = 0;
  const letter = /[\p{L}\p{M}]/u;
  for (const item of page.items) {
    for (const char of item.text) {
      if (char.trim() === '') continue;
      characters++;
      if (letter.test(char)) letters++;
    }
  }
  return characters < 20 || letters >= characters * 0.6;
}

/** Whether the PDF's text can be read: most of its pages with text are letters, not symbols. */
export function readableText(pages: PdfPage[]): boolean {
  return pages.filter(readablePage).length >= pages.length * 0.7;
}

/**
 * A page's lines of text in reading order, the page counted from 0. A page of symbols (a broken font) has none, so
 * the rest of the book can still be read. Each page is laid out on its own, as it is read from the file, so that a
 * long book never keeps the page busy for long in one go.
 */
export function layoutPage(page: PdfPage, index: number): Line[] {
  return readablePage(page) ? pageLines(page, index) : [];
}

/**
 * The book's chapters, from its pages' lines (layoutPage). By the PDF's bookmarks when it has some; else by its
 * headings (text set larger than the rest, used at least twice); else in parts of a few minutes' reading, named by
 * their pages.
 */
export function chaptersOfLines(linesByPage: Line[][], bookmarks: PdfBookmark[], title: string): DraftChapter[] {
  const pageCount = linesByPage.length;
  const all = linesByPage.flat();
  const bodySize = median(all.flatMap((line) => Array<number>(Math.max(1, Math.round(line.text.length / 10))).fill(Math.round(line.size * 10) / 10)));
  const furniture = pageFurniture(linesByPage, bodySize);
  const kept = all.filter((line) => !furniture.has(line));
  const keepHyphen = hyphenatedWords(kept.map((line) => line.text).join('\n'));
  const marks = chapterBookmarks(bookmarks, pageCount).filter((mark) => mark.page >= 0 && mark.page < pageCount).sort((a, b) => a.page - b.page || (a.depth ?? 0) - (b.depth ?? 0));
  const chapterPages = new Set(marks.length >= 2 ? marks.map((mark) => mark.page) : []);
  const paras = paragraphs(kept, bodySize, chapterPages).map((p) => ({ text: joinLines(p.lines, keepHyphen, { hangulInsideWords: true }), page: p.page, lastPage: p.lastPage, ...(p.heading !== undefined ? { heading: p.heading } : {}) }));

  if (marks.length >= 2) {
    const firstOnPage = new Map<number, number>();
    paras.forEach((para, index) => {
      if (!firstOnPage.has(para.page)) firstOnPage.set(para.page, index);
    });
    const starts = new Map<number, string>();
    for (const mark of marks) {
      let page = mark.page;
      while (page < pageCount && !firstOnPage.has(page)) page++;
      const index = firstOnPage.get(page);
      // A part and its first chapter on one page: the chapter, the deeper bookmark (sorted after), names it.
      if (index !== undefined) starts.set(index, mark.title);
    }
    return splitAt(paras, (index) => starts.get(index) ?? null, title);
  }

  // Headings: the largest size used for at least two short lines, if there are not too many of them.
  const sizes = [...new Set(paras.filter((p) => p.heading !== undefined).map((p) => Math.round(p.heading! * 2) / 2))].sort((a, b) => b - a);
  for (const size of sizes) {
    const count = paras.filter((p) => p.heading !== undefined && Math.round(p.heading * 2) / 2 >= size).length;
    if (count >= 2 && count <= Math.max(3, pageCount)) {
      return splitAt(paras, (index) => {
        const para = paras[index]!;
        return para.heading !== undefined && Math.round(para.heading * 2) / 2 >= size ? para.text : null;
      }, title);
    }
  }
  return partsByLength(paras);
}

/** The book's chapters from its pages, laid out all at once (see chaptersOfLines). */
export function pdfChapters(pages: PdfPage[], bookmarks: PdfBookmark[], title: string): DraftChapter[] {
  return chaptersOfLines(pages.map(layoutPage), bookmarks, title);
}
