import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

// Only 閒逛 and 電話 have a page here, as on Wiktionary: 閑逛 and 电话 do not.
const pages: Record<string, string> = { 閒逛: 'to saunter; to stroll around', 電話: 'telephone' };
const lookupWord = vi.fn(async (_language: string, word: string): Promise<LookupResult> => {
  const text = pages[word];
  return text ? { ok: true, entry: { word, definitions: [{ partOfSpeech: 'verb', text }] } as never } : { ok: false, reason: 'not-found' };
});
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: (language: string, word: string) => lookupWord(language, word) }));

const { LowLine } = await import('../src/app/components/word-panel/LowLine');
const { slotWordOf } = await import('../src/app/expression-here');

function span(data: Record<string, string>): HTMLElement {
  const element = document.createElement('span');
  Object.assign(element.dataset, data);
  return element;
}

function line(slots: ReturnType<typeof slotWordOf>[]) {
  render(
    <LowLine
      word="一邊"
      lang="zh"
      facts={{}}
      result={null}
      sense={null}
      machine={null}
      covered={false}
      onShow={() => {}}
      onVocabulary={() => {}}
      name={null}
      expression={{ text: '一邊……一邊……', onShow: () => {}, slots }}
    />,
  );
}

describe("a grammar pattern's line shows each word it is built around as the word's own line does (Ane, 17 Dec 2026)", () => {
  afterEach(cleanup);

  it('keeps the form the analyser gives to look the word up by, and its own short definition', () => {
    expect(slotWordOf(span({ word: '电话', lookup: '電話', gloss: 'telephone' }))).toEqual({ word: '电话', lookup: '電話', gloss: 'telephone' });
    expect(slotWordOf(span({ word: '電話', lookup: '電話' }))).toEqual({ word: '電話' });
  });

  it('looks the word up by the form the analyser gives', async () => {
    line([slotWordOf(span({ word: '电话', lookup: '電話' }))]);
    expect(await screen.findByText('telephone')).toBeTruthy();
    expect(lookupWord).toHaveBeenCalledWith('zh', '電話');
  });

  it("shows the analyser's own definition when the dictionary has no page for the word", async () => {
    line([slotWordOf(span({ word: '閑逛', gloss: 'to stroll' }))]);
    expect(await screen.findByText('to stroll')).toBeTruthy();
    expect(screen.queryByText('No definition was found.')).toBeNull();
  });
});
