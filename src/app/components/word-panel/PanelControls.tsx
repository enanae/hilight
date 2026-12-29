/**
 * The word panel's bottom band (story R5), the same height and place for every
 * word: from the bottom up, the arrows with Close between them and the level
 * buttons. A name or a grammar word has no level: its level row keeps its room,
 * empty, so that nothing under the thumb moves.
 */
import { ACTION_KEYS, keyLabel } from '../../action-keys';
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { closePopup } from '../../phrase-selection';
import { panelStepBack } from '../../panel-state';
import { language } from '../../state';
import { levelHere } from '../../context-word';
import { stopAtKnown, markWith, marksMoveOn, stepWord, toggleName, wordAStepReaches } from '../../word-mode';
import { Icon } from '../Icon';
import { reader } from '../../book-reader';
import { IgnoreButton, LevelBand, type BandIgnore } from './LevelBand';
import { asSheet } from '../popup-place';
import { readingHand } from '../../word-sheet';

/** A word's bottom band: the levels and the moves, or in the Fix step (`step`) its way back and Close. */
export function PanelControls({ word, marks, noLevel = null, onStopIgnoring = null, step }: { word: string; marks: boolean; noLevel?: string | null; onStopIgnoring?: (() => void) | null; step?: PanelStep | null | undefined }) {
  const level = useWordLevel(word);
  return (
    <PanelBand
      level={level}
      marks={marks}
      noLevel={noLevel}
      onStopIgnoring={onStopIgnoring}
      label="Word level"
      ignore={WORD_IGNORE}
      onChoose={(chosen) => giveWordLevel(chosen, level)}
      step={step}
    />
  );
}

/** The level the open word wears, kept up with every change to the vocabulary. */
export function useWordLevel(word: string): Level {
  const [, redraw] = useState(0);
  // Drawn again once subscribed too: a level given between the first draw and the subscription (the first click that
  // marks a word and opens its card) was missed, and the card said Unknown beside a Learning word (red team 21 Dec, L2).
  useEffect(() => {
    const stop = vocabulary.subscribe(() => redraw((n) => n + 1));
    redraw((n) => n + 1);
    return stop;
  }, []);
  return levelHere(language.value, word);
}

/**
 * A level pressed in the open word's panel. Unknown puts a word back as it was, a correction: the panel stays on it.
 * Pressed on a word that is already Unknown it changes nothing, so it moves on as every other level does: the level a
 * word has, pressed again, keeps it and goes to the next word (ergonomics round, 9 Dec: the level row is where the thumb
 * already is).
 */
export function giveWordLevel(chosen: Level, current: Level): void {
  markWith(chosen, marksMoveOn(chosen, current), 'button');
}

/** A step of its own in the panel (Fix from the low word panel): the way back, named on the button and to a screen reader. */
export interface PanelStep {
  label: string;
  name: string;
  onBack(): void;
}

/** A word's Ignore, beside its levels (R18 Q7): the I key does the same. */
export const WORD_IGNORE: BandIgnore = { onIgnore: toggleName };

/**
 * The bottom band of a word's or a phrase's panel (stories R5 and R12): the level buttons (none pressed for a phrase
 * not saved yet), and ‹ Close ›.
 */
export function PanelBand(props: {
  level: Level | null;
  marks: boolean;
  /** Said in the level row's place when the word takes no level (a name, a grammar word). */
  noLevel?: string | null;
  /** For a word the reader ignored: Stop ignoring, beside the line that says so (it was on the Fix list until 10 Dec). */
  onStopIgnoring?: (() => void) | null;
  label: string;
  onChoose(level: Level): void;
  ignore?: BandIgnore;
  /** A step of its own (Fix): no levels, "‹ Back" where ‹ and Next word are, and Close where it is for the word (Ane, 10 and 18 Dec). */
  step?: PanelStep | null | undefined;
}) {
  const { level, marks, noLevel, onStopIgnoring, label, onChoose, ignore, step } = props;
  const stepping = step !== null && step !== undefined;
  // On a phone's sheet Ignore stands beside Next word, in the place the row keeps free across from ‹ (Ane, 9 Dec): the
  // level row then holds the levels only. Not one step in (Fix), whose row has no room for it, nor in vertical text,
  // whose step buttons name their words.
  const ignoreBeside = ignore !== undefined && asSheet() && !panelStepBack.value && !stepping && reader.vertical?.value !== true;
  return (
    <div class={stepping ? 'hl-popup-controls word-panel-controls' : 'hl-popup-controls word-panel-controls word-panel-controls-low'}>
      <div class="word-panel-band">
        {!stepping && (
          <LevelRow level={level} marks={marks} noLevel={noLevel} onStopIgnoring={onStopIgnoring} label={label} onChoose={onChoose} ignore={ignoreBeside ? undefined : ignore} />
        )}
        {/* The level row names the chosen level on its own line (LevelBand), which took the place of the key line
            (Unknown: new · Learning: practising · ...) when the row became colour samples (Ane, 6 Dec, Row 3). */}
        <PanelNav ignore={ignoreBeside ? { ...ignore, disabled: !marks } : undefined} step={step} />
      </div>
    </div>
  );
}

