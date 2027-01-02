import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsBook } from '../src/app/components/settings/SettingsBook';
import { OpeningPage } from '../src/app/components/settings/OpeningPage';
import { gestureScheme } from '../src/app/gesture-scheme';
import { clickChangesLevel } from '../src/app/level-ring';
import { requestSettingsPlace, takeSettingsPlace, turnedTab } from '../src/app/settings-book';
import { chooseBookLanguage } from '../src/app/choose-book-language';
import { defaultBookLanguage, language } from '../src/app/state';
import { USE_RECORD_KEY, useRecordVersion } from '../src/app/use-record';

afterEach(() => {
  cleanup();
  takeSettingsPlace();
});

const dialog = () => screen.getByRole('dialog');
const openTab = () => within(dialog()).getByRole('tablist', { name: 'Settings pages' }).querySelector('[aria-selected="true"]')?.textContent;

/** A finger's swipe from (x0, y0) to (x1, y1), starting on `target`. */
function swipe(target: Element, [x0, y0]: [number, number], [x1, y1]: [number, number]): void {
  const touch = (type: string, x: number, y: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.assign(event, { pointerId: 1, pointerType: 'touch' });
    target.dispatchEvent(event);
  };
  act(() => {
    touch('pointerdown', x0, y0);
    touch('pointermove', x1, y1);
    touch('pointerup', x1, y1);
  });
}

describe('the place Settings opens at', () => {
  it('is Reading, unless something asked for another place, and only once', () => {
    expect(takeSettingsPlace()).toEqual({ page: 'reading' });
    requestSettingsPlace({ page: 'levels' });
    expect(takeSettingsPlace()).toEqual({ page: 'levels' });
    expect(takeSettingsPlace()).toEqual({ page: 'reading' });
  });

  it('turns to the next and previous tab, and stops at either end', () => {
    expect(turnedTab('reading', 1)).toBe('practice');
    expect(turnedTab('edits', -1)).toBe('practice');
    expect(turnedTab('reading', -1)).toBeNull();
    expect(turnedTab('data', 1)).toBeNull();
  });
});

describe('the settings tabs (SP2, SP3)', () => {
  it('opens on Reading, with four tabs: Reading, Practice, Language, Data', () => {
    render(<SettingsBook />);
    expect(openTab()).toBe('Reading');
    const tabs = [...dialog().querySelectorAll('.place-tab')].map((tab) => tab.textContent);
    expect(tabs).toEqual(['Reading', 'Practice', 'Language', 'Data']);
    expect(dialog().textContent).toContain('For all books');
  });

  it('switches with its tabs, which stay in the same place', () => {
    requestSettingsPlace({ page: 'practice' });
    render(<SettingsBook />);
    const tabs = [...dialog().querySelectorAll('.place-tab')];
    fireEvent.click(within(dialog()).getByRole('tab', { name: 'Data' }));
    expect(openTab()).toBe('Data');
    // The same four buttons, in the same order: none moved under the finger.
    expect([...dialog().querySelectorAll('.place-tab')]).toEqual(tabs);
  });

  it('are one Tab stop, and the arrow keys, Home and End pick a tab and take focus with them', () => {
    render(<SettingsBook />);
    const tab = (name: string) => within(dialog()).getByRole('tab', { name });
    expect([...dialog().querySelectorAll('[role="tab"][tabindex="0"]')]).toEqual([tab('Reading')]);
    tab('Reading').focus();
    fireEvent.keyDown(tab('Reading'), { key: 'ArrowRight' });
    expect(openTab()).toBe('Practice');
    expect(document.activeElement).toBe(tab('Practice'));
    fireEvent.keyDown(tab('Practice'), { key: 'End' });
    expect(openTab()).toBe('Data');
    fireEvent.keyDown(tab('Data'), { key: 'ArrowLeft' });
    expect(openTab()).toBe('Language');
    fireEvent.keyDown(tab('Language'), { key: 'Home' });
    expect(openTab()).toBe('Reading');
    expect(document.activeElement).toBe(tab('Reading'));
  });

  it('goes one step in from a row, with ‹ Settings in place of the tabs, and back again', () => {
    render(<SettingsBook />);
    fireEvent.click(within(dialog()).getByRole('button', { name: /^Page and text/ }));
    expect(screen.getByRole('dialog', { name: /^Page and text/ })).toBeTruthy();
    expect(within(dialog()).queryByRole('navigation', { name: 'Settings pages' })).toBeNull();
    fireEvent.click(within(dialog()).getByRole('button', { name: /Settings/ }));
    expect(openTab()).toBe('Reading');
  });

  it('opens a page about one thing from each row of Reading', () => {
    render(<SettingsBook />);
    for (const [row, holds] of [['Opening a word', 'Show the parts of long words'], ['Marking words', 'After you pick a level'], ['Levels and how they look', 'Add a level']] as const) {
      fireEvent.click(within(dialog()).getByRole('button', { name: new RegExp(`^${row}`) }));
      expect(screen.getByRole('dialog', { name: new RegExp(`^${row}`) }).textContent).toContain(holds);
      fireEvent.click(within(dialog()).getByRole('button', { name: /Settings/ }));
    }
  });

  it('turns to the next tab on a swipe to the left and back on a swipe to the right', () => {
    requestSettingsPlace({ page: 'practice' });
    render(<SettingsBook />);
    const page = () => dialog().querySelector('.book-page')!;
    swipe(page(), [300, 400], [150, 410]);
    expect(openTab()).toBe('Language');
    expect(page().classList.contains('turn-from-end')).toBe(true);
    swipe(page(), [100, 400], [260, 395]);
    expect(openTab()).toBe('Practice');
    expect(page().classList.contains('turn-from-start')).toBe(true);
  });

  it('does not turn on a short or mostly up-and-down swipe', () => {
    render(<SettingsBook />);
    const page = dialog().querySelector('.book-page')!;
    swipe(page, [300, 400], [270, 400]);
    swipe(page, [300, 400], [200, 250]);
    expect(openTab()).toBe('Reading');
  });
});

