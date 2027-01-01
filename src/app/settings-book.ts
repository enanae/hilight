/**
 * Where Settings is (components/settings/): four tabs along its bottom band, Reading, Practice, Edits and Data, and a few
 * inner pages one step in from a tab (the page and its text, opening a word, the levels, Storage). An inner page hides the tabs and
 * shows "‹ Settings | Close", or the name of the page it was opened from (shared parts SP2, SP3). Settings opens on Reading, unless whatever opens it asks for
 * a page first (Vocabulary asks for the levels, a word's Fix tab for Edits). This module holds no app state, so that
 * state.ts can import it.
 */

export const SETTINGS_TABS = ['reading', 'practice', 'edits', 'data'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** The pages one or more steps in from a tab, and the page each is opened from. */
export const INNER_PAGES = {
  text: 'reading',
  opening: 'reading',
  marking: 'reading',
  levels: 'reading',
  move: 'data',
  restore: 'data',
  'backup-options': 'data',
  storage: 'data',
  'kept-files': 'storage',
  privacy: 'data',
  changes: 'data',
  reset: 'data',
  'reset-words': 'reset',
  'delete-everything': 'reset',
} as const;
export type InnerPage = keyof typeof INNER_PAGES;

export type SettingsPage = SettingsTab | InnerPage;

export interface SettingsPlace {
  page: SettingsPage;
}

/** Whether `page` is one of the tabs (else an inner page, one step in). */
export function isTab(page: SettingsPage): page is SettingsTab {
  return (SETTINGS_TABS as readonly string[]).includes(page);
}

let requested: SettingsPlace | null = null;

/** The next opening of Settings shows this page instead of Reading. */
export function requestSettingsPlace(place: SettingsPlace): void {
  requested = place;
}

/** Where Settings opens now: the place asked for, once, else Reading. */
export function takeSettingsPlace(): SettingsPlace {
  const place = requested ?? { page: 'reading' };
  requested = null;
  return place;
}

/** The tab after (+1) or before (-1) `tab`, or null at either end. */
export function turnedTab(tab: SettingsTab, by: 1 | -1): SettingsTab | null {
  return SETTINGS_TABS[SETTINGS_TABS.indexOf(tab) + by] ?? null;
}
