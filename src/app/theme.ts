/**
 * Puts the chosen colour scheme on the page: data-theme on <html>, which picks
 * the palette in theme-tokens.css, and the colour of the phone's status bar.
 * The script in index.html does the same before the first paint; it repeats
 * the key, the names and the System rule, and theme.test.ts runs it against
 * resolveTheme() so the two cannot drift apart.
 */
import { effect, signal } from '@preact/signals';
import { theme, type Theme } from './state';

export type Scheme = Exclude<Theme, 'system'>;

/**
 * Each scheme's --bg, --text and --surface, for the status bar and the swatches
 * in Settings, which show schemes other than the current one. Copies of
 * theme-tokens.css; theme.test.ts compares them with it.
 */
export const SCHEME_COLOURS: Record<Scheme, { bg: string; text: string; surface: string }> = {
  light: { bg: '#fbfaf7', text: '#1f1d1a', surface: '#ffffff' },
  sepia: { bg: '#f4ecd8', text: '#3b3126', surface: '#f9f3e3' },
  dark: { bg: '#141416', text: '#dedad2', surface: '#1a1a1e' },
};

const LIGHT_QUERY = '(prefers-color-scheme: light)';

/** The scheme to show: the choice, or for 'system' the device's light or dark. */
export function resolveTheme(choice: Theme, deviceIsLight: boolean): Scheme {
  if (choice !== 'system') return choice;
  return deviceIsLight ? 'light' : 'dark';
}

function lightQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(LIGHT_QUERY) : null;
}

/** Follow the choice and, for System, the device; returns a function that stops. */
export function startTheme(): () => void {
  const query = lightQuery();
  const deviceIsLight = signal(query?.matches ?? false);
  const onChange = (event: MediaQueryListEvent) => (deviceIsLight.value = event.matches);
  query?.addEventListener?.('change', onChange);
  const stop = effect(() => {
    const scheme = resolveTheme(theme.value, deviceIsLight.value);
    document.documentElement.dataset.theme = scheme;
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', SCHEME_COLOURS[scheme].surface);
  });
  return () => {
    stop();
    query?.removeEventListener?.('change', onChange);
  };
}
