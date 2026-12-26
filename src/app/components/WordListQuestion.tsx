import { useEffect, useId, useRef } from 'preact/hooks';
import { deviceHere } from '../../device-kind';
import { analyserFor } from '../../text/analysers/index';
import { wordListQuestion } from '../analysers';
import { lastInput } from '../input-modality';
import { analyserDownloaded, languageName } from '../state';
import { BookCover } from './BookCover';
import { Icon } from './Icon';

/** Why the language needs a word list, and what HiLight does with it. */
const WHY: Record<string, { why: string; to: string; without: string; example?: { printed: string; word: string; definition: string } }> = {
  ja: { why: 'Japanese has no spaces between words.', to: 'find where each word begins and ends', without: 'Without it, some words will be split in the wrong place.' },
  zh: { why: 'Chinese has no spaces between words.', to: 'find where each word begins and ends', without: 'Without it, some words will be split in the wrong place.' },
  ko: { why: 'In Korean, grammar endings are joined to the words.', to: 'take them apart, so that each word is looked up by its dictionary form', without: 'Without it, many verbs and adjectives will have no definition.', example: { printed: '자고 있어요', word: '자다', definition: 'to sleep' } },
};
export const START_WITH_IT = 'Download and start reading';
export const START_WITH_IT_KEPT = 'Start reading with it';
export const START_WITHOUT_IT = 'Start without it';
/** Named for the device in hand: an iPad read "an older phone" (red team 21 Dec, S-7). */
const olderDevice = (): string => `With the language pack, opening a long book may take longer on an older ${deviceHere().replace(/^this /u, '')}.`;

/**
 * The word list question as part of opening (story O3): the first Japanese, Chinese or Korean book asks before its
 * first page, in the page's place, with the book's cover. Asked once per language (analysers.ts); "Start without it"
 * uses the browser's own word splitting, which is rougher.
 */
export function WordListQuestion() {
  const question = wordListQuestion.value;
  const headingId = useId();
  const page = useRef<HTMLElement>(null);
  // Reached from the keyboard, the first answer takes focus; a tap or a click leaves it where it is.
  useEffect(() => {
    if (question && lastInput() === 'keyboard') page.current?.querySelector<HTMLElement>('.btn-primary')?.focus({ preventScroll: true });
  }, [question]);
  if (!question) return null;
  const info = analyserFor(question.language);
  const kept = analyserDownloaded.value[question.language] === true;
  const name = languageName(question.language);
  const { why, to, without, example } = WHY[question.language] ?? { why: `${name} is written without spaces between some words.`, to: 'find where each word begins and ends', without: 'Without it, some words will be split in the wrong place.' };
  const size = kept ? 'already on this device' : `a one-time download of about ${Math.round(info?.sizeMb ?? 0)} MB`;
  return (
    <section ref={page} class="word-list-question" aria-labelledby={headingId}>
      <BookCover title={question.title} author={question.author} language={question.language} size="large" />
      <h2 id={headingId} class="word-list-lead">
        This book is in {name}.
      </h2>
      <p class="word-list-why">
        {why} HiLight uses a language pack ({size}) to {to}.
      </p>
      {example && (
        <p class="word-list-example">
          <span lang={question.language}>{example.printed}</span>
          <Icon name="chevron-right" size={16} />
          <span lang={question.language}>{example.word}</span>
          <span>{example.definition}</span>
        </p>
      )}
      <p class="word-list-why">{without} You can download it later in Settings, under Language.</p>
      <p class="word-list-note">{olderDevice()}</p>
      <div class="word-list-actions">
        <button type="button" class="btn btn-primary" onClick={() => question.answer(true)}>
          {kept ? START_WITH_IT_KEPT : START_WITH_IT}
        </button>
        <button type="button" class="btn btn-secondary" onClick={() => question.answer(false)}>
          {START_WITHOUT_IT}
        </button>
      </div>
    </section>
  );
}
