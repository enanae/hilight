import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsBook } from '../src/app/components/settings/SettingsBook';
import { TapsTab } from '../src/app/components/settings/TapsTab';
import { gestureScheme } from '../src/app/gesture-scheme';
import { clickChangesLevel } from '../src/app/level-ring';
import { requestSettingsPlace, takeSettingsPlace, turnedPage } from '../src/app/settings-book';
import { chooseBookLanguage, defaultBookLanguage } from '../src/app/state';
import { USE_RECORD_KEY, useRecordVersion } from '../src/app/use-record';

afterEach(() => {
  cleanup();
  takeSettingsPlace();
});

const dialog = () => screen.getByRole('dialog');
const openTab = () => within(dialog()).getByRole('navigation', { name: 'Settings pages' }).querySelector('[aria-current="page"]')?.textContent;

/** A finger's swipe from (x0, y0) to (x1, y1), starting on `target`. */
function swipe(target: Element, [x0, y0]: [number, number], [x1, y1]: [number, number]): void {
  const touch = (type: string, x: number, y: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.assign(event, { pointerId: 1, pointerType: 'touch' });
    target.dispatchEvent(event);
  };
  act(() => {
    touch('pointerdown', x0, y0);
    touch('pointerup', x1, y1);
  });
}

describe('the place Settings opens at', () => {
  it('is the contents page, unless something asked for another place, and only once', () => {
    expect(takeSettingsPlace()).toEqual({ page: 'contents' });
    requestSettingsPlace({ page: 'try', tab: 'sound' });
    expect(takeSettingsPlace()).toEqual({ page: 'try', tab: 'sound' });
    expect(takeSettingsPlace()).toEqual({ page: 'contents' });
  });

  it('turns to the next and previous page, and stops at either end', () => {
    expect(turnedPage('contents', 1)).toBe('try');
    expect(turnedPage('fix', -1)).toBe('study');
    expect(turnedPage('contents', -1)).toBeNull();
    expect(turnedPage('data', 1)).toBeNull();
  });
});

describe('the settings book', () => {
  it('opens at the contents, with the Contents tab current and the title hidden', async () => {
    render(<SettingsBook />);
    expect(openTab()).toBe('Overview');
    // No page numbers since the ink look (R19 Q3).
    expect(dialog().querySelector('.book-folio')).toBeNull();
  });

  it('turns with its tabs, which stay in the same place, and names the open part', () => {
    requestSettingsPlace({ page: 'study' });
    render(<SettingsBook />);
    expect(screen.getByRole('dialog', { name: 'How you study' })).toBeTruthy();
    const tabs = [...dialog().querySelectorAll('.book-tab')];
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Data' }));
    expect(screen.getByRole('dialog', { name: 'Your data' })).toBeTruthy();
    expect(openTab()).toBe('Data');
    // The same five buttons, in the same order: none moved under the finger.
    expect([...dialog().querySelectorAll('.book-tab')]).toEqual(tabs);
  });

  it('turns to the next page on a swipe to the left and back on a swipe to the right', () => {
    requestSettingsPlace({ page: 'study' });
    render(<SettingsBook />);
    const page = () => dialog().querySelector('.book-page')!;
    swipe(page(), [300, 400], [150, 410]);
    expect(openTab()).toBe('Fix');
    expect(page().classList.contains('book-page-next')).toBe(true);
    swipe(page(), [100, 400], [260, 395]);
    expect(openTab()).toBe('Study');
    expect(page().classList.contains('book-page-back')).toBe(true);
  });

  it("does not turn on a short or mostly up-and-down swipe, or one that is a level's drag", () => {
    requestSettingsPlace({ page: 'try', tab: 'marks' });
    render(<SettingsBook />);
    const page = dialog().querySelector('.book-page')!;
    swipe(page, [300, 400], [270, 400]);
    swipe(page, [300, 400], [200, 250]);
    swipe(within(dialog()).getByRole('button', { name: /^Move Learning/ }), [300, 400], [100, 400]);
    expect(openTab()).toBe('Try on');
  });

  it('opens Try on at the tab asked for', () => {
    requestSettingsPlace({ page: 'try', tab: 'sound' });
    render(<SettingsBook />);
    expect(within(dialog()).getByRole('tab', { name: 'Sound' }).getAttribute('aria-selected')).toBe('true');
  });
});

/** A device whose pointers are these: 'coarse' a finger, 'fine' a mouse or trackpad. */
function pointers(...kinds: ('coarse' | 'fine')[]): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: kinds.some((kind) => query.includes(`any-pointer: ${kind}`)) }));
}

