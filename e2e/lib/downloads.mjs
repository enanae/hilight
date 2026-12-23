/** The files the app saves to the reader's downloads folder. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const DOWNLOAD_MS = 10_000;

/** Wait for the .json file saved in `folder` (Chrome gives it its name once it is whole): its name, path and contents. */
export async function downloadedJson(folder) {
  const find = () => readdirSync(folder).find((name) => name.endsWith('.json'));
  for (const deadline = Date.now() + DOWNLOAD_MS; !find() && Date.now() < deadline; ) await sleep(100);
  const name = find();
  assert.ok(name, `a .json file was saved (the folder holds: ${readdirSync(folder).join(', ') || 'nothing'})`);
  const path = join(folder, name);
  return { name, path, contents: JSON.parse(readFileSync(path, 'utf8')) };
}
