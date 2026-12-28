/**
 * The buttons of a word's low panel: HiLight's own band, or the rows the reader has put together (Ane, 27 Dec 2026).
 * The rows from the levels, the moves or Close on stand on the panel's foot, as the band does.
 */
import type { JSX } from 'preact';
import { hasOnlyIcons, rowsByPlace, type PanelArrangement, type PanelButton } from '../../../../word-panel/arrangement';
import { reader } from '../../../book-reader';
import { ownArrangement } from '../../../own-word-panel';
import { language } from '../../../state';
import { stepWord, stopAtKnown } from '../../../word-mode';
import { readingHand } from '../../../word-sheet';
import { asSheet } from '../../popup-place';
import { giveWordLevel, LevelRow, NextWordButton, PanelControls, PreviousWordButton, StepWord, useWordLevel } from '../PanelControls';
import { ownSizes } from './own-look';
import { SingleButton } from './SingleButton';

interface WordControls {
  word: string;
  /** The word as printed, which Listen says. */
  say: string;
  /** Whether the word takes a level; `noLevel` says why where it takes none. */
  marks: boolean;
  noLevel: string | null;
  onStopIgnoring: (() => void) | null;
  /** Just before something opens (see SingleButton). */
  onHold(): void;
}

export function LowControls(props: WordControls): JSX.Element {
  const own = ownArrangement(language.value);
  if (own) return <OwnControls {...props} own={own} />;
  const { word, marks, noLevel, onStopIgnoring } = props;
  return <PanelControls word={word} marks={marks} noLevel={noLevel} onStopIgnoring={onStopIgnoring} />;
}

function OwnControls({ own, ...word }: WordControls & { own: PanelArrangement }): JSX.Element {
  const { above, foot } = rowsByPlace(own);
  const rows = (some: PanelArrangement['rows']) => some.map((row, i) => <OwnRow key={i} row={row} {...word} />);
  return (
    <>
      {above.length > 0 && <div class={`hl-popup-controls own-panel-rows ${ownSizes(own)}`}>{rows(above)}</div>}
      <div class={`hl-popup-controls word-panel-controls word-panel-controls-low ${ownSizes(own)}`}>
        <div class="word-panel-band own-panel-rows">{rows(foot)}</div>
      </div>
    </>
  );
}

/** Icons alone do not fill a row: they stand at its start, in its centre and at its end, as the reader has put them. */
function OwnRow({ row, ...word }: WordControls & { row: readonly PanelButton[] }): JSX.Element {
  const rtl = reader.vertical?.value !== true && reader.rtl?.value === true;
  const draw = (some: readonly PanelButton[]) => some.map((button) => <OwnButton key={button.id} button={button} {...word} />);
  if (!hasOnlyIcons(row)) return <div class="own-panel-row" dir={rtl ? 'rtl' : undefined}>{draw(row)}</div>;
  return (
    <div class="own-panel-row own-panel-row-icons">
      {([undefined, 'start', 'end'] as const).map((side) => (
        <span key={side ?? 'centre'} class={`own-panel-side own-panel-side-${side ?? 'centre'}`}>
          {draw(row.filter((button) => button.side === side))}
        </span>
      ))}
    </div>
  );
}

function OwnButton({ button: { id, look }, ...props }: WordControls & { button: PanelButton }): JSX.Element {
  const { word, say, marks, noLevel, onStopIgnoring, onHold } = props;
  const level = useWordLevel(word);
  if (id === 'moves') return <OwnMoves named={look !== 'icon'} />;
  if (id !== 'levels') return <SingleButton id={id} look={look} say={say} onHold={onHold} />;
  return (
    <div class="own-levels">
      <LevelRow level={level} marks={marks} noLevel={noLevel} onStopIgnoring={onStopIgnoring} label="Word level" onChoose={(chosen) => giveWordLevel(chosen, level)} names={look === 'icon' ? false : undefined} />
    </div>
  );
}

/** Previous and Next, always side by side (Ane, 27 Dec): held in the left hand, the arrow back stands at the right. */
function OwnMoves({ named }: { named: boolean }): JSX.Element {
  const vertical = reader.vertical?.value === true;
  const rtl = !vertical && reader.rtl?.value === true;
  const keys = !asSheet();
  const every = stopAtKnown.value;
  const classes = ['panel-nav', 'own-moves', named && 'own-moves-named', readingHand.value === 'left' && 'own-moves-left-hand'].filter(Boolean).join(' ');
  return (
    <div class={classes} role="group" aria-label={every ? 'Step through every word' : 'Step through words'} data-stops={every ? 'every' : undefined} dir={rtl ? 'rtl' : undefined}>
      <PreviousWordButton vertical={vertical} rtl={rtl} keys={keys} />
      <NextWordButton onNext={() => stepWord(1)} keys={keys} rtl={rtl} reaches={vertical ? <StepWord dir={1} /> : undefined} />
    </div>
  );
}
