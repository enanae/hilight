/**
 * Give levels (stories QM5, QM6, study 3A): one word a tap marked at a time. "1 of 5", the sentence it was tapped in
 * with the word wearing its level, the word and its short definition; at the bottom, in the thumb's reach, the same
 * level row as the word panel (LevelBand: one cell per level, its name under the row) and the word panel's own Next
 * word under it, where it stands in the panel (Ane, 10 Dec: it was a "Not now" button). The frame's one Close is below
 * (round E); this screen kept an old grid of named cells and a Close of its own until Ane found it (6 Dec). A level is
 * saved and the next word comes at once; Next word leaves the word as it is, still waiting. The cells keep their place
 * from word to word.
 * Keys: 1 2 3… the levels, N Next word (Esc closes, as everywhere in Sort).
 */
import { dataKey } from '../../action-keys';
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { shownWord, type Sort } from '../../../pile/pile';
import { vocabulary } from '../../../vocab/vocabulary';
import { LevelBand } from '../word-panel/LevelBand';
import { NextWordButton } from '../word-panel/PanelControls';
import { asSheet } from '../popup-place';
import { reader } from '../../book-reader';
import { answerWord, leaveWord } from '../../sort';
import { useSteadyHeight } from './use-steady-height';
import { CardSentence, ShortDefinition } from './sort-parts';

export function GiveLevelCard({ sort }: { sort: Sort }): JSX.Element {
  const item = sort.items[sort.at]!;
  const body = useRef<HTMLDivElement>(null);
  useSteadyHeight(body, 'give', sort.at);
  return (
    <>
      <div ref={body} class="sort-body give-card">
        <p class="give-count">
          {sort.at + 1} of {sort.items.length}
        </p>
        <CardSentence item={item} sentence={item.sentence} lang={sort.language} />
        <p class="give-word">
          <b class="book-lang" lang={sort.language}>
            {shownWord(item)}
          </b>
          <ShortDefinition key={item.word} item={item} lang={sort.language} class="give-gloss" />
        </p>
      </div>
      <div class="give-band give-levels">
        <LevelBand current={vocabulary.level(sort.language, item.word)} label={`Level of ${item.word}`} onChoose={(level) => answerWord({ level })} />
        {/* The word panel's row, without ‹ and Ignore: Next word in the same place and the same look. */}
        <div class={`hl-popup-moves panel-nav panel-nav-words give-next${asSheet() ? ' panel-nav-sheet' : ''}`} role="group" aria-label="Step through words">
          <NextWordButton onNext={leaveWord} keys={!asSheet()} rtl={reader.rtl?.value === true} dataKey={dataKey('next')} />
        </div>
      </div>
    </>
  );
}
