import { describe, expect, it } from 'vitest';
import { turkishPieces } from '../src/text/turkish-pieces';

const row = (printed: string, word: string) => turkishPieces(printed, word, 'Noun')?.map((part) => `${part.text}${part.meaning ? ` ${part.meaning}` : ''}`) ?? null;

describe('the endings Turkish writes onto a noun (Ane, 18 Dec 2026)', () => {
  it('names each ending of a word that reads one way', () => {
    expect(row('evlerimizden', 'ev')).toEqual(['ev', '-ler more than one', '-imiz our', '-den from']);
    expect(row('evde', 'ev')).toEqual(['ev', '-de in, at, on']);
    expect(row('Evden', 'ev')).toEqual(['ev', '-den from']);
    expect(row('kitaplar', 'kitap')).toEqual(['kitap', '-lar more than one']);
    expect(row('kitabımızı', 'kitap')).toEqual(['kitap', '-ımız our', '-ı the (object)']);
    expect(row('arabaya', 'araba')).toEqual(['araba', '-ya to']);
    expect(row("İstanbul'da", 'İstanbul')).toEqual(['İstanbul', '-da in, at, on']);
  });

  it('shows no row where the letters read more than one way, or not as endings', () => {
    expect(row('evin', 'ev')).toBeNull(); // "your house" or "of the house"
    expect(row('evleri', 'ev')).toBeNull(); // "their house", "his houses" or "the houses"
    expect(row('evinden', 'ev')).toBeNull(); // "from your house" or "from his house"
    expect(row('ev', 'ev')).toBeNull();
    expect(row('geliyorum', 'gelmek')).toBeNull();
    expect(row('evdeki', 'ev')).toBeNull();
  });

  it('reads endings on nouns and adjectives only, never on pronouns or verbs (held-out check, 18 Dec 2026)', () => {
    expect(turkishPieces('benden', 'ben', 'Pronoun')).toBeNull();
    expect(turkishPieces('bunlar', 'bu', 'Noun')).toBeNull();
    expect(turkishPieces('yapma', 'yapmak', 'Verb')).toBeNull();
    expect(turkishPieces('evde', 'ev', null)).toBeNull();
  });
});
