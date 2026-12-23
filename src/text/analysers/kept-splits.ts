/**
 * The pieces a worker-backed analyser (Kiwi, Sudachi) split a book into, kept
 * on the device, so that opening the book again needs neither the analyser
 * nor the time it takes. Without them every launch of the app read the
 * language pack from storage, built it again and split the whole book again
 * before its page showed: half a minute or more for a long Korean book on an
 * iPhone, at every launch (Ane, 15 Dec 2026).
 *
 * The pieces are what the worker answers (Kiwi's morphemes), not the page's
 * words made from them: the rules that make words change with most versions of
 * the app, the analyser's answer only with the analyser. So they are kept per
 * analyser version (`version`, raised when the analyser or what its worker
 * answers changes) and per book, by a digest of the book's text: a book whose
 * text changed is split afresh.
 *
 * A book is kept in parts, each written once: the book as first split, then
 * whatever was split for it later (dictionary forms, a sentence looked up).
 * Only the last few books opened are kept. They are kept in the browser's file
 * cache, beside the language pack itself (download.ts), and like it are left
 * out of backups: each device fills its own.
 */

/** Where the parts are kept: the browser's file cache, or a stand-in in tests. */
export interface SplitShelf {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  keys(): Promise<string[]>;
  remove(key: string): Promise<void>;
}

/** One part of a kept book: texts and the pieces of each, and what the analyser learnt from the book (Korean names). */
export interface KeptPart<Piece> {
  texts: string[];
  pieces: Piece[][];
  book?: unknown;
  /**
   * The texts are dictionary forms, split for looking them up, not text of the book: some (saved words), or with
   * 'all' the last of the forms of the book's words, so that none is left to look for.
   */
  forms?: true | 'all';
  /** One of the parts of a long split kept as it went; the book's last part says what was learnt from it (`book`). */
  partial?: true;
}

export const SPLITS_CACHE = 'hilight-book-splits';
/** How many books are kept per language; the one opened longest ago goes first. */
export const KEPT_BOOKS = 4;
const ORDER = 'order';

/** A book's split parts, as kept, and the way to keep more of them. */
export interface KeptBook<Piece> {
  readonly parts: readonly KeptPart<Piece>[];
  /** Keep another part; whether it was kept (not when there is no room, or nothing of it to keep). */
  add(part: KeptPart<Piece>): Promise<boolean>;
}

/** A book's kept parts, each read when asked for. `add` rejects when there is no room. */
export interface BookInParts<Piece> {
  count(): number;
  read(index: number): Promise<KeptPart<Piece> | null>;
  add(part: KeptPart<Piece>): Promise<void>;
}

/** Another analyser of the same language, whose splits of a book are kept beside these: what it kept is given to `use` as the book is opened. */
export interface Beside<Piece> {
  version: string;
  use(parts: KeptPart<Piece>[]): void | Promise<void>;
}

/**
 * The kept splits of one language's analyser. `version` names the analyser
 * and the form of its pieces (e.g. "kiwi-0.21.0-1"): splits kept under another
 * version are not read, and are removed when a book is opened, but for those of the analyser `beside` it.
 */
export class KeptSplits<Piece, OtherPiece = never> {
  constructor(
    private readonly language: string,
    private readonly version: string,
    private readonly shelf: SplitShelf | null = cacheShelf(),
    private readonly beside: Beside<OtherPiece> | null = null,
  ) {}

  /** The kept parts of the book made of these texts, and the way to keep more; nothing is kept where there is nowhere to keep it. */
  async open(texts: readonly string[]): Promise<KeptBook<Piece>> {
    const shelf = this.shelf;
    if (!shelf || texts.length === 0) return { parts: [], add: async () => false };
    const book = await digest(texts.join('\n'));
    const prefix = this.prefixOf(this.version, book);
    let parts: KeptPart<Piece>[] = [];
    let next = 0;
    try {
      const keys = (await shelf.keys()).filter((key) => key.startsWith(prefix));
      next = keys.length;
      parts = await readParts<Piece>(shelf, keys);
      await this.tidy(shelf, book);
      const besides = this.beside && (await shelf.keys()).filter((key) => key.startsWith(this.prefixOf(this.beside!.version, book)));
      if (besides) await this.beside!.use(await readParts<OtherPiece>(shelf, besides));
    } catch (error) {
      console.error('[hilight] could not read the kept splits:', error);
      parts = [];
    }
    return {
      parts,
      add: async (part) => {
        if (part.texts.length === 0 && part.forms !== 'all') return false;
        try {
          await shelf.write(`${prefix}${next++}`, JSON.stringify(part));
          return true;
        } catch {
          // Not kept (no room): the book is split again next time.
          return false;
        }
      },
    };
  }

