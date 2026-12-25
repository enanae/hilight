import { beforeEach, describe, expect, it } from 'vitest';
import { forgetLastTitle, lastTitle, rememberLastTitle } from '../src/app/opening';
import { noteTabBook, tabBook } from '../src/app/tab-book';

/** Another tab stores its title for the whole device; each tab's sessionStorage is its own. */
const otherTabOpens = (title: string) => localStorage.setItem('hilight-last-title', title);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('the book a tab opens again (Ane, 25 Dec 2026: HiLight in several tabs)', () => {
  it('is the device’s last book in a new tab', () => {
    otherTabOpens('일본 책');
    expect(tabBook()).toBeNull();
    expect(lastTitle()).toBe('일본 책');
  });

  it('stays the tab’s own when another tab opens a book', () => {
    rememberLastTitle('한국 책');
    noteTabBook({ title: '한국 책', id: 'ko' });
    otherTabOpens('日本の本');
    expect(lastTitle()).toBe('한국 책');
    expect(tabBook()).toEqual({ title: '한국 책', id: 'ko' });
  });

  it('is none once the reader closed it, whatever is open in another tab', () => {
    rememberLastTitle('한국 책');
    forgetLastTitle();
    otherTabOpens('日本の本');
    expect(lastTitle()).toBeNull();
  });

  it('is the device’s last book when what the tab kept cannot be read', () => {
    otherTabOpens('日本の本');
    for (const broken of ['{', '3', '{"title":1,"id":null}']) {
      sessionStorage.setItem('hilight-tab-book', broken);
      expect(lastTitle()).toBe('日本の本');
    }
  });
});
