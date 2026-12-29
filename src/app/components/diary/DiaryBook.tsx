/**
 * The reading diary (stories RD2 and RD4), a book page opened from the desk:
 * one entry per sitting, newest first, under a head for each day, the ❦
 * between days. An entry gives the time of day, the chapter, its first and
 * last lines, and the words looked up or marked in it, each wearing its level
 * and answering as in the book (PanelWord). Search finds the sittings a word
 * was met in. Above the days stand one of the reader's hardest pages to read
 * again (EarlierPageRow) and, for the open book, its chapters compared (ChapterBars).
 *
 * A sitting's own page gives the two lines in full, what the sitting did to
 * each word ("looked up", "marked Known"), and Undo the marks from this
 * sitting. ‹ and › step to the sitting before and after, in the same place.
 */
import { bookText } from '../../../text/script';
import { whileWorking } from '../../while-working';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dayName, isSameDay } from '../../../days';
import { clockTime, LISTED_WORDS, placeOf, sittingMarks, sittingsOf, sittingsWith, timeOfDay, type DiaryWord, type Sitting } from '../../../diary/sittings';
import { shownForm } from '../../../vocab/shown-forms';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../book-reader';
import { formatCount } from '../../format';
import { shownTitle } from '../../book-titles';
import { bookIdOf, clearDiary, diarySitting, phrasesOf, sittings } from '../../diary';
import { openSort } from '../../sort';
import { language, languageName, levels, modal, showNotice, vocabularyVersion } from '../../state';
import { findText } from '../../editions';
import { CannotUndo, DeleteButton } from '../DeleteButton';
import { levelName } from '../LevelMark';
import { Modal } from '../Modal';
import { PanelWord } from '../vocab/PanelWord';
import { PhraseName } from '../vocab/PhraseName';
import { PanelTapHint } from '../vocab/PanelTapHint';
import { Icon } from '../Icon';
import { EmptyPage } from '../EmptyPage';
import { PickOne } from '../PickOne';
import { UndoMarks } from './UndoMarks';
import { ChapterBars } from './ChapterBars';
import { EarlierPageAgain, PressedWordDefinition } from './EarlierPageAgain';
import { EarlierPageRow } from './EarlierPageRow';
import { readingAgain } from '../../earlier-page';
import { descriptionOf } from '../../../languages/all';
import { FrameSlot } from '../frame/FrameSlot';
import { useOutOfSight } from '../use-out-of-sight';
import { SearchField } from '../SearchField';
import { PLACE_NAMES } from '../../place-names';

type Scope = 'book' | 'all';

/** The name of the sitting's book, as the page and Home give it. */
const bookOf = (sitting: Sitting): string => shownTitle(sitting.book, sitting.title);

export function DiaryBook(): JSX.Element {
  const id = diarySitting.value;
  const again = readingAgain.value;
  const open = id ? sittings.value.find((s) => s.id === id) : undefined;
  // Kept here, so that the list is as it was after a step into a session or a page.
  const [scope, setScope] = useState<Scope>(reader.book.peek() ? 'book' : 'all');
  useEffect(() => () => void (readingAgain.value = null), []);
  const backToList = () => {
    diarySitting.value = null;
    readingAgain.value = null;
  };
  // The search stands before Close, just over a phone's keyboard while it is typed in: the place ends there.
  const body = useRef<HTMLDivElement>(null);
  const [frame] = useState(() => ({ get current() { return body.current?.closest<HTMLElement>('.frame') ?? null; } }));
  const outOfSight = useOutOfSight(frame, '.diary-search', true);
  return (
    <Modal
      title={PLACE_NAMES.diary}
      class={`help-content diary-content${outOfSight ? ' above-keyboard' : ''}`}
      style={outOfSight ?? undefined}
      bodyRef={body}
      place="diary"
      onClose={() => (modal.value = null)}
      footer={open ? <SittingNav sitting={open} /> : again && <PressedWordDefinition language={again.page.sitting.language} />}
      // A sitting's page, or a page read again, is one step in: "‹ Reading log" goes back to the list (round E, CF3).
      back={open || again ? { label: PLACE_NAMES.diary, onBack: backToList } : null}
    >
      {open ? <SittingPage sitting={open} /> : again ? <EarlierPageAgain key={again.page.sitting.id} page={again.page} /> : <DiaryList scope={scope} setScope={setScope} />}
    </Modal>
  );
}

