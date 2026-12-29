import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { notForMe } from '../src/vocab/not-for-me';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

const lookupWord = vi.fn<(language: string, word: string) => Promise<LookupResult>>(async () => ({ ok: false, reason: 'not-found' }));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: (language: string, word: string) => lookupWord(language, word) }));

const { defineWord } = await import('../src/app/open-word');
const { reader } = await import('../src/app/book-reader');
await import('../src/app/actions');
const { corrections, joinWords, setDictionaryForm } = await import('../src/app/corrections');
const { FixPage } = await import('../src/app/components/settings/FixPage');
const { DefinitionPopup } = await import('../src/app/components/DefinitionPopup');
const { handleKeydown } = await import('../src/app/shortcuts');
const { definition, language, toasts } = await import('../src/app/state');
const { popupUndo, clearPopupUndo } = await import('../src/app/popup-undo');
const { setCorrections } = await import('../src/text/corrections');

/** A page of highlighted text; returns its word spans. */
function page(html: string): HTMLElement[] {
  document.body.innerHTML = html;
  return [...document.querySelectorAll<HTMLElement>('.hl-word')];
}

/** Press the low panel's Fix button, which opens the Fix step where the corrections are; returns it. */
function menu(popup: HTMLElement) {
  fireEvent.click(within(popup).getByRole('button', { name: 'Fix' }));
  return within(popup);
}

/** Define the word; returns the popup. */
async function open(span: HTMLElement) {
  render(<DefinitionPopup />);
  act(() => defineWord(span));
  return screen.findByRole('dialog');
}

/** Define the word, turn to Fix and open one of its tools: the outline (cut or join) or the word it is looked up as. */
async function fix(span: HTMLElement, tool: 'outline' | 'form' = 'outline') {
  const popup = await open(span);
  if (tool === 'outline') fireEvent.click(menu(popup).getByRole('button', { name: /^Word splits/ }));
  else {
    fireEvent.click(menu(popup).getByRole('button', { name: /^Definition/ }));
    fireEvent.click(await within(popup).findByRole('button', { name: /^If no definition fits, look it up as another word/ }));
  }
  return within(popup);
}

/** Define the word and turn to its Fix tab's list. */
async function fixList(span: HTMLElement) {
  return menu(await open(span));
}

/** The popup's state line. */
/** The message line just above the panel (SP1): what was just done, and its Undo. */
const panelLine = () => document.querySelector('.panel-message-line');

