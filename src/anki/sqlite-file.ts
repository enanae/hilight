/**
 * Writes an SQLite database file from whole tables, once: what an Anki package holds (package.ts). It writes the file
 * format directly (https://www.sqlite.org/fileformat2.html) because that is about a hundred lines, against some
 * 400 kB to download for SQLite itself, which a reader would wait for on a phone.
 *
 * What it leaves out: indexes, changes to a file, and tables whose rows are not numbered. A table is a tree of pages:
 * its rows, in the order of their numbers, fill leaf pages; pages above them say which leaf holds which numbers. A row
 * too long for a page goes on in overflow pages.
 */

export type SqliteValue = string | number | null;

export interface SqliteTable {
  name: string;
  /** The CREATE TABLE statement. */
  sql: string;
  /** The rows with their row numbers, the numbers rising. A column declared INTEGER PRIMARY KEY is given as null: it is the row number. */
  rows: readonly { rowid: number; values: readonly SqliteValue[] }[];
}

const PAGE_SIZE = 4096;
/** The file's own header, at the start of its first page. */
const FILE_HEADER = 100;
const LEAF = 0x0d;
const INTERIOR = 0x05;
const LEAF_HEADER = 8;
const INTERIOR_HEADER = 12;
/** What a page notes of each of its cells: where it starts. */
const CELL_POINTER = 2;
/** The longest row kept whole on a leaf page, and the least of a longer one that stays there (the format's own rules). */
const MOST_ON_LEAF = PAGE_SIZE - 35;
const LEAST_ON_LEAF = Math.floor(((PAGE_SIZE - 12) * 32) / 255) - 23;
/** An overflow page's room for the row, after the number of the page that goes on. */
const ON_OVERFLOW = PAGE_SIZE - 4;
/** A version of SQLite that reads such a file, as the header asks for one. */
const SQLITE_VERSION = 3_040_000;

const utf8 = new TextEncoder();

/** The file's bytes. */
export function sqliteFile(tables: readonly SqliteTable[]): Uint8Array {
  const pages = new Pages();
  const first = pages.add();
  const schema = tables.map(({ name, sql, rows }, i) => ({ rowid: i + 1, values: ['table', name, name, tableTree(pages, rows), sql] }));
  const cells = schema.map((row) => leafCell(pages, row));
  if (sizeOf(cells) > PAGE_SIZE - FILE_HEADER - LEAF_HEADER) throw new RangeError('The tables’ statements do not fit on the first page.');
  writePage(first, LEAF, cells, FILE_HEADER);
  writeFileHeader(first, pages.count);
  return pages.bytes();
}

/** The pages of the file, numbered from 1. */
class Pages {
  private readonly list: Uint8Array[] = [];

  get count(): number {
    return this.list.length;
  }

  /** A new empty page; its number is then `count`. */
  add(): Uint8Array {
    const page = new Uint8Array(PAGE_SIZE);
    this.list.push(page);
    return page;
  }

  bytes(): Uint8Array {
    const file = new Uint8Array(this.list.length * PAGE_SIZE);
    this.list.forEach((page, i) => file.set(page, i * PAGE_SIZE));
    return file;
  }
}

/** A page of a table's tree, with the highest row number on it or under it. */
interface TreePage {
  page: number;
  lastRow: number;
}

/** Writes the table's rows and the pages over them; returns the number of the page at the top. */
function tableTree(pages: Pages, rows: SqliteTable['rows']): number {
  let level = leaves(pages, rows);
  while (level.length > 1) level = pagesOver(pages, level);
  return level[0]!.page;
}

function leaves(pages: Pages, rows: SqliteTable['rows']): TreePage[] {
  const written: TreePage[] = [];
  let cells: Uint8Array[] = [];
  let used = LEAF_HEADER;
  let lastRow = 0;
  const finish = () => {
    writePage(pages.add(), LEAF, cells);
    written.push({ page: pages.count, lastRow });
    cells = [];
    used = LEAF_HEADER;
  };
  for (const row of rows) {
    const cell = leafCell(pages, row);
    if (used + cell.length + CELL_POINTER > PAGE_SIZE) finish();
    cells.push(cell);
    used += cell.length + CELL_POINTER;
    lastRow = row.rowid;
  }
  // A table with no rows is one empty leaf.
  if (cells.length > 0 || written.length === 0) finish();
  return written;
}

/** The level of pages over `children`: each names its children, the last one in its header. */
function pagesOver(pages: Pages, children: readonly TreePage[]): TreePage[] {
  const written: TreePage[] = [];
  let group: TreePage[] = [];
  let used = INTERIOR_HEADER;
  const finish = () => {
    const last = group.at(-1)!;
    writePage(pages.add(), INTERIOR, group.slice(0, -1).map(childCell), 0, last.page);
    written.push({ page: pages.count, lastRow: last.lastRow });
    group = [];
    used = INTERIOR_HEADER;
  };
  children.forEach((child, i) => {
    group.push(child);
    used += childCell(child).length + CELL_POINTER;
    // A page needs two children or more: one left over at the end would have no page beside it.
    const left = children.length - i - 1;
    if (used + MOST_CHILD_CELL + CELL_POINTER > PAGE_SIZE && left !== 1) finish();
  });
  if (group.length > 0) finish();
  return written;
}

