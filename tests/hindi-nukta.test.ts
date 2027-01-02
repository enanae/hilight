// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { usualHindiSpelling, parseUsualSpellings } from '../src/dictionary/hindi-nukta';

describe('Hindi printed without the nukta (held-out check, 14 Dec 2026)', () => {
  it('finds Wiktionary\'s spelling with a nukta', async () => {
    expect(await usualHindiSpelling('रकम')).toBe('रक़म');
    expect(await usualHindiSpelling('फीसदी')).toBe('फ़ीसदी');
    expect(await usualHindiSpelling('मुकाबले')).toBe('मुक़ाबले');
  });

  it('leaves a word that is a word of its own as it is', async () => {
    expect(await usualHindiSpelling('कम')).toBeNull();
  });

  it('finds the usual spelling of a word often misspelt', async () => {
    expect(await usualHindiSpelling('तुम्हे')).toBe('तुम्हें');
    expect(await usualHindiSpelling('कपडों')).toBe('कपड़ों'.normalize('NFC'));
  });

  it('reads the list by spelling without the nukta', () => {
    expect(parseUsualSpellings('ज़रूर\nफ़ाइल\n').get('जरूर')).toBe('ज़रूर');
  });
});
