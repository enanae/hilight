/**
 * The page a word or a phrase opens as, in place of Vocabulary's list (stories VT6, VT9, VT16, VT17). Every part has
 * one surface: the top bar and the bottom bar are on the desk tone and stay put; the page between them is paper and
 * alone scrolls. The top bar holds the headword, its definition on the line under it and the reader's note; it keeps
 * its size while the page scrolls, so nothing jumps (story IN6). The bottom bar, where the thumb is, holds the tabs
 * (In context, Other forms, Family) as a pick-one row (IN1), the level row with the line naming the chosen level, and
 * "‹ Vocabulary". The list stays underneath, so going back finds it scrolled where it was. There is no stepping to the words
 * before and after it in the list (Ane, 8 Dec): the page is for one word, and readers wanted no list order to step by.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Level } from '../../../types';
import { shownLevels } from '../../level-order';
import { FrameBackButton, type FrameBack } from '../frame/FrameParts';
import { LevelMark } from '../LevelMark';
import { useFollowFinger } from '../../level-row-slide';
import { TAB_ICONS, TabFace, type TabName } from '../PlaceTabs';

export function SheetFrame<T extends string>(props: {
  /** The sheet's name for assistive technology: the word or phrase. */
  label: string;
  /** What is open: another starts at the top with its whole head. */
  openKey: string;
  /** The top bar's content: the word or phrase, its definition and the note. */
  head: ComponentChildren;
  tabs: readonly (readonly [T, TabName])[];
  tab: T;
  onTab(tab: T): void;
  /** "About this word". */
  tabsLabel: string;
  /** Tabs a choice on the page has just changed, and how many such choices there have been: each one fades a fill over them. */
  changed?: { tabs: readonly T[]; count: number };
  /**
   * Tabs still waiting for their page (Origin, while the word's history is asked for): shown greyed out in their
   * place, so that the tabs before them do not move when they come in (Ane, 17 Dec 2026: Origin came a moment after
   * the others and pushed them all to the left).
   */
  waiting?: readonly T[];
  /**
   * Tabs with nothing to show (Origin for a word with no history found): greyed out in their place like a waiting tab,
   * so that no tab moves when the answer comes, but a press opens the page that says so.
   */
  empty?: readonly T[];
  /** The level row (LevelRow). */
  levels: ComponentChildren;
  /** "word" or "phrase". */
  noun: 'word' | 'phrase';
  /** The step back drawn on the page, where the frame has no last row for it. */
  back: FrameBack | null;
  children: ComponentChildren;
}): JSX.Element {
  const { tab, noun } = props;
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (page.current) page.current.scrollTop = 0;
  }, [props.openKey, tab]);
  return (
    <div class={`vt-word vt-sheet-${noun}`} role="dialog" aria-label={props.label}>
      <div class="vt-word-top vt-bar">{props.head}</div>
      <div
        ref={page}
        id="vt-word-page"
        class="vt-word-page vt-paper"
        role="tabpanel"
        aria-labelledby={`vt-tab-${tab}`}
      >
        {props.children}
      </div>
      <div class="vt-word-last vt-bar">
        <div class="place-tabs vt-tabs" role="tablist" aria-label={props.tabsLabel}>
          {props.tabs.map(([value, name]) => (
            <button
              key={value}
              type="button"
              role="tab"
              id={`vt-tab-${value}`}
              class="place-tab"
              aria-selected={tab === value}
              aria-controls="vt-word-page"
              aria-disabled={props.waiting?.includes(value) || props.empty?.includes(value) || undefined}
              onClick={() => !props.waiting?.includes(value) && props.onTab(value)}
            >
              {props.changed?.tabs.includes(value) && <span key={props.changed.count} class="vt-changed" aria-hidden="true" />}
              <TabFace icon={TAB_ICONS[name]} label={name} />
            </button>
          ))}
        </div>
        {props.levels}
        {props.back && <FrameBackButton back={props.back} class="vt-word-back" />}
      </div>
    </div>
  );
}

/**
 * The reader's levels in one joined row (VT6), drawn as the word panel draws them (Row 3 of the iPhone-native
 * round): each level is an "Aa" sample in its mark, named in its label and in the bubble a press or hover shows;
 * the line under the row names the chosen level.
 */
export function LevelRow({
  label,
  level,
  onChoose,
  named = false,
  keys = false,
}: {
  label: string;
  level: Level | null;
  onChoose(level: Level): void;
  /**
   * A line under the row names the chosen level: only where nothing else shows it (choosing for several words). On a
   * word's or a phrase's page the chosen cell shows it, so the line is left out (Ane, 10 Dec, as on the low panel).
   */
  named?: boolean;
  /** The digit keys set the level here (a word's page in Vocabulary): each cell shows its digit, as in the word panel. */
  keys?: boolean;
}): JSX.Element {
  const chosen = shownLevels.value.find((option) => option.id === level) ?? null;
  const row = useRef<HTMLDivElement>(null);
  useFollowFinger(row);
  return (
    <div class="level-band-samples vt-level-samples">
      <div ref={row} class="joined-row icon-cells vt-word-levels level-band-row" role="group" aria-label={label}>
        {shownLevels.value.map((option, i) => (
          <button
            key={option.id}
            type="button"
            aria-label={option.name}
            data-name={option.name}
            aria-pressed={option.id === level}
            aria-keyshortcuts={keys ? String(i + 1) : undefined}
            onClick={() => option.id !== level && onChoose(option.id)}
          >
            {/* Shown only where a keyboard is likely (.key-chip); 1, 2 and 3 worked here with nothing to say so (R23 daniel-6). */}
            {keys && (
              <kbd class="key-chip level-band-key" aria-hidden="true">
                {i + 1}
              </kbd>
            )}
            <LevelMark level={option.id}>Aa</LevelMark>
          </button>
        ))}
      </div>
      {named && (
        <p class="level-band-chosen" aria-hidden="true">
          {chosen ? <b>{chosen.name}</b> : '\u00a0'}
        </p>
      )}
    </div>
  );
}
