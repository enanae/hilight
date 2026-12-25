/**
 * Reads single files out of a zip on the reader's device, without reading the rest of it: an Anki package can hold a
 * gigabyte of sound, and only the collection in it is needed. The zip's list of contents stands at its end, and says
 * where each file starts.
 */
import { inflateSync } from 'fflate';

/** The file is not a zip, or not a whole one. */
export class NotZipError extends Error {}

export interface ZipEntry {
  name: string;
  method: number;
  /** Bytes in the zip, and unpacked. */
  packed: number;
  size: number;
  offset: number;
}

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const END_BYTES = 22;
/** The longest note a zip may end with. */
const MOST_COMMENT = 65_535;
const ENTRY_BYTES = 46;
const LOCAL_HEADER = 30;
const STORED = 0;
const DEFLATED = 8;

const viewOf = async (blob: Blob): Promise<DataView> => new DataView(await blob.arrayBuffer());

/** The zip's contents. */
export async function zipEntries(file: Blob): Promise<ZipEntry[]> {
  const tail = await viewOf(file.slice(Math.max(0, file.size - END_BYTES - MOST_COMMENT)));
  let end = tail.byteLength - END_BYTES;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) throw new NotZipError('Not a zip');
  const start = tail.getUint32(end + 16, true);
  const list = await viewOf(file.slice(start, start + tail.getUint32(end + 12, true)));
  const names = new TextDecoder();
  const entries: ZipEntry[] = [];
  for (let at = 0; at + ENTRY_BYTES <= list.byteLength && list.getUint32(at, true) === ENTRY; ) {
    const nameLength = list.getUint16(at + 28, true);
    entries.push({
      name: names.decode(new Uint8Array(list.buffer, at + ENTRY_BYTES, nameLength)),
      method: list.getUint16(at + 10, true),
      packed: list.getUint32(at + 20, true),
      size: list.getUint32(at + 24, true),
      offset: list.getUint32(at + 42, true),
    });
    at += ENTRY_BYTES + nameLength + list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
  }
  return entries;
}

/** One file of the zip, unpacked. */
export async function readZipEntry(file: Blob, { offset, packed, method, size }: ZipEntry): Promise<Uint8Array> {
  const header = await viewOf(file.slice(offset, offset + LOCAL_HEADER));
  const start = offset + LOCAL_HEADER + header.getUint16(26, true) + header.getUint16(28, true);
  const bytes = new Uint8Array(await file.slice(start, start + packed).arrayBuffer());
  if (method === STORED) return bytes;
  if (method !== DEFLATED) throw new NotZipError(`Packed in a way HiLight cannot read (${method})`);
  return inflateSync(bytes, { out: new Uint8Array(size) });
}