function DiaryList({ scope, setScope }: { scope: Scope; setScope: (scope: Scope) => void }): JSX.Element {
  const lang = language.value;
  const book = reader.book.value;
  const here = book ? bookIdOf(book) : null;
  const [query, setQuery] = useState('');
  const all = sittings.value;
  const ofBook = scope === 'book' ? here : null;
  const list = useMemo(() => sittingsOf(all, lang, ofBook ?? undefined), [all, lang, ofBook]);
  const hits = query.trim() ? sittingsWith(all, lang, query) : null;
  // A diary with no sitting at all is only its drawing, line and button (story GT6): nothing to search or choose yet.
  if (all.length === 0) {
    return (
      <div class="diary">
        <NothingYet hasBook={!!book} />
      </div>
    );
  }
  return (
    <div class="diary">
      <PanelTapHint />
      <FrameSlot name="last-start">
        <SearchField class="diary-search" label="Find a word in your reading log" placeholder="Find a word" lang={lang} search={query} onSearch={setQuery} />
      </FrameSlot>
      {hits ? (
        <SearchHits hits={hits} query={query} />
      ) : (
        <>
          {here && (
            <PickOne
              label="Which sessions"
              class="diary-scope"
              value={scope}
              onChange={setScope}
              options={[
                { value: 'book' as const, label: 'This book' },
                // Sessions of this language only (R20 L13): the name says so.
                { value: 'all' as const, label: <>All {languageName(lang)} books</> },
              ]}
            />
          )}
          <EarlierPageRow key={ofBook} sittings={list} />
          {ofBook !== null && <ChapterBars sittings={list} language={lang} book={ofBook} />}
          {list.length === 0 ? <NothingYet hasBook={!!book} /> : <Days sittings={list} showBook={scope === 'all'} />}
          {all.length > 0 && <ClearDiary />}
        </>
      )}
    </div>
  );
}

/** An empty diary (story GT6): the drawing, one line, and the way back to reading. */
function NothingYet({ hasBook }: { hasBook: boolean }): JSX.Element {
  const close = () => (modal.value = null);
  return <EmptyPage drawing="diary" line="Each time you read, it’s added here." button={{ label: hasBook ? 'Continue reading' : 'Choose a book', onClick: close }} />;
}

function Days({ sittings: list, showBook }: { sittings: Sitting[]; showBook: boolean }): JSX.Element {
  const days: Sitting[][] = [];
  for (const s of list) {
    const last = days.at(-1);
    if (last && isSameDay(last[0]!.start, s.start)) last.push(s);
    else days.push([s]);
  }
  return (
    <>
      {days.map((day, i) => (
        <section key={day[0]!.id} class="diary-day" aria-label={dayName(day[0]!.start)}>
          {i > 0 && (
            <p class="diary-ornament" aria-hidden="true">
              ❦
            </p>
          )}
          <h3 class="diary-day-head">{dayName(day[0]!.start)}</h3>
          {day.map((s) => (
            <Entry key={s.id} sitting={s} showBook={showBook} />
          ))}
        </section>
      ))}
    </>
  );
}

function Entry({ sitting, showBook }: { sitting: Sitting; showBook: boolean }): JSX.Element {
  const place = placeOf(sitting);
  return (
    <article class="diary-entry">
      <div class="diary-entry-top">
        <button type="button" class="diary-entry-head" onClick={() => (diarySitting.value = sitting.id)}>
          <b>{timeOfDay(sitting.start)}</b>
          <span>{[showBook ? bookOf(sitting) : null, place].filter(Boolean).join(' · ')}</span>
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
        <SortSitting sitting={sitting} />
      </div>
      <Lines sitting={sitting} />
      <Words sitting={sitting} />
    </article>
  );
}

