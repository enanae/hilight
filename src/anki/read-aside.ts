/** Reads an Anki file in a worker (read.worker.ts), or on the page itself where there is none (tests, an old browser). */
import { readAnkiPackage, UnreadableError, type AnkiPackage } from './read-package';
import type { ReadReply } from './read.worker';

export async function readAnkiFile(file: Blob): Promise<AnkiPackage> {
  const worker = startWorker();
  if (!worker) return readAnkiPackage(file);
  try {
    const reply = await replyTo(worker, file);
    if ('why' in reply) throw new UnreadableError(reply.why, reply.message);
    return reply.read;
  } finally {
    worker.terminate();
  }
}

function startWorker(): Worker | null {
  if (typeof Worker !== 'function') return null;
  try {
    return new Worker(new URL('./read.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

function replyTo(worker: Worker, file: Blob): Promise<ReadReply> {
  return new Promise((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<ReadReply>) => resolve(event.data);
    // The worker's code could not be fetched, or the browser ended it for want of memory.
    worker.onerror = (event) => reject(new Error(event.message || 'The worker that reads Anki files did not start'));
    worker.postMessage(file);
  });
}
