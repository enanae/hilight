/**
 * The definitions kept on the reader's device, for some words of every language, are those that the number for
 * definitions stands for (src/stored-versions.ts). See stored-versions.test.ts.
 */
import { readdirSync } from 'node:fs';
import { it } from 'vitest';
import { WIKTIONARY_SOURCE } from '../../src/stored-versions';
import { definitionsDigest } from '../support/stored-definitions';
import { expectVersionRaised } from '../support/stored-record';
import type { Digests } from '../support/stored-samples';

const LANGUAGES = readdirSync('tools/compare-lookups/words').map((file) => file.replace('.json', ''));
const TIMEOUT_MS = 120_000;

it('keeps the definitions its number says, in every language', async () => {
  const digests: Digests = {};
  for (const language of LANGUAGES) digests[language] = await definitionsDigest(language);
  expectVersionRaised('DEFINITIONS', WIKTIONARY_SOURCE, digests);
}, TIMEOUT_MS);