beforeEach(() => {
  localStorage.clear();
  corrections.value = {};
  for (const code of ['zh', 'ko', 'en']) setCorrections(code, null);
  definition.value = null;
  clearPopupUndo();
  toasts.value = [];
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('The Fix tab', () => {
  it('joins a word with the next one and keeps the definition open at the same place', async () => {
    language.value = 'zh';
    const [luo] = page('<p><span class="hl-word" data-word="骆">骆</span><span class="hl-word" data-word="闻">闻</span>说</p>');
    const popup = await fix(luo!);
    expect(popup.queryByRole('button', { name: /^‹/ })).toBeNull();
    fireEvent.click(popup.getByRole('button', { name: '骆闻' }));
    expect(corrections.value.zh?.joins).toEqual(['骆闻']);
    // The word-by-word mode stays on (no reader re-splits this page, so the same span is defined again).
    expect(definition.value?.word).toBe('骆');
    // One undo offer: in the popup's state line, not in a toast as well.
    expect(popupUndo.value?.message).toBe('骆闻 is now one word');
    expect(toasts.value).toEqual([]);
    expect(panelLine()?.textContent).toBe('骆闻 is now one wordUndo 骆闻');
    // The tool closed: the word is shown again with its levels and moves.
    expect(popup.queryByRole('button', { name: 'Split' })).toBeNull();
    fireEvent.click(popup.getByRole('button', { name: 'Undo 骆闻' }));
    expect(corrections.value.zh).toBeUndefined();
    expect(popupUndo.value).toBeNull();
    expect(toasts.value).toEqual([]);
  });

  it('ends the undo with the panel, without a toast, when the popup closes before it is used (MA9)', async () => {
    language.value = 'zh';
    const [luo] = page('<p><span class="hl-word" data-word="骆">骆</span><span class="hl-word" data-word="闻">闻</span>说</p>');
    const popup = await fix(luo!);
    fireEvent.click(popup.getByRole('button', { name: '骆闻' }));
    expect(toasts.value).toEqual([]);
    act(() => {
      definition.value = null;
    });
    expect(popupUndo.value).toBeNull();
    expect(toasts.value).toEqual([]);
  });

  it('offers a join across a single space but not across other text or into the next block', async () => {
    language.value = 'en';
    const [, cream] = page(
      '<p><span class="hl-word" data-word="ice">Ice</span> <span class="hl-word" data-word="cream">cream</span>, <span class="hl-word" data-word="please">please</span></p><p><span class="hl-word" data-word="next">Next</span></p>',
    );
    const popup = await fix(cream!);
    expect(popup.getByRole('button', { name: 'Ice cream' }).dataset.takes).toBe('before');
    expect(document.querySelector('[data-takes="after"]')).toBeNull();
  });

  it('treats the pieces of a word cut by markup as one word', async () => {
    language.value = 'en';
    const [, , , day] = page(
      '<p><span class="hl-word" data-word="once">Once</span> <b><span class="hl-word" data-word="up">U</span></b><span class="hl-word" data-word="up" data-cont="">p</span><span class="hl-word" data-word="day">day</span></p>',
    );
    const popup = await fix(day!);
    expect(popup.getByRole('button', { name: 'Upday' })).toBeTruthy();
  });

  it('splits a word where the reader tapped the gaps', async () => {
    language.value = 'ko';
    const [word] = page('<p><span class="hl-word" data-word="대학생이">대학생이</span> 왔다</p>');
    const popup = await fix(word!);
    const splitHere = popup.getByRole<HTMLButtonElement>('button', { name: 'Split' });
    expect(splitHere.disabled).toBe(true);
    const gap = popup.getByRole('button', { name: 'Split between 생 and 이' });
    fireEvent.click(gap);
    expect(gap.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(splitHere);
    // The button is drawn pressed first, then the word is split.
    expect(splitHere.getAttribute('aria-busy')).toBe('true');
    await vi.waitFor(() => expect(corrections.value.ko?.splits).toEqual([{ text: '대학생이', parts: ['대학생', '이'] }]));
    expect(definition.value).not.toBeNull();
  });

  it('saves the dictionary form typed in the field, and typing there neither closes the popup nor runs shortcuts', async () => {
    language.value = 'ko';
    const [word] = page('<p><span class="hl-word" data-word="팔다">팔을</span></p>');
    const popup = await fix(word!, 'form');
    // "Every" keeps the form for every time the word is printed; the tool starts on "This sentence".
    expect(popup.getByRole('button', { name: 'This sentence' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(popup.getByRole('button', { name: /^Every/ }));
    const field = popup.getByRole<HTMLInputElement>('textbox', { name: /Dictionary form|Or another word/ });
    document.addEventListener('keydown', handleKeydown);
    try {
      fireEvent.keyDown(field, { key: 'v' });
      fireEvent.keyDown(popup.getByRole('button', { name: 'Save' }), { key: 'Enter' });
      expect(definition.value).not.toBeNull();
    } finally {
      document.removeEventListener('keydown', handleKeydown);
    }
    fireEvent.input(field, { target: { value: '팔' } });
    fireEvent.click(popup.getByRole('button', { name: 'Save' }));
    expect(corrections.value.ko?.forms).toEqual([{ printed: '팔을', form: '팔' }]);
    expect(definition.value).not.toBeNull();
  });

  it('undoes the correction a word came from', async () => {
    language.value = 'zh';
    joinWords('zh', '骆闻舟');
    const [name] = page('<p><span class="hl-word" data-word="骆闻舟">骆闻舟</span>说</p>');
    const popup = await fixList(name!);
    fireEvent.click(popup.getByRole('button', { name: 'Undo: 骆闻舟 is treated as one word' }));
    expect(corrections.value.zh).toBeUndefined();
  });

  it('recognises a word that came from a split', async () => {
    language.value = 'ko';
    const { splitWord } = await import('../src/app/corrections');
    splitWord('ko', '대학생이', ['대학생', '이']);
    const [, i] = page('<p><span class="hl-word" data-word="대학생">대학생</span><span class="hl-word" data-word="이">이</span> 왔다</p>');
    const popup = await fixList(i!);
    expect(popup.getByRole('button', { name: 'Undo: 대학생이 is split into 대학생 + 이' })).toBeTruthy();
    // Joining with the part before would only undo the split: the undo above is the one offer.
    fireEvent.click(popup.getByRole('button', { name: /^Word splits/ }));
    expect(popup.queryByRole('button', { name: /^‹ / })).toBeNull();
  });

  it('sets a word aside as a name with no message or Undo, keeps the word-by-word mode on, and offers Stop ignoring next time', async () => {
    language.value = 'en';
    const [albus, said] = page('<p><span class="hl-word" data-word="albus">Albus</span> <span class="hl-word" data-word="said">said</span></p>');
    // Not the chapter's last word: past that, the panel closes (Ane, 10 Dec).
    vi.spyOn(reader, 'wordBeside').mockReturnValue({ span: said!, onScreen: true });
    const popup = await open(albus!);
    // Beside the levels (R18 Q7).
    fireEvent.click(await within(popup).findByRole('button', { name: 'Ignore' }));
    expect(corrections.value.en?.names).toEqual(['Albus']);
    expect(definition.value).not.toBeNull();
    // No message line and no Undo (Ane, 10 Dec): Vocabulary's list of ignored words puts it back.
    expect(popupUndo.value).toBeNull();
    expect(toasts.value).toEqual([]);
    cleanup();
    clearPopupUndo();
    const [again] = page('<p><span class="hl-word" data-word="albus" data-name="">Albus</span> said</p>');
    const next = await open(again!);
    // Stop ignoring stands beside the line that says the word is ignored, where the levels would be (Fix lists it no more).
    expect(within(next).getByText(/You ignored this word/)).toBeTruthy();
    fireEvent.click(within(next).getByRole('button', { name: 'Stop ignoring' }));
    expect(corrections.value.en).toBeUndefined();
    expect(popupUndo.value?.message).toBe('Albus is no longer ignored');
  });

  it('offers Ignore once, beside the levels, when no definition is found', async () => {
    language.value = 'en';
    const [albus] = page('<p><span class="hl-word" data-word="albus">Albus</span> said</p>');
    render(<DefinitionPopup />);
    act(() => defineWord(albus!));
    const popup = within(await screen.findByRole('dialog'));
    await popup.findByText('No definition was found.');
    expect(popup.getAllByRole('button', { name: 'Ignore' })).toHaveLength(1);
    expect(popup.getByRole('button', { name: 'Ignore' }).closest('.level-band')).not.toBeNull();
    fireEvent.click(popup.getByRole('button', { name: 'Ignore' }));
    expect(corrections.value.en?.names).toEqual(['Albus']);
  });

  it('offers Ignore beside the levels, and not on the Fix tab, when a definition was found', async () => {
    language.value = 'en';
    lookupWord.mockResolvedValueOnce({ ok: true, entry: { word: 'hope', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'a wish' }] } });
    const [hope, said] = page('<p><span class="hl-word" data-word="hope">Hope</span> <span class="hl-word" data-word="said">said</span></p>');
    vi.spyOn(reader, 'wordBeside').mockReturnValue({ span: said!, onScreen: true });
    render(<DefinitionPopup />);
    act(() => defineWord(hope!));
    const dialog = await screen.findByRole('dialog');
    const popup = within(dialog);
    await popup.findByText('a wish');
    expect(popup.getByRole('button', { name: 'Ignore' }).closest('.level-band')).not.toBeNull();
    // The Fix tab has Definition and Word splits only: Ignore beside the levels is enough (Ane, 10 Dec).
    const rows = menu(dialog);
    expect(rows.queryAllByRole('button', { name: /^Ignore/ })).toEqual([]);
    fireEvent.click(rows.getByRole('button', { name: /Back/ }));
    fireEvent.click(popup.getByRole('button', { name: 'Ignore' }));
    // The capital is only the sentence's: the word is ignored in every form, not as a name (Ane, 28 Dec 2026).
    expect([...notForMe('en')]).toEqual(['hope']);
    expect(definition.value).not.toBeNull();
  });

  it('keeps a Korean name under the dictionary form the printed word starts with', async () => {
    language.value = 'ko';
    const [harry] = page('<p><span class="hl-word" data-word="해리">해리는</span> 왔다</p>');
    const popup = await open(harry!);
    fireEvent.click(await within(popup).findByRole('button', { name: 'Ignore' }));
    expect(corrections.value.ko?.names).toEqual(['해리']);
    expect(popupUndo.value).toBeNull();
  });
});

describe('Word corrections in Settings', () => {
  it('opens Settings at the Fix page from a definition', async () => {
    const { openCorrectionSettings } = await import('../src/app/corrections');
    const { takeSettingsPlace } = await import('../src/app/settings-book');
    const { modal } = await import('../src/app/state');
    openCorrectionSettings();
    expect(modal.value).toBe('settings');
    expect(takeSettingsPlace()).toEqual({ page: 'edits' });
    // Asked once: the next opening shows the contents again.
    expect(takeSettingsPlace()).toEqual({ page: 'reading' });
    modal.value = null;
  });

  it('says under the language pack choice when the pack could not be loaded (R18)', async () => {
    const { analyserStates } = await import('../src/app/state');
    language.value = 'ko';
    analyserStates.value = { ko: { kind: 'failed', reason: null } };
    render(<FixPage />);
    expect(screen.getByText(/This language pack could not be loaded/)).toBeTruthy();
    analyserStates.value = {};
  });

  it('says so when the language has no corrections', () => {
    language.value = 'zh';
    render(<FixPage />);
    expect(screen.getByText('No corrections in this language yet. You can add them with the Fix button on a word.')).toBeTruthy();
  });

  it("lists the current language's corrections in plain words, and Undo takes one back", () => {
    language.value = 'ko';
    joinWords('zh', '骆闻舟');
    setDictionaryForm('ko', '팔을', '팔');
    joinWords('ko', '대학 생활');
    render(<FixPage />);
    expect(screen.getByRole('heading', { name: 'Word corrections' })).toBeTruthy();
    expect([...document.querySelectorAll('.correction-words')].map((row) => row.textContent)).toEqual(['대학 생활 is one word ', '팔을 is a form of 팔']);
    fireEvent.click(screen.getByRole('button', { name: 'Undo: 팔을 is a form of 팔' }));
    expect(corrections.value.ko?.forms).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Undo: 팔을 is a form of 팔' })).toBeNull();
    // Said under the list, with its Undo (MA4), not as a toast.
    expect(toasts.value.at(-1)?.message).not.toBe('Removed word correction for 팔을');
    expect(document.querySelector('.correction-message')?.textContent).toBe('Removed word correction for 팔을Undo');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  });

  it('shows a name and the join it came with as one row, taken back together', async () => {
    language.value = 'en';
    const { addName } = await import('../src/app/corrections');
    addName('en', 'Albus', 'albus');
    render(<FixPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Undo: Albus is ignored' }));
    expect(corrections.value.en).toBeUndefined();
  });
});
