// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nuktaSpelling, parseNuktaSpellings } from '../src/dictionary/hindi-nukta';

describe('Hindi printed without the nukta (held-out check, 14 Dec 2026)', () => {
  it('finds Wiktionary\'s spelling with a nukta', async () => {
    expect(await nuktaSpelling('रकम')).toBe('रक़म');
    expect(await nuktaSpelling('फीसदी')).toBe('फ़ीसदी');
    expect(await nuktaSpelling('मुकाबले')).toBe('मुक़ाबले');
  });

  it('leaves a word that is a word of its own, or already has its nukta, as it is', async () => {
    expect(await nuktaSpelling('कम')).toBeNull();
    expect(await nuktaSpelling('रक़म')).toBeNull();
  });

  it('reads the list by spelling without the nukta', () => {
    expect(parseNuktaSpellings('ज़रूर\nफ़ाइल\n').get('जरूर')).toBe('ज़रूर');
  });
});
