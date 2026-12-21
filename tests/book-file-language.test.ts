/** A language a file names for itself (red team 21 Dec 2026, F2 and F7). */
import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { epubFile, languageFromFileName, titleFromFileName } from '../src/import/book-file';

describe('the language in a file name', () => {
  it('is read from the end of the name, as subtitles are named', () => {
    expect(languageFromFileName('anna.da.srt')).toBe('da');
    expect(languageFromFileName('lars.sv.vtt')).toBe('sv');
    expect(languageFromFileName('film.pt-BR.vtt')).toBe('pt-BR');
    expect(languageFromFileName('la-casa-del-rio.txt')).toBeNull();
    expect(languageFromFileName('notes.v2.txt')).toBeNull();
  });

  it('is left out of the title', () => {
    expect(titleFromFileName('anna.da.srt')).toBe('anna');
    expect(titleFromFileName('la-casa-del-rio.txt')).toBe('la casa del rio');
  });

  it('is written into the book, unless the file names one itself', async () => {
    const opf = async (file: File) => strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['OEBPS/content.opf']!);
    const draft = { title: 'anna', author: '', chapters: [{ title: '', paragraphs: ['Hej.'] }] };
    expect(await opf(epubFile(draft, 'anna.da.srt'))).toContain('<dc:language>da</dc:language>');
    expect(await opf(epubFile({ ...draft, language: 'nb' }, 'anna.da.srt'))).toContain('<dc:language>nb</dc:language>');
    expect(await opf(epubFile(draft, 'anna.srt'))).not.toContain('dc:language');
  });
});
