/**
 * The word panel's bottom band (story R5), the same height and place for every
 * word: from the bottom up, the arrows with Close between them, the level
 * buttons, and the four tabs. A name or a grammar word has no level: its
 * level row keeps its room, empty, so that nothing under the thumb moves.
 */
import { useEffect, useState } from 'preact/hooks';
import { UNKNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { closePopup } from '../../../phrases/selection';
import { wordTab, type WordTab } from '../../panel-state';
import { language } from '../../state';
import { markWith, moveAfterMark, stepWord } from '../../word-mode';
import { Icon } from '../Icon';
import { LevelBand } from './LevelBand';

const TABS: { id: WordTab; name: string }[] = [
  { id: 'here', name: 'Here' },
  { id: 'meanings', name: 'Definitions' },
  { id: 'forms', name: 'Forms' },
  { id: 'note', name: 'Note' },
];

export function PanelControls({ word, marks, firstTab }: { word: string; marks: boolean; firstTab: string }) {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const level = vocabulary.level(language.value, word);
  return (
    <div class="hl-popup-controls word-panel-controls">
      <PanelTabs firstTab={firstTab} />
      <div class="word-panel-band">
        <div class={marks ? 'word-panel-levels' : 'word-panel-levels word-panel-levels-none'} inert={!marks}>
          <LevelBand
            current={level}
            label="Word level"
            // Unknown puts a word back as it was, a correction: the panel stays on it.
            onChoose={(chosen) => markWith(chosen, moveAfterMark.value && chosen !== UNKNOWN, 'button')}
          />
        </div>
        <PanelNav />
      </div>
    </div>
  );
}

/** The four tabs; the first slot keeps its place whatever its name (Here, or Recall). */
function PanelTabs({ firstTab }: { firstTab: string }) {
  const current = wordTab.value;
  return (
    <div class="word-panel-tabs" role="group" aria-label="Show">
      {TABS.map((tab) => (
        <button key={tab.id} type="button" aria-pressed={tab.id === current} onClick={() => (wordTab.value = tab.id)}>
          {tab.id === 'here' ? firstTab : tab.name}
        </button>
      ))}
    </div>
  );
}

/** ‹ Close ›: the previous and next marked word, each with its key, and Close between them. */
export function PanelNav() {
  return (
    <div class="hl-popup-moves panel-nav" role="group" aria-label="Step through words">
      <button type="button" class="hl-popup-move panel-nav-arrow" aria-label="Previous word" title="Previous word (P)" aria-keyshortcuts="P" onClick={() => stepWord(-1)}>
        <Icon name="chevron-left" size={20} />
      </button>
      <button type="button" class="panel-nav-close" onClick={closePopup}>
        Close
      </button>
      <button type="button" class="hl-popup-move panel-nav-arrow" aria-label="Next word" title="Next word (N)" aria-keyshortcuts="N" onClick={() => stepWord(1)}>
        <Icon name="chevron-right" size={20} />
      </button>
    </div>
  );
}
