/**
 * Try on your book (stories S2 to S5): the book card pinned at the top, and
 * under it four tabs, Page, Marks, Taps and Sound, as underlined words. Only
 * settings that can be seen or felt on the book card live here (design rule
 * 3). The card has a fixed height, so the tabs never move when it changes.
 */
import type { JSX } from 'preact';
import type { TryTab } from '../../settings-book';
import { BookCard } from './BookCard';
import { MarksTab } from './MarksTab';
import { PageTab } from './PageTab';
import { SoundTab } from './SoundTab';
import { TapsTab, useLitSquare } from './TapsTab';

const TAB_NAMES: Record<TryTab, string> = { page: 'Text', marks: 'Levels', taps: 'Taps', sound: 'Sound' };

export function TryOnPage({ tab, onTab }: { tab: TryTab; onTab(tab: TryTab): void }): JSX.Element {
  const [lit, light] = useLitSquare();
  return (
    <div class="try-on">
      <div class="try-pinned">
        <BookCard onGesture={light} />
        <div class="try-tabs" role="tablist" aria-label="Try on your book">
          {(Object.keys(TAB_NAMES) as TryTab[]).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`try-tab-${name}`}
              aria-selected={tab === name}
              aria-controls="try-panel"
              class="try-tab-button"
              onClick={() => onTab(name)}
              onKeyDown={(event) => arrowToTab(event, name, onTab)}
            >
              {TAB_NAMES[name]}
            </button>
          ))}
        </div>
      </div>
      <div id="try-panel" role="tabpanel" aria-labelledby={`try-tab-${tab}`}>
        {tab === 'page' && <PageTab />}
        {tab === 'marks' && <MarksTab />}
        {tab === 'taps' && <TapsTab lit={lit} />}
        {tab === 'sound' && <SoundTab />}
      </div>
    </div>
  );
}

/** Left and right arrows move between the tabs, as in any tab list. */
function arrowToTab(event: KeyboardEvent, from: TryTab, onTab: (tab: TryTab) => void): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const names = Object.keys(TAB_NAMES) as TryTab[];
  const next = names[(names.indexOf(from) + (event.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length]!;
  onTab(next);
  document.getElementById(`try-tab-${next}`)?.focus();
}
