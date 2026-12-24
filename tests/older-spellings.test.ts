// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { modernSpelling } from '../src/forms/older-spellings';

const MODERN = new Set(['gå', 'går', 'gate', 'gaten', 'kjøpte', 'gikk', 'høy', 'kjærlighet', 'stasjon', 'kald', 'kall', 'meg', 'mig', 'øyeblikk']);
const known = (word: string) => MODERN.has(word);

describe('older Norwegian spellings', () => {
  it('finds the modern spelling by the reforms\' changes', () => {
    expect(modernSpelling('gaar', known)).toBe('går');
    expect(modernSpelling('gaden', known)).toBe('gaten');
    expect(modernSpelling('kjøbte', known)).toBe('kjøpte');
    expect(modernSpelling('gik', known)).toBe('gikk');
    expect(modernSpelling('høi', known)).toBe('høy');
    expect(modernSpelling('kjærlighed', known)).toBe('kjærlighet');
    expect(modernSpelling('station', known)).toBe('stasjon');
    expect(modernSpelling('øieblik', known)).toBe('øyeblikk');
  });

  it('leaves a modern word as it is, though a change would make another word (kald, not kall)', () => {
    expect(modernSpelling('kald', known)).toBeNull();
  });

  it('reads an older spelling that is also a rare modern word as the older spelling (mig: meg)', () => {
    expect(modernSpelling('mig', known)).toBe('meg');
  });

  it('reads "kunde" as "could" only in a book in older spelling: today it is a customer', () => {
    const withCould = (word: string) => word === 'kunne';
    expect(modernSpelling('kunde', withCould)).toBe('kunne');
    expect(modernSpelling('kunde', withCould, false)).toBeNull();
  });

  it('leaves a word no change makes known (a name)', () => {
    expect(modernSpelling('simbegwire', known)).toBeNull();
  });
});

describe('older Danish spellings (17 Dec)', () => {
  const DANISH = new Set(['på', 'så', 'år', 'skulle', 'ville', 'efter', 'mig', 'kunde']);
  const danish = (word: string) => DANISH.has(word);

  it('reads aa as å and skulde, vilde as skulle, ville', () => {
    expect(modernSpelling('paa', danish, true, 'da')).toBe('på');
    expect(modernSpelling('aar', danish, true, 'da')).toBe('år');
    expect(modernSpelling('skulde', danish, true, 'da')).toBe('skulle');
    expect(modernSpelling('vilde', danish, true, 'da')).toBe('ville');
  });

  it('leaves today\'s Danish words that Norwegian changes as they are (efter, mig, kunde)', () => {
    expect(modernSpelling('efter', danish, true, 'da')).toBeNull();
    expect(modernSpelling('mig', danish, true, 'da')).toBeNull();
    expect(modernSpelling('kunde', danish, true, 'da')).toBeNull();
  });
});
