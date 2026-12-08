/**
 * Tabs that switch between the parts of a place (style guide part 7, shared parts SP2): a 24 px line icon above a
 * 15 px word, each tab an equal share of the 60 px row in the bottom band. The chosen tab has a soft pill behind its
 * icon, and its icon and word in ink at 600; the others are in the second ink. Top level only: never tabs in tabs.
 */
import type { JSX } from 'preact';
import { Icon, type IconName } from './Icon';

export interface PlaceTab<T extends string> {
  id: T;
  label: string;
  icon: IconName;
}

export function PlaceTabs<T extends string>({ tabs, chosen, onPick, label, class: extra }: { tabs: readonly PlaceTab<T>[]; chosen: T; onPick(id: T): void; label: string; class?: string }): JSX.Element {
  return (
    <nav class={extra ? `place-tabs ${extra}` : 'place-tabs'} aria-label={label}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" class="place-tab" data-tab={tab.id} aria-current={tab.id === chosen ? 'page' : undefined} onClick={() => onPick(tab.id)}>
          <TabFace icon={tab.icon} label={tab.label} />
        </button>
      ))}
    </nav>
  );
}

/** What a tab shows: its icon in the pill's room, then its word. For tab rows that keep their own roles and keys. */
export function TabFace({ icon, label }: { icon: IconName; label: string }): JSX.Element {
  return (
    <>
      <span class="place-tab-icon">
        <Icon name={icon} size={24} />
      </span>
      <span class="place-tab-label">{label}</span>
    </>
  );
}

/** The icon of each tab word used in the app: one picture per name, wherever the tab is. */
export const TAB_ICONS: Readonly<Record<string, IconName>> = {
  Context: 'tab-context',
  Test: 'tab-test',
  Define: 'tab-definitions',
  Forms: 'tab-forms',
  Note: 'tab-note',
  Fix: 'tab-fix',
  Family: 'tab-family',
  History: 'tab-history',
  Words: 'tab-words',
  Phrases: 'tab-phrase',
};
