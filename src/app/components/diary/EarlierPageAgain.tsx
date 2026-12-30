/**
 * An earlier page read again (Ane, 28 Dec 2026, version 28): the text with nothing marked, so that the reader finds out
 * for themselves whether it has become easier. A word pressed shows its definition under the page. "Show what I looked
 * up" underlines the words looked up the first time, and names those looked up now.
 */
import { signal } from '@preact/signals';
import { Fragment, type JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PagePiece } from '../../../diary/earlier-page';
import { dateSaid } from '../../../diary/then-levels';
import { bookText } from '../../../text/script';
import { isOnline } from '../../../dictionary/network';
import { pageAfter, readingAgain, type EarlierPage } from '../../earlier-page';
import { pointsWithMouse } from '../../input-modality';
import { openVocabularyAt } from '../../state';
import { OpenInVocabulary } from '../word-panel/LowButtons';
import { useShortDefinition } from '../word-panel/use-short-definition';
import { WhyThisPage } from './WhyThisPage';
import { WaitWords } from '../WaitWords';

type PageWord = PagePiece & { word: string };

const isWord = (piece: PagePiece): piece is PageWord => piece.word !== undefined;

/** The word whose definition is shown under the page. */
const pressed = signal<PageWord | null>(null);

export function EarlierPageAgain({ page }: { page: EarlierPage }): JSX.Element {
  const { sitting, paragraphs, lookedUp } = page;
  const [shown, setShown] = useState(false);
  const [today, setToday] = useState<readonly PageWord[]>([]);
  const next = useNextPage(page);
  const top = useRef<HTMLDivElement>(null);
  // Another page starts at its beginning, not where the reader had scrolled to in the one before.
  useLayoutEffect(() => top.current?.closest('.frame-body')?.scrollTo(0, 0), []);
  useEffect(() => () => void (pressed.value = null), []);
  const press = (piece: PageWord) => {
    pressed.value = pressed.value === piece ? null : piece;
    if (!today.some(({ word }) => word === piece.word)) setToday([...today, piece]);
  };
  return (
    <div class="diary diary-again" ref={top}>
      <h3 class="diary-day-head">Read an earlier page again</h3>
      <WhyThisPage sitting={sitting} />
      <div class="diary-again-text book-lang" {...bookText(sitting.language)}>
        {paragraphs.map((pieces, i) => (
          <p key={i}>{pieces.map((piece, j) => (isWord(piece) ? <Word key={j} piece={piece} underlined={shown && lookedUp.has(piece.word)} onPress={press} /> : piece.text))}</p>
        ))}
      </div>
      <div class="diary-again-buttons">
        <button type="button" class="btn btn-secondary" onClick={() => setShown(!shown)}>
          {shown ? 'Hide' : 'Show'} what I looked up
        </button>
        {next && (
          <button type="button" class="btn btn-secondary" onClick={() => (readingAgain.value = { ...readingAgain.value!, page: next })}>
            Another page
          </button>
        )}
      </div>
      <p class="diary-again-said" aria-live="polite">
        {shown && (
          <>
            The underlined words are the ones you looked up on {dateSaid(sitting.start)}.<LookedUpToday words={today} language={sitting.language} />
          </>
        )}
      </p>
    </div>
  );
}

/** The page "Another page" goes to, found ahead so that the press shows it at once; null while there is none. */
function useNextPage(page: EarlierPage): EarlierPage | null {
  const [next, setNext] = useState<EarlierPage | null>(null);
  useEffect(() => {
    let current = true;
    void pageAfter(readingAgain.peek()?.sittings ?? [], page.sitting).then((found) => current && setNext(found === page ? null : found));
    return () => {
      current = false;
    };
  }, [page]);
  return next;
}

function Word({ piece, underlined, onPress }: { piece: PageWord; underlined: boolean; onPress(piece: PageWord): void }): JSX.Element {
  const press = () => onPress(piece);
  const classes = ['diary-again-word', underlined && 'was-looked-up', pressed.value === piece && 'is-pressed'].filter(Boolean).join(' ');
  return (
    <span
      role="button"
      tabIndex={0}
      class={classes}
      onClick={press}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        press();
      }}
    >
      {piece.text}
    </span>
  );
}

/** " Today you looked up llave, tapa and cuidado." */
function LookedUpToday({ words, language }: { words: readonly PageWord[]; language: string }): JSX.Element | null {
  if (words.length === 0) return null;
  const between = (i: number) => (i === 0 ? '' : i === words.length - 1 ? ' and ' : ', ');
  return (
    <>
      {' Today you looked up '}
      {words.map(({ word, text }, i) => (
        <Fragment key={word}>
          {between(i)}
          <bdi class="book-lang" {...bookText(language)}>
            {text}
          </bdi>
        </Fragment>
      ))}
      .
    </>
  );
}

/** Under the page, in room that is always kept for it: the word pressed and its definition. */
export function PressedWordDefinition({ language }: { language: string }): JSX.Element {
  const piece = pressed.value;
  const definition = useShortDefinition(language, piece);
  return (
    <div class="diary-again-definition" aria-live="polite">
      {piece ? (
        <>
          <span>
            <b class="book-lang" {...bookText(language)}>
              {piece.text}
            </b>
            <span>{definition === null ? <WaitWords>Looking up…</WaitWords> : definition || (isOnline() ? 'No definition found.' : 'You are offline. Connect to the internet to see the definition.')}</span>
          </span>
          <OpenInVocabulary onPress={() => openVocabularyAt(piece.word)} />
        </>
      ) : (
        <span>{pointsWithMouse() ? 'Click' : 'Tap'} a word to see its definition.</span>
      )}
    </div>
  );
}