/** A device whose pointers are these: 'coarse' a finger, 'fine' a mouse or trackpad. */
function pointers(...kinds: ('coarse' | 'fine')[]): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: kinds.some((kind) => query.includes(`any-pointer: ${kind}`)) }));
}

describe('what taps and clicks do, on Opening a word', () => {
  // A laptop with a touch screen: both are asked.
  beforeEach(() => pointers('coarse', 'fine'));
  afterEach(() => {
    vi.unstubAllGlobals();
    gestureScheme.value = 'hold-menu';
    clickChangesLevel.value = false;
  });

  const group = (name: string) => screen.getByRole('group', { name });

  it('on a phone, asks only what a tap does (R18)', () => {
    pointers('coarse');
    render(<OpeningPage />);
    expect(group('When you tap a word')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'When you click a word' })).toBeNull();
  });

  it('with a mouse and no touch screen, asks only what a click does (R18)', () => {
    pointers('fine');
    render(<OpeningPage />);
    expect(screen.queryByRole('group', { name: 'When you tap a word' })).toBeNull();
    expect(group('When you click a word')).toBeTruthy();
  });

  it('changes what a tap and a click do in place (QM2)', () => {
    render(<OpeningPage />);
    const cell = (row: string, name: string) => within(group(row)).getByRole('button', { name });
    expect(cell('When you tap a word', 'Show definition').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(cell('When you tap a word', 'Set level'));
    expect(gestureScheme.value).toBe('ring');
    expect(cell('When you tap a word', 'Set level').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(cell('When you click a word', 'Set level'));
    expect(clickChangesLevel.value).toBe(true);
    expect(gestureScheme.value).toBe('ring');
  });

  it("says when HiLight has no voice for the language being learned, so choosing HiLight's would change nothing", () => {
    vi.stubEnv('VITE_VOICES', 'https://voices.example/one/,https://voices.example/two/');
    vi.stubGlobal('speechSynthesis', { getVoices: () => [], cancel: () => {}, speak: () => {} });
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    const learning = language.value;
    try {
      language.value = 'zh';
      render(<OpeningPage />);
      expect(screen.getByText('There is no Piper or Supertonic voice for Chinese yet.')).toBeTruthy();
      cleanup();
      language.value = 'ko';
      render(<OpeningPage />);
      expect(group('Voice for reading aloud')).toBeTruthy();
      expect(screen.queryByText(/Supertonic voice for .* yet/)).toBeNull();
      expect(within(group('Voice for reading aloud')).getByRole('button', { name: 'Supertonic' })).toBeTruthy();
      cleanup();
      vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 });
      render(<OpeningPage />);
      expect(screen.getByText("The Supertonic Korean voice can't be used on iPhone or iPad yet.")).toBeTruthy();
    } finally {
      language.value = learning;
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});

describe('what the pages say after the simulated readers (S10)', () => {
  it('says on what leaves the device what fetching ahead sends, what "on Wi-Fi" means here, and how translations go', async () => {
    requestSettingsPlace({ page: 'privacy' });
    render(<SettingsBook />);
    const page = dialog().textContent ?? '';
    expect(page).toContain('Looking words up ahead of time sends the dictionary the new words on the page you are reading, a few at a time');
    // jsdom has no Network Information API: it can't tell Wi-Fi apart.
    expect(page).toContain('so “on Wi-Fi” works like “always”');
    expect(page).toContain('HiLight translates sentences and phrases on this computer when it can.');
    // What the separate Privacy window said lives here now (story DD8).
    expect(page).toContain("Wikimedia's privacy policy");
    expect(page).toContain('GitHub sees that your device downloaded them, not what you read.');
  });

  it('keeps a level out of practice from Practice settings in two taps (FS3)', async () => {
    const { chosenStartSteps } = await import('../src/practice/settings');
    requestSettingsPlace({ page: 'practice' });
    render(<SettingsBook />);
    const learning = within(dialog()).getByRole('group', { name: 'Learning words start with' });
    expect(within(learning).getByRole('button', { name: 'Picking the definition' }).getAttribute('aria-pressed')).toBe('true');
    await act(() => void fireEvent.click(within(learning).getByRole('button', { name: 'Not in Practice' })));
    expect(chosenStartSteps.value).toEqual({ '1': 'off' });
    chosenStartSteps.value = {};
  });

  it('asks which words Next and Previous go to with a tick box alone, and marks no word of the book (27 Dec)', () => {
    requestSettingsPlace({ page: 'marking' });
    render(<SettingsBook />);
    const section = within(dialog()).getByRole('region', { name: 'Next and previous word' });
    expect(within(section).getByRole('checkbox', { name: 'Next and Previous go to every word, Known words too' })).toBeTruthy();
    expect(within(section).queryAllByRole('button')).toEqual([]);
    expect(section.querySelector('[role="status"], .book-lang')).toBeNull();
  });
});

describe('what the pages show, as the mockups draw them', () => {
  afterEach(() => {
    defaultBookLanguage.value = null;
    localStorage.clear();
  });

  it('shows each level card with its own word of the sample sentence', () => {
    requestSettingsPlace({ page: 'levels' });
    render(<SettingsBook />);
    const words = [...dialog().querySelectorAll('.level-card-word')].map((el) => el.textContent);
    expect(words.length).toBeGreaterThan(1);
    expect(new Set(words).size).toBe(words.length);
  });

  it('asks on Language what books whose file names no language are read as, and opens such books in it', () => {
    requestSettingsPlace({ page: 'edits' });
    render(<SettingsBook />);
    expect(dialog().textContent).toContain('Books whose file does not name a language are read as');
    act(() => void (defaultBookLanguage.value = 'fr'));
    expect(chooseBookLanguage({ remembered: null, tag: null, sample: '', current: defaultBookLanguage.value ?? 'es' })).toEqual({ language: 'fr', source: 'current' });
  });

  it('offers to save or delete the use record only once it holds counts', () => {
    requestSettingsPlace({ page: 'privacy' });
    render(<SettingsBook />);
    expect(within(dialog()).queryByRole('button', { name: 'Delete the statistics' })).toBeNull();
    act(() => {
      localStorage.setItem(USE_RECORD_KEY, JSON.stringify({ on: true, days: { '2026-12-01': { book: 1 } } }));
      useRecordVersion.value++;
    });
    expect(within(dialog()).getByRole('button', { name: 'Delete the statistics' })).toBeTruthy();
  });
});
