import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'hilight-switches';

/** The module as it loads at a fresh start, reading what this device kept. */
async function fresh() {
  vi.resetModules();
  return import('../src/dictionary/remote-switches');
}

describe('switches read from the site', () => {
  beforeEach(() => localStorage.clear());

  it('has everything on before any answer', async () => {
    const { remoteSwitches } = await fresh();
    expect(remoteSwitches().fetchAhead).toBe(true);
  });

  it('turns fetch-ahead off when the file says false, and keeps that for the next start', async () => {
    const first = await fresh();
    await first.readRemoteSwitches(async () => '{"fetchAhead": false}');
    expect(first.remoteSwitches().fetchAhead).toBe(false);
    const next = await fresh();
    expect(next.remoteSwitches().fetchAhead).toBe(false);
  });

  it('keeps the last answer when the file cannot be fetched or read', async () => {
    localStorage.setItem(KEY, '{"fetchAhead": false}');
    const { readRemoteSwitches, remoteSwitches } = await fresh();
    await readRemoteSwitches(() => Promise.reject(new Error('offline')));
    expect(remoteSwitches().fetchAhead).toBe(false);
    await readRemoteSwitches(async () => '<html>not found</html>');
    expect(remoteSwitches().fetchAhead).toBe(false);
    await readRemoteSwitches(async () => '{"fetchAhead": true}');
    expect(remoteSwitches().fetchAhead).toBe(true);
  });

  it('turns a switch off only for false itself', async () => {
    const { parseSwitches } = await fresh();
    expect(parseSwitches('{"fetchAhead": "no"}')?.fetchAhead).toBe(true);
    expect(parseSwitches('{}')?.fetchAhead).toBe(true);
    expect(parseSwitches('[false]')).toBeNull();
    expect(parseSwitches('{"fetchAhead": false}')?.fetchAhead).toBe(false);
  });

  it('ships with fetch-ahead on', async () => {
    // Typed by hand: the project has no @types/node.
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
    const { parseSwitches } = await fresh();
    expect(parseSwitches(readFileSync('public/switches.json', 'utf8'))).toEqual({ fetchAhead: true });
  });
});
