/**
 * Settings → Reading → Marking words (25 Dec 2026: readers looked for these under Reading, not under Study). What
 * happens as words are given a level, then which words Next and Previous go to.
 */
import type { JSX } from 'preact';
import { useId, useState } from 'preact/hooks';
import { UNKNOWN, type Level } from '../../../types';
import { readerLevels } from '../../../levels/config';
import { offPath, shownLevels } from '../../level-order';
import { levels } from '../../state';
import { chooseLevelNames, levelNamesShown } from '../../level-names';
import { moveAfterMark, stopAtKnown } from '../../word-mode';
import { LevelMark } from '../LevelMark';
import { FocusFill } from '../FocusFill';
import { LevelSample } from '../LevelSample';
import { LevelNamesFit } from '../word-panel/LevelNamesFit';
import { asSheet } from '../popup-place';
import { BookSection, TickRow } from './parts';
import { readPastKnown } from '../../read-past';

export function MarkingPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <BookSection title="Setting a level">
        <AfterMarkChoice />
        <LevelButtonsChoice />
        <TickRow
          label="When I turn the page, mark the underlined words on it Known"
          hint="You can undo each page."
          checked={readPastKnown.value}
          onChange={(on) => (readPastKnown.value = on)}
        />
      </BookSection>
      <BookSection title="Next and previous word">
        <TickRow label="Next and Previous go to every word, Known words too" checked={stopAtKnown.value} onChange={(on) => (stopAtKnown.value = on)} />
      </BookSection>
    </div>
  );
}

/** Whether the level buttons show the levels' names, each choice with a drawing of its buttons (level-names.ts). */
function LevelButtonsChoice(): JSX.Element {
  const id = useId();
  const onButtons = shownLevels.value;
  const shown = readerLevels(levels.value).filter((level) => !offPath.value.has(level.id));
  const [fit, setFit] = useState(true);
  // On a computer Ignore shares the word panel's row (PanelControls.tsx).
  const cells = asSheet() ? onButtons.length : onButtons.length + 1;
  const choices = [
    { names: true, label: 'With names' },
    { names: false, label: 'Without names' },
  ];
  return (
    <div class="try-field" role="group" aria-labelledby={id}>
      <p id={id} class="try-label">
        Level buttons
      </p>
      <div class="joined-row icon-cells level-names-choice">
        {choices.map(({ names, label }) => (
          <button key={label} type="button" aria-pressed={levelNamesShown() === names} onClick={() => chooseLevelNames(names)}>
            <span class="level-names-drawing" aria-hidden="true">
              {shown.slice(0, 2).map((level) => (
                names ? (
                  <LevelMark key={level.id} level={level.id} class="book-lang">
                    {level.name}
                  </LevelMark>
                ) : (
                  <LevelSample key={level.id} level={level.id} />
                )
              ))}
            </span>
            <span class="cell-label">{label}</span>
          </button>
        ))}
      </div>
      {levelNamesShown() && (
        <div class="level-names-room">
          <LevelNamesFit names={onButtons.map((level) => level.name)} cells={cells} onFit={setFit} />
        </div>
      )}
      {levelNamesShown() && !fit && <p class="try-hint">The level names are too many or too long to fit on the buttons in the word panel. To see them there, shorten the names or use fewer levels.</p>}
    </div>
  );
}

/** A word in a drawing, too small to read: only its level's mark. */
function BlankWord({ level }: { level: Level }): JSX.Element {
  return (
    <LevelMark level={level} class="after-mark-word">
      {'\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0'}
    </LevelMark>
  );
}

/**
 * What the word panel does after you pick a level (Ane, 9 Dec: "a setting with a nice illustration"): a pick-one row
 * of two small drawings. Each is a line of text with the word just marked in its Learning highlight, and the word
 * panel under it. Going on, the panel holds the next word, which wears the fill of the word in focus, and the fill
 * left on the marked word fades; staying, the panel holds the marked word and the fill stays on it. A choice changes the setting at once and Settings stays as it is.
 */
function AfterMarkChoice(): JSX.Element {
  const id = useId();
  const learning = readerLevels(levels.value)[0]?.id ?? 1;
  const choices = [
    { on: true, label: 'Go to the next word' },
    { on: false, label: 'Stay on the word' },
  ];
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        After you pick a level
      </p>
      <div class="joined-row icon-cells after-mark-thumbs">
        {choices.map(({ on, label }) => (
          <label key={label} class="after-mark-thumb">
            <input type="radio" name={id} checked={moveAfterMark.value === on} onChange={() => (moveAfterMark.value = on)} />
            <span class="after-mark-drawing" aria-hidden="true">
              <span class="after-mark-line">
                <span class="after-mark-text after-mark-text-short" />
                <FocusFill fading={on}>
                  <BlankWord level={learning} />
                </FocusFill>
                {on ? (
                  <FocusFill>
                    <BlankWord level={UNKNOWN} />
                  </FocusFill>
                ) : (
                  <BlankWord level={UNKNOWN} />
                )}
                <span class="after-mark-text" />
              </span>
              <span class="after-mark-line">
                <span class="after-mark-text" />
              </span>
              <span class="after-mark-panel">
                <BlankWord level={on ? UNKNOWN : learning} />
                <span class="after-mark-text after-mark-text-gloss" />
              </span>
            </span>
            <span class="cell-label">{label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
