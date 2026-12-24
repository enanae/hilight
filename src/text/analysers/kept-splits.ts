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

import { readPart, writtenPart } from './kept-format';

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

/** A part as read back from the device: the pieces of its text number `index` are made when asked for. */
export interface ReadPart<Piece> extends Omit<KeptPart<Piece>, 'pieces'> {
  piecesOf(index: number): Piece[];
}

export const SPLITS_CACHE = 'hilight-book-splits';
/** How many books are kept per language; the one opened longest ago goes first. */
export const KEPT_BOOKS = 4;
const ORDER = 'order';

/** What each book kept whole is called (KeptBook.keptWholeAs), by the analyser's version and the digest of its text. */
type KeptNames = Record<string, Record<string, string>>;
const namesKey = (language: string): string => `${language}/names`;

/** A book's split parts, as kept, and the way to keep more of them. */
export interface KeptBook<Piece> {
  readonly parts: readonly ReadPart<Piece>[];
  /** Keep another part; whether it was kept (not when there is no room, or nothing of it to keep). */
  add(part: KeptPart<Piece>): Promise<boolean>;
  /**
   * Every text and dictionary form of the book is kept: from now on it is found by this name too (openNamed), without
   * reading its text. A name belongs to one text only: the caller changes it with the book's file.
   */
  keptWholeAs(name: string): Promise<void>;
}

/** Whether nothing of a kept book is left to split: its dictionary forms are split last (PreparedAnalyser.prepareDictionaryForms). */
export const isWhole = (parts: readonly ReadPart<unknown>[]): boolean => parts.some((part) => part.forms === 'all');

/** A book's kept parts, each read when asked for. `add` rejects when there is no room. */
export interface BookInParts<Piece> {
  count(): number;
  read(index: number): Promise<ReadPart<Piece> | null>;
  add(part: KeptPart<Piece>): Promise<void>;
}

