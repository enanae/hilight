/**
 * What HiLight itself downloads when a reader asks for it: the files for sentence translation and the voices for Listen.
 * Each is fetched from where the reader's own device would fetch it, once, and kept for the next test.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST = 'enanae.github.io';
const folder = () => fileURLToPath(new URL('../.artifacts/reader-downloads/', import.meta.url));

export const isAppDownload = (url) => url.hostname === HOST;

/** { status, body } for one of the files. One that cannot be fetched is not kept, so that it is tried again. */
export async function appDownload(url) {
  const kept = join(folder(), encodeURIComponent(url.pathname));
  if (existsSync(kept)) return { status: 200, body: readFileSync(kept) };
  const response = await fetch(url);
  const body = Buffer.from(await response.arrayBuffer());
  if (response.ok) {
    mkdirSync(folder(), { recursive: true });
    writeFileSync(kept, body);
  }
  return { status: response.status, body };
}
