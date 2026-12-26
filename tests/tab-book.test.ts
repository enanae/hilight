import { beforeEach, describe, expect, it } from 'vitest';
import { forgetLastTitle, lastTitle, rememberLastTitle } from '../src/app/opening';
import { noteTabBook, tabBook } from '../src/tab-book';

/** Another tab stores its title for the whole device; each tab's history is its own. */
const otherTabOpens = (title: string) => localStorage.setItem('hilight-last-title', title);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '');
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
    for (const broken of ['{', 3, { title: 1, id: null }]) {
      sessionStorage.setItem('hilight-tab-book', JSON.stringify(broken));
      history.replaceState({ 'hilight-tab-book': broken }, '');
      expect(lastTitle()).toBe('日本の本');
    }
  });

  it('is still the latest one after a step back to an entry left with another book open', () => {
    noteTabBook({ title: '한국 책', id: 'ko' });
    const left = history.state;
    history.pushState(left, '');
    noteTabBook({ title: '스페인 책', id: 'es' });
    history.replaceState(left, '');
    window.dispatchEvent(new PopStateEvent('popstate'));
    sessionStorage.clear();
    expect(tabBook()).toEqual({ title: '스페인 책', id: 'es' });
  });

  it('is kept when one of the two places is lost as the phone ends the page', () => {
    noteTabBook({ title: '한국 책', id: 'ko' });
    sessionStorage.clear();
    expect(tabBook()).toEqual({ title: '한국 책', id: 'ko' });
    noteTabBook({ title: '한국 책', id: 'ko' });
    history.replaceState(null, '');
    expect(tabBook()).toEqual({ title: '한국 책', id: 'ko' });
  });

  it('leaves what else the entry holds as it is', () => {
    history.replaceState({ 'hilight-open': true, depth: 1 }, '');
    noteTabBook({ title: '한국 책', id: 'ko' });
    expect(history.state).toMatchObject({ 'hilight-open': true, depth: 1 });
  });
});