/**
 * Sort, for the words of this sitting (story SP10): the words passed without a level and those looked up. Shown for
 * the open book's sittings only, since a sort reads its sentences from the book, and only while one of those words
 * still has no level: a sitting whose words all have one has nothing to sort (edge paths, rare 6).
 */
function SortSitting({ sitting }: { sitting: Sitting }): JSX.Element | null {
  const book = reader.book.value;
  void vocabularyVersion.value;
  const words = new Set([...(sitting.passed ?? []).map((p) => p.word), ...sitting.words.map((w) => w.word)]);
  if (!book || sitting.language !== language.value || sitting.book !== bookIdOf(book)) return null;
  if (![...words].some((word) => vocabulary.level(sitting.language, word) === 0)) return null;
  return (
    <button type="button" class="btn-secondary btn-small diary-sort" onClick={() => openSort(words, `${dayName(sitting.start)}, ${timeOfDay(sitting.start).toLowerCase()}`)}>
      Sort these words
    </button>
  );
}

/** The first and last lines, quoted. */
function Lines({ sitting, full = false }: { sitting: Sitting; full?: boolean }): JSX.Element | null {
  const { firstLine, lastLine } = sitting;
  if (!firstLine && !lastLine) return null;
  if (full) {
    return (
      <>
        {firstLine && (
          <>
            <h4 class="diary-label">Where you began</h4>
            <blockquote class="diary-line book-lang" {...bookText(sitting.language)}>
              {firstLine}
            </blockquote>
            <OpenLine sitting={sitting} line={firstLine} section={sitting.startSection} which="began" />
          </>
        )}
        {lastLine && lastLine !== firstLine && (
          <>
            <h4 class="diary-label">Where you stopped</h4>
            <blockquote class="diary-line book-lang" {...bookText(sitting.language)}>
              {lastLine}
            </blockquote>
            <OpenLine sitting={sitting} line={lastLine} section={sitting.endSection} which="stopped" />
          </>
        )}
      </>
    );
  }
  return (
    // Each line in its own direction; "to" between them is the app's.
    <p class="diary-lines book-lang">
      <span {...bookText(sitting.language)}>{quoted(clip(firstLine ?? lastLine!, 'start'), sitting.language)}</span>
      {lastLine && lastLine !== firstLine && (
        <>
          {' '}
          <span class="diary-to">to</span> <span {...bookText(sitting.language)}>{quoted(clip(lastLine, 'end'), sitting.language)}</span>
        </>
      )}
    </p>
  );
}

/**
 * "Open in book" under a line of a session of the open book (R22, graham-6: History showed the line but could not go
 * there): History closes and the book goes to the line, found by its text, keeping the place left with Back to my
 * place, as Open in book in Vocabulary does.
 */
function OpenLine({ sitting, line, section, which }: { sitting: Sitting; line: string; section: number; which: 'began' | 'stopped' }): JSX.Element | null {
  const book = reader.book.value;
  if (!book || sitting.language !== language.value || sitting.book !== bookIdOf(book)) return null;
  const open = async () => {
    const found = await findText(book, line, section);
    if (reader.book.peek() !== book) return;
    modal.value = null;
    if (!found) return showNotice('Could not find this line in the book.', 'The book open now may be another edition of it. Open the copy you read then, and try again.');
    const { goKeepingPlace } = await import('../../back-to-place');
    await goKeepingPlace(() => reader.returnTo({ sectionIndex: found.sectionIndex, scrollFraction: 0, textOffset: found.textOffset }));
  };
  return (
    <button type="button" class="btn btn-secondary btn-small diary-open-line" aria-label={`Open in book where you ${which}`} onClick={whileWorking(() => open())}>
      Open in book
      <Icon name="chevron-right" class="btn-arrow" />
    </button>
  );
}

