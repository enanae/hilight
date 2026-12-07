/**
 * The word panel's bottom band (story R5), the same height and place for every
 * word: from the bottom up, the arrows with Close between them, the level
 * buttons, and the four tabs. A name or a grammar word has no level: its
 * level row keeps its room, empty, so that nothing under the thumb moves.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { UNKNOWN, type Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { closePopup } from '../../../phrases/selection';
import { panelStepBack, wordTab, type WordTab } from '../../panel-state';
import { language } from '../../state';
import { markWith, moveAfterMark, stepWord, toggleName } from '../../word-mode';
import { Icon } from '../Icon';
import { TAB_ICONS, TabFace } from '../PlaceTabs';
import { reader } from '../../actions';
import { sidePanelOpen } from '../../side-panel';
import { LevelBand, type BandIgnore } from './LevelBand';
import { readingHand } from '../../word-sheet';

/** The names of a word's tab slots after the first (Here or Recall); Fix is a word's only (story FX1). */
const WORD_TABS = ['Definitions', 'Forms', 'Note', 'Fix'] as const;
const SLOTS: WordTab[] = ['here', 'meanings', 'forms', 'note', 'fix'];

/** A word's bottom band. `low`: the low sheet's (story LP1), without the tabs. */
export function PanelControls({ word, marks, firstTab, low = false }: { word: string; marks: boolean; firstTab: string; low?: boolean }) {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const level = vocabulary.level(language.value, word);
  return (
    <PanelBand
      tabs={low ? null : [firstTab, ...WORD_TABS]}
      level={level}
      marks={marks}
      label="Word level"
      ignore={WORD_IGNORE}
      // Unknown puts a word back as it was, a correction: the panel stays on it.
      onChoose={(chosen) => markWith(chosen, moveAfterMark.value && chosen !== UNKNOWN, 'button')}
    />
  );
}

/** A word's Ignore, beside its levels (R18 Q7): the I key does the same. */
const WORD_IGNORE: BandIgnore = { onIgnore: toggleName };

/**
 * The bottom band of a word's or a phrase's panel (stories R5 and R12): the four tabs, the level buttons (none
 * pressed for a phrase not saved yet), and ‹ Close ›. `before` stands above the tabs (a phrase's tip).
 */
export function PanelBand(props: {
  /** Null for none (the low sheet). */
  tabs: readonly string[] | null;
  level: Level | null;
  marks: boolean;
  label: string;
  onChoose(level: Level): void;
  before?: ComponentChildren;
  ignore?: BandIgnore;
}) {
  const { tabs, level, marks, label, onChoose, before, ignore } = props;
  return (
    <div class={tabs ? 'hl-popup-controls word-panel-controls' : 'hl-popup-controls word-panel-controls word-panel-controls-low'}>
      {before}
      {tabs && <PanelTabs names={tabs} />}
      <div class="word-panel-band">
        <div class={marks ? 'word-panel-levels' : 'word-panel-levels word-panel-levels-none'} inert={!marks}>
          <LevelBand current={level} label={label} onChoose={onChoose} ignore={ignore} />
        </div>
        {/* The level row names the chosen level on its own line (LevelBand), which took the place of the key line
            (Unknown: new · Learning: practising · ...) when the row became colour samples (Ane, 6 Dec, Row 3). */}
        <PanelNav />
      </div>
    </div>
  );
}

/**
 * The tabs; each slot keeps its place whatever its name (Here or Recall; a word's Forms is a phrase's Also seen). A
 * phrase has no Fix slot: with Fix picked, its Here is shown and pressed.
 * Real tabs (story CS22): one Tab stop, the arrow keys move between them, Home and End go to the ends.
 */
