/** A pasted text as a book: what it is called, and that every word of it is there to read. */
import { describe, expect, it } from 'vitest';
import { openEpub } from '../src/epub/epub';
import { hasWords, pastedBook, pastedFile } from '../src/import/pasted-text';

describe('a pasted text', () => {
  it('is called by its title line, which is shown as the heading and not again in the text', () => {
    const book = pastedBook('Pannekaker\n\nVisp egg og melk.\n\nStek i smør.');
    expect(book.title).toBe('Pannekaker');
    expect(book.chapters).toEqual([{ title: 'Pannekaker', paragraphs: ['Visp egg og melk.', 'Stek i smør.'] }]);
  });

  it('is called by its first words when it has no title, and starts with them', () => {
    const book = pastedBook('Hei mamma,\nvi kommer hjem på fredag klokka seks, og vi tar med kake.\nHilsen Jo');
    expect(book.title).toBe('Hei mamma, vi kommer hjem på fredag…');
    expect(book.chapters).toEqual([{ title: '', paragraphs: ['Hei mamma,', 'vi kommer hjem på fredag klokka seks, og vi tar med kake.', 'Hilsen Jo'] }]);
  });

  it('is cut between characters where a script has no spaces', () => {
    const title = pastedBook('今天天气很好我们一起去公园散步吧'.repeat(5)).title;
    expect([...title]).toHaveLength(41);
  });

  it('gets a number when a book on the shelf has its title, since a place is kept under the title', () => {
    expect(pastedBook('Hallo.', ['Hallo.']).title).toBe('Hallo. (2)');
    expect(pastedBook('Hallo.', ['Hallo.', 'Hallo. (2)']).title).toBe('Hallo. (3)');
  });

  it('has something to read only when there are letters in it', () => {
    expect(hasWords(' \n 12 !')).toBe(false);
    expect(hasWords('שלום')).toBe(true);
  });

  it('opens as a book when a character that XML does not allow was copied with it', async () => {
    const book = await openEpub(pastedFile('Hola\u0000 a\u0002migo\uFFFE.'));
    expect(book.title).toBe('Hola amigo.');
  });

  it('becomes an epub with its title', () => {
    expect(pastedFile('Hallo Welt.').name).toBe('Hallo Welt..epub');
  });
});
