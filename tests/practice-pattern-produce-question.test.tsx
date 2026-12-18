/**
 * A grammar pattern's Produce card asks by its definition without showing the words it asks for (break test, 18 Dec
 * 2026): "……的……" is defined as "the word before 的 describes the word after it", and its card blanks 的.
 */
import { describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/preact';
import { PhraseCard } from '../src/app/components/practice/StepCard';
import { PRODUCE } from '../src/practice/steps';
import { loadPatterns } from '../src/phrases/grammar-patterns';
import type { SavedPhrase } from '../src/phrases/store';

const row: SavedPhrase = { language: 'zh', id: '… 的 …', text: '……的……', words: ['…', '的', '…'], translation: null, definition: { text: 'the word before 的 describes the word after it', from: 'dictionary' }, sentence: '我看見一隻很大的狗。', book: null, level: 1, saved: '' };

describe("a grammar pattern's Produce card", () => {
  it('hides the words it asks for in its definition until they are shown', async () => {
    await loadPatterns('zh');
    const { container } = render(
      <PhraseCard lang="zh" text={row.text} level={1} step={PRODUCE} translation={row.definition!.text} sentence={row.sentence} row={row} note={null} choices={null} languageName="Chinese" onAnswer={() => {}} onShown={() => {}} />,
    );
    await waitFor(() => expect(container.querySelector('.practice-sentence .practice-blank')).not.toBeNull());
    const question = container.querySelector('.practice-meaning')!;
    expect(question.textContent).not.toContain('的');
    expect(question.querySelector('.practice-blank')).not.toBeNull();
  });
});
