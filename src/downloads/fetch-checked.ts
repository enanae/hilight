/** Fetching one file whole: only the file expected is given back, never part of it or another one. */
import type { DownloadFailed } from './download-failure';

/** A file to download, with what it is checked against. */
export interface ExpectedFile {
  url: string;
  size: number;
  /** Hex SHA-256 of the file. Without one, for the app's own files, whose names change with their contents, the size alone is checked. */
  sha256?: string;
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Whether the browser says the device is offline. Used only to word a failure that has already happened:
 * the flag is not reliable enough to refuse a download on (iOS Safari reported offline on a working
 * connection, on the page and in the worker these downloads run in), so the request is always made.
 */
const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

/**
 * The file's bytes, fetched and checked against its size and hash. `onReceived` hears how many bytes have arrived so
 * far. Throws what `failure` makes when the fetch fails, ends early, or brings another file; the signal's own reason
 * once it is aborted.
 */
export async function fetchChecked(
  file: ExpectedFile,
  failure: DownloadFailed,
  onReceived: (bytes: number) => void,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  let response: Response;
  try {
    response = await fetch(file.url, { signal });
  } catch (error) {
    signal.throwIfAborted();
    throw failure(isOffline() ? 'offline' : 'unreachable', `Download of ${file.url} failed: ${String(error)}`);
  }
  if (!response.ok) throw failure('server', `Download of ${file.url} failed: HTTP ${response.status}`);
  let bytes: ArrayBuffer;
  let tooLarge = false;
  try {
    if (response.body) {
      // Written straight into one buffer of the expected size, so that a big file is not held twice (its pieces and
      // then the whole) while it arrives.
      const reader = response.body.getReader();
      const joined = new Uint8Array(file.size);
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (received + value.length > file.size) {
          tooLarge = true;
          await reader.cancel().catch(() => undefined);
          break;
        }
        joined.set(value, received);
        received += value.length;
        onReceived(received);
      }
      bytes = received === file.size ? joined.buffer : joined.slice(0, received).buffer;
    } else {
      bytes = await response.arrayBuffer();
    }
  } catch (error) {
    signal.throwIfAborted();
    throw failure(isOffline() ? 'offline' : 'interrupted', `Download of ${file.url} interrupted: ${String(error)}`);
  }
  if (tooLarge) throw failure('mismatch', `Download of ${file.url} is larger than expected: more than ${file.size} bytes`);
  if (bytes.byteLength < file.size) {
    throw failure('interrupted', `Download of ${file.url} incomplete: ${bytes.byteLength} of ${file.size} bytes`);
  }
  if (bytes.byteLength !== file.size) {
    throw failure('mismatch', `Download of ${file.url} is larger than expected: ${bytes.byteLength} of ${file.size} bytes`);
  }
  if (file.sha256 !== undefined && (await sha256(bytes)) !== file.sha256) throw failure('mismatch', `Download of ${file.url} does not match its SHA-256`);
  return bytes;
}
