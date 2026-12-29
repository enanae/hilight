/** The download of the files a build needs (tools/lib/download.mjs): tried again when it fails on the way, not when the answer is final. */
import { createHash } from 'node:crypto';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { downloadChecked } from '../tools/lib/download.mjs';

const FILE = 'the file';
const SHA256 = createHash('sha256').update(FILE).digest('hex');
const waitsMs = [1, 1];

let server: Server;
let asked: number;

/** A server that gives its first answers in turn, and the last one from then on. */
async function serve(...answers: RequestListener[]): Promise<string> {
  server = createServer((request, response) => answers[Math.min(asked++, answers.length - 1)]!(request, response));
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

const file: RequestListener = (_request, response) => response.end(FILE);
const noAnswer: RequestListener = (request) => request.socket.destroy();
const cutShort: RequestListener = (request, response) => {
  response.writeHead(200, { 'content-length': FILE.length });
  response.write(FILE.slice(0, 3), () => request.socket.destroy());
};
const status = (code: number): RequestListener => (_request, response) => response.writeHead(code).end();

beforeEach(() => {
  asked = 0;
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  server.close();
});

it.each([
  ['the server does not answer', noAnswer],
  ['the file is cut short', cutShort],
  ['the server says it is out of order', status(503)],
])('is tried again when %s', async (_what, fault) => {
  const url = await serve(fault, file);
  expect(String(await downloadChecked(url, SHA256, { waitsMs }))).toBe(FILE);
  expect(asked).toBe(2);
});

it('gives up after the last wait, with the fault', async () => {
  const url = await serve(status(503));
  await expect(downloadChecked(url, SHA256, { waitsMs })).rejects.toThrow('HTTP 503');
  expect(asked).toBe(3);
});

it('is not tried again when the file is not there', async () => {
  const url = await serve(status(404));
  await expect(downloadChecked(url, SHA256, { waitsMs })).rejects.toThrow('HTTP 404');
  expect(asked).toBe(1);
});

it('refuses another file than the one wanted', async () => {
  const url = await serve((_request, response) => response.end('another file'));
  await expect(downloadChecked(url, SHA256, { waitsMs })).rejects.toThrow('Unexpected file');
  expect(asked).toBe(1);
});
