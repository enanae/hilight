/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhraseCard, WordCard } from '../src/app/components/practice/StepCard';
import { RECOGNISE, REMEMBER, PRODUCE, type Step } from '../src/practice/steps';
import type { LookupResult } from '../src/types';

// Every word and phrase in kanji reads as "よみ" here: the analyser is not loaded in tests.
vi.mock('../src/app/components/practice/card-parts', async (actual) => ({
  ...(await actual<typeof import('../src/app/components/practice/card-parts')>()),
  readingOf: () => 'よみ',
}));

afterEach(cleanup);

const found: LookupResult = { ok: true, entry: { word: '家', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'house' }] } };
const reading = () => document.querySelector('.practice-reading')?.textContent ?? null;
const turnOver = () => act(() => void fireEvent.click(document.querySelector('.practice-card')!));

function word(step: Step, sentence: string | null) {
  render(
    <WordCard
      lang="ja"
      word="家"
      level={1}
      step={step}
      result={found}
      choices={null}
      right={null}
      findSentence={() => sentence}
      languageName="Japanese"
      labelled={false}
      onAnswer={() => {}}
      onShown={() => {}}
      onSkip={() => {}}
      onRetry={() => {}}
    />,
  );
}

function phrase(step: Step, sentence: string | null) {
  render(
    <PhraseCard
      lang="ja"
      text="家に帰る"
      level={1}
      step={step}
      translation="go home"
      sentence={sentence}
      note={null}
      choices={step === RECOGNISE ? ['go home', 'eat', 'sleep'] : null}
      languageName="Japanese"
      onAnswer={() => {}}
      onShown={() => {}}
    />,
  );
}

describe('readings on a turned-over card (FS9)', () => {
  it('Say it, with the word back in its sentence', async () => {
    word(PRODUCE, '家に帰る。');
    expect(reading()).toBeNull();
    await turnOver();
    expect(reading()).toBe(' · よみ');
  });

  it('Remember: once turned over', async () => {
    word(REMEMBER, null);
    expect(reading()).toBeNull();
    await turnOver();
    expect(reading()).toBe(' · よみ');
  });

  it('a phrase at Recognise, Remember and Say it', async () => {
    phrase(RECOGNISE, null);
    expect(reading()).toBe(' · よみ');
    cleanup();
    phrase(REMEMBER, null);
    expect(reading()).toBeNull();
    await turnOver();
    expect(reading()).toBe(' · よみ');
    cleanup();
    phrase(PRODUCE, '今日は家に帰る。');
    expect(reading()).toBeNull();
    await turnOver();
    expect(reading()).toBe(' · よみ');
    expect(screen.getByText('go home')).toBeTruthy();
  });
});
