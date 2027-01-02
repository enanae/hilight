import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { previewServer } from '../e2e/lib/preview-server.mjs';

const folder = mkdtempSync(join(tmpdir(), 'preview-server-'));
writeFileSync(join(folder, 'index.html'), '<p>A page</p>');
const started: { stop(): Promise<void> }[] = [];

afterEach(async () => {
  await Promise.all(started.map((server) => server.stop()));
  rmSync(folder, { recursive: true, force: true });
});

const answers = (url: string) => fetch(url).then((r) => r.ok, () => false);

it('takes another port when a run beside it has the one it was given', { timeout: 60_000 }, async () => {
  const first = previewServer(folder);
  started.push(first);
  await first.start();
  let port = Number(new URL(first.url).port);
  const second = previewServer(folder, { pickPort: async () => port++ });
  started.push(second);
  await second.start();
  expect(second.url).not.toBe(first.url);
  const url = second.url;
  await first.stop();
  expect(await answers(url)).toBe(true);
  await second.stop();
  expect(await answers(url)).toBe(false);
  await second.start();
  expect(second.url).toBe(url);
  expect(await answers(url)).toBe(true);
});
