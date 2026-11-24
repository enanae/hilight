import { Inflate, inflateSync, unzipSync } from 'fflate';

/**
 * A zip archive whose files are unpacked when first read. Names are looked up
 * exactly, then case-insensitively.
 */
export interface Zip {
  /** The entry name that `name` refers to, or undefined. */
  key(name: string): string | undefined;
  /** The file's bytes; rejects when the file is encrypted or uses an unsupported compression method. */
  bytes(name: string): Promise<Uint8Array | undefined>;
  /** The file decoded as UTF-8, cached after the first read. */
  text(name: string): Promise<string | undefined>;
  /** The start of the file decoded as UTF-8: as much as its first `compressedBytes` stored bytes unpack to. */
  head(name: string, compressedBytes: number): Promise<string | undefined>;
}

/** Where an entry's data lies in the archive, as its central directory record says. */
interface Located {
  name: string;
  method: number;
  encrypted: boolean;
  compressedSize: number;
  localHeader: number;
}

/** An entry that was unpacked with the whole archive (the Zip64 fallback). */
type Entry = Located | Uint8Array;

const EOCD = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_COMMENT = 0xffff;

/**
 * Open a zip by reading only its end record and central directory. A Blob
 * stays a Blob and is read in byte ranges. Rejects when the data is not a
 * zip. Zip64 archives are unpacked whole with fflate's `unzipSync`.
 */
export async function openZip(data: Blob | ArrayBuffer | Uint8Array): Promise<Zip> {
  const read = rangeReader(data);
  const size = data instanceof Blob ? data.size : data.byteLength;
  const tailStart = Math.max(0, size - 22 - MAX_COMMENT);
  const tail = await read(tailStart, size);
  const eocd = findEnd(tail);
  if (eocd < 0) throw new Error('not a zip archive');
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  const count = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const zip64 = (eocd >= 20 && view.getUint32(eocd - 20, true) === ZIP64_LOCATOR)
    || count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff;
  const located = zip64 ? null : centralDirectory(await read(cdOffset, cdOffset + cdSize), count);
  const entries = new Map<string, Entry>(located
    ? located.map((entry) => [entry.name, entry])
    : Object.entries(unzipSync(await read(0, size))));
  return lazyZip(entries, read);
}

/** Byte ranges of the input, as a promise so that a Blob can be read in parts. */
function rangeReader(data: Blob | ArrayBuffer | Uint8Array): (start: number, end: number) => Promise<Uint8Array> {
  if (data instanceof Blob) return async (start, end) => new Uint8Array(await data.slice(start, end).arrayBuffer());
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  return async (start, end) => {
    if (end > bytes.length) throw new Error('not a zip archive: an entry lies past the end of the file');
    return bytes.subarray(start, end);
  };
}

/** The offset of the end-of-central-directory record in `tail`, searching back from the end, or -1. */
function findEnd(tail: Uint8Array): number {
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  for (let at = tail.length - 22; at >= 0; at--) {
    if (view.getUint32(at, true) === EOCD && at + 22 + view.getUint16(at + 20, true) <= tail.length) return at;
  }
  return -1;
}

/** The file entries of a central directory; null when one of them needs Zip64. */
function centralDirectory(cd: Uint8Array, count: number): Located[] | null {
  const view = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const entries: Located[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > cd.length || view.getUint32(at, true) !== CENTRAL) throw new Error('not a zip archive: bad central directory');
    const flags = view.getUint16(at + 8, true);
    const nameLength = view.getUint16(at + 28, true);
    const next = at + 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const entry: Located = {
      name: decodeName(cd.subarray(at + 46, at + 46 + nameLength), (flags & 0x800) !== 0),
      method: view.getUint16(at + 10, true),
      encrypted: (flags & 1) !== 0,
      compressedSize: view.getUint32(at + 20, true),
      localHeader: view.getUint32(at + 42, true),
    };
    if (entry.compressedSize === 0xffffffff || entry.localHeader === 0xffffffff
      || view.getUint32(at + 24, true) === 0xffffffff) return null;
    if (!entry.name.endsWith('/')) entries.push(entry);
    at = next;
  }
  return entries;
}

/** A name flagged as UTF-8, or one that is valid UTF-8, as UTF-8; anything else as Latin-1. */
function decodeName(bytes: Uint8Array, utf8: boolean): string {
  try {
    return new TextDecoder('utf-8', { fatal: !utf8 }).decode(bytes);
  } catch {
    return Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  }
}

function lazyZip(entries: Map<string, Entry>, read: (start: number, end: number) => Promise<Uint8Array>): Zip {
  const lowerCase = new Map<string, string>();
  for (const name of entries.keys()) {
    if (!lowerCase.has(name.toLowerCase())) lowerCase.set(name.toLowerCase(), name);
  }
  const texts = new Map<string, Promise<string | undefined>>();

  const key = (name: string) => (entries.has(name) ? name : lowerCase.get(name.toLowerCase()));

  /** The entry's data, or (with `limit`) the start of it: about `limit` stored bytes, unpacked. */
  const load = async (name: string, limit = Infinity): Promise<Uint8Array | undefined> => {
    const found = key(name);
    const entry = found === undefined ? undefined : entries.get(found);
    if (entry === undefined || entry instanceof Uint8Array) return entry?.subarray(0, limit);
    if (entry.encrypted) throw new Error(`${entry.name} is encrypted`);
    if (entry.method !== 0 && entry.method !== 8) {
      throw new Error(`${entry.name} uses compression method ${entry.method}, which is not supported`);
    }
    const header = await read(entry.localHeader, entry.localHeader + 30);
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    if (view.getUint32(0, true) !== LOCAL) throw new Error(`${entry.name}: bad local header`);
    const start = entry.localHeader + 30 + view.getUint16(26, true) + view.getUint16(28, true);
    const whole = limit >= entry.compressedSize;
    const stored = await read(start, start + Math.min(entry.compressedSize, limit));
    if (entry.method === 0) return stored;
    return whole ? inflateSync(stored) : inflateStart(stored);
  };

  return {
    key,
    bytes: (name) => load(name),
    text(name) {
      const found = key(name);
      if (found === undefined) return Promise.resolve(undefined);
      let text = texts.get(found);
      if (text === undefined) {
        text = load(found).then((bytes) => bytes && new TextDecoder().decode(bytes));
        texts.set(found, text);
      }
      return text;
    },
    async head(name, compressedBytes) {
      const bytes = await load(name, compressedBytes);
      return bytes && new TextDecoder().decode(bytes);
    },
  };
}

/** What the first part of a deflate stream unpacks to. */
function inflateStart(stored: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  new Inflate((chunk) => chunks.push(chunk)).push(stored, false);
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
