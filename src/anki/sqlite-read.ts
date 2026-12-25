/**
 * Reads the rows of a table in an SQLite file, all of it in memory, without SQL: an Anki collection is one, and an
 * import needs three or four of its tables from beginning to end (sqlite-file.ts writes them). Follows the file format
 * as SQLite describes it (https://www.sqlite.org/fileformat2.html). Only what a finished file holds is read: no
 * journal, and text in UTF-8, as Anki writes it.
 */
import type { SqliteValue } from './sqlite-file';

/** A row by its columns' names; `rowid` stands in for the column that is the table's integer key. */
export type SqliteRow = Record<string, SqliteValue | Uint8Array>;

/** The file is not an SQLite file, or not a whole one. */
export class NotSqliteError extends Error {}

const HEADER = 'SQLite format 3\u0000';
const HEADER_BYTES = 100;

/** The kinds of page a table is made of, by their first byte. */
const INNER_INDEX = 2;
const INNER_TABLE = 5;
const LEAF_INDEX = 10;
const LEAF_TABLE = 13;

interface TableInfo {
  root: number;
  columns: string[];
  /** The column that holds the row's own number, stored apart from the others. */
  rowidColumn: string | null;
}

export class SqliteReader {
  readonly #bytes: Uint8Array;
  readonly #view: DataView;
  readonly #pageSize: number;
  /** The bytes of a page that hold rows. */
  readonly #usable: number;
  readonly #tables: Map<string, TableInfo>;
  readonly #text = new TextDecoder();

  constructor(bytes: Uint8Array) {
    if (bytes.length < HEADER_BYTES || new TextDecoder().decode(bytes.subarray(0, HEADER.length)) !== HEADER) throw new NotSqliteError('Not an SQLite file');
    this.#bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const size = this.#view.getUint16(16);
    this.#pageSize = size === 1 ? 65_536 : size;
    this.#usable = this.#pageSize - bytes[20]!;
    this.#tables = this.#readTables();
  }

  has(table: string): boolean {
    return this.#tables.has(table);
  }

  /** The table's rows, one at a time, in the order of their keys. */
  *rows(table: string): Generator<SqliteRow> {
    const info = this.#tables.get(table);
    if (!info) return;
    for (const { rowid, values } of this.#records(info.root)) {
      const row: SqliteRow = {};
      info.columns.forEach((column, i) => (row[column] = column === info.rowidColumn ? rowid : (values[i] ?? null)));
      yield row;
    }
  }