/** Opening and closing quotation marks, for a line that does not already start or end with one. */
const QUOTE_MARKS = /^[«»"“”„‘’'‹›「」『』]|[«»"“”„‘’'‹›「」『』]$/;

/**
 * A line between the quotation marks of the book's language (corner brackets for Chinese and Japanese), unless it is
 * already quoted: a line that began with « was shown as ««…» (R17).
 */
function quoted(line: string, language: string): string {
  if (QUOTE_MARKS.test(line)) return line;
  const marks = descriptionOf(language)?.writing?.quotationMarks;
  const [opening, closing] = typeof marks === 'object' ? marks : ['«', '»'];
  return `${opening}${line}${closing}`;
}

/** A long line shortened to its first or last words. */
function clip(line: string, keep: 'start' | 'end', max = 60): string {
  if (line.length <= max) return line;
  if (keep === 'start') return `${line.slice(0, max).replace(/\s+\S*$/, '')}…`;
  return `…${line.slice(-max).replace(/^\S*\s+/, '')}`;
}

/** How many of a sitting's words marked all at once (a bulk mark's), counted as its Undo counts them (sittingMarks). */
function markedAtOnce(sitting: Sitting): number {
  return sittingMarks(sitting, (word) => vocabulary.levelWord(sitting.language, word)).allAtOnce.length;
}

/** After the words named: "and 12 more", "and 793 marked all at once", or both. */
function restOfWords(more: number, atOnce: number): string {
  const parts = [more > 0 ? `${formatCount(more)} more` : '', atOnce > 0 ? `${formatCount(atOnce)} marked all at once` : ''].filter(Boolean);
  return parts.length === 0 ? '' : `and ${parts.join(', and ')}`;
}

/** The sitting's words, each wearing its level now and answering as in the book, then its phrases; those marked all at once are counted. */
function Words({ sitting }: { sitting: Sitting }): JSX.Element | null {
  void vocabularyVersion.value;
  const atOnce = markedAtOnce(sitting);
  const phrases = phrasesOf(sitting);
  const named = sitting.words.length + phrases.length;
  if (named === 0 && atOnce === 0) return null;
  const rest = restOfWords(Math.max(0, named - LISTED_WORDS), atOnce);
  return (
    <p class="diary-words book-lang" lang={sitting.language}>
      {sitting.words.slice(0, LISTED_WORDS).map((w) => (
        <PanelWord key={w.word} word={w.word} level={vocabulary.level(sitting.language, w.word)} lang={sitting.language} opens>
          {shownForm(sitting.language, w.word)}
        </PanelWord>
      ))}
      {phrases.slice(0, Math.max(0, LISTED_WORDS - sitting.words.length)).map((row) => (
        <PhraseName key={row.id} row={row} class="diary-phrase" />
      ))}
      {named === 0 ? (
        <span class="diary-more">{atOnce === 1 ? '1 word marked all at once' : `${formatCount(atOnce)} words marked all at once`}</span>
      ) : (
        rest && <span class="diary-more">{rest}</span>
      )}
    </p>
  );
}

/** "793 words were marked all at once.", or, under the words listed, "793 more words were marked all at once." */
function atOnceSentence(n: number, after: boolean): string {
  return `${formatCount(n)}${after ? ' more' : ''} ${n === 1 ? 'word was' : 'words were'} marked all at once.`;
}

function SittingPage({ sitting }: { sitting: Sitting }): JSX.Element {
  void vocabularyVersion.value;
  const place = placeOf(sitting);
  const atOnce = markedAtOnce(sitting);
  const phrases = phrasesOf(sitting);
  return (
    <div class="diary diary-sitting">
      <header class="diary-sitting-title">
        <p class="diary-kicker">
          {dayName(sitting.start)} · {timeOfDay(sitting.start)}
        </p>
        <h2>{place ? capitalised(place) : bookOf(sitting)}</h2>
        <p class="diary-sub">
          {place ? `${bookOf(sitting)}, ` : ''}
          {clockTime(sitting.start)} to {clockTime(sitting.end)}
        </p>
      </header>
      <Lines sitting={sitting} full />
      {sitting.words.length > 0 || phrases.length > 0 || atOnce > 0 ? (
        <>
          <h4 class="diary-label">{phrases.length > 0 ? 'Words and phrases in this session' : 'Words in this session'}</h4>
          <PanelTapHint />
          <ul class="diary-word-rows">
            {sitting.words.map((w) => (
              <li key={w.word}>
                <span class="book-lang" lang={sitting.language}>
                  <PanelWord word={w.word} level={vocabulary.level(sitting.language, w.word)} lang={sitting.language} opens>
                    {shownForm(sitting.language, w.word)}
                  </PanelWord>
                </span>
                <span class="diary-did">{didOf(w)}</span>
              </li>
            ))}
            {phrases.map((row) => (
              <li key={row.id}>
                <span class="book-lang" lang={sitting.language}>
                  <PhraseName row={row} />
                </span>
                <span class="diary-did">saved</span>
              </li>
            ))}
          </ul>
          {/* A bulk mark's words are kept in its note, not listed one by one (sittingMarks). */}
          {atOnce > 0 && <p class="diary-more">{atOnceSentence(atOnce, sitting.words.length > 0)}</p>}
          <div class="diary-actions">
            <UndoMarks key={sitting.id} sitting={sitting} />
          </div>
        </>
      ) : (
        <p class="diary-empty">No words or phrases were looked up or marked in this session.</p>
      )}
    </div>
  );
}

/** What the sitting did to a word: "looked up", "marked Known", "looked up, marked Learning". */
export function didOf(w: DiaryWord): string {
  const config = levels.value;
  const marked = w.to === undefined ? null : w.to === 0 ? 'forgotten' : `marked ${levelName(config, w.to)}`;
  return [w.looked ? 'looked up' : null, marked].filter(Boolean).join(', ');
}

const capitalised = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** ‹ and › to the sitting before and after (of the same language), which stay where they are. */
function SittingNav({ sitting }: { sitting: Sitting }): JSX.Element {
  const list = useMemo(() => sittings.value.filter((s) => s.language === sitting.language), [sittings.value, sitting.language]);
  const at = list.findIndex((s) => s.id === sitting.id);
  const before = at > 0 ? list[at - 1] : undefined;
  const after = at >= 0 && at < list.length - 1 ? list[at + 1] : undefined;
  return (
    <div class="diary-nav">
      <button type="button" class="btn btn-secondary diary-step" aria-label="The session before" disabled={!before} onClick={() => before && (diarySitting.value = before.id)}>
        <Icon name="chevron-left" />
      </button>
      <button type="button" class="btn btn-secondary diary-step" aria-label="The session after" disabled={!after} onClick={() => after && (diarySitting.value = after.id)}>
        <Icon name="chevron-right" />
      </button>
    </div>
  );
}

function SearchHits({ hits, query }: { hits: { sitting: Sitting; words: string[] }[]; query: string }): JSX.Element {
  if (hits.length === 0) return <p class="diary-empty">No session has a word starting with “{query.trim()}”.</p>;
  return (
    <ul class="diary-hits">
      {hits.map(({ sitting, words }) => (
        <li key={sitting.id}>
          <button type="button" onClick={() => (diarySitting.value = sitting.id)}>
            <b>
              {dayName(sitting.start)}, {timeOfDay(sitting.start).toLowerCase()}
            </b>
            <span>{[bookOf(sitting), placeOf(sitting)].filter(Boolean).join(' · ')}</span>
            <span class="book-lang" lang={sitting.language}>
              {words.map((word) => shownForm(sitting.language, word)).join(', ')}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Clear the diary, asking first in the same place. */
function ClearDiary(): JSX.Element {
  const [asking, setAsking] = useState(false);
  return (
    <div class="diary-clear">
      <p class="diary-ornament" aria-hidden="true">
        ❦
      </p>
      <p>Your reading log is kept on this device only. Your backups include it unless you turn that off in Settings, under Data.</p>
      {asking ? (
        <div class="diary-undo-ask" role="group" aria-label="Clear your reading log">
          <p>Clear your whole reading log? Your words and levels stay as they are. <CannotUndo /></p>
          <div class="diary-undo-answers">
            <button type="button" class="btn btn-secondary" onClick={() => setAsking(false)}>
              Keep it
            </button>
            <DeleteButton onClick={() => (clearDiary(), setAsking(false))}>Clear your reading log</DeleteButton>
          </div>
        </div>
      ) : (
        <button type="button" class="btn btn-secondary" onClick={() => setAsking(true)}>
          Clear your reading log
        </button>
      )}
    </div>
  );
}
