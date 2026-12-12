/**
 * Tables of word forms read beside the page, in a worker (table.worker.ts), so that opening a book never waits on
 * them: the page only receives the text and the finished index. Where there is no worker (tests, an old browser) or
 * it fails, the answer is null and the caller reads the tables itself, in slices (form-tables.ts).
 */
import type { IndexReply, IndexRequest } from './table.worker';
import { tableFromIndex, type FormTable } from './table';

let nextId = 0;

/** The tables in these gzip files, read in a worker; null when no worker could read them. The caller's bytes are left as they are. */
export async function readTablesAside(files: Uint8Array[]): Promise<FormTable[] | null> {
  if (typeof Worker !== 'function') return null;
  let worker: Worker;
  try {
    worker = new Worker(new URL('./table.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
  const id = ++nextId;
  try {
    const reply = await new Promise<IndexReply | null>((resolve) => {
      worker.onmessage = (event: MessageEvent<IndexReply>) => event.data.id === id && resolve(event.data);
      worker.onerror = () => resolve(null);
      // Copies (a millisecond for a megabyte): the caller keeps its bytes to read them itself if the worker fails.
      const buffers = files.map((bytes) => bytes.slice().buffer as ArrayBuffer);
      worker.postMessage({ id, files: buffers } satisfies IndexRequest, buffers);
    });
    if (!reply || 'failed' in reply) {
      if (reply) console.warn('[hilight] the table of word forms could not be read aside:', reply.failed);
      return null;
    }
    return reply.tables.map(({ text, index }) => tableFromIndex(text, index));
  } finally {
    worker.terminate();
  }
}
