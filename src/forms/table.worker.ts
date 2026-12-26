/**
 * Reads tables of word forms beside the page (index-aside.ts): unpacks each file and indexes it, which took over a
 * second of the page's own time at a phone's speed each time a book opened (12 Dec: the lag right after opening).
 *
 * Message in: { id, files }, the gzip bytes of each file (transferred, not copied).
 * Message out: { id, tables }, each table's text and index, the index's arrays transferred; or { id, failed }.
 */
import { gunzipText } from '../downloads/site-lists';
import { indexFormTable, type TableIndex } from './table';

export interface IndexRequest {
  id: number;
  files: ArrayBuffer[];
}

export type IndexReply = { id: number; tables: { text: string; index: TableIndex }[] } | { id: number; failed: string };

self.onmessage = async (event: MessageEvent<IndexRequest>) => {
  const { id, files } = event.data;
  try {
    const tables = [];
    for (const file of files) {
      const text = await gunzipText(new Uint8Array(file));
      tables.push({ text, index: indexFormTable(text) });
    }
    const transfer = tables.flatMap(({ index }) => [index.lines.buffer, index.slots.buffer]);
    (self as unknown as Worker).postMessage({ id, tables } satisfies IndexReply, transfer);
  } catch (error) {
    (self as unknown as Worker).postMessage({ id, failed: String(error) } satisfies IndexReply);
  }
};
