/** More examples in a marked phrase's panel (Ane, 26 Dec 2026): other sentences of the open book with the phrase, each with its English. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { patternPiecesIn, type PhrasePlace } from '../../../phrases/also-seen';
import type { SavedPhrase } from '../../../phrases/db';
import { forms } from '../../../phrases/forms';
import { goodExamples, nearestFirst } from '../../../phrases/other-examples';
import { prepareAnalyserWords } from '../../../text/analysers';
import { tidyExample } from '../../../text/examples';
import type { SentencePiece } from '../../../translate/marked';
import { visibleArea } from '../../visible-area';
import { reader } from '../../book-reader';
import { savedPattern } from '../../marked-phrase';
import { shownPhrase } from '../../phrase-selection';
import { asSheet, GAP, neededHeight, roomBetweenBars } from '../popup-place';
import { EnglishText, MarkedText } from './MarkedPhraseLines';
import type { InEnglish } from './use-in-english';

/** Two sentences show how a phrase changes; more would cover the page. */
const MOST_EXAMPLES = 2;
/** Fewer lines of the book than this left above the panel, and one example is shown. */
const LEAST_LINES_OF_BOOK = 3;

/** An example's sentence, cut where the phrase's own words are. */
export type Example = readonly SentencePiece[];

/** Sentences for More examples, found after the panel has drawn; null until then, [] when the book has none. */
export function useExamples(row: SavedPhrase | null, places: readonly PhrasePlace[] | null, sentence: string, lang: string): readonly Example[] | null {
  const [found, setFound] = useState<{ places: readonly PhrasePlace[]; sentence: string; examples: Example[] } | null>(null);
  useEffect(() => {
    if (!row || !places) return;
    const controller = new AbortController();
    void (async () => {
      const good = await goodExamples(nearestFirst(places, { sentence, sectionIndex: reader.sectionIndex.peek() }), lang, MOST_EXAMPLES, controller.signal);
      if (!good) return;
      // A sentence read by itself is split into words anew (他的|床|太短|了 before the language's word splitter has seen it).
      await prepareAnalyserWords(lang, good.map((place) => place.sentence)).catch(() => undefined);
      if (!controller.signal.aborted) setFound({ places, sentence, examples: good.map((place) => exampleOf(place, row, lang)) });
    })();
    return () => controller.abort();
  }, [row?.id, places, sentence, lang]);
  return found?.places === places && found.sentence === sentence ? found.examples : null;
}

function exampleOf(place: PhrasePlace, row: SavedPhrase, lang: string): Example {
  const { sentence, start, end } = place;
  const cut = savedPattern(row) ? patternPiecesIn(sentence, lang, row, (word) => forms.formOf(lang, word), (printed) => forms.candidates(lang, printed)) : null;
  return tidied(cut ?? [
    { text: sentence.slice(0, start), own: false },
    { text: sentence.slice(start, end), own: true },
    { text: sentence.slice(end), own: false },
  ]);
}

/** The pieces without the quotation mark at either end that belongs to a longer quotation (tidyExample). */
function tidied(pieces: Example): Example {
  const whole = pieces.map(({ text }) => text).join('');
  const tidy = tidyExample(whole);
  const from = whole.indexOf(tidy);
  const to = from + tidy.length;
  let at = 0;
  return pieces.flatMap(({ text, own }) => {
    const kept = text.slice(Math.max(0, from - at), Math.max(0, to - at));
    at += text.length;
    return kept ? [{ text: kept, own }] : [];
  });
}

export function MoreExamples({ id, examples, english, level, lang, onResize }: { id?: string; examples: readonly Example[]; english: readonly (InEnglish | null)[]; level: SavedPhrase['level'] | null; lang: string; onResize(): void }) {
  const list = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(examples.length);
  useLayoutEffect(() => setShown(examples.length), [examples]);
  useLayoutEffect(() => {
    if (shown > 1 && !hasRoom(list.current)) setShown(1);
    else onResize();
  }, [examples, shown]);
  const cards = useMemo(() => examples.slice(0, shown), [examples, shown]);
  return (
    <div id={id} ref={list} class="marked-phrase-examples">
      {cards.map((pieces, i) => (
        <div key={i} class="marked-phrase-example">
          <p class="marked-phrase-example-sentence book-lang" lang={lang} dir="auto">
            <MarkedText pieces={pieces} level={level} lang={lang} pinyin={false} />
          </p>
          {english[i] && (
            <p class="marked-phrase-example-english">
              <EnglishText english={english[i]} />
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Whether the panel can be as tall as it now has to be: with a few lines of the book left beside it, and, for a
 * laptop's card above its word, with the room to grow upwards.
 */
function hasRoom(inPanel: HTMLElement | null): boolean {
  const panel = inPanel?.closest<HTMLElement>('.hl-popup');
  const body = panel?.querySelector<HTMLElement>('.hl-popup-body');
  const word = shownPhrase()?.words[0];
  if (!panel || !body || !word) return true;
  const room = roomBetweenBars(visibleArea());
  const line = parseFloat(getComputedStyle(word).lineHeight) || parseFloat(getComputedStyle(word).fontSize) * 1.5;
  const needed = neededHeight(panel, body, false);
  const { bottom } = panel.getBoundingClientRect();
  if (!asSheet() && bottom <= word.getBoundingClientRect().top && needed > bottom - room.top - GAP) return false;
  return room.bottom - room.top - needed >= LEAST_LINES_OF_BOOK * line;
}
