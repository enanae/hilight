import { analyserFor } from '../../text/analysers/index';
import { percentOf } from '../../percent';
import { reader } from '../book-reader';
import { analyserDownloaded, analyserStates, language, languageName, languagePackLoading } from '../state';
import { BookCover } from './BookCover';
import { cover } from '../cover';

/**
 * In the book's place while its language pack gets ready (Ane, 6 Dec): until the pack has split the book into words
 * and found their dictionary forms, marking or sorting them would be marking the wrong words. Follows the word list
 * question in the same place, with the book's cover: a bar with how far it has got, and the two steps, the current one
 * in bold, as a book's opening shows its steps (story O1).
 */
export function LanguagePackProgress() {
  const book = reader.book.value;
  // While the loading page is up, it names the pack itself (cover.ts): the book shows once the pack is ready.
  if (!book || !languagePackLoading.value || cover.value !== null) return null;
  const code = language.value;
  const state = analyserStates.value[code];
  const progress = state?.kind === 'loading' ? state.progress : 0;
  const info = analyserFor(code);
  const share = info?.downloadShare ?? 1;
  const downloading = progress < share;
  const kept = analyserDownloaded.value[code] === true;
  const name = languageName(code);
  const percent = percentOf(progress);
  const steps = [kept ? 'Opening the language pack' : `Downloading the language pack (${Math.round(info?.sizeMb ?? 0)} MB)`, 'Finding the words and their dictionary forms'];
  return (
    <section class="word-list-question language-pack-progress" aria-label={`Getting the ${name} language pack ready`}>
      <BookCover title={book.title} author={book.author} language={code} size="large" />
      <h2 class="word-list-lead">Getting the {name} language pack ready</h2>
      <div class="language-pack-bar" role="progressbar" aria-label={`${name} language pack`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <b style={{ transform: `scaleX(${progress})` }} />
      </div>
      <ol class="hl-opening-steps">
        {steps.map((step, i) => {
          const now = downloading ? i === 0 : i === 1;
          const done = !downloading && i === 0;
          return (
            <li key={step} class={done ? 'done' : now ? 'now' : undefined} aria-current={now ? 'step' : undefined}>
              {step}
            </li>
          );
        })}
      </ol>
      <p class="word-list-note">The book is opened when this is done.</p>
    </section>
  );
}
