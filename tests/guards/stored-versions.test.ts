// @vitest-environment node
/**
 * A change to what HiLight keeps on the reader's device needs a higher number in src/stored-versions.ts, or the reader
 * goes on seeing what was kept before. Here each kept thing is worked out for samples that stay the same, and compared
 * with the record made when its number was last raised. Definitions have a file of their own (stored-definitions.test.ts).
 *
 * FOLD_VERSION is not held here: the fold also runs again by itself whenever the patterns change.
 */
import { describe, expect, it } from 'vitest';
import * as versions from '../../src/stored-versions';
import { LANGUAGES } from '../../src/app/languages';
import { chineseSplits, japaneseSplits, koreanSplits, sudachiSplits, wordKeys } from '../support/stored-samples';
import { expectVersionRaised } from '../support/stored-record';

const SOURCES = Object.entries(import.meta.glob<string>('../../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }));

describe('what is kept on the device', () => {
  it('splits Chinese as its number says', async () => expectVersionRaised('CHINESE_SPLITS_VERSION', versions.CHINESE_SPLITS_VERSION, await chineseSplits()));
  it('splits Japanese with IPADIC as its number says', () => expectVersionRaised('IPADIC_SPLITS_VERSION', versions.IPADIC_SPLITS_VERSION, japaneseSplits()));
  it('keeps of Sudachi’s answer what its number says', () => expectVersionRaised('SUDACHI_SPLITS_VERSION', versions.SUDACHI_SPLITS_VERSION, sudachiSplits()));
  it('keeps of Kiwi’s answer what its number says', () => expectVersionRaised('KOREAN_SPLITS_VERSION', versions.KOREAN_SPLITS_VERSION, koreanSplits()));
  it('saves words under the keys its number says', () => expectVersionRaised('WORD_KEYS_VERSION', versions.WORD_KEYS_VERSION, wordKeys(LANGUAGES.map(({ code }) => code))));

  it('has every version number in src/stored-versions.ts', () => {
    const elsewhere = SOURCES.filter(([file, text]) => !file.endsWith('/src/stored-versions.ts') && /^(?:export )?const [A-Z_]*VERSION = \d/mu.test(text)).map(([file]) => file.replace('../../', ''));
    expect(elsewhere, 'move these numbers to src/stored-versions.ts').toEqual([]);
  });
});
