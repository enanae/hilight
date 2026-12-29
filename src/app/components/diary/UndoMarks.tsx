/**
 * "Undo the marks from this session" (story RD3): pressed, the same place asks
 * first, naming the words it will set back, with "Undo them" and "Keep them"
 * where the button was. Used on a sitting's page in the diary and in the
 * chapter end's "This sitting".
 */
import type { JSX } from 'preact';
import { whileWorking } from '../../while-working';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sittingMarks, type Sitting } from '../../../diary/sittings';
import { vocabulary } from '../../../vocab/vocabulary';
import { undoSittingMarks } from '../../diary';
import { formatCount } from '../../format';
import { showError } from '../../state';
import { listOf } from '../LevelMark';

/** How many words the question names before "and N more". */
const NAMED = 5;

/** The buttons' classes: the app's, or the chapter end's inside the book (book-theme.css). */
const LOOKS = {
  app: { button: 'btn btn-secondary', primary: 'btn btn-primary', pair: 'diary-undo-answers', ask: 'diary-undo-ask', said: 'diary-undo-said' },
  book: { button: 'hl-end-button', primary: 'hl-end-button hl-end-primary', pair: 'hl-end-pair', ask: 'hl-diary-ask', said: 'hl-end-legend' },
};

export function UndoMarks({
  sitting,
  look = 'app',
  label = 'Undo the marks from this session',
  onAsking,
  onUndo,
}: {
  sitting: Sitting;
  look?: keyof typeof LOOKS;
  /** The button's words: the chapter end names how many words it takes back ("Undo 3 words"). */
  label?: string;
  /** Told whether the question is open (a hook, called on every render): the chapter end's other main buttons give way. */
  onAsking?(asking: boolean): void;
  /** Told that the marks are about to be taken back (true), and when that failed (false). */
  onUndo?(undone: boolean): void;
}): JSX.Element | null {
  const c = LOOKS[look];
  const [asking, setAsking] = useState(false);
  onAsking?.(asking);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  // Focus follows the question and its answer, never the first drawing, as Mark them Known's does (chapter-end.tsx):
  // the button pressed goes, and focus left on <body> sent a keyboard reader back to the top (edge paths, readers).
  const button = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const said = useRef<HTMLParagraphElement>(null);
  const drawn = useRef(false);
  useEffect(() => {
    if (drawn.current) (done !== null ? said : asking ? keep : button).current?.focus({ preventScroll: true });
    drawn.current = true;
  }, [asking, done]);
  // Counted as the undo counts them (sittingMarks): each word once under the word whose level it shows, the words
  // marked all at once said apart.
  const { oneByOne, allAtOnce } = sittingMarks(sitting, (word) => vocabulary.levelWord(sitting.language, word));
  const total = oneByOne.length + allAtOnce.length;
  // What was done shows until there are marks to undo again.
  if (done !== null && total === 0) return <p ref={said} class={c.said} role="status" tabIndex={-1}>{done === 0 ? 'There is nothing to undo. Those words were changed again after this reading session.' : `${formatCount(done)} ${done === 1 ? 'word was' : 'words were'} set back to their earlier levels.`}</p>;
  if (total === 0) return null;
  if (!asking) {
    return (
      <button ref={button} type="button" class={`${c.button} diary-undo`} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  const named = oneByOne.length > NAMED ? [...oneByOne.slice(0, NAMED), `${formatCount(oneByOne.length - NAMED)} more`] : [...oneByOne];
  if (allAtOnce.length > 0) named.push(`the ${formatCount(allAtOnce.length)} ${allAtOnce.length === 1 ? 'word' : 'words'} marked all at once`);
  const undo = async () => {
    setBusy(true);
    onUndo?.(true);
    try {
      setDone(await undoSittingMarks(sitting.id));
    } catch {
      onUndo?.(false);
      showError('Could not undo those marks. Please try again.');
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };
  return (
    <div class={c.ask} role="group" aria-label="Undo the marks from this session">
      <p lang={sitting.language}>
        Set {listOf(named)} back to {total === 1 ? 'the level it had' : 'the levels they had'} before?
      </p>
      <div class={c.pair}>
        <button ref={keep} type="button" class={c.button} disabled={busy} onClick={() => setAsking(false)}>
          Keep them
        </button>
        <button type="button" class={c.primary} disabled={busy} onClick={whileWorking(() => undo())}>
          Undo them
        </button>
      </div>
    </div>
  );
}
