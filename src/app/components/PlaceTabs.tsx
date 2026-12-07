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
          <span class="place-tab-icon">
            <Icon name={tab.icon} size={24} />
          </span>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
