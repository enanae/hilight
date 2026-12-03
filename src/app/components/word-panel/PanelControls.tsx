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
import { wordTab, type WordTab } from '../../panel-state';
import { language } from '../../state';
import { markWith, moveAfterMark, stepWord } from '../../word-mode';
import { Icon } from '../Icon';
import { reader } from '../../actions';
import { sidePanelOpen } from '../../side-panel';
import { LevelBand } from './LevelBand';

/** The names of a word's four tab slots after the first (Here or Recall). */
const WORD_TABS = ['Definitions', 'Forms', 'Note'] as const;
const SLOTS: WordTab[] = ['here', 'meanings', 'forms', 'note'];

export function PanelControls({ word, marks, firstTab }: { word: string; marks: boolean; firstTab: string }) {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const level = vocabulary.level(language.value, word);
  return (
    <PanelBand
      tabs={[firstTab, ...WORD_TABS]}
      level={level}
      marks={marks}
      label="Word level"
      // Unknown puts a word back as it was, a correction: the panel stays on it.
      onChoose={(chosen) => markWith(chosen, moveAfterMark.value && chosen !== UNKNOWN, 'button')}
    />
  );
}

/**
 * The bottom band of a word's or a phrase's panel (stories R5 and R12): the four tabs, the level buttons (none
 * pressed for a phrase not saved yet), and ‹ Close ›. `before` stands above the tabs (a phrase's tip).
 */
export function PanelBand(props: {
  tabs: readonly string[];
  level: Level | null;
  marks: boolean;
  label: string;
  onChoose(level: Level): void;
  before?: ComponentChildren;
}) {
  const { tabs, level, marks, label, onChoose, before } = props;
  return (
    <div class="hl-popup-controls word-panel-controls">
      {before}
      <PanelTabs names={tabs} />
      <div class="word-panel-band">
        <div class={marks ? 'word-panel-levels' : 'word-panel-levels word-panel-levels-none'} inert={!marks}>
          <LevelBand current={level} label={label} onChoose={onChoose} />
        </div>
        <PanelNav />
      </div>
    </div>
  );
}

/** The four tabs; each slot keeps its place whatever its name (Here or Recall; a word's Forms is a phrase's Also seen). */
function PanelTabs({ names }: { names: readonly string[] }) {
  const current = wordTab.value;
  return (
    <div class="word-panel-tabs" role="group" aria-label="Show">
      {SLOTS.map((slot, i) => (
        <button key={slot} type="button" aria-pressed={slot === current} onClick={() => (wordTab.value = slot)}>
          {names[i]}
        </button>
      ))}
    </div>
  );
}

/**
 * ‹ Close ›: the previous and next marked word, each with its key, and Close between them. In vertical text the
 * arrows point the way the text runs (story V1): the left one goes on to the next word, the right one back, each
 * with a small label; beside the columns on a phone, Close is the footline's, where ⋯ was.
 */
export function PanelNav() {
  const vertical = reader.vertical?.value === true;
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
  return (
    <div class={vertical ? 'hl-popup-moves panel-nav panel-nav-vertical' : 'hl-popup-moves panel-nav'} role="group" aria-label="Step through words">
      {vertical ? next : back}
      {close}
      {vertical ? back : next}
    </div>
  );
}
