/**
 * Under "This book is in": after the reader corrected the book's language, the question whether the words they marked
 * in it go too, and then what was done, with Undo until Settings is left (red team 21 Dec 2026, F3; settled by reader
 * and expert interviews, 22 Dec). Shown in place, never as a dialog or a message that times out.
 */
import type { JSX } from 'preact';
import { whileWorking } from '../../while-working';
import { useEffect, useState } from 'preact/hooks';
import { bookWordsAnswer, bookWordsQuestion, countOf, forgetBookWordsAnswer, keepBookWords, moveBookWords } from '../../book-words-move';
import { language, languageName } from '../../state';

/** Past this many words, they are behind "Show the N words" rather than counted alone. */
const LISTED_AT_ONCE = 10;

export function BookWordsQuestion(): JSX.Element | null {
  const asked = bookWordsQuestion.value;
  const answer = bookWordsAnswer.value;
  const [listed, setListed] = useState(false);
  // Undo lasts until Settings is left.
  useEffect(() => forgetBookWordsAnswer, []);
  if (answer) {
    return (
      <div class="book-words" role="status">
        <p class="ink-note">{answer.said}</p>
        {answer.undo && (
          <button type="button" class="btn-secondary" onClick={whileWorking(() => answer.undo?.())}>
            Undo
          </button>
        )}
      </div>
    );
  }
  if (!asked || asked.to !== language.value) return null;
  const from = languageName(asked.from);
  const to = languageName(asked.to);
  const one = asked.words.length + asked.phrases.length === 1;
  const marked = asked.phrases.length === 0 ? `You marked ${countOf(asked)}` : asked.words.length === 0 ? `You saved ${countOf(asked)}` : `You marked ${countOf({ words: asked.words, phrases: [] })} and saved ${countOf({ words: [], phrases: asked.phrases })}`;
  return (
    <div class="book-words" role="group" aria-label="Words marked in this book">
      <p class="ink-note">
        {marked} in this book while it was set to {from}. Move {one ? 'it' : 'them'} to {to}?
      </p>
      <Extra shared={asked.shared} there={asked.there} from={from} to={to} />
      {asked.words.length > LISTED_AT_ONCE && (
        <button type="button" class="btn-secondary btn-small" aria-expanded={listed} onClick={() => setListed(!listed)}>
          Show the {asked.words.length} words
        </button>
      )}
      {listed && <p class="ink-note book-words-list">{asked.words.join(', ')}</p>}
      <div class="book-words-buttons">
        <button type="button" class="btn-primary" onClick={whileWorking(() => moveBookWords(to, from))}>
          Move {one ? 'it' : 'them'}
        </button>
        <button type="button" class="btn-secondary" onClick={() => keepBookWords(from)}>
          Keep {one ? 'it' : 'them'} in {from}
        </button>
      </div>
    </div>
  );
}

/** At most one more sentence: the words kept in the old language too, or those already saved in the new one, whichever are more. */
function Extra({ shared, there, from, to }: { shared: string[]; there: string[]; from: string; to: string }): JSX.Element | null {
  if (shared.length === 0 && there.length === 0) return null;
  if (shared.length >= there.length) {
    const which = shared.length <= 2 ? shared.map((word) => `“${word}”`).join(' and ') : `${shared.length} of them`;
    return <p class="ink-note">HiLight will also keep {which} in your {from} words, because you saw {shared.length === 1 ? 'it' : 'them'} in your other {from} books too.</p>;
  }
  return (
    <p class="ink-note">
      You already have {there.length === 1 ? '1 of them' : `${there.length} of them`} in your {to} words. HiLight will keep the {there.length === 1 ? 'level' : 'levels'} you gave {there.length === 1 ? 'it' : 'them'} there.
    </p>
  );
}
