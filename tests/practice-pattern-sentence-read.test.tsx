import { signal } from '@preact/signals';
import { describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/preact';
import type { Book } from '../src/types';

const open = vi.hoisted(() => ({ book: null as unknown, section: null as unknown }));
vi.mock('../src/app/book-reader', async (original) => {
  const actual = await original<typeof import('../src/app/book-reader')>();
  const { signal: make } = await import('@preact/signals');
  open.book = make(null);
  open.section = make(0);
  return {
    ...actual,
    reader: new Proxy(actual.reader, { get: (target, key) => (key === 'book' ? open.book : key === 'sectionIndex' ? open.section : Reflect.get(target, key)) }),
  };
});

const { PhraseCard } = await import('../src/app/components/practice/StepCard');
const { RECOGNISE } = await import('../src/practice/steps');
const { loadPatterns } = await import('../src/phrases/grammar-patterns');
import type { SavedPhrase } from '../src/phrases/store';

const row: SavedPhrase = { language: 'zh', id: '趁 … 時候', text: '趁……的時候', words: ['趁', '…', '時候'], translation: null, definition: { text: 'while …, taking the chance when …', from: 'dictionary' }, sentence: '他趁大家睡覺的時候，偷偷地走了。', book: '書', level: 1, saved: '' };

/** A book of three chapters: the saved sentence in the first, the pattern again in the first and in the third. */
function book(): Book {
  const sections = [['他趁大家睡覺的時候，偷偷地走了。', '我趁天還沒黑的時候回家。'], ['今天天氣很好。'], ['她趁丈夫出門的時候，把信燒了。']];
  return { title: '書', author: '', language: 'zh', toc: [], sectionCount: sections.length, section: async (index) => ({ index, html: '', css: '' }), textBlocks: async (i) => sections[i] ?? [], resolve: () => null, close: () => {} };
}

function card() {
  return render(
    <PhraseCard lang="zh" text={row.text} level={1} step={RECOGNISE} translation="while …, taking the chance when …" sentence={row.sentence} row={row} note={null}
      choices={['while …, taking the chance when …', 'about to', 'if … then …']} languageName="Chinese" onAnswer={() => {}} onShown={() => {}} />,
  );
}

describe("a grammar pattern's Practice sentence from the open book", () => {
  it('comes only from the chapters read, never from one further on', async () => {
    await loadPatterns('zh');
    (open.book as ReturnType<typeof signal<Book | null>>).value = book();
    (open.section as ReturnType<typeof signal<number>>).value = 0;
    const shown = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const { container, unmount } = card();
      await waitFor(() => expect(container.querySelector('.practice-sentence')?.textContent).toContain('趁'));
      // The places are searched after the first draw: wait until a sentence other than the saved one could be shown.
      await new Promise((resolve) => setTimeout(resolve, 30));
      shown.add(container.querySelector('.practice-sentence')!.textContent!);
      unmount();
    }
    expect([...shown].some((text) => text.includes('丈夫'))).toBe(false);
    expect(shown.has('我趁天還沒黑的時候回家。')).toBe(true);
  });
});
