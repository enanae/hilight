/**
 * Where Settings is (components/settings/): four tabs along its bottom band, Reading, Study, Edits and Data, and a few
 * inner pages one step in from a tab (the Text page, the levels, what goes out). An inner page hides the tabs and
 * shows "‹ Settings | Close" (shared parts SP2, SP3). Settings opens on Reading, unless whatever opens it asks for
 * a page first (Practice asks for Study, a word's Fix tab for Edits). This module holds no app state, so that
 * state.ts can import it.
 */

export const SETTINGS_TABS = ['reading', 'study', 'edits', 'data'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** The pages one step in from a tab, and the tab each belongs to. */
export const INNER_PAGES = { text: 'reading', levels: 'reading', privacy: 'data' } as const satisfies Record<string, SettingsTab>;
export type InnerPage = keyof typeof INNER_PAGES;

export type SettingsPage = SettingsTab | InnerPage;

export interface SettingsPlace {
  page: SettingsPage;
}

/** Whether `page` is one of the tabs (else an inner page, one step in). */
export function isTab(page: SettingsPage): page is SettingsTab {
  return (SETTINGS_TABS as readonly string[]).includes(page);
}

/** The tab a page is under: itself for a tab. */
export function tabOf(page: SettingsPage): SettingsTab {
  return isTab(page) ? page : INNER_PAGES[page];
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
