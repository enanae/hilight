import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

const lookupWord = vi.fn<(language: string, word: string) => Promise<LookupResult>>(async () => ({ ok: false, reason: 'not-found' }));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: (language: string, word: string) => lookupWord(language, word) }));

const { defineWord } = await import('../src/app/actions');
const { corrections, joinWords, setDictionaryForm } = await import('../src/app/corrections');
const { CorrectionSettings } = await import('../src/app/components/CorrectionSettings');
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

/** Open the popup's "⋯" menu; returns its rows. */
function menu(popup: HTMLElement) {
  fireEvent.click(within(popup).getByRole('button', { name: 'More' }));
  return within(within(popup).getByRole('menu'));
}

/** Define the word; returns the popup. */
async function open(span: HTMLElement) {
  render(<DefinitionPopup />);
  act(() => defineWord(span));
  return screen.findByRole('dialog');
}

/** Define the word and open "Fix this word" from the menu, in place of the body. */
async function fix(span: HTMLElement) {
  const popup = await open(span);
  fireEvent.click(menu(popup).getByRole('menuitem', { name: 'Fix this word' }));
  return within(popup);
}

/** The popup's state line. */
const stateLine = () => document.querySelector('.hl-popup-state');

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
});

describe('Fix this word', () => {
  it('joins a word with the next one and keeps the definition open at the same place', async () => {
    language.value = 'zh';
    const [luo] = page('<p><span class="hl-word" data-word="骆">骆</span><span class="hl-word" data-word="闻">闻</span>说</p>');
    const popup = await fix(luo!);
    expect(popup.queryByRole('button', { name: /Join with previous/ })).toBeNull();
    fireEvent.click(popup.getByRole('button', { name: 'Join with next word: 骆闻' }));
    expect(corrections.value.zh?.joins).toEqual(['骆闻']);
    // The word-by-word mode stays on (no reader re-splits this page, so the same span is defined again).
    expect(definition.value?.word).toBe('骆');
    // One undo offer: in the popup's state line, not in a toast as well.
    expect(popupUndo.value?.message).toBe('骆闻 is now treated as one word');
    expect(toasts.value).toEqual([]);
    expect(stateLine()?.textContent).toBe('骆闻 is now treated as one wordUndo');
    // The fix view closed: the word is shown again with its levels and moves.
    expect(popup.queryByRole('group', { name: 'Fix this word' })).toBeNull();
    fireEvent.click(popup.getByRole('button', { name: 'Undo' }));
    expect(corrections.value.zh).toBeUndefined();
    expect(popupUndo.value).toBeNull();
    expect(toasts.value).toEqual([]);
  });

  it('hands the undo over to a toast when the popup closes before it is used', async () => {
    language.value = 'zh';
    const [luo] = page('<p><span class="hl-word" data-word="骆">骆</span><span class="hl-word" data-word="闻">闻</span>说</p>');
    const popup = await fix(luo!);
    fireEvent.click(popup.getByRole('button', { name: 'Join with next word: 骆闻' }));
    expect(toasts.value).toEqual([]);
    act(() => {
      definition.value = null;
    });
    expect(popupUndo.value).toBeNull();
    expect(toasts.value.map((t) => t.message)).toEqual(['骆闻 is now treated as one word']);
  });

  it('offers a join across a single space but not across other text or into the next block', async () => {
    language.value = 'en';
    const [, cream] = page(
      '<p><span class="hl-word" data-word="ice">Ice</span> <span class="hl-word" data-word="cream">cream</span>, <span class="hl-word" data-word="please">please</span></p><p><span class="hl-word" data-word="next">Next</span></p>',
    );
    const popup = await fix(cream!);
    expect(popup.getByRole('button', { name: 'Join with previous word: Ice cream' })).toBeTruthy();
    expect(popup.queryByRole('button', { name: /Join with next/ })).toBeNull();
  });

  it('treats the pieces of a word cut by markup as one word', async () => {
    language.value = 'en';
    const [, , , day] = page(
      '<p><span class="hl-word" data-word="once">Once</span> <b><span class="hl-word" data-word="up">U</span></b><span class="hl-word" data-word="up" data-cont="">p</span><span class="hl-word" data-word="day">day</span></p>',
    );
    const popup = await fix(day!);
    expect(popup.getByRole('button', { name: 'Join with previous word: Upday' })).toBeTruthy();
  });

  it('splits a word where the reader tapped the gaps', async () => {
    language.value = 'ko';
    const [word] = page('<p><span class="hl-word" data-word="대학생이">대학생이</span> 왔다</p>');
    const popup = await fix(word!);
    const splitHere = popup.getByRole<HTMLButtonElement>('button', { name: 'Split here' });
    expect(splitHere.disabled).toBe(true);
    const gap = popup.getByRole('button', { name: 'Split between 생 and 이' });
    fireEvent.click(gap);
    expect(gap.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(splitHere);
    expect(corrections.value.ko?.splits).toEqual([{ text: '대학생이', parts: ['대학생', '이'] }]);
    expect(definition.value).not.toBeNull();
  });

  it('saves the dictionary form typed in the field, and typing there neither closes the popup nor runs shortcuts', async () => {
    language.value = 'ko';
    const [word] = page('<p><span class="hl-word" data-word="팔다">팔을</span></p>');
    const popup = await fix(word!);
    const field = popup.getByRole<HTMLInputElement>('textbox', { name: 'Dictionary form' });
    expect(field.value).toBe('팔다');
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
    const popup = await fix(name!);
    fireEvent.click(popup.getByRole('button', { name: 'Undo: 骆闻舟 is treated as one word' }));
    expect(corrections.value.zh).toBeUndefined();
  });

  it('recognises a word that came from a split', async () => {
    language.value = 'ko';
    const { splitWord } = await import('../src/app/corrections');
    splitWord('ko', '대학생이', ['대학생', '이']);
    const [, i] = page('<p><span class="hl-word" data-word="대학생">대학생</span><span class="hl-word" data-word="이">이</span> 왔다</p>');
    const popup = await fix(i!);
    expect(popup.getByRole('button', { name: 'Undo: 대학생이 is split into 대학생 + 이' })).toBeTruthy();
    // Joining with the part before would only undo the split: the undo above is the one offer.
    expect(popup.queryByRole('button', { name: /Join with previous word/ })).toBeNull();
  });

  it('sets a word aside as a name, keeps the word-by-word mode on, and offers to undo it there next time', async () => {
    language.value = 'en';
    const [albus] = page('<p><span class="hl-word" data-word="albus">Albus</span> said</p>');
    const popup = await open(albus!);
    // Not in a dictionary: the link right under "No definition found".
    fireEvent.click(await within(popup).findByRole('button', { name: 'This is a name' }));
    expect(corrections.value.en?.names).toEqual(['albus']);
    expect(definition.value).not.toBeNull();
    expect(popupUndo.value?.message).toBe('Albus is now marked as a name');
    expect(toasts.value).toEqual([]);
    cleanup();
    clearPopupUndo();
    const [again] = page('<p><span class="hl-word" data-word="albus" data-name="">Albus</span> said</p>');
    const next = await open(again!);
    const rows = menu(next);
    expect(rows.queryByRole('menuitem', { name: 'This is a name' })).toBeNull();
    fireEvent.click(rows.getByRole('menuitem', { name: 'Undo: Albus is a name' }));
    expect(corrections.value.en).toBeUndefined();
    expect(popupUndo.value?.message).toBe('Albus is no longer marked as a name');
  });

  it('offers "This is a name" under "No definition found", and only there', async () => {
    language.value = 'en';
    const [albus] = page('<p><span class="hl-word" data-word="albus">Albus</span> said</p>');
    render(<DefinitionPopup />);
    act(() => defineWord(albus!));
    const popup = within(await screen.findByRole('dialog'));
    await popup.findByText(/No definition found for/);
    expect(popup.getAllByRole('button', { name: 'This is a name' })).toHaveLength(1);
    expect(popup.getByRole('button', { name: 'This is a name' }).previousElementSibling?.textContent).toContain('No definition found');
    fireEvent.click(popup.getByRole('button', { name: 'This is a name' }));
    expect(corrections.value.en?.names).toEqual(['albus']);
  });

  it('offers "This is a name" in the menu beside "Fix this word" when a definition was found, without opening the fix controls', async () => {
    language.value = 'en';
    lookupWord.mockResolvedValueOnce({ ok: true, entry: { word: 'hope', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'a wish' }] } });
    const [hope] = page('<p><span class="hl-word" data-word="hope">Hope</span> said</p>');
    render(<DefinitionPopup />);
    act(() => defineWord(hope!));
    const dialog = await screen.findByRole('dialog');
    const popup = within(dialog);
    await popup.findByText('a wish');
    expect(popup.queryByRole('button', { name: 'This is a name' })).toBeNull();
    const rows = menu(dialog);
    const name = rows.getByRole('menuitem', { name: 'This is a name' });
    expect(name.getAttribute('aria-keyshortcuts')).toBe('I');
    expect(rows.getByRole('menuitem', { name: 'Fix this word' })).toBeTruthy();
    expect(popup.queryByRole('group', { name: 'Fix this word' })).toBeNull();
    fireEvent.click(name);
    expect(corrections.value.en?.names).toEqual(['hope']);
    expect(definition.value).not.toBeNull();
  });

  it('keeps a Korean name under the dictionary form the printed word starts with', async () => {
    language.value = 'ko';
    const [harry] = page('<p><span class="hl-word" data-word="해리">해리는</span> 왔다</p>');
    const popup = await open(harry!);
    fireEvent.click(await within(popup).findByRole('button', { name: 'This is a name' }));
    expect(corrections.value.ko?.names).toEqual(['해리']);
    expect(popupUndo.value?.message).toBe('해리 is now marked as a name');
  });
});

