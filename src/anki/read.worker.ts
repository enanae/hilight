/**
 * Reads an Anki file beside the page (read-aside.ts): a large collection takes seconds and hundreds of megabytes, which
 * the browser gets back when the worker ends.
 *
 * Message in: the file. Message out: { read }, its cards; or { why }, the reason it gives none.
 */
import { readAnkiPackage, UnreadableError, type AnkiPackage, type Unreadable } from './read-package';

export type ReadReply = { read: AnkiPackage } | { why: Unreadable; message: string };

self.onmessage = async (event: MessageEvent<Blob>) => {
  const reply = (message: ReadReply) => (self as unknown as Worker).postMessage(message);
  try {
    reply({ read: await readAnkiPackage(event.data) });
  } catch (error) {
    reply({ why: error instanceof UnreadableError ? error.why : 'damaged', message: String(error) });
  }
};
