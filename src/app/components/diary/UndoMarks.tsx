/**
 * "Undo the marks from this session" (story RD3): pressed, the same place asks
 * first, naming the words it will set back, with "Undo them" and "Keep them"
 * where the button was. Used on a sitting's page in the diary and in the
 * chapter end's "This sitting".
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { marksOf, type Sitting } from '../../../diary/sittings';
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
}: {
  sitting: Sitting;
  look?: keyof typeof LOOKS;
  /** The button's words: the chapter end names how many words it takes back ("Undo 3 words"). */
  label?: string;
  /** Told whether the question is open (a hook, called on every render): the chapter end's other main buttons give way. */
  onAsking?(asking: boolean): void;
}): JSX.Element | null {
  const c = LOOKS[look];
  const [asking, setAsking] = useState(false);
  onAsking?.(asking);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const marks = marksOf(sitting);
  if (done !== null) return <p class={c.said} role="status">{done === 0 ? 'Nothing to undo: those words were changed again since.' : `${formatCount(done)} ${done === 1 ? 'word' : 'words'} set back to their earlier levels.`}</p>;
  if (marks.length === 0) return null;
  if (!asking) {
    return (
      <button type="button" class={`${c.button} diary-undo`} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  const words = marks.map((m) => m.word);
  const named = words.length > NAMED ? [...words.slice(0, NAMED), `${words.length - NAMED} more`] : words;
  const undo = async () => {
    setBusy(true);
    try {
      setDone(await undoSittingMarks(sitting.id));
    } catch {
      showError('Could not undo those marks. Please try again.');
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };
  return (
    <div class={c.ask} role="group" aria-label="Undo the marks from this session">
      <p lang={sitting.language}>
        Set {listOf(named)} back to {words.length === 1 ? 'the level it had' : 'the levels they had'} before?
      </p>
      <div class={c.pair}>
        <button type="button" class={c.button} disabled={busy} onClick={() => setAsking(false)}>
          Keep them
        </button>
        <button type="button" class={c.primary} disabled={busy} onClick={() => void undo()}>
          Undo them
        </button>
      </div>
    </div>
  );
}