/** The level buttons, or for a word that takes no level the line that says why, with the way to stop ignoring it. */
export function LevelRow({ level, marks, noLevel, onStopIgnoring, label, onChoose, ignore, names }: {
  level: Level | null;
  marks: boolean;
  noLevel?: string | null | undefined;
  onStopIgnoring?: (() => void) | null | undefined;
  label: string;
  onChoose(level: Level): void;
  ignore?: BandIgnore | undefined;
  /** Whether the buttons say the names of the levels, where the reader has chosen it for this panel. */
  names?: boolean | undefined;
}) {
  return (
    <div class={marks ? 'word-panel-levels' : 'word-panel-levels word-panel-levels-none'}>
      {/* Out of reach while the word takes no level; the line in their place (and its Stop ignoring) is not. */}
      <div inert={!marks}>
        <LevelBand current={level} label={label} onChoose={onChoose} ignore={ignore} names={names} />
      </div>
      {!marks && noLevel && (
        <p class="word-panel-no-level">
          {noLevel}
          {onStopIgnoring && (
            <button type="button" class="panel-button word-panel-stop-ignoring" aria-keyshortcuts={ACTION_KEYS.ignore} onClick={onStopIgnoring}>
              Stop ignoring
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * ‹ Close ›: the previous and next marked word, each with its key, and Close between them (on a phone's sheet: ‹ and a wide
 * Next word in one row, Close under them; ergonomics round, 9 Dec). In vertical text the next
 * word is down the column (story VR3): "˄ 朝 | Close | 毎日 ˅", each button naming the word it goes to.
 */
export function PanelNav({ ignore, step: own }: { ignore?: (BandIgnore & { disabled: boolean }) | undefined; step?: PanelStep | null | undefined } = {}) {
  const vertical = reader.vertical?.value === true;
  // A Fix tool's step, inside the panel's own step (Fix from the low panel): the tool's way back comes first.
  const step = panelStepBack.value ?? own ?? null;
  // One step in (a Fix tool): its way back and Close, laid on the word's own row of moves so that nothing lands under the
  // finger that is not what it pressed (Ane's rule, 18 Dec: "‹ Back" beside Close put Close under the finger once Back
  // had gone back). Close keeps its place on every step; Back takes the place of ‹ and Next word, which the word's row
  // has there. On a computer's card Back is the ‹ in the place of the ‹ arrow, named in its title.
  if (step) {
    const sheet = asSheet();
    const rtl = !vertical && reader.rtl?.value === true;
    const atEnd = vertical ? false : sheet ? (readingHand.value === 'left') !== rtl : rtl;
    const classes = ['hl-popup-moves', 'panel-nav', 'panel-nav-step', atEnd && 'panel-nav-step-end'].filter(Boolean).join(' ');
    return (
      <div class={classes} role="group" aria-label="Back or close">
        <button type="button" class="panel-nav-back" aria-label={step.name} title={sheet ? undefined : step.name} onClick={step.onBack}>
          <Icon name="chevron-left" size={18} />
          {sheet && step.label}
        </button>
        <CloseButton keys={!sheet} />
      </div>
    );
  }
  // A right-to-left book reads on to the left, as its ← key, its swipes and its "← Next chapter" do: the row is mirrored,
  // Next word on the left pointing left (motion.css point 3: the next comes from the end of the line).
  const rtl = !vertical && reader.rtl?.value === true;
  // The phone's sheet leaves the keys out: they never show on a touch screen, and they would join the buttons' names.
  const keys = !asSheet();
  // Next and Previous going to every word (M): named for a screen reader and the tests; the setting says it.
  const every = stopAtKnown.value;
  const back = <PreviousWordButton vertical={vertical} rtl={rtl} keys={keys} />;
  const next = <NextWordButton onNext={() => stepWord(1)} keys={keys} rtl={rtl} vertical={vertical} reaches={vertical ? <StepWord dir={1} /> : undefined} />;
  const close = <CloseButton keys={keys} />;
  // On a phone's sheet the row stands in two (ergonomics round, 9 Dec): Next word wide in the middle, where a right or a
  // left thumb sweeps without bending, ‹ at the end away from the holding thumb, and Close under them. Held in the left
  // hand, ‹ moves to the right end (story LP7). A laptop's card keeps ‹ Close › in one row (level-band.css).
  const classes = ['hl-popup-moves', 'panel-nav', 'panel-nav-words', vertical && 'panel-nav-vertical', readingHand.value === 'left' && 'panel-nav-left-hand'].filter(Boolean).join(' ');
  return (
    <div class={classes} role="group" aria-label={every ? 'Step through every word' : 'Step through words'} data-stops={every ? 'every' : undefined} dir={rtl ? 'rtl' : undefined}>
      {back}
      {next}
      {ignore && <IgnoreButton ignore={ignore} keys={false} disabled={ignore.disabled} class="panel-nav-ignore" />}
      {close}
    </div>
  );
}

/** The word before, on an arrow. In vertical text the arrow points up the column. `names`: it says the word it goes to. */
export function PreviousWordButton({ vertical, rtl, keys, names = vertical }: { vertical: boolean; rtl: boolean; keys: boolean; names?: boolean }) {
  return (
    <button type="button" class="hl-popup-move panel-nav-arrow panel-nav-prev" aria-label="Previous word" title={`Previous word (${ACTION_KEYS.previous})`} aria-keyshortcuts={ACTION_KEYS.previous} onClick={() => stepWord(-1)}>
      <Icon name={vertical ? 'chevron-up' : rtl ? 'chevron-right' : 'chevron-left'} size={20} />
      {names && <StepWord dir={-1} />}
      {/* Its key, where a keyboard is likely (key chips hide on touch screens): readers with a mouse did not know
          N and P stepped, which only Help listed (ergonomics round, 9 Dec). */}
      {keys && (
        <kbd class="key-chip panel-nav-key" aria-hidden="true">
          {ACTION_KEYS.previous}
        </kbd>
      )}
    </button>
  );
}

/** Close, with its key where a keyboard is likely, as the arrows show theirs (Ane, 18 Dec: "a hint of esc on the close button"). */
export function CloseButton({ keys, icon = false }: { keys: boolean; icon?: boolean }) {
  return (
    <button type="button" class="panel-nav-close" title={`Close (${ACTION_KEYS.close})`} aria-keyshortcuts={ACTION_KEYS.close} onClick={closePopup}>
      {icon && <Icon name="close" />}
      Close
      {keys && (
        <kbd class="key-chip panel-nav-key" aria-hidden="true">
          {keyLabel('close')}
        </kbd>
      )}
    </button>
  );
}

/**
 * Next word, as the word panel draws it: on a phone's sheet a wide button named "Next word" with its arrow, in the
 * middle of its row (.panel-nav-words); on a laptop's card the › arrow with its key, N. Give levels in Sort uses the
 * same button for its next word (Ane, 10 Dec: "same as in the word panel"). `reaches`: the word it
 * goes to, in place of the name, as in vertical text, where the arrow points down; `dataKey`: the key a screen's own key handler presses it
 * for.
 */
export function NextWordButton({ onNext, keys, rtl = false, vertical = false, reaches, dataKey }: { onNext(): void; keys: boolean; rtl?: boolean; vertical?: boolean; reaches?: JSX.Element | undefined; dataKey?: string }) {
  return (
    <button type="button" class="hl-popup-move panel-nav-arrow panel-nav-next" aria-label="Next word" title={`Next word (${ACTION_KEYS.next})`} aria-keyshortcuts={ACTION_KEYS.next} data-key={dataKey} onClick={onNext}>
      {keys && (
        <kbd class="key-chip panel-nav-key" aria-hidden="true">
          {ACTION_KEYS.next}
        </kbd>
      )}
      {reaches ?? (
        <span class="panel-nav-next-label" aria-hidden="true">
          Next word
        </span>
      )}
      <Icon name={vertical ? 'chevron-down' : rtl ? 'chevron-left' : 'chevron-right'} size={20} />
    </button>
  );
}

/** The word a step button goes to, in the book's face, so that the arrow reads as "this word", not "lower the panel" (VR3). */
export function StepWord({ dir }: { dir: 1 | -1 }) {
  const word = wordAStepReaches(dir);
  return word ? (
    <span class="panel-nav-word book-lang" lang={language.value} aria-hidden="true">
      {word}
    </span>
  ) : null;
}