  #readTables(): Map<string, TableInfo> {
    const tables = new Map<string, TableInfo>();
    for (const { values } of this.#records(1)) {
      const [type, name, , root, sql] = values;
      if (type === 'table' && typeof name === 'string' && typeof root === 'number' && typeof sql === 'string') tables.set(name, { root, ...columnsOf(sql) });
    }
    return tables;
  }

  /** The records below a page. `visited` stops a damaged file from leading in a circle. */
  *#records(page: number, visited = new Set<number>()): Generator<{ rowid: number; values: (SqliteValue | Uint8Array)[] }> {
    const start = (page - 1) * this.#pageSize;
    if (page < 1 || start + this.#pageSize > this.#bytes.length || visited.has(page)) throw new NotSqliteError(`Page ${page} is missing`);
    visited.add(page);
    const header = start + (page === 1 ? HEADER_BYTES : 0);
    const kind = this.#bytes[header]!;
    const isInner = kind === INNER_TABLE || kind === INNER_INDEX;
    const isTable = kind === INNER_TABLE || kind === LEAF_TABLE;
    if (!isInner && !isTable && kind !== LEAF_INDEX) throw new NotSqliteError(`Page ${page} holds no rows`);
    const cells = this.#view.getUint16(header + 3);
    const pointers = header + (isInner ? 12 : 8);
    for (let i = 0; i < cells; i++) {
      let at = start + this.#view.getUint16(pointers + 2 * i);
      if (isInner) {
        yield* this.#records(this.#view.getUint32(at), visited);
        at += 4;
        if (isTable) continue;
      }
      yield this.#recordAt(at, isTable);
    }
    if (isInner) yield* this.#records(this.#view.getUint32(header + 8), visited);
  }

  #recordAt(at: number, isTable: boolean): { rowid: number; values: (SqliteValue | Uint8Array)[] } {
    const size = this.#varint(at);
    const key = isTable ? this.#varint(size.next) : { value: 0, next: size.next };
    return { rowid: key.value, values: this.#valuesOf(this.#payload(key.next, size.value, isTable)) };
  }

  /** A record's bytes: on its page, and what did not fit there on pages of its own, each naming the next. */
  #payload(at: number, size: number, isTable: boolean): Uint8Array {
    const most = isTable ? this.#usable - 35 : Math.floor(((this.#usable - 12) * 64) / 255) - 23;
    if (size <= most) return this.#bytes.subarray(at, at + size);
    const least = Math.floor(((this.#usable - 12) * 32) / 255) - 23;
    const kept = least + ((size - least) % (this.#usable - 4));
    const here = kept <= most ? kept : least;
    if (size > this.#bytes.length) throw new NotSqliteError('A row is longer than the file');
    const whole = new Uint8Array(size);
    whole.set(this.#bytes.subarray(at, at + here));
    let filled = here;
    let page = this.#view.getUint32(at + here);
    while (filled < size) {
      const start = (page - 1) * this.#pageSize;
      if (page < 1 || start + this.#pageSize > this.#bytes.length) throw new NotSqliteError(`Page ${page} is missing`);
      const piece = this.#bytes.subarray(start + 4, start + 4 + Math.min(size - filled, this.#usable - 4));
      whole.set(piece, filled);
      filled += piece.length;
      page = this.#view.getUint32(start);
    }
    return whole;
  }

  #valuesOf(record: Uint8Array): (SqliteValue | Uint8Array)[] {
    const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
    const header = varint(record, 0);
    const values: (SqliteValue | Uint8Array)[] = [];
    let at = header.value;
    for (let next = header.next; next < header.value; ) {
      const type = varint(record, next);
      next = type.next;
      const { value, bytes } = this.#valueAt(record, view, at, type.value);
      values.push(value);
      at += bytes;
    }
    return values;
  }

  #valueAt(record: Uint8Array, view: DataView, at: number, type: number): { value: SqliteValue | Uint8Array; bytes: number } {
    if (type >= 12) {
      const bytes = Math.floor((type - 12) / 2);
      const content = record.subarray(at, at + bytes);
      return { value: type % 2 === 1 ? this.#text.decode(content) : content, bytes };
    }
    switch (type) {
      case 1: return { value: view.getInt8(at), bytes: 1 };
      case 2: return { value: view.getInt16(at), bytes: 2 };
      case 3: return { value: (view.getInt8(at) << 16) | view.getUint16(at + 1), bytes: 3 };
      case 4: return { value: view.getInt32(at), bytes: 4 };
      case 5: return { value: view.getInt16(at) * 2 ** 32 + view.getUint32(at + 2), bytes: 6 };
      case 6: return { value: Number(view.getBigInt64(at)), bytes: 8 };
      case 7: return { value: view.getFloat64(at), bytes: 8 };
      case 8: return { value: 0, bytes: 0 };
      case 9: return { value: 1, bytes: 0 };
      default: return { value: null, bytes: 0 };
    }
  }

  #varint(at: number): Varint {
    return varint(this.#bytes, at);
  }
}

interface Varint {
  value: number;
  next: number;
}

/** A number of one to nine bytes, seven bits in each but the ninth. Larger than a JavaScript number holds exactly: rounded. */
function varint(bytes: Uint8Array, at: number): Varint {
  let value = 0;
  for (let i = 0; i < 8; i++) {
    const byte = bytes[at + i]!;
    value = value * 128 + (byte & 0x7f);
    if (byte < 0x80) return { value, next: at + i + 1 };
  }
  return { value: value * 256 + bytes[at + 8]!, next: at + 9 };
}

/** What begins a line of a table's description that is no column. */
const NOT_A_COLUMN = /^(?:primary|unique|check|foreign|constraint)\b/iu;

/** The columns a CREATE TABLE names, in order. */
function columnsOf(sql: string): Pick<TableInfo, 'columns' | 'rowidColumn'> {
  // Decks made with genanki have a comment after each column.
  const plain = sql.replace(/\/\*[\s\S]*?\*\/|--[^\n]*/gu, ' ');
  const inside = plain.slice(plain.indexOf('(') + 1, plain.lastIndexOf(')'));
  const parts = inside.split(/,(?![^(]*\))/u).map((part) => part.trim()).filter((part) => part && !NOT_A_COLUMN.test(part));
  const columns = parts.map((part) => part.split(/\s+/u)[0]!.replace(/["'`[\]]/gu, ''));
  const key = parts.findIndex((part) => /\sinteger\b.*\bprimary\s+key\b/isu.test(part));
  return { columns, rowidColumn: key < 0 ? null : columns[key]! };
}
