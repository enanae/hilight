/**
 * The record of what the things kept on the reader's device looked like at their version number
 * (tests/fixtures/stored-versions.json), and what to do when it no longer fits.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { expect } from 'vitest';
import type { Digests } from './stored-samples';

interface Kept {
  version: number | string;
  digests: Digests;
}

const RECORD = 'tests/fixtures/stored-versions.json';
/** Set to write the record anew: RECORD_STORED_VERSIONS=yes npx vitest run tests/guards/stored */
const recording = process.env.RECORD_STORED_VERSIONS !== undefined;

const readRecord = (): Record<string, Kept> => JSON.parse(readFileSync(RECORD, 'utf8')) as Record<string, Kept>;

function write(name: string, kept: Kept): void {
  const all = { ...readRecord(), [name]: kept };
  const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(RECORD, `${JSON.stringify(sorted, null, 2)}\n`);
}

/** Fails when `digests` differ from the record: with the number unchanged, readers would keep what is out of date. */
export function expectVersionRaised(name: string, version: number | string, digests: Digests): void {
  if (recording) return write(name, { version, digests });
  const kept = readRecord()[name];
  const changed = Object.keys(digests).filter((part) => kept?.digests[part] !== digests[part]);
  const again = 'then write the record anew: RECORD_STORED_VERSIONS=yes npx vitest run tests/guards/stored';
  if (version === kept?.version) {
    expect(changed, `what is kept on readers' devices is worked out differently now, so ${name} in src/stored-versions.ts has to go up, ${again}`).toEqual([]);
  }
  expect({ version, changed }, `${name} was raised: if that is right, ${again}`).toEqual({ version: kept?.version, changed: [] });
}
