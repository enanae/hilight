/**
 * The page a word or a phrase opens as, in place of Vocabulary's list (stories VT6, VT9, VT16, VT17). Every part has
 * one surface: the top bar and the bottom bar are on the desk tone and stay put; the page between them is paper and
 * alone scrolls. The top bar holds the headword and its definition on one line, and the file tabs that join it to the
 * page; it shrinks once the page is scrolled. The bottom bar, where the thumb is, holds "Your level for this word",
 * the level row, and the row before and after in the list with Back to list between them. The list stays underneath,
 * so Back to list finds it scrolled where it was.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Level } from '../../../types';
import { shownLevels } from '../../level-order';
import { LevelMark } from '../LevelMark';

/** The rows either side of the open one in the list, and how to go to them. */
export interface SheetSteps {
  previous: string | null;
  next: string | null;
  /** The list's order, as its button says it: "Recent". */
  orderName: string;
  onStep(key: string): void;
}

/** How far the page is scrolled before the top bar shrinks. */
const SHRINK_AFTER_PX = 24;

export function SheetFrame<T extends string>(props: {
  /** The sheet's name for assistive technology: the word or phrase. */
  label: string;
  /** What is open: another starts at the top with its whole head. */
  openKey: string;
  /** The top bar's content, given whether the page is scrolled (then it is drawn smaller). */
  head(small: boolean): ComponentChildren;
  tabs: readonly (readonly [T, string])[];
  tab: T;
  onTab(tab: T): void;
  /** "About this word". */
  tabsLabel: string;
  steps: SheetSteps;
  /** "Your level for this word", above the level row. */
  levelCaption: string;
  /** The level row (LevelRow). */
  levels: ComponentChildren;
  /** "word" or "phrase": "Previous word". */
  noun: 'word' | 'phrase';
  language: string;
  backLabel: string;
  onBack(): void;
  children: ComponentChildren;
}): JSX.Element {
  const { tab, steps, noun, language } = props;
  const [scrolled, setScrolled] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLDivElement>(null);
  // Nothing is cut short (VT17): when a neighbour's name does not fit its button, both show their arrows only, and
  // the names stay in their labels. Worked out again for other neighbours and another width.
  const names = `${steps.previous ?? ''}\u0000${steps.next ?? ''}`;
  const [tight, setTight] = useState({ names, width: 0, on: false });
  useLayoutEffect(() => {
    const row = nav.current;
    if (!row) return;
    const measure = () => {
      const width = row.clientWidth;
      setTight((now) => (now.names === names && now.width === width ? now : { names, width, on: false }));
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(row);
    return () => observer?.disconnect();
  }, [names]);
  useLayoutEffect(() => {
    const row = nav.current;
    if (!row || tight.on || tight.names !== names) return;
    const cut = [...row.querySelectorAll<HTMLElement>('.vt-word-step-name')].some((name) => name.scrollWidth > name.clientWidth + 0.5);
    if (cut) setTight({ ...tight, on: true });
  }, [tight, names]);
  const arrowsOnly = tight.names === names && tight.on;
  useLayoutEffect(() => {
    if (page.current) page.current.scrollTop = 0;
    setScrolled(false);
  }, [props.openKey, tab]);
  return (
    <div class={`vt-word vt-sheet-${noun}`} role="dialog" aria-label={props.label}>
      <div class="vt-word-top vt-bar">
        {props.head(scrolled)}
        <div class="vt-tabs" role="tablist" aria-label={props.tabsLabel}>
          {props.tabs.map(([value, name]) => (
            <button
              key={value}
              type="button"
              role="tab"
              id={`vt-tab-${value}`}
              aria-selected={tab === value}
              aria-controls="vt-word-page"
              onClick={() => props.onTab(value)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={page}
        id="vt-word-page"
        class="vt-word-page vt-paper"
        role="tabpanel"
        aria-labelledby={`vt-tab-${tab}`}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > SHRINK_AFTER_PX)}
      >
        {props.children}
      </div>
      <div class="vt-word-last vt-bar">
        <p class="vt-word-level-caption">{props.levelCaption}</p>
        {props.levels}
        <div ref={nav} class={'vt-word-nav' + (arrowsOnly ? ' arrows-only' : '')}>
          <StepButton target={steps.previous} language={language} side="previous" noun={noun} onStep={steps.onStep} />
          <button type="button" class="btn btn-secondary vt-word-back" onClick={props.onBack}>
            {props.backLabel}
          </button>
          <StepButton target={steps.next} language={language} side="next" noun={noun} onStep={steps.onStep} />
        </div>
      </div>
    </div>
  );
}

/** "‹ prohibido" or "asentir ›": the neighbour in the list, greyed out at either end. */
function StepButton({
  target,
  language,
  side,
  noun,
  onStep,
}: {
  target: string | null;
  language: string;
  side: 'previous' | 'next';
  noun: 'word' | 'phrase';
  onStep(key: string): void;
}): JSX.Element {
  const name = `${side === 'previous' ? 'Previous' : 'Next'} ${noun}`;
  return (
    <button
      type="button"
      class={`btn btn-secondary vt-word-step vt-word-${side}`}
      disabled={target === null}
      aria-label={target ? `${name}: ${target}` : name}
      title={target ? `${name} in the list` : undefined}
      onClick={() => target && onStep(target)}
    >
      {side === 'previous' && <span aria-hidden="true">‹ </span>}
      <span class="vt-word-step-name book-lang" lang={language}>
        {target ?? ''}
      </span>
      {side === 'next' && <span aria-hidden="true"> ›</span>}
    </button>
  );
}

/** The reader's levels in one joined row, each name wearing its mark, the current one picked (VT6). */
export function LevelRow({ label, level, onChoose }: { label: string; level: Level | null; onChoose(level: Level): void }): JSX.Element {
  return (
    <div class="joined-row icon-cells vt-word-levels" role="group" aria-label={label}>
      {shownLevels.value.map((option) => (
        <button key={option.id} type="button" aria-pressed={option.id === level} onClick={() => option.id !== level && onChoose(option.id)}>
          <LevelMark level={option.id}>{option.name}</LevelMark>
        </button>
      ))}
    </div>
  );
}
