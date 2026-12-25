// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import hosts from '../src/outside-hosts.json';

// Typed by hand: the project has no @types/node.
const { readFileSync, readdirSync } = await vi.importActual<{
  readFileSync(path: string): Uint8Array;
  readdirSync(path: string, options: { recursive: true }): string[];
}>('node:fs');

const read = (path: string) => new TextDecoder().decode(readFileSync(path));

/** Addresses in the code that are not places on the web: XML namespaces, a stand-in base for URL parsing, an example in a placeholder. */
const NOT_ADDRESSES = new Set(['http://www.w3.org', 'http://www.idpf.org', 'http://localhost', 'https://api.example.com']);

/** Every origin (scheme and host) written in the app's own code, with the first file that names it. */
function originsInCode(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of readdirSync('src', { recursive: true })) {
    if (!/\.(ts|tsx|js)$/.test(file)) continue;
    for (const [origin] of read(`src/${file}`).matchAll(/https?:\/\/[a-z0-9.-]+[a-z0-9]/gi)) {
      if (!found.has(origin)) found.set(origin, file);
    }
  }
  return found;
}

describe('the addresses outside HiLight that its code names', () => {
  it('are each on the list of hosts it asks, or of links it only shows', () => {
    const listed = new Set([...Object.keys(hosts.fetched), ...hosts.named, ...NOT_ADDRESSES]);
    const unlisted = [...originsInCode()].filter(([origin]) => !listed.has(origin)).map(([origin, file]) => `${origin} (${file})`);
    expect(unlisted, 'add each to src/outside-hosts.json; a host the app asks also goes on the Data page').toEqual([]);
  });

  it('are each still in the code, so the list holds nothing that is gone', () => {
    const inCode = originsInCode();
    expect([...Object.keys(hosts.fetched), ...hosts.named].filter((origin) => !inCode.has(origin))).toEqual([]);
  });

  it('include no host the app asks that the Privacy page leaves out', () => {
    const page = read('src/app/components/settings/PrivacyPage.tsx');
    expect(Object.values(hosts.fetched).filter(({ namedAs }) => !page.includes(namedAs))).toEqual([]);
  });
});