/** A child's page number (4 bytes) and its highest row number (at most 9). */
const MOST_CHILD_CELL = 2 * 13;

function childCell({ page, lastRow }: TreePage): Uint8Array {
  return joined([uint32(page), varint(lastRow)]);
}

/** A row as a leaf page holds it: its length, its number, and the row, the end of a long one on overflow pages. */
function leafCell(pages: Pages, { rowid, values }: { rowid: number; values: readonly SqliteValue[] }): Uint8Array {
  const record = recordOf(values);
  const head = [varint(record.length), varint(rowid)];
  if (record.length <= MOST_ON_LEAF) return joined([...head, record]);
  const wanted = LEAST_ON_LEAF + ((record.length - LEAST_ON_LEAF) % ON_OVERFLOW);
  const kept = wanted <= MOST_ON_LEAF ? wanted : LEAST_ON_LEAF;
  return joined([...head, record.subarray(0, kept), uint32(overflow(pages, record.subarray(kept)))]);
}

/** Writes the rest of a row on pages of its own, each naming the next; returns the number of the first. */
function overflow(pages: Pages, rest: Uint8Array): number {
  const first = pages.count + 1;
  for (let at = 0; at < rest.length; at += ON_OVERFLOW) {
    const page = pages.add();
    page.set(rest.subarray(at, at + ON_OVERFLOW), 4);
    if (at + ON_OVERFLOW < rest.length) page.set(uint32(pages.count + 1));
  }
  return first;
}

/** A row's values: the kind of each, then their bytes. */
function recordOf(values: readonly SqliteValue[]): Uint8Array {
  const stored = values.map(storedValue);
  const kinds = joined(stored.map(({ kind }) => varint(kind)));
  // The header's length counts its own bytes.
  const length = varint(kinds.length + varint(kinds.length + 1).length);
  return joined([length, kinds, ...stored.map(({ bytes }) => bytes)]);
}

const NOTHING = new Uint8Array(0);

function storedValue(value: SqliteValue): { kind: number; bytes: Uint8Array } {
  if (value === null) return { kind: 0, bytes: NOTHING };
  if (typeof value === 'string') {
    const bytes = utf8.encode(value);
    return { kind: 13 + 2 * bytes.length, bytes };
  }
  if (!Number.isSafeInteger(value)) throw new RangeError(`Only whole numbers are written: ${value}`);
  if (value === 0 || value === 1) return { kind: 8 + value, bytes: NOTHING };
  if (value >= -0x8000_0000 && value <= 0x7fff_ffff) return { kind: 4, bytes: uint32(value) };
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigInt64(0, BigInt(value));
  return { kind: 6, bytes };
}

/** Fills a page: its header, where each cell starts, and the cells, packed from the end of the page. */
function writePage(page: Uint8Array, kind: number, cells: readonly Uint8Array[], start = 0, rightmost?: number): void {
  const view = new DataView(page.buffer);
  let at = PAGE_SIZE;
  let pointer = start + (rightmost === undefined ? LEAF_HEADER : INTERIOR_HEADER);
  for (const cell of cells) {
    at -= cell.length;
    page.set(cell, at);
    view.setUint16(pointer, at);
    pointer += CELL_POINTER;
  }
  page[start] = kind;
  view.setUint16(start + 3, cells.length);
  view.setUint16(start + 5, at);
  if (rightmost !== undefined) view.setUint32(start + 8, rightmost);
}

function writeFileHeader(page: Uint8Array, pageCount: number): void {
  const view = new DataView(page.buffer);
  page.set(utf8.encode('SQLite format 3\0'));
  view.setUint16(16, PAGE_SIZE);
  // Written and read the plain way (no write-ahead log).
  page.set([1, 1, 0, 64, 32, 32], 18);
  // The change counter, and further on the counter the page count is true for: the same number.
  view.setUint32(24, 1);
  view.setUint32(28, pageCount);
  view.setUint32(40, 1);
  // The schema's format, and UTF-8.
  view.setUint32(44, 4);
  view.setUint32(56, 1);
  view.setUint32(92, 1);
  view.setUint32(96, SQLITE_VERSION);
}

/** A whole number of 0 or more in SQLite's short form: seven bits a byte, the first bit saying that more follow. */
function varint(value: number): Uint8Array {
  // Eight such bytes hold 56 bits, more than a safe integer's 53.
  const bytes = [value % 128];
  for (let rest = Math.floor(value / 128); rest > 0; rest = Math.floor(rest / 128)) bytes.unshift((rest % 128) | 128);
  return Uint8Array.from(bytes);
}

function uint32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value);
  return bytes;
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

const sizeOf = (cells: readonly Uint8Array[]): number => cells.reduce((size, cell) => size + cell.length + CELL_POINTER, 0);
