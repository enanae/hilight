/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { seen } from './helpers/seen-on-card';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { DefinitionsSheet, reportUrl } from '../src/app/components/practice/DefinitionsSheet';
import { forgetPick, pickSense } from '../src/app/sense-picks';
import { entryShowing } from '../src/app/shown-definition';
import { PRODUCE, REMEMBER, type Step } from '../src/practice/steps';
import type { DictionaryEntry } from '../src/types';

afterEach(cleanup);

/** 地 as the card uses it: dì "earth" first, as Wiktionary lists it, and the adverb particle de after it. */
const DI: DictionaryEntry = {
  word: '地',
  phonetic: '',
  definitions: [
    { partOfSpeech: '', text: 'earth', readings: ['dì'], group: 0 },
    { partOfSpeech: '', text: 'ground; floor', readings: ['dì'], group: 0 },
    { partOfSpeech: '', text: 'Particle indicating the preceding word is used as an adverb.', readings: ['de', 'di'], group: 1, describes: true },
  ],
};
const SENTENCE = '他慢慢地、悄悄地去找東西吃。';

function card(step: Step, onPickDefinition = vi.fn()) {
  render(
    <div class="practice-content">
      <WordCard
        lang="zh"
        word="地"
        level={1}
        step={step}
        result={{ ok: true, entry: DI }}
        choices={null}
        right={null}
        findSentence={() => SENTENCE}
        languageName="Chinese"
        labelled={false}
        onAnswer={() => {}}
        onShown={() => {}}
        onSkip={() => {}}
        onRetry={() => {}}
        onPickDefinition={onPickDefinition}
      />
      <DefinitionsSheet />
    </div>,
  );
  return onPickDefinition;
}

const sheet = () => document.querySelector<HTMLElement>('.practice-definitions-sheet');
const button = () => seen('.practice-check-button') as HTMLButtonElement | null;

describe('checking a definition while practising (PD1 to PD7)', () => {
  it('opens every definition from a button beside the Produce question, without naming the word', async () => {
    const picked = card(PRODUCE);
    await act(async () => {});
    expect(button()?.getAttribute('aria-label')).toBe('Check or fix the definition');
    await act(() => void fireEvent.click(button()!));
    expect(sheet()?.querySelector('h3')?.textContent).toBe('Definitions');
    expect(sheet()?.textContent).not.toContain('Open the page');
    // Opening the sheet does not show the answer.
    expect(document.querySelector('.practice-answer')).toBeNull();
    const rows = [...sheet()!.querySelectorAll<HTMLButtonElement>('.practice-sense')];
    expect(rows.map((row) => row.querySelector('.practice-sense-reading')?.textContent)).toEqual(['dì', 'dì', 'de']);
    expect(rows[0]?.getAttribute('aria-current')).toBe('true');
    await act(() => void fireEvent.click(rows[2]!));
    expect(picked).toHaveBeenCalledWith('Particle indicating the preceding word is used as an adverb.', { answersShown: false, wordHidden: true });
    expect(sheet()).toBeNull();
  });

  it('names the word, links its Wiktionary page and offers a filled-in report once the definition is the answer', async () => {
    card(REMEMBER);
    await act(async () => {});
    expect(button()).toBeNull();
    await act(() => void fireEvent.click(document.querySelector('.practice-card')!));
    await act(() => void fireEvent.click(button()!));
    expect(sheet()?.querySelector('h3')?.textContent).toBe('Definitions of 地');
    const page = [...sheet()!.querySelectorAll('a')].find((a) => a.textContent?.includes('Open the page'));
    expect(page?.getAttribute('href')).toBe('https://en.wiktionary.org/wiki/%E5%9C%B0#Chinese');
    // C-050: the button says it opens GitHub, and a line under it that the report is public and holds the sentence.
    const report = [...sheet()!.querySelectorAll('a')].find((a) => a.textContent?.includes('Report on GitHub'));
    expect(sheet()!.textContent).toContain('Anyone can read the report, and it includes the sentence.');
    const url = new URL(report!.getAttribute('href')!);
    expect(url.searchParams.get('title')).toBe('Wrong definition: 地 (Chinese)');
    expect(url.searchParams.get('body')).toContain(`Sentence: ${SENTENCE}`);
    expect(url.searchParams.get('body')).toContain('Definition shown: earth');
  });

  it('keeps the card behind it from answering while it is open, and Escape closes only the sheet', async () => {
    card(REMEMBER);
    await act(async () => {});
    await act(() => void fireEvent.click(document.querySelector('.practice-card')!));
    await act(() => void fireEvent.keyDown(document.body, { key: 'f' }));
    expect(sheet()).not.toBeNull();
    const answered = document.querySelector('.practice-answer')?.textContent;
    await act(() => void fireEvent.keyDown(document.body, { key: '2' }));
    expect(sheet()).not.toBeNull();
    expect(document.querySelector('.practice-answer')?.textContent).toBe(answered);
    await act(() => void fireEvent.keyDown(document.body, { key: 'Escape' }));
    expect(sheet()).toBeNull();
    expect(document.querySelector('.practice-card')).not.toBeNull();
  });

  it("asks the reader's own pick first", () => {
    const asked = { language: 'zh', word: '地' };
    pickSense('zh', '地', 'Particle indicating the preceding word is used as an adverb.');
    expect(entryShowing(DI, asked, null).definitions[0]?.readings).toEqual(['de', 'di']);
    // One the dictionary no longer has is not used.
    pickSense('zh', '地', 'no such sense');
    expect(entryShowing(DI, asked, null).definitions[0]?.text).toBe('earth');
    forgetPick('zh', '地');
  });

  it('fills in a report without a sentence when the card has none', () => {
    const url = new URL(reportUrl({ lang: 'zh', word: '地', entry: DI, sentence: null }));
    expect(url.searchParams.get('body')).not.toContain('Sentence:');
  });
});
