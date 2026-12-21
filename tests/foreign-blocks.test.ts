// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isForeignBlock } from '../src/text/foreign-blocks';

describe('a block in another language than the book’s', () => {
  it('is English credits or ads in a Latin-script book', () => {
    expect(isForeignBlock('Produced by Rick Davis and the Online Distributed Proofreading Team', 'fr')).toBe(true);
    expect(isForeignBlock('American Book Company, New York and Chicago, for the use of schools', 'fr')).toBe(true);
    expect(isForeignBlock('Il était une fois une petite fille qui vivait dans la forêt.', 'fr')).toBe(false);
    expect(isForeignBlock('Hace cerca de veinte años que escribí estas páginas para el rey.', 'es')).toBe(false);
    expect(isForeignBlock('Hij was in de tuin en het was warm, is het niet?', 'nl')).toBe(false);
    expect(isForeignBlock('Han gikk over til byen for å se om det var noe nytt der.', 'nb')).toBe(false);
  });

  it('is Project Gutenberg’s own lines around a book, but not Johannes Gutenberg', () => {
    expect(isForeignBlock('*** START OF THE PROJECT GUTENBERG EBOOK SATUKIRJA LAPSILLE ***', 'fi')).toBe(true);
    expect(isForeignBlock('Other information and formats: www.gutenberg.org/ebooks/74758', 'fi')).toBe(true);
    expect(isForeignBlock('Gutenberg erfand den Buchdruck mit beweglichen Lettern.', 'de')).toBe(false);
  });

  it('is Latin letters only in a book in another script', () => {
    expect(isForeignBlock('Produced by Rick Davis', 'ja')).toBe(true);
    expect(isForeignBlock('ある日の暮方の事である。一人の下人が', 'ja')).toBe(false);
    expect(isForeignBlock('下人 (gennin) は', 'ja')).toBe(false);
  });

  it('is another script only in a book in Latin letters (red team 21 Dec, F4)', () => {
    expect(isForeignBlock('胡同里的老槐树', 'en')).toBe(true);
    expect(isForeignBlock('في السوق القديمة', 'es')).toBe(true);
    expect(isForeignBlock('The old 胡同 was quiet.', 'en')).toBe(false);
    expect(isForeignBlock('El mercado abre temprano.', 'es')).toBe(false);
  });

  it('is never English in an English book', () => {
    expect(isForeignBlock('Produced by Rick Davis and the team', 'en')).toBe(false);
  });
});
