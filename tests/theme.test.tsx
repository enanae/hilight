import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ColourChoice } from '../src/app/components/settings/PageTab';
import { isTheme, readingScreen, theme, THEMES, type Theme } from '../src/app/state';
import { resolveTheme, SCHEME_COLOURS, startTheme } from '../src/app/theme';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

/** A matchMedia whose answer to the light query the test sets, and changes with `change`. */
function fakeDevice(light: boolean) {
  const listeners = new Set<(event: { matches: boolean }) => void>();
  const list = {
    get matches() {
      return light;
    },
    addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', (query: string) => {
    expect(query).toBe('(prefers-color-scheme: light)');
    return list;
  });
  return {
    change(to: boolean) {
      light = to;
      for (const listener of [...listeners]) listener({ matches: to });
    },
    listeners,
  };
}

const html = document.documentElement;
let stop: (() => void) | null = null;

beforeEach(() => {
  theme.value = 'system';
  localStorage.clear();
  delete html.dataset.theme;
  document.head.innerHTML =
    '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#1a1a1e">';
});

afterEach(() => {
  stop?.();
  stop = null;
  cleanup();
  vi.unstubAllGlobals();
});

const metaColours = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('content'));

describe('the colour scheme setting', () => {
  it('is System when nothing is stored, and keeps a stored choice', async () => {
    vi.resetModules();
    localStorage.clear();
    expect((await import('../src/app/state')).theme.value).toBe('system');
    vi.resetModules();
    localStorage.setItem('hilight-theme', 'sepia');
    expect((await import('../src/app/state')).theme.value).toBe('sepia');
    vi.resetModules();
    localStorage.setItem('hilight-theme', 'purple');
    expect((await import('../src/app/state')).theme.value).toBe('system');
  });

  it('is stored when changed', () => {
    theme.value = 'dark';
    expect(localStorage.getItem('hilight-theme')).toBe('dark');
  });
});

describe('applying the scheme', () => {
  it('follows the device under System, also when the device switches', () => {
    const device = fakeDevice(false);
    stop = startTheme();
    expect(html.dataset.theme).toBe('dark');
    device.change(true);
    expect(html.dataset.theme).toBe('light');
    device.change(false);
    expect(html.dataset.theme).toBe('dark');
  });

  it('sets a chosen scheme at once and then ignores the device', () => {
    const device = fakeDevice(true);
    stop = startTheme();
    expect(html.dataset.theme).toBe('light');
    theme.value = 'sepia';
    expect(html.dataset.theme).toBe('sepia');
    device.change(false);
    expect(html.dataset.theme).toBe('sepia');
  });

  it('gives the status bar the page colour of the scheme shown, as the bars below it', () => {
    fakeDevice(true);
    stop = startTheme();
    expect(metaColours()).toEqual(['#fbfaf7', '#fbfaf7']);
    theme.value = 'dark';
    expect(metaColours()).toEqual([SCHEME_COLOURS.dark.bg, SCHEME_COLOURS.dark.bg]);
    theme.value = 'sepia';
    expect(metaColours()).toEqual([SCHEME_COLOURS.sepia.bg, SCHEME_COLOURS.sepia.bg]);
  });

  it('gives the band behind the status bar the desk tone while the reading screen is shown', () => {
    fakeDevice(true);
    document.documentElement.style.setProperty('--desk', '#f3ecdf');
    stop = startTheme();
    expect(html.dataset.top).toBeUndefined();
    readingScreen.value = true;
    expect(html.dataset.top).toBe('desk');
    expect(metaColours()).toEqual(['#f3ecdf', '#f3ecdf']);
    readingScreen.value = false;
    expect(html.dataset.top).toBeUndefined();
    expect(metaColours()).toEqual(['#fbfaf7', '#fbfaf7']);
    document.documentElement.style.removeProperty('--desk');
  });

  it('stops listening to the device when stopped', () => {
    const device = fakeDevice(false);
    startTheme()();
    expect(device.listeners.size).toBe(0);
  });

  it('is dark where the browser cannot say what the device prefers', () => {
    vi.stubGlobal('matchMedia', undefined);
    stop = startTheme();
    expect(html.dataset.theme).toBe('dark');
  });
});

describe('the script in index.html that sets the scheme before the first paint', () => {
  const source = /<script>([\s\S]*?hilight-theme[\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))?.[1];

  it('agrees with the app for every stored value and either device', () => {
    expect(source).toBeDefined();
    for (const stored of [null, 'garbage', ...THEMES]) {
      for (const light of [false, true]) {
        localStorage.clear();
        if (stored !== null) localStorage.setItem('hilight-theme', stored);
        fakeDevice(light);
        delete html.dataset.theme;
        new Function(source!)();
        const choice: Theme = isTheme(stored) ? stored : 'system';
        expect(html.dataset.theme, `${stored}, light ${light}`).toBe(resolveTheme(choice, light));
      }
    }
  });

  it('still sets a scheme when storage is refused', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    fakeDevice(true);
    new Function(source!)();
    expect(html.dataset.theme).toBe('light');
    vi.restoreAllMocks();
  });
});

describe('the copies of the palette in theme.ts', () => {
  it('match theme-tokens.css', () => {
    const css = readFileSync('src/styles/theme-tokens.css', 'utf8');
    for (const [scheme, colours] of Object.entries(SCHEME_COLOURS)) {
      const block = new RegExp(`:root\\[data-theme='${scheme}'\\] \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
      const value = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1];
      expect({ scheme, bg: value('--bg'), text: value('--text') }).toEqual({ scheme, ...colours });
    }
  });
});

describe('the Colours choice in Settings and the Text sheet', () => {
  it('is a group of four labelled radio buttons with the current one checked', () => {
    theme.value = 'light';
    render(<ColourChoice />);
    const group = screen.getByRole('radiogroup', { name: 'Colours' });
    const radios = screen.getAllByRole<HTMLInputElement>('radio');
    expect(radios.map((r) => r.closest('label')?.textContent?.replace('Aa', ''))).toEqual(['Light', 'Sepia', 'Dark', 'Same as device']);
    expect(radios.every((r) => group.contains(r) && r.name === radios[0]!.name)).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Light' }).checked).toBe(true);
    expect(radios.filter((r) => r.checked)).toHaveLength(1);
  });

  it('applies and stores a choice at once', () => {
    render(<ColourChoice />);
    fireEvent.click(screen.getByRole('radio', { name: 'Sepia' }));
    expect(theme.value).toBe('sepia');
    expect(localStorage.getItem('hilight-theme')).toBe('sepia');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Sepia' }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Same as device' }).checked).toBe(false);
  });
});
