/**
 * Reads a table file of word forms beside the page (paradigm-aside.ts): unpacks it and makes the index of every form
 * (makeFormIndex), whose making leaves hundreds of megabytes of short-lived strings behind. Made here, they go when
 * the worker is closed, and the page receives only the text and the finished index.
 *
 * Message in: { id, file }, the gzip bytes (transferred, not copied).
 * Message out: { id, text, index }, the index's line starts transferred; or { id, failed }.
 */
import { gunzipText } from './download';
import { makeFormIndex, type FormIndex } from './paradigms';

export interface ParadigmIndexRequest {
  id: number;
  file: ArrayBuffer;
}

export type ParadigmIndexReply = { id: number; text: string; index: FormIndex } | { id: number; failed: string };

self.onmessage = async (event: MessageEvent<ParadigmIndexRequest>) => {
  const { id, file } = event.data;
  try {
    const text = await gunzipText(new Uint8Array(file));
    const index = makeFormIndex(text);
    (self as unknown as Worker).postMessage({ id, text, index } satisfies ParadigmIndexReply, [index.starts.buffer]);
  } catch (error) {
    (self as unknown as Worker).postMessage({ id, failed: String(error) } satisfies ParadigmIndexReply);
  }
};
