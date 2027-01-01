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
 * Each scheme's --desk, for the browser's bar, and its --bg and --text, for the
 * swatches in Settings, which show schemes other than the current one. Copies of theme-tokens.css;
 * theme.test.ts compares them with it.
 */
export const SCHEME_COLOURS: Record<Scheme, { bg: string; desk: string; text: string }> = {
  light: { bg: '#fbfaf7', desk: '#f0e7d4', text: '#1f1d1a' },
  sepia: { bg: '#f4ecd8', desk: '#e7dcc1', text: '#3b3126' },
  dark: { bg: '#141416', desk: '#221e19', text: '#e2dbcf' },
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
    const root = document.documentElement.dataset;
    // Written only when it changes: a write of the same value still restyled the whole page, book included (4,986
    // elements as Vocabulary opened, which runs this again: 21 Dec 2026).
    if (root.theme !== scheme) root.theme = scheme;
    // Every page starts on the desk tone, so the bar over it is that too (Ane, 8 Dec: "weird color change edge"). What
    // the iPhone itself reads its bars' colour from is in base.css (.bar-colour).
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', SCHEME_COLOURS[scheme].desk);
  });
  return () => {
    stop();
    query?.removeEventListener?.('change', onChange);
  };
}
