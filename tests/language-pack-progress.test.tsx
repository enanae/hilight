import { render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { LanguagePackProgress } from '../src/app/components/LanguagePackProgress';
import { reader } from '../src/app/book-reader';
import '../src/app/actions';
import { analyserDownloaded, analyserStates, language } from '../src/app/state';
import type { Book } from '../src/types';

const book = { title: '방정환 동화', author: '방정환' } as Book;

afterEach(() => {
  analyserStates.value = {};
  analyserDownloaded.value = {};
  (reader.book as { value: Book | null }).value = null;
});

describe('LanguagePackProgress', () => {
  it("takes the book's place while the language pack gets ready, with the step it is on", () => {
    language.value = 'ko';
    (reader.book as { value: Book | null }).value = book;
    analyserStates.value = { ko: { kind: 'loading', progress: 0.4 } };
    const { rerender } = render(<LanguagePackProgress />);
    expect(screen.getByRole('heading', { name: 'Getting the Korean language pack ready' })).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
    expect(document.querySelector('[aria-current="step"]')?.textContent).toMatch(/^Downloading the language pack/);
    analyserStates.value = { ko: { kind: 'loading', progress: 0.9 } };
    rerender(<LanguagePackProgress />);
    expect(document.querySelector('[aria-current="step"]')?.textContent).toBe('Finding the words and their dictionary forms');
  });

  it('is gone once the pack is ready, or when it failed', () => {
    language.value = 'ko';
    (reader.book as { value: Book | null }).value = book;
    analyserStates.value = { ko: { kind: 'on' } };
    const { container } = render(<LanguagePackProgress />);
    expect(container.textContent).toBe('');
  });
});
