import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Book } from '../../types';
import { reader } from '../actions';
import {
  correctionList,
  correctionsOf,
  describeCorrection,
  joinName,
  removeCorrections,
  takeShowCorrections,
  type Correction,
} from '../corrections';
import { canSuggestNames, suggestsNames } from '../names';
import { nameSearchOf, rejectName, startNameSearch } from '../name-search';
import { language } from '../state';

/**
 * The current language's word corrections, each with a Remove button, and
 * for a Chinese book, name suggestions. Nothing when there is neither.
 * Scrolled into view when Settings was opened to show it (openCorrectionSettings).
 */
export function CorrectionSettings() {
  const lang = language.value;
  const book = reader.book.value;
  const list = correctionList(lang);
  const names = book !== null && suggestsNames(lang);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (takeShowCorrections()) section.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  if (list.length === 0 && !names) return null;
  return (
    <section class="settings-section" ref={section}>
      <h3>Word corrections</h3>
      {list.length > 0 && (
        <ul class="correction-list">
          {correctionRows(list).map(({ text, corrections }) => (
            <li class="correction-row" key={text}>
              <span class="correction-text">{text}</span>
              <button
                type="button"
                class="popup-link"
                aria-label={`Remove correction: ${text}`}
                onClick={() => removeCorrections(lang, corrections)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <p class="setting-hint">To add a correction, open any word's definition while reading and tap Fix this word.</p>
      {names && <NameSuggestions key={lang} book={book} lang={lang} />}
    </section>
  );
}

/**
 * The list's rows. A name that is also stored as one word (a confirmed name
 * suggestion) is one row, "骆闻舟 is marked as a name (one word)", whose Remove takes
 * out both in one change: "Removed word correction for 骆闻舟", and Undo brings back both.
 */
function correctionRows(list: Correction[]): { text: string; corrections: Correction[] }[] {
  const joins = new Map(list.flatMap((c) => (c.kind === 'join' ? [[c.text, c] as const] : [])));
  const joinedNames = new Set(list.flatMap((c) => (c.kind === 'name' && joins.has(c.text) ? [c.text] : [])));
  return list.flatMap((c) => {
    if (c.kind === 'join' && joinedNames.has(c.text)) return [];
    const join = c.kind === 'name' ? joins.get(c.text) : undefined;
    if (join) return [{ text: `${join.text} is marked as a name (one word)`, corrections: [c, join] }];
    return [{ text: describeCorrection(c), corrections: [c] }];
  });
}

/** At most this many suggestions are listed at a time; the next ones show as these are answered. */
const SHOWN = 30;
/** How long the list's buttons stay disabled after an answer. */
const ANSWER_REST_MS = 400;

/** "Find names in this book", then the likely names, each to confirm as a name (one word, not vocabulary) or dismiss. The search is shared with the vocabulary panel (names.ts). */
function NameSuggestions({ book, lang }: { book: Book; lang: string }) {
  const search = nameSearchOf(book, lang);
  // Set for a moment after an answer: the next row moves up under the finger, and a second tap must not answer it.
  const [resting, setResting] = useState(false);
  // Said to a screen reader when the search starts and ends, not at every percent.
  const [announcement, setAnnouncement] = useState('');
  const previous = useRef(search.kind);

  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setResting(false), ANSWER_REST_MS);
    return () => clearTimeout(timer);
  }, [resting]);
  useEffect(() => {
    const was = previous.current;
    previous.current = search.kind;
    if (search.kind === 'running' && was !== 'running') setAnnouncement('Looking through the book for names');
    else if (search.kind === 'done' && was === 'running') {
      const n = search.names.length;
      setAnnouncement(n === 0 ? 'No likely names found' : `Found ${n} likely name${n === 1 ? '' : 's'}`);
    } else if (search.kind === 'idle' && was === 'running') setAnnouncement('Stopped searching for names.');
  }, [search.kind]);

  if (!canSuggestNames(lang)) {
    return <p class="hint">Turn on Chinese word data above first so the app can scan this book for names.</p>;
  }

  const start = () => startNameSearch(book, lang);

  // The region stays in place whatever is shown before it, so that a change of its text is announced.
  const withAnnouncement = (shown: ComponentChildren) => (
    <>
      {shown}
      <p class="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </>
  );

  if (search.kind === 'idle') {
    return withAnnouncement(
      <button type="button" class="btn-secondary names-find" onClick={start}>
        Find names in this book
      </button>,
    );
  }
  if (search.kind === 'running') {
    return withAnnouncement(<p class="hint">Scanning the book for names… {Math.round(search.progress * 100)}%</p>);
  }

  const { names, rejected } = search;
  if (names.length === 0) return withAnnouncement(<p class="hint">No likely names found.</p>);
  const { joins, names: named } = correctionsOf(lang);
  const open = names.filter((name) => !rejected.has(name.text) && !(joins.includes(name.text) && named.includes(name.text)));
  if (open.length === 0) return withAnnouncement(<p class="hint">You have checked every likely name.</p>);

  function reject(text: string): void {
    if (resting) return;
    rejectName(book, lang, text);
    setResting(true);
  }

  function confirm(text: string): void {
    if (resting) return;
    joinName(lang, text);
    setResting(true);
  }

  return withAnnouncement(
    <div class="names">
      <p class="hint">These words appear often and look like character or place names. Check each one, since some may be ordinary words.</p>
      <ul class="names-list">
        {open.slice(0, SHOWN).map((name) => (
          <li class="names-row" key={name.text}>
            <div class="names-text">
              <span class="names-word">
                <span lang={lang}>{name.text}</span>
                {` (appears ${name.count} times)`}
              </span>
              <span class="names-sample" lang={lang}>
                {name.sample}
              </span>
            </div>
            <div class="names-actions">
              <button type="button" class="btn-secondary" aria-label={`Name: ${name.text}`} disabled={resting} onClick={() => confirm(name.text)}>
                Name
              </button>
              <button type="button" class="btn-secondary" aria-label={`Not a name: ${name.text}`} disabled={resting} onClick={() => reject(name.text)}>
                Not a name
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>,
  );
}
