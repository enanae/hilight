import { describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/preact';
import { PhraseCard } from '../src/app/components/practice/StepCard';
import { PRODUCE, RECOGNISE, type Step } from '../src/practice/steps';
import { loadPatterns } from '../src/phrases/grammar-patterns';
import type { SavedPhrase } from '../src/phrases/store';

const row: SavedPhrase = { language: 'zh', id: '趁 … 時候', text: '趁……的時候', words: ['趁', '…', '時候'], translation: null, definition: { text: 'while …, taking the chance when …', from: 'dictionary' }, sentence: '他趁大家睡覺的時候，偷偷地走了。', book: null, level: 1, saved: '' };

function card(step: Step) {
  return render(
    <PhraseCard
      lang="zh"
      text={row.text}
      level={1}
      step={step}
      translation="while …, taking the chance when …"
      sentence={row.sentence}
      row={row}
      note={null}
      choices={step === RECOGNISE ? ['while …, taking the chance when …', 'about to', 'if … then …'] : null}
      languageName="Chinese"
      onAnswer={() => {}}
      onShown={() => {}}
    />,
  );
}

describe("a grammar pattern's Practice card (17 Dec)", () => {
  it("names it with the place for the reader's word, and marks only the pattern's own words in the sentence", async () => {
    await loadPatterns('zh');
    const { container } = card(RECOGNISE);
    expect(container.querySelector('.practice-phrase .pattern-name-slot')?.textContent).toBe('…');
    await waitFor(() => expect([...container.querySelectorAll('.practice-sentence .practice-mark')].map((m) => m.textContent)).toEqual(['趁', '的時候']));
  });

  it('blanks the own words at Produce and keeps the words between', async () => {
    await loadPatterns('zh');
    const { container } = card(PRODUCE);
    await waitFor(() => expect(container.querySelectorAll('.practice-sentence .practice-blank').length).toBe(2));
    expect(container.querySelector('.practice-sentence')?.textContent).toContain('大家睡覺');
    expect(container.querySelector('.practice-sentence')?.textContent).not.toContain('趁');
  });
});
