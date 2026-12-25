import { useSignal } from '@preact/signals';
import { whileWorking } from '../while-working';
import { shelfFinished } from '../shelf';
import { useEffect, useId } from 'preact/hooks';
import { removeShelfBook, shelfBookFile, shelfBooks } from '../../vocab/db';
import { reader } from '../book-reader';
import { titleOf } from '../book-titles';
import { formatCount } from '../format';
import { FAILURE_TEXT, FULL_WITH_NO_BOOKS, openFailure, type OpenFailure } from '../open-failure';
import { BackTo } from './frame/FrameParts';
import { fileSize } from './OpeningPage';

export const CHOOSE_ANOTHER = 'Choose another file';
export const TRY_AGAIN = 'Try again';
const START_PAGE = 'Back to Home';

/** A stored book as the "no room" screen lists it. */
interface Stored {
  id: string;
  title: string;
  finished: boolean;
  size: number;
}

/** The line under the file's name: its size, or what is in it ("Copy-protected (DRM)", "212 pictures, no text"). */
function fileNote(failure: OpenFailure): string {
  if (failure.cause === 'locked') return 'Copy-protected (DRM)';
  if (failure.cause === 'pictures') return `${formatCount(failure.pictures ?? 0)} ${failure.pictures === 1 ? 'picture' : 'pictures'}, no text`;
  return fileSize(failure.file.size);
}

/**
 * Failures that name the cause (story O4): one screen in the page's place, with a heading naming the cause, the file
 * (its name, a badge of its type, its size), what is wrong in plain words and the next step in smaller text, then the
 * buttons at the bottom. "Choose another file" is the main button, in the same place for every cause; for no room it
 * is "Try again", and the stored books are listed with their sizes, finished ones first, each with Remove (their
 * words stay). "Back to <the open book>" sits under it when a book is open; with none, "Back to the start page".
 */
export function OpenFailurePage({ onChooseFile }: { onChooseFile(): void }) {
  const failure = openFailure.value;
  const headingId = useId();
  const stored = useSignal<Stored[] | null>(null);
  const full = failure?.cause === 'full';

  async function listStored(): Promise<void> {
    const books = await shelfBooks().catch(() => []);
    const sized = await Promise.all(
      books.map(async (b) => ({ id: b.id, title: b.title, finished: shelfFinished(b), size: (await shelfBookFile(b.id).catch(() => null))?.size ?? 0 })),
    );
    stored.value = sized.sort((a, b) => Number(b.finished) - Number(a.finished));
  }
  useEffect(() => {
    if (full) void listStored();
  }, [full]);

  if (!failure) return null;
  // With no book kept to remove, the advice is to make room on the device itself.
  const noBooks = full && stored.value?.length === 0;
  const text = noBooks ? { ...FAILURE_TEXT.full, what: () => FULL_WITH_NO_BOOKS.what, next: () => FULL_WITH_NO_BOOKS.next } : FAILURE_TEXT[failure.cause];
  const book = reader.book.value;
  const close = () => (openFailure.value = null);
  async function tryAgain(): Promise<void> {
    if (await failure!.retry?.()) close();
    else void listStored();
  }
  async function remove(id: string): Promise<void> {
    // Off the list at once; its room is freed behind it.
    stored.value = stored.value?.filter((b) => b.id !== id) ?? null;
    await removeShelfBook(id).catch(() => {});
    void listStored();
  }
  return (
    <section class="open-failure" aria-labelledby={headingId}>
      <h2 id={headingId} class="open-failure-heading">
        {text.heading}
      </h2>
      {full ? (
        <ul class="open-failure-store">
          {(stored.value ?? []).map((b) => (
            <li key={b.id}>
              <span>
                {b.title}
                {b.finished ? ' · finished' : ''}
              </span>
              <button type="button" class="btn btn-secondary" aria-label={`Remove ${b.title}, ${fileSize(b.size)}`} onClick={whileWorking(() => remove(b.id))}>
                Remove · {fileSize(b.size)}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div class="open-failure-file">
          <i aria-hidden="true">{failure.file.kind}</i>
          <span>
            {failure.file.name}
            <small>{fileNote(failure)}</small>
          </span>
        </div>
      )}
      <p>{text.what(failure.file.kind)}</p>
      <p class="open-failure-next">{text.next(failure.file.kind)}</p>
      <div class="open-failure-actions">
        {/* Offline, the file opens again once connected (N-reading-02): Try again opens it, and its screen goes away. */}
        {failure.importWords && (
          <button type="button" class="btn btn-primary" onClick={() => (close(), failure.importWords!())}>
            Import the words
          </button>
        )}
        <button
          type="button"
          class={failure.importWords ? 'btn btn-secondary' : 'btn btn-primary'}
          onClick={full ? whileWorking(tryAgain) : failure.cause === 'offline' && failure.retry ? whileWorking(() => failure.retry!()) : onChooseFile}
        >
          {full || (failure.cause === 'offline' && failure.retry) ? TRY_AGAIN : CHOOSE_ANOTHER}
        </button>
        <BackTo name={book ? `Back to ${titleOf(book)}` : START_PAGE} onBack={close} />
      </div>
    </section>
  );
}
