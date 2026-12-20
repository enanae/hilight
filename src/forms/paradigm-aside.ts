/**
 * A table file of word forms read beside the page, in a worker (paradigm-index.worker.ts), so that the index of every
 * form is made away from the page's memory. Where there is no worker (tests, an old browser) or it fails, the answer
 * is null and the caller reads the file itself, in slices (paradigms.ts).
 */
import type { FormIndex } from './paradigms';
import type { ParadigmIndexReply, ParadigmIndexRequest } from './paradigm-index.worker';

let nextId = 0;

/** The file's text and index of every form, read in a worker; null when no worker could read it. The caller's bytes are left as they are. */
export async function readParadigmsAside(file: Uint8Array): Promise<{ text: string; index: FormIndex } | null> {
  if (typeof Worker !== 'function') return null;
  let worker: Worker;
  try {
    worker = new Worker(new URL('./paradigm-index.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
  const id = ++nextId;
  try {
    const reply = await new Promise<ParadigmIndexReply | null>((resolve) => {
      worker.onmessage = (event: MessageEvent<ParadigmIndexReply>) => event.data.id === id && resolve(event.data);
      worker.onerror = () => resolve(null);
      // A copy (a millisecond for a megabyte): the caller keeps its bytes to read them itself if the worker fails.
      const buffer = file.slice().buffer as ArrayBuffer;
      worker.postMessage({ id, file: buffer } satisfies ParadigmIndexRequest, [buffer]);
    });
    if (!reply || 'failed' in reply) {
      if (reply) console.warn('[hilight] the table of word forms could not be indexed aside:', reply.failed);
      return null;
    }
    return { text: reply.text, index: reply.index };
  } finally {
    worker.terminate();
  }
}