function PanelTabs({ names }: { names: readonly string[] }) {
  const slots = SLOTS.slice(0, names.length);
  const current = slots.includes(wordTab.value) ? wordTab.value : 'here';
  const onKeyDown = (event: KeyboardEvent) => {
    // The note box is above the tabs: Enter or Tab on the Note tab goes into it, where typing is written (story RT7).
    if (current === 'note' && ((event.key === 'Tab' && !event.shiftKey) || event.key === 'Enter') && focusNoteField(event.currentTarget as HTMLElement)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const at = slots.indexOf(current);
    const next = tabKeyTarget(event.key, at, slots.length);
    if (next === null) return;
    // The panel's own keys (arrows step through words) do not see it.
    event.preventDefault();
    event.stopPropagation();
    wordTab.value = slots[next] ?? current;
    const list = event.currentTarget as HTMLElement;
    list.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div class="place-tabs word-panel-tabs" role="tablist" aria-label="Show" onKeyDown={onKeyDown}>
      {slots.map((slot, i) => (
        <button key={slot} type="button" role="tab" class="place-tab" aria-selected={slot === current} tabIndex={slot === current ? 0 : -1} data-label={names[i]} onClick={() => (wordTab.value = slot)}>
          <TabFace icon={TAB_ICONS[names[i] ?? ''] ?? 'tab-context'} label={names[i] ?? ''} />
        </button>
      ))}
    </div>
  );
}

/** Focus the note box of the panel the tabs are in; false when it has none. */
function focusNoteField(tabs: HTMLElement): boolean {
  const field = tabs.closest('.hl-popup')?.querySelector<HTMLTextAreaElement>('.note-tab-field');
  field?.focus({ preventScroll: true });
  return field !== null && field !== undefined;
}

/** Where a key moves the focus in a row of `count` tabs from `at`, or null for a key tabs leave alone. */
export function tabKeyTarget(key: string, at: number, count: number): number | null {
  if (key === 'ArrowRight') return (at + 1) % count;
  if (key === 'ArrowLeft') return (at - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/**
 * ‹ Close ›: the previous and next marked word, each with its key, and Close between them. In vertical text the
 * arrows point the way the text runs (story V1): the left one goes on to the next word, the right one back, each
 * with a small label; beside the columns on a phone, Close is the footline's, where ⋯ was.
 */
export function PanelNav() {
  const vertical = reader.vertical?.value === true;
  const step = panelStepBack.value;
  // One step in (a Fix tool): "‹ Fix", narrower, and Close, in the same row (round E, CF3).
  if (step && !sidePanelOpen.value) {
    return (
      <div class="hl-popup-moves panel-nav panel-nav-step" role="group" aria-label="Back or close">
        <button type="button" class="panel-nav-back" aria-label={step.name} onClick={step.onBack}>
          <Icon name="chevron-left" size={18} />
          {step.label}
        </button>
        <button type="button" class="panel-nav-close" onClick={closePopup}>
          Close
        </button>
      </div>
    );
  }
  const back = (
    <button type="button" class="hl-popup-move panel-nav-arrow" aria-label="Previous word" title="Previous word (P)" aria-keyshortcuts="P" onClick={() => stepWord(-1)}>
      <Icon name={vertical ? 'chevron-right' : 'chevron-left'} size={20} />
      {vertical && <span class="panel-nav-label" aria-hidden="true">back</span>}
    </button>
  );
  const next = (
    <button type="button" class="hl-popup-move panel-nav-arrow" aria-label="Next word" title="Next word (N)" aria-keyshortcuts="N" onClick={() => stepWord(1)}>
      <Icon name={vertical ? 'chevron-left' : 'chevron-right'} size={20} />
      {vertical && <span class="panel-nav-label" aria-hidden="true">next</span>}
    </button>
  );
  const close = sidePanelOpen.value ? (
    <span class="panel-nav-close" aria-hidden="true" />
  ) : (
    <button type="button" class="panel-nav-close" onClick={closePopup}>
      Close
    </button>
  );
  // Held in the left hand, › and ‹ swap ends on a phone's sheet (story LP7, style.css); the order read stays the same.
  const classes = ['hl-popup-moves', 'panel-nav', vertical && 'panel-nav-vertical', readingHand.value === 'left' && 'panel-nav-left-hand'].filter(Boolean).join(' ');
  return (
    <div class={classes} role="group" aria-label="Step through words">
      {vertical ? next : back}
      {close}
      {vertical ? back : next}
    </div>
  );
}