/** Another analyser of the same language, whose splits of a book are kept beside these: what it kept is given to `use` as the book is opened. */
export interface Beside<Piece> {
  version: string;
  use(parts: ReadPart<Piece>[]): void | Promise<void>;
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
    if (!shelf || texts.length === 0) return NOT_KEPT;
    return this.openKept(shelf, await digest(texts.join('\n')));
  }

  /**
   * The book kept whole under this name, or null. A long book is found without its text, which took 3 seconds of a
   * phone's time to read before its page could be shown (23 Dec 2026).
   */
  async openNamed(name: string): Promise<KeptBook<Piece> | null> {
    const shelf = this.shelf;
    if (!shelf) return null;
    const books = Object.entries((await namesKept(shelf, this.language))[this.version] ?? {});
    const digestOfNamed = books.find(([, own]) => own === name)?.[0];
    if (!digestOfNamed) return null;
    const book = await this.openKept(shelf, digestOfNamed);
    return isWhole(book.parts) ? book : null;
  }

  private async openKept(shelf: SplitShelf, book: string): Promise<KeptBook<Piece>> {
    let kept: KeptParts<Piece> = { parts: [], next: 0, whole: [] };
    try {
      kept = await partsOf<Piece>(shelf, this.prefixOf(this.version, book));
      await this.tidy(shelf, book);
      if (this.beside) await this.beside.use((await partsOf<OtherPiece>(shelf, this.prefixOf(this.beside.version, book))).parts);
    } catch (error) {
      console.error('[hilight] could not read the kept splits:', error);
      kept = { ...kept, parts: [] };
    }
    const prefix = this.prefixOf(this.version, book);
    if (kept.whole.length > 0) setTimeout(() => void writeSmaller(shelf, prefix, kept.whole), SMALLER_AFTER_MS);
    let { next } = kept;
    const write = async (part: KeptPart<Piece>): Promise<boolean> => {
      const number = next++;
      try {
        await shelf.write(`${smaller(prefix)}${number}`, await writtenPart(part));
        return true;
      } catch {
        // Not kept (no room): the book is split again next time.
        return false;
      }
    };
    const added: Promise<boolean>[] = [];
    return {
      parts: kept.parts,
      add: async (part) => {
        if (part.texts.length === 0 && part.forms !== 'all') return false;
        const written = write(part);
        added.push(written);
        return written;
      },
      keptWholeAs: async (name) => {
        // Without a part there was no room for, the book is found by its text, which shows what is missing.
        if ((await Promise.all(added)).includes(false)) return;
        const names = await namesKept(shelf, this.language).catch((): KeptNames => ({}));
        const books = names[this.version] ?? {};
        if (books[book] === name) return;
        const others = Object.fromEntries(Object.entries(books).filter(([, own]) => own !== name));
        await shelf.write(namesKey(this.language), JSON.stringify({ ...names, [this.version]: { ...others, [book]: name } })).catch(() => {});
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
    const places = placesOf(await shelf.keys(), prefix);
    await this.tidy(shelf, book);
    return {
      count: () => places.length,
      read: async (index) => {
        const { key, small } = places[index]!;
        const written = await shelf.read(key);
        if (!written) return null;
        return small ? readPart<Piece>(written) : asRead(JSON.parse(written) as KeptPart<Piece>);
      },
      add: async (part) => {
        const number = (places.at(-1)?.number ?? -1) + 1;
        const key = `${smaller(prefix)}${number}`;
        await shelf.write(key, await writtenPart(part));
        places.push({ number, key, small: true });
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
    const stays = new Set(versions.flatMap((version) => [...keep].flatMap((kept) => [this.prefixOf(version, kept), smaller(this.prefixOf(version, kept))])));
    await this.forgetNames(shelf, keep, versions);
    for (const key of await shelf.keys()) {
      if (!key.startsWith(`${this.language}/`) || key === orderKey || key === namesKey(this.language)) continue;
      if (!stays.has(key.slice(0, key.lastIndexOf('/') + 1))) await shelf.remove(key);
    }
  }

  /** Forget what the books that go were called. */
  private async forgetNames(shelf: SplitShelf, keep: ReadonlySet<string>, versions: readonly string[]): Promise<void> {
    const names = await namesKept(shelf, this.language);
    const all = Object.entries(names).flatMap(([version, books]) => Object.keys(books).map((book) => ({ version, book })));
    const staying = all.filter(({ version, book }) => versions.includes(version) && keep.has(book));
    if (staying.length === all.length) return;
    const left: KeptNames = {};
    for (const { version, book } of staying) (left[version] ??= {})[book] = names[version]![book]!;
    await shelf.write(namesKey(this.language), JSON.stringify(left));
  }
}

async function namesKept(shelf: SplitShelf, language: string): Promise<KeptNames> {
  const kept = await shelf.read(namesKey(language));
  return kept ? (JSON.parse(kept) as KeptNames) : {};
}

/** Whether a book of this name is kept whole by one of the language's analysers, so that it opens without its text being read. */
export async function isKeptWhole(language: string, name: string, shelf: SplitShelf | null = cacheShelf()): Promise<boolean> {
  if (!shelf) return false;
  try {
    return Object.values(await namesKept(shelf, language)).some((books) => Object.values(books).includes(name));
  } catch {
    return false;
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

const NOT_KEPT: KeptBook<never> = { parts: [], add: async () => false, keptWholeAs: async () => {} };

/** A book's kept parts, the number of the next, and those still written whole at each place, as before 24 Dec 2026 (kept-format.ts). */
interface KeptParts<Piece> {
  parts: ReadPart<Piece>[];
  next: number;
  whole: { number: number; part: KeptPart<Piece> }[];
}

/**
 * Where the parts of a book are since they are written smaller (kept-format.ts). A place of their own, so that an
 * earlier version of HiLight, open in another tab or gone back to, does not take them for its own.
 */
const smaller = (prefix: string): string => prefix.replace(/\/([^/]+\/)$/, '~2/$1');
/** Parts from before are written smaller once the page has been open for a while. */
const SMALLER_AFTER_MS = 15_000;

/** Where a part is, and whether it is written the smaller way. */
interface PartPlace {
  number: number;
  key: string;
  small: boolean;
}

/** A book's parts in order; one written both ways counts once, as the smaller. */
function placesOf(keys: readonly string[], prefix: string): PartPlace[] {
  const placesIn = (place: string, small: boolean) => keys.filter((key) => key.startsWith(place)).map((key) => ({ number: Number(key.slice(place.length)), key, small }));
  const byNumber = new Map([...placesIn(prefix, false), ...placesIn(smaller(prefix), true)].map((place) => [place.number, place]));
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

async function partsOf<Piece>(shelf: SplitShelf, prefix: string): Promise<KeptParts<Piece>> {
  const places = placesOf(await shelf.keys(), prefix);
  const keptWhole: KeptParts<Piece>['whole'] = [];
  const read = async ({ number, key, small }: PartPlace): Promise<ReadPart<Piece>[]> => {
    const written = await shelf.read(key);
    if (!written) return [];
    if (small) return [readPart<Piece>(written)];
    const part = JSON.parse(written) as KeptPart<Piece>;
    keptWhole.push({ number, part });
    return [asRead(part)];
  };
  const parts = (await Promise.all(places.map(read))).flat();
  return { parts, next: (places.at(-1)?.number ?? -1) + 1, whole: keptWhole };
}

/** A part in memory, as one read back. */
export const asRead = <Piece>({ pieces, ...part }: KeptPart<Piece>): ReadPart<Piece> => ({ ...part, piecesOf: (index) => pieces[index] ?? [] });

/** Write parts from before smaller, one at a time, each taken away only once it is written. What is left is done at a later visit. */
async function writeSmaller<Piece>(shelf: SplitShelf, prefix: string, whole: KeptParts<Piece>['whole']): Promise<void> {
  try {
    for (const { number, part } of whole) {
      const written = await writtenPart(part);
      // Taken away meanwhile, with its book or the language pack.
      if (!(await shelf.keys()).includes(`${prefix}${number}`)) continue;
      await shelf.write(`${smaller(prefix)}${number}`, written);
      await shelf.remove(`${prefix}${number}`);
    }
  } catch {
    // No room: what is not written yet stays as it is.
  }
}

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
