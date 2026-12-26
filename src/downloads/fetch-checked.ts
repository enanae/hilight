/** Fetching one file whole: only the file expected is given back, never part of it or another one. */
import { StoodStillError, whileItMoves } from '../while-it-moves';
import type { DownloadFailed } from './download-failure';

/** A file to download, with what it is checked against. */
export interface ExpectedFile {
  url: string;
  size: number;
  /** Hex SHA-256 of the file, or the start of it. Without one, for the app's own files, whose names change with their contents, the size alone is checked. */
  sha256?: string;
  /** A gzip file. Some servers have the browser unpack it on the way: what arrives is then text of another size, and is taken as it is. */
  gzipped?: true;
}

/** The first two bytes of every gzip file. */
const isGzip = (start: Uint8Array): boolean => start[0] === 0x1f && start[1] === 0x8b;

/** Whether bytes of this size, beginning with `start`, can be the file: a gzipped one also when the server had unpacked it. */
export const canBe = (file: ExpectedFile, size: number, start: Uint8Array): boolean => size === file.size || (file.gzipped === true && !isGzip(start));

/** Whether the bytes have the file's hash; so they are taken to where the page has no way to tell (a site without https). */
async function hasHash(bytes: ArrayBuffer, sha256: string): Promise<boolean> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return true;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('').startsWith(sha256);
}

/**
 * Whether the browser says the device is offline. Used only to word a failure that has already happened:
 * the flag is not reliable enough to refuse a download on (iOS Safari reported offline on a working
 * connection, on the page and in the worker these downloads run in), so the request is always made.
 */
const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

/**
 * The bytes of an answer that should bring `size` bytes, written straight into one buffer of that size, so that a big
 * file is not held twice (its pieces and then the whole) while it arrives; null when more arrive.
 */
async function readBody(body: ReadableStream<Uint8Array>, size: number, onReceived: (bytes: number) => void): Promise<ArrayBuffer | null> {
  const reader = body.getReader();
  const joined = new Uint8Array(size);
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > size) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    joined.set(value, received);
    received += value.length;
    onReceived(received);
  }
  return received === size ? joined.buffer : joined.slice(0, received).buffer;
}

/** Whether the browser unpacks this answer, so that what is read has another size than the file. */
function isUnpacked(response: Response): boolean {
  const encoding = response.headers.get('Content-Encoding');
  return encoding !== null && encoding !== 'identity';
}

type Request = (url: string, init?: RequestInit) => Promise<Response>;

/** How long nothing of a file may arrive before its download is given up. */
const STANDSTILL_SECONDS = 45;

/**
 * The file's bytes, fetched and checked against its size and hash. `onReceived` hears how many bytes have arrived so
 * far. Throws what `failure` makes when the fetch fails, ends early, stands still (whoever waits for the file could not
 * press Download again), or brings another file; the signal's own reason once it is aborted.
 */
export async function fetchChecked(
  file: ExpectedFile,
  request: Request,
  failure: DownloadFailed,
  onReceived: (bytes: number) => void,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  let arrived = 0;
  try {
    return await whileItMoves(STANDSTILL_SECONDS, (moved) => {
      const hear = (received: number) => {
        moved();
        onReceived((arrived = received));
      };
      return fetchWhole(file, request, failure, hear, signal);
    });
  } catch (error) {
    if (!(error instanceof StoodStillError)) throw error;
    throw failure(arrived > 0 ? 'interrupted' : 'unreachable', `Download of ${file.url} stood still at ${arrived} of ${file.size} bytes`);
  }
}

async function fetchWhole(
  file: ExpectedFile,
  request: Request,
  failure: DownloadFailed,
  onReceived: (bytes: number) => void,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const response = await request(file.url, { signal }).catch((error: unknown) => {
    signal.throwIfAborted();
    throw failure(isOffline() ? 'offline' : 'unreachable', `Download of ${file.url} failed: ${String(error)}`);
  });
  if (!response.ok) throw failure('server', `Download of ${file.url} failed: HTTP ${response.status}`);
  const inPieces = response.body !== null && !(file.gzipped && isUnpacked(response));
  const bytes = await (inPieces ? readBody(response.body!, file.size, onReceived) : response.arrayBuffer()).catch((error: unknown) => {
    signal.throwIfAborted();
    throw failure(isOffline() ? 'offline' : 'interrupted', `Download of ${file.url} interrupted: ${String(error)}`);
  });
  await check(file, bytes, failure);
  if (!inPieces) onReceived(file.size);
  return bytes!;
}

/** Throws unless the bytes (null: more than the file has) are the file. */
async function check(file: ExpectedFile, bytes: ArrayBuffer | null, failure: DownloadFailed): Promise<void> {
  if (bytes === null) throw failure('mismatch', `Download of ${file.url} is larger than expected: more than ${file.size} bytes`);
  const size = bytes.byteLength;
  if (!canBe(file, size, new Uint8Array(bytes))) {
    if (size < file.size) throw failure('interrupted', `Download of ${file.url} incomplete: ${size} of ${file.size} bytes`);
    throw failure('mismatch', `Download of ${file.url} is larger than expected: ${size} of ${file.size} bytes`);
  }
  // The hash is of the file as it is on the server: one unpacked on the way cannot be compared with it.
  if (file.sha256 !== undefined && size === file.size && !(await hasHash(bytes, file.sha256))) throw failure('mismatch', `Download of ${file.url} does not match its SHA-256`);
}