  /**
   * The same book for a visit that only splits it (split-ahead.ts): its parts are read one at a time, so that a long
   * book's are never all in memory. Null where there is nowhere to keep them.
   */
  async openInParts(texts: readonly string[]): Promise<BookInParts<Piece> | null> {
    const shelf = this.shelf;
    if (!shelf || texts.length === 0) return null;
    const book = await digest(texts.join('\n'));
    const prefix = this.prefixOf(this.version, book);
    const keys = (await shelf.keys()).filter((key) => key.startsWith(prefix)).sort(byPartNumber);
    await this.tidy(shelf, book);
    return {
      count: () => keys.length,
      read: async (index) => {
        const value = await shelf.read(keys[index]!);
        return value ? (JSON.parse(value) as KeptPart<Piece>) : null;
      },
      add: async (part) => {
        const key = `${prefix}${keys.length}`;
        await shelf.write(key, JSON.stringify(part));
        keys.push(key);
      },
    };
  }

  private prefixOf(version: string, book: string): string {
    return `${this.language}/${version}/${book}/`;
  }

  /** Put this book first in the language's order and remove the splits of books beyond KEPT_BOOKS and of other versions. */
  private async tidy(shelf: SplitShelf, book: string): Promise<void> {
    const orderKey = `${this.language}/${ORDER}`;
    const before = await shelf.read(orderKey);
    const order = [book, ...(before ? (JSON.parse(before) as string[]) : []).filter((other) => other !== book)];
    const keep = new Set(order.slice(0, KEPT_BOOKS));
    await shelf.write(orderKey, JSON.stringify(order.slice(0, KEPT_BOOKS)));
    const versions = [this.version, ...(this.beside ? [this.beside.version] : [])];
    const stays = new Set(versions.flatMap((version) => [...keep].map((kept) => this.prefixOf(version, kept))));
    for (const key of await shelf.keys()) {
      if (!key.startsWith(`${this.language}/`) || key === orderKey) continue;
      if (!stays.has(key.slice(0, key.lastIndexOf('/') + 1))) await shelf.remove(key);
    }
  }
}

/** Remove every kept split of the language (its language pack was removed). */
export async function removeKeptSplits(language: string, shelf: SplitShelf | null = cacheShelf()): Promise<void> {
  if (!shelf) return;
  try {
    for (const key of await shelf.keys()) if (key.startsWith(`${language}/`)) await shelf.remove(key);
  } catch {
    // Nothing kept that could be removed.
  }
}

async function readParts<Piece>(shelf: SplitShelf, keys: string[]): Promise<KeptPart<Piece>[]> {
  const read = await Promise.all(keys.sort(byPartNumber).map((key) => shelf.read(key)));
  return read.flatMap((value) => (value ? [JSON.parse(value) as KeptPart<Piece>] : []));
}

const byPartNumber = (a: string, b: string) => Number(a.slice(a.lastIndexOf('/') + 1)) - Number(b.slice(b.lastIndexOf('/') + 1));

/** A short name for the text: SHA-256 where the browser has it, else a simpler hash. */
async function digest(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  try {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return [...hash.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (const byte of bytes) {
      h1 = Math.imul(h1 ^ byte, 0x01000193);
      h2 = Math.imul(h2 ^ byte, 0x5bd1e995);
    }
    return `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}${bytes.length.toString(16)}`;
  }
}

/** The browser's file cache as a shelf, keys as addresses under this site; null where there is no such cache. */
function cacheShelf(): SplitShelf | null {
  if (typeof caches === 'undefined' || typeof location === 'undefined') return null;
  const base = new URL(`${import.meta.env.BASE_URL}__kept-splits/`, location.href).href;
  const open = () => caches.open(SPLITS_CACHE);
  return {
    read: async (key) => {
      const hit = await (await open()).match(base + key);
      return hit ? hit.text() : null;
    },
    write: async (key, value) => {
      await (await open()).put(base + key, new Response(value, { headers: { 'Content-Type': 'application/json' } }));
    },
    keys: async () => (await (await open()).keys()).map((request) => request.url).filter((url) => url.startsWith(base)).map((url) => url.slice(base.length)),
    remove: async (key) => {
      await (await open()).delete(base + key);
    },
  };
}
