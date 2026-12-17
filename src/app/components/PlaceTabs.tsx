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

/**
 * Real tabs (as the word panel's, story CS22): one Tab stop, the chosen tab; ← and → pick the tab beside it, Home and
 * End the first and last, and focus goes with them.
 */
export function PlaceTabs<T extends string>({ tabs, chosen, onPick, label, class: extra }: { tabs: readonly PlaceTab<T>[]; chosen: T; onPick(id: T): void; label: string; class?: string }): JSX.Element {
  const onKeyDown = (event: KeyboardEvent) => {
    const next = tabKeyTarget(event.key, Math.max(0, tabs.findIndex((tab) => tab.id === chosen)), tabs.length);
    const tab = next === null ? undefined : tabs[next];
    if (!tab || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    // The place's own keys (a swipe's arrows, the shortcuts) do not see it.
    event.stopPropagation();
    onPick(tab.id);
    (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]')[next!]?.focus();
  };
  return (
    <div class={extra ? `place-tabs ${extra}` : 'place-tabs'} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          class="place-tab"
          data-tab={tab.id}
          aria-selected={tab.id === chosen}
          tabIndex={tab.id === chosen ? 0 : -1}
          onClick={() => onPick(tab.id)}
        >
          <TabFace icon={tab.icon} label={tab.label} />
        </button>
      ))}
    </div>
  );
}

/** Where a key moves the focus in a row of `count` tabs from `at`, or null for a key tabs leave alone. */
export function tabKeyTarget(key: string, at: number, count: number): number | null {
  if (key === 'ArrowRight') return (at + 1) % count;
  if (key === 'ArrowLeft') return (at - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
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

/**
 * The icon of each tab word used in the app: one picture per name, wherever the tab is. A tab names its word by
 * TabName, so a tab renamed without its icon fails the type check: Origin had been History here, and drew Context's
 * icon by default (Ane, 17 Dec 2026).
 */
export const TAB_ICONS = {
  Context: 'tab-context',
  Test: 'tab-test',
  Define: 'tab-definitions',
  Forms: 'tab-forms',
  Note: 'tab-note',
  Fix: 'tab-fix',
  Family: 'tab-family',
  Similar: 'tab-family',
  Origin: 'tab-history',
  Words: 'tab-words',
  Phrases: 'tab-phrase',
} as const satisfies Readonly<Record<string, IconName>>;

/** A word a tab may be named by: one with its own icon. */
export type TabName = keyof typeof TAB_ICONS;
