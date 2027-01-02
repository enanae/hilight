/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { REMEMBER } from '../src/practice/steps';
import type { LookupResult } from '../src/types';
import { SPANISH } from './family-fixtures';
import { seen } from './helpers/seen-on-card';

vi.mock('../src/families/families', async (actual) => ({ ...(await actual<object>()), loadFamilies: async () => SPANISH, loadedFamilies: () => SPANISH }));

afterEach(cleanup);

const found: LookupResult = { ok: true, entry: { word: 'deshacer', phonetic: '', definitions: [{ partOfSpeech: 'verb', text: 'to undo' }] } };
const parts = () => seen('.practice-parts')?.textContent?.replace(/\s+/g, ' ').trim() ?? null;

describe("a word's parts in Practice (WP5)", () => {
  it('come with the answer, not before it', async () => {
    render(
      <WordCard
        lang="es"
        word="deshacer"
        level={1}
        step={REMEMBER}
        result={found}
        choices={null}
        right={null}
        findSentence={() => null}
        languageName="Spanish"
        labelled={false}
        onAnswer={() => {}}
        onShown={() => {}}
        onSkip={() => {}}
        onRetry={() => {}}
        onPickDefinition={() => {}}
      />,
    );
    await act(async () => {});
    expect(parts()).toBeNull();
    await act(() => void fireEvent.click(document.querySelector('.practice-card')!));
    expect(parts()).toMatch(/des-\s*reverse\s*\+\s*hacer\s*to do/);
  });
});