describe('Word corrections in Settings', () => {
  it('lists a name, and scrolls into view when Settings was opened to show the corrections', async () => {
    language.value = 'en';
    const { addName, openCorrectionSettings } = await import('../src/app/corrections');
    const { modal } = await import('../src/app/state');
    addName('en', 'Albus', 'albus');
    const scrolled = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrolled;
    openCorrectionSettings();
    expect(modal.value).toBe('settings');
    render(<CorrectionSettings />);
    expect(screen.getByRole('button', { name: 'Remove correction: albus is marked as a name' })).toBeTruthy();
    expect(scrolled).toHaveBeenCalledTimes(1);
    cleanup();
    // Opened another way: no scrolling.
    render(<CorrectionSettings />);
    expect(scrolled).toHaveBeenCalledTimes(1);
    Element.prototype.scrollIntoView = original;
    modal.value = null;
  });

  it('shows nothing when the language has no corrections', () => {
    language.value = 'zh';
    const { container } = render(<CorrectionSettings />);
    expect(container.textContent).toBe('');
  });

  it("lists the current language's corrections in plain words, and Remove removes one", () => {
    language.value = 'ko';
    joinWords('zh', '骆闻舟');
    setDictionaryForm('ko', '팔을', '팔');
    joinWords('ko', '대학 생활');
    render(<CorrectionSettings />);
    expect(screen.getByRole('heading', { name: 'Word corrections' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').map((item) => item.querySelector('.correction-text')?.textContent)).toEqual([
      '대학 생활 is treated as one word',
      '팔을 is looked up as 팔',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove correction: 팔을 is looked up as 팔' }));
    expect(corrections.value.ko?.forms).toEqual([]);
    expect(screen.queryByText('팔을 is looked up as 팔')).toBeNull();
    expect(toasts.value.at(-1)?.message).toBe('Removed word correction for 팔을');
  });
});