describe('the gesture map', () => {
  // A laptop with a touch screen: both ways are asked.
  beforeEach(() => pointers('coarse', 'fine'));
  afterEach(() => {
    vi.unstubAllGlobals();
    gestureScheme.value = 'hold-menu';
    clickChangesLevel.value = false;
  });

  it('on a phone, asks only what a tap does: no mouse squares (R18)', () => {
    pointers('coarse');
    render(<TapsTab lit={null} />);
    expect(screen.getByText('A tap on a word')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Mouse,/ })).toBeNull();
  });

  it('with a mouse and no touch screen, shows only the mouse squares: no tap question (R18)', () => {
    pointers('fine');
    render(<TapsTab lit={null} />);
    expect(screen.queryByText('A tap on a word')).toBeNull();
    expect(screen.getByRole('button', { name: /^Mouse, Click: Definition/ })).toBeTruthy();
  });

  it('asks what a tap on a word does for a finger, and keeps the squares for the mouse (QM2)', () => {
    gestureScheme.value = 'hold-menu';
    clickChangesLevel.value = false;
    render(<TapsTab lit={null} />);
    const button = (name: RegExp) => screen.getByRole('button', { name });
    expect(screen.getByText('A tap on a word')).toBeTruthy();
    expect(button(/^Shows its definition$/).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: /^Finger,/ })).toBeNull();
    expect(button(/^Mouse, Click: Definition/)).toBeTruthy();
    fireEvent.click(button(/^Marks it$/));
    expect(gestureScheme.value).toBe('ring');
    expect(button(/^Marks it$/).getAttribute('aria-pressed')).toBe('true');
    expect(button(/^Mouse, Click: Definition/)).toBeTruthy();
    fireEvent.click(button(/^Mouse, Right-click/));
    expect(clickChangesLevel.value).toBe(true);
    expect(button(/^Mouse, Right-click: Definition/)).toBeTruthy();
    expect(gestureScheme.value).toBe('ring');
  });

  it('lights the square of the gesture just used on the book card', () => {
    render(<TapsTab lit={{ row: 'mouse', column: 'hold' }} />);
    const lit = [...document.querySelectorAll('.gesture-square-lit')];
    expect(lit).toHaveLength(1);
    expect(lit[0]!.getAttribute('aria-label')).toMatch(/^Mouse, Right-click/);
  });
});

describe('what the pages say after the simulated readers (S10)', () => {
  it('says on Data what fetching ahead sends, what "on Wi-Fi" means here, and how translations go', async () => {
    requestSettingsPlace({ page: 'data' });
    render(<SettingsBook />);
    const page = dialog().textContent ?? '';
    expect(page).toContain('Sends the dictionary the new words on the page you are reading, a few at a time');
    // jsdom has no Network Information API: it can't tell Wi-Fi apart.
    expect(page).toContain('so “on Wi-Fi” works like “always”');
    expect(page).toContain('Sentences and phrases you translate are translated on this computer where it can.');
    // What the separate Privacy window said lives here now (story DD8).
    expect(page).toContain("Wikimedia's privacy policy");
    expect(page).toContain('GitHub sees that your device downloaded them, not what you read.');
  });

  it('keeps a level out of practice from Practice settings in two taps (FS3)', async () => {
    const { chosenStartSteps } = await import('../src/practice/settings');
    requestSettingsPlace({ page: 'study' });
    render(<SettingsBook />);
    const pill = within(dialog()).getByRole('button', { name: /^Learning in practice: Recognise/ });
    await act(() => void fireEvent.click(pill));
    await act(() => void fireEvent.click(within(dialog()).getByRole('menuitemradio', { name: 'Not practised' })));
    expect(chosenStartSteps.value).toEqual({ '1': 'off' });
    chosenStartSteps.value = {};
  });

  it("says on Study that trying a mark marks the word in the reader's book", () => {
    requestSettingsPlace({ page: 'study' });
    render(<SettingsBook />);
    const status = [...dialog().querySelectorAll('[role="status"]')].map((el) => el.textContent).join(' ');
    expect(status).toMatch(/Try it: mark .+\. This marks it in your book too\./);
  });
});

describe('what the pages show, as the mockups draw them', () => {
  afterEach(() => {
    defaultBookLanguage.value = null;
    localStorage.clear();
  });

  it('shows each level card with its own word of the sample sentence', () => {
    requestSettingsPlace({ page: 'try', tab: 'marks' });
    render(<SettingsBook />);
    const words = [...dialog().querySelectorAll('.level-card-word')].map((el) => el.textContent);
    expect(words.length).toBeGreaterThan(1);
    expect(new Set(words).size).toBe(words.length);
  });

  it('asks on Fix what books that don’t say their language are read as, and opens such books in it', () => {
    requestSettingsPlace({ page: 'fix' });
    render(<SettingsBook />);
    expect(dialog().textContent).toContain('Books that don\'t say are read as');
    act(() => void (defaultBookLanguage.value = 'fr'));
    expect(chooseBookLanguage({ remembered: null, tag: null, sample: '', current: defaultBookLanguage.value ?? 'es' })).toEqual({ language: 'fr', source: 'current' });
  });

  it('offers to save or delete the use record only once it holds counts', () => {
    requestSettingsPlace({ page: 'data' });
    render(<SettingsBook />);
    expect(within(dialog()).queryByRole('button', { name: 'Delete the statistics' })).toBeNull();
    act(() => {
      localStorage.setItem(USE_RECORD_KEY, JSON.stringify({ on: true, days: { '2026-12-01': { book: 1 } } }));
      useRecordVersion.value++;
    });
    expect(within(dialog()).getByRole('button', { name: 'Delete the statistics' })).toBeTruthy();
  });
});
