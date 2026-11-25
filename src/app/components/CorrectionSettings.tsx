import { useEffect, useRef, useState } from 'preact/hooks';
import type { NameCandidate } from '../../text/names';
import type { Book } from '../../types';
import { reader } from '../actions';
import { correctionList, correctionsOf, describeCorrection, joinName, removeCorrection, takeShowCorrections } from '../corrections';
import { canSuggestNames, suggestNames, suggestsNames } from '../names';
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
  const section = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takeShowCorrections()) section.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  if (list.length === 0 && !names) return null;
  return (
    <div class="settings-section" ref={section}>
      <h3>Word corrections</h3>
      {list.length > 0 && (
        <ul class="correction-list">
          {list.map((correction) => {
            const text = describeCorrection(correction);
            return (
              <li class="correction-row" key={`${correction.kind}:${text}`}>
                <span class="correction-text">{text}</span>
                <button type="button" class="btn-secondary" aria-label={`Remove: ${text}`} onClick={() => removeCorrection(lang, correction)}>
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p class="hint">To add one, open a word's definition and choose Fix this word.</p>
      {names && <NameSuggestions key={lang} book={book} lang={lang} />}
    </div>
  );
}

/** At most this many suggestions are listed at a time; the next ones show as these are answered. */
const SHOWN = 30;

/** The last search's result and the names the reader said are not names, kept for the session so closing Settings loses neither. */
let lastSearch: { book: Book; lang: string; names: NameCandidate[]; rejected: Set<string> } | null = null;

type Search = { kind: 'idle' } | { kind: 'running'; progress: number } | { kind: 'done'; names: NameCandidate[]; rejected: Set<string> };

/** "Find names in this book", then the likely names, each to confirm as a name (one word, not vocabulary) or dismiss. */
function NameSuggestions({ book, lang }: { book: Book; lang: string }) {
  const kept = lastSearch?.book === book && lastSearch.lang === lang ? lastSearch : null;
  const [search, setSearch] = useState<Search>(kept ? { kind: 'done', names: kept.names, rejected: kept.rejected } : { kind: 'idle' });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  if (!canSuggestNames(lang)) {
    return <p class="hint">Turn on the Chinese word analyser above to find the names in this book.</p>;
  }

  function start(): void {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setSearch({ kind: 'running', progress: 0 });
    suggestNames(book, lang, (progress) => !current.signal.aborted && setSearch({ kind: 'running', progress }), current.signal)
      .then((names) => {
        if (current.signal.aborted) return;
        lastSearch = { book, lang, names, rejected: new Set() };
        setSearch({ kind: 'done', names, rejected: lastSearch.rejected });
      })
      .catch(() => {
        if (!current.signal.aborted) setSearch({ kind: 'idle' });
      });
  }

  if (search.kind === 'idle') {
    return (
      <button type="button" class="btn-secondary names-find" onClick={start}>
        Find names in this book
      </button>
    );
  }
  if (search.kind === 'running') {
    return (
      <p class="hint" role="status">
        Looking through the book... {Math.round(search.progress * 100)}%
      </p>
    );
  }

  const { names, rejected } = search;
  if (names.length === 0) return <p class="hint">No likely names found.</p>;
  const { joins, names: named } = correctionsOf(lang);
  const open = names.filter((name) => !rejected.has(name.text) && !(joins.includes(name.text) && named.includes(name.text)));
  if (open.length === 0) return <p class="hint">No more names to check.</p>;

  function reject(text: string): void {
    const next = new Set(rejected).add(text);
    if (lastSearch?.rejected === rejected) lastSearch.rejected = next;
    setSearch({ kind: 'done', names, rejected: next });
  }

  return (
    <div class="names">
      <p class="hint">These appear often and look like names. Check each one: some are ordinary words.</p>
      <ul class="names-list">
        {open.slice(0, SHOWN).map((name) => (
          <li class="names-row" key={name.text}>
            <div class="names-text">
              <span class="names-word">
                <span lang={lang}>{name.text}</span>
                {`, ${name.count} times`}
              </span>
              <span class="names-sample" lang={lang}>
                {name.sample}
              </span>
            </div>
            <div class="names-actions">
              <button type="button" class="btn-secondary" aria-label={`Name: ${name.text}`} onClick={() => joinName(lang, name.text)}>
                Name
              </button>
              <button type="button" class="btn-secondary" aria-label={`Not a name: ${name.text}`} onClick={() => reject(name.text)}>
                Not a name
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
