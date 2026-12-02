/**
 * The settings book's pages (components/settings/): a contents page and four
 * parts, turned between with the tabs along its bottom edge. Settings opens on
 * the contents page, unless whatever opens it asks for a page first (Practice
 * asks for How you study, a word's "Fix this word" for When something looks
 * wrong). This module holds no app state, so that state.ts can import it.
 */

export const SETTINGS_PAGES = ['contents', 'try', 'study', 'fix', 'data'] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

/** The tabs under the book card on "Try on your book". */
export const TRY_TABS = ['page', 'marks', 'taps', 'sound'] as const;
export type TryTab = (typeof TRY_TABS)[number];

export interface SettingsPlace {
  page: SettingsPage;
  tab?: TryTab;
}

let requested: SettingsPlace | null = null;

/** The next opening of Settings shows this page (and tab) instead of the contents. */
export function requestSettingsPlace(place: SettingsPlace): void {
  requested = place;
}

/** Where Settings opens now: the place asked for, once, else the contents page. */
export function takeSettingsPlace(): SettingsPlace {
  const place = requested ?? { page: 'contents' };
  requested = null;
  return place;
}

/** The page after (+1) or before (-1) `page`, or null at either end. */
export function turnedPage(page: SettingsPage, by: 1 | -1): SettingsPage | null {
  return SETTINGS_PAGES[SETTINGS_PAGES.indexOf(page) + by] ?? null;
}
