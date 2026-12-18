// @vitest-environment node
/**
 * A database request that is not awaited goes through queued() (src/vocab/db.ts), never `void`: when its transaction
 * fails, a request left with `void` fails unhandled and reaches the reader as "Something went wrong", although the
 * transaction's own failure is already handled (Ane's iPhone, 18 Dec: "Attempt to delete range from database without
 * an in-progress transaction" after Safari dropped the database while the page was put away).
 */
import { describe, expect, it } from 'vitest';

const SOURCES: Readonly<Record<string, string>> = import.meta.glob<string>('../../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const FLOATING = /\bvoid\s+(tx|store|db)\b[\w.]*\.(put|add|delete|clear|get|getKey|getAll)\(/;

describe('database requests that are not awaited', () => {
  it('go through queued(), so a failed transaction is not also an unhandled failure', () => {
    const floating = Object.entries(SOURCES).flatMap(([file, text]) =>
      text.split('\n').flatMap((line, i) => (FLOATING.test(line) ? [`${file.replace('../../', '')}:${i + 1}`] : [])),
    );
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    expect(floating).toEqual([]);
  });
});
