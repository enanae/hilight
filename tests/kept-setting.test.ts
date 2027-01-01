import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effect } from '@preact/signals';

const KEY = 'hilight-test-setting';

/** Another tab stores a value: this page gets the browser's event, as real tabs do. */
function otherTabStores(key: string, value: string): void {
  localStorage.setItem(key, value);
  window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }));
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});
afterEach(() => vi.restoreAllMocks());

describe('a setting kept on the device', () => {
  it('is what was stored, else what it is at first, and stores each change', async () => {
    const { keptSetting, onOrOff, oneOf } = await import('../src/kept-setting');
    localStorage.setItem(KEY, 'off');
    const on = keptSetting(KEY, onOrOff('on'));
    expect(on.value).toBe(false);
    on.value = true;
    expect(localStorage.getItem(KEY)).toBe('on');
    localStorage.setItem('hilight-test-choice', 'gone in this version');
    expect(keptSetting('hilight-test-choice', oneOf(['a', 'b'], 'a')).value).toBe('a');
  });

  it('is not stored before it was something else, when only a choice is kept', async () => {
    const { keptSetting, onceChosen, oneOf } = await import('../src/kept-setting');
    const choice = keptSetting(KEY, onceChosen(oneOf(['a', 'b'], 'a')));
    expect(localStorage.getItem(KEY)).toBeNull();
    choice.value = 'b';
    choice.value = 'a';
    expect(localStorage.getItem(KEY)).toBe('a');
  });

  it('follows another tab, without storing again what came from there', async () => {
    const { keptSetting, oneOf } = await import('../src/kept-setting');
    const choice = keptSetting(KEY, oneOf(['a', 'b'], 'a'));
    const seen: string[] = [];
    effect(() => void seen.push(choice.value));
    const store = vi.spyOn(Storage.prototype, 'setItem');
    otherTabStores(KEY, 'b');
    expect(seen).toEqual(['a', 'b']);
    expect(store).toHaveBeenCalledTimes(1);
  });

  it('catches up when a sleeping tab is shown again', async () => {
    const { keptSetting, oneOf } = await import('../src/kept-setting');
    const choice = keptSetting(KEY, oneOf(['a', 'b'], 'a'));
    localStorage.setItem(KEY, 'b');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(choice.value).toBe('b');
  });

  it('stays as it is in this tab when it belongs to the tab, or when the other tab cleared it', async () => {
    const { keptSetting, oneOf } = await import('../src/kept-setting');
    const own = keptSetting(KEY, { ...oneOf(['a', 'b'], 'a'), followsTabs: false });
    otherTabStores(KEY, 'b');
    expect(own.value).toBe('a');
    const shared = keptSetting('hilight-test-shared', oneOf(['a', 'b'], 'b'));
    localStorage.removeItem('hilight-test-shared');
    window.dispatchEvent(new StorageEvent('storage', { key: 'hilight-test-shared', newValue: null }));
    expect(shared.value).toBe('b');
  });
});

describe('two tabs open on HiLight', () => {
  it('keep the chapters read in both', async () => {
    const { BOOK_READING_KEY, readingOf, updateReading } = await import('../src/app/book-reading');
    const [here, there] = [{ title: 'El reloj', author: '' }, { title: 'Kello', author: '' }];
    updateReading(here, (entry) => ({ ...entry, read: ['0'] }));
    const { bookKey } = await import('../src/app/state');
    otherTabStores(BOOK_READING_KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(BOOK_READING_KEY)!), [bookKey(there)!]: { read: ['0', '1'] } }));
    updateReading(here, (entry) => ({ ...entry, read: [...entry.read, '1'] }));
    expect(Object.keys(JSON.parse(localStorage.getItem(BOOK_READING_KEY)!))).toHaveLength(2);
    expect(readingOf(there).read).toEqual(['0', '1']);
  });

  it('keep a level the reader added in the other one', async () => {
    const { levels } = await import('../src/app/state');
    const { LEVELS_KEY, addLevel } = await import('../src/levels/config');
    const more = addLevel(levels.peek());
    otherTabStores(LEVELS_KEY, JSON.stringify(more));
    expect(levels.value).toEqual(more);
  });

  it('each keep the language of the book open in them', async () => {
    const { language } = await import('../src/app/state');
    const before = language.value;
    otherTabStores('hilight-lang', before === 'fi' ? 'zh' : 'fi');
    expect(language.value).toBe(before);
  });
});
