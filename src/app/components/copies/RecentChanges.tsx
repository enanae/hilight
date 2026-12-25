/**
 * Changes to many words at once, each with an Undo that lasts 30 days (story KW4): listed in Backups and in Settings,
 * under Data, on "Undo recent changes".
 */
import { Fragment, type JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { withArticle } from '../../../device-kind';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { KEEP_CHANGES_DAYS, changesVersion, forgetChange, listChanges, planUndo, undoChange, type ChangeRecord, type UndoPlan } from '../../../vocab/changes';
import { vocabulary } from '../../../vocab/vocabulary';
import { changedWords } from '../../../vocab/word-count';
import { forgetTexts, stillAsAdded, takeBack, type Added } from '../../anki-import/apply';
import { CHANGES_MESSAGE, changeShown } from '../../copies';
import { shortDay, whenText } from '../../day-text';
import { takingBackChange } from '../../diary';
import { formatCount, joinAnd, wordsAndPhrases } from '../../format';
import { languageName, levels, sayInPlace, vocabularyVersion } from '../../state';
import { pressedFirst, whileWorking } from '../../while-working';
import { levelName as nameOfLevel } from '../LevelMark';
import { PlacedMessage } from '../PlacedMessage';
import { PanelTapHint } from '../vocab/PanelTapHint';
import { PanelWord } from '../vocab/PanelWord';

/** Changes shown before "See all". */
const FIRST_CHANGES = 3;

/** The changes still kept, newest first, once the words of each are counted; null until then. */
function useRecentChanges(): ChangeRecord[] | null {
  const version = changesVersion.value;
  const [list, setList] = useState<ChangeRecord[] | null>(null);
  useEffect(() => {
    let live = true;
    // Each change's words are counted under the word whose level they show: its language's words are read first.
    void listChanges()
      .then(async (found) => {
        await Promise.all([...new Set(found.map((record) => record.language))].map((language) => vocabulary.load(language)));
        return found;
      })
      .then((found) => live && setList(found));
    return () => {
      live = false;
    };
  }, [version]);
  return list;
}

/** The newest change that can be undone, in the words of its line, or null for none; undefined while it is looked up. */
export function useLastChange(): string | null | undefined {
  const version = changesVersion.value;
  const [title, setTitle] = useState<string | null>();
  useEffect(() => {
    let live = true;
    void (async () => {
      const last = (await listChanges()).find((record) => record.cause.kind !== 'joined');
      if (last) await vocabulary.load(last.language);
      if (live) setTitle(last ? changeTitle(last) : null);
    })();
    return () => {
      live = false;
    };
  }, [version]);
  return title;
}

/** What can be undone, each with an Undo that asks first; `all` lists every one at once. */
export function RecentChanges({ all: listAll = false }: { all?: boolean }): JSX.Element {
  const list = useRecentChanges();
  const [all, setAll] = useState(listAll);
  const shown = list && !all ? list.slice(0, FIRST_CHANGES) : list;
  return (
    <>
      <p class="try-hint">These are changes to many words at once. You can undo each one for {formatCount(KEEP_CHANGES_DAYS)} days. Listing forms under their dictionary form changes no levels, so it has no Undo.</p>
      <PlacedMessage place="copies" itemKey={CHANGES_MESSAGE.key} class="data-row-message" />
      {list && list.length === 0 && <p class="copies-none">There have been no changes to many words at once in the last {formatCount(KEEP_CHANGES_DAYS)} days.</p>}
      {shown && shown.length > 0 && (
        <ul class="copies-changes">
          {shown.map((record) => (
            <ChangeRow key={record.id} record={record} />
          ))}
        </ul>
      )}
      {list && !all && list.length > FIRST_CHANGES && (
        <button type="button" class="btn btn-secondary btn-small copies-see-all" onClick={() => setAll(true)}>
          {`See all ${formatCount(list.length)}`}
        </button>
      )}
    </>
  );
}

/** Words shown first when a change's words are opened; "Show all" lists the rest. */
const SHOWN_WORDS = 60;

function ChangeRow({ record }: { record: ChangeRecord }): JSX.Element {
  const [plan, setPlan] = useState<(UndoPlan & { added: Added }) | null>(null);
  // Opened from a message about this change (R23 nina-3): its words listed, and brought into view.
  const [open, setOpen] = useState(() => changeShown.peek() === record.id);
  const row = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (changeShown.peek() !== record.id) return;
    changeShown.value = null;
    row.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  const ask = async () => {
    setPlan({ ...(await planUndo(record, vocabulary)), added: await stillAsAdded(record.language, addedWith(record)) });
  };
  const undo = async () => {
    // What came with the words first: undoing the words takes the change off the list.
    const added = await takeBack(record.language, addedWith(record));
    const words = await takingBackChange(() => undoChange(record, vocabulary));
    if (record.cause.kind === 'anki') await forgetTexts(record.language, words);
    const undone = changedText(wordCountOf(record, words), added);
    sayInPlace('copies', CHANGES_MESSAGE.key, undone === '' ? 'Nothing was undone.' : `Undid the change to ${undone}.`);
  };
  return (
    <li ref={row} class="copies-change">
      <div class="copies-change-line">
        <span class="copies-change-text">
          {changeTitle(record)}
          <span class="try-hint">{changeDetail(record)}</span>
        </span>
        {!plan && (
          <span class="copies-change-buttons">
            {/* Which words, each with its level as everywhere in the app: some can be changed, the rest kept (step 1 walk, Graham). */}
            {record.words.length > 0 && (
              <button type="button" class="btn btn-secondary btn-small" aria-expanded={open} onClick={() => setOpen(!open)}>
                {open ? 'Hide words' : 'Show words'}
              </button>
            )}
            {/* Forms joined at one level are one word: there is nothing to give back (R22 hana-1). */}
            {record.cause.kind !== 'joined' && (
              <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(ask)}>
                Undo
              </button>
            )}
          </span>
        )}
      </div>
      {/* Before the words: under a long list of them it was out of sight, and Undo was taken for done. */}
      {plan && (
        <UndoQuestion
          back={changedCount(wordCountOf(record, plan.back), plan.added)}
          total={changedCount(wordCountOf(record, record.words), addedWith(record))}
          what={changedText(wordCountOf(record, record.words), addedWith(record))}
          onCancel={() => setPlan(null)}
          onUndo={undo}
          onForget={() => forgetChange(record.id)}
        />
      )}
      {open && <ChangeWords record={record} />}
    </li>
  );
}

/** The phrases and notes that came with a change's words: an import from Anki alone has them. */
const addedWith = ({ cause }: ChangeRecord): Added => (cause.kind === 'anki' ? cause : {});

/** How many words and phrases a change is; with neither, how many notes. */
const changedCount = (words: number, { phrases = [], notes = [] }: Added): number => words + phrases.length || notes.length;

/** "118 words and 2 phrases"; a note is only named where nothing else came. */
const changedText = (words: number, { phrases = [], notes = [] }: Added): string => wordsAndPhrases(words, phrases.length) || (notes.length > 0 ? notesText(notes.length) : '');

/** The words of a change at their levels now; a tap on one does what it does in the book. */
function ChangeWords({ record }: { record: ChangeRecord }): JSX.Element {
  void vocabularyVersion.value;
  const [all, setAll] = useState(false);
  const lang = record.language;
  const shown = all ? record.words.length : SHOWN_WORDS;
  // Words from a backup come in groups, each word with its level (R22, stefan-3): new ones apart from changed ones.
  if (record.cause.kind === 'copy') {
    let left = shown;
    const groups = copyGroups(record).map((group) => {
      const words = group.words.slice(0, Math.max(0, left));
      left -= words.length;
      return { ...group, words };
    });
    return (
      <div class="copies-change-words">
        <PanelTapHint />
        {groups.map(
          (group) =>
            group.words.length > 0 && (
              <Fragment key={group.title}>
                <h4 class="diary-label copies-words-head">{`${group.title} (${formatCount(group.total)})`}</h4>
                <ul class="diary-word-rows">
                  {group.words.map((w) => {
                    const now = vocabulary.level(lang, w.word);
                    return (
                      <li key={w.word}>
                        <span class="book-lang" lang={lang}>
                          <PanelWord word={w.word} level={now} lang={lang} opens>
                            {w.word}
                          </PanelWord>
                        </span>
                        <span class="diary-did">{wordLevelText(w, now)}</span>
                      </li>
                    );
                  })}
                </ul>
              </Fragment>
            ),
        )}
        {shown < record.words.length && (
          <button type="button" class="btn btn-secondary btn-small copies-see-all" onClick={() => setAll(true)}>
            {`See all ${formatCount(record.words.length)} words`}
          </button>
        )}
      </div>
    );
  }
  const named = namedWords(record, record.words);
  const words = named.slice(0, shown);
  const left = named.length - words.length;
  return (
    <div class="copies-change-words">
      <PanelTapHint />
      <p class="diary-words book-lang" lang={lang}>
        {words.map((w) => (
          <PanelWord key={w.word} word={w.word} level={vocabulary.level(lang, w.word)} lang={lang} opens>
            {w.word}
          </PanelWord>
        ))}
      </p>
      {left > 0 && (
        <button type="button" class="btn btn-secondary btn-small copies-see-all" onClick={() => setAll(true)}>
          {`See all ${formatCount(named.length)} words`}
        </button>
      )}
    </div>
  );
}

/**
 * The words a change named, as the reader's lists name them (changedWords, rule 8): a word's form whose level went to its
 * dictionary form is the same word, and names are not counted. A join lists the saved forms it joined, and a backup
 * the rows it brought, as they are.
 */
function namedWords<T extends { word: string }>(record: ChangeRecord, rows: readonly T[]): T[] {
  return record.cause.kind === 'joined' || record.cause.kind === 'copy' ? [...rows] : changedWords(record.language, rows);
}

/** How many words of a change `rows` are, counted as the change's own line counts them. */
function wordCountOf(record: ChangeRecord, rows: readonly { word: string }[]): number {
  if (record.cause.kind === 'forget' && record.cause.count && rows.length === record.words.length) return record.cause.count;
  return namedWords(record, rows).length;
}

/** A change from a backup, in groups: words new here, words that took the backup's newer level, words a Replace removed. */
export function copyGroups(record: ChangeRecord): { title: string; total: number; words: ChangeRecord['words'] }[] {
  const order = (a: { word: string }, b: { word: string }) => a.word.localeCompare(b.word, record.language);
  const added = record.words.filter((w) => w.before === 0).sort(order);
  const removed = record.words.filter((w) => w.before !== 0 && w.after === 0).sort(order);
  const took = record.words.filter((w) => w.before !== 0 && w.after !== 0).sort(order);
  const replace = record.cause.kind === 'copy' && record.cause.replace;
  return [
    { title: 'New words', total: added.length, words: added },
    { title: replace ? 'Level from the backup' : 'Newer level from the backup', total: took.length, words: took },
    { title: 'Removed', total: removed.length, words: removed },
  ];
}

/** A word's level now, and the one it had before the change: "Known, was Learning"; a new word's alone: "Learning". */
function wordLevelText(w: ChangeRecord['words'][number], now: Level): string {
  return w.before === 0 ? levelName(now) : `${levelName(now)}, was ${levelName(w.before)}`;
}

/** Undo asks first, with numbers: "Undo 40 words? You have changed 3 of them since then, so those stay as they are." */
function UndoQuestion({
  back,
  total,
  what,
  onCancel,
  onUndo,
  onForget,
}: {
  /** Words that still have the level the change gave them. */
  back: number;
  total: number;
  /** All of the change, as text: "40 words". */
  what: string;
  onCancel(): void;
  onUndo(): Promise<void>;
  onForget(): Promise<void>;
}): JSX.Element {
  // Undo pressed at the foot of the screen left the answers below it.
  const question = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => question.current?.scrollIntoView?.({ block: 'nearest' }), []);
  const n = back;
  // The words changed since: every word of the change that does not go back.
  const stay = Math.max(0, total - n);
  if (n === 0) {
    return (
      <div ref={question} class="copies-undo-question" role="group">
        <p>{`You have changed ${total === 1 ? `this ${what.split(' ')[1]}` : `all ${what}`} since then, so Undo would change nothing.`}</p>
        <span class="copies-actions">
          <button type="button" class="btn btn-secondary btn-small" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(onForget)}>
            Take it off the list
          </button>
        </span>
      </div>
    );
  }
  const stayText = stay === 0 ? '' : ` You have changed ${formatCount(stay)} of them since then, so ${stay === 1 ? 'it stays as it is' : 'those stay as they are'}.`;
  return (
    <div ref={question} class="copies-undo-question" role="group">
      <p>{`Undo ${what}?${stayText}`}</p>
      <span class="copies-actions">
        <button type="button" class="btn btn-secondary btn-small" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" class="btn btn-primary btn-small" onClick={pressedFirst(onUndo)}>
          {`Undo ${formatCount(n)}`}
        </button>
      </span>
    </div>
  );
}

/** The name of the level that counts as known. */
export const knownName = (): string => levels.value.at(-1)!.name;
/** A level's name as the reader set it, for any stored id (one the levels leave out has the level it is shown at). */
export const levelName = (id: Level): string => nameOfLevel(levels.value, id);

/** The line in the reader's words: what changed, not how. */
export function changeTitle(record: ChangeRecord): string {
  const n = wordCountOf(record, record.words);
  const words = `${formatCount(n)} ${n === 1 ? 'word' : 'words'}`;
  const cause = record.cause;
  switch (cause.kind) {
    case 'copy':
      if (cause.replace) return `Words replaced with the ${cause.savedAt !== undefined ? `${shortDay(cause.savedAt)} ` : ''}backup`;
      return cause.savedAt !== undefined ? `Added from the ${shortDay(cause.savedAt)} backup` : 'Added from a backup';
    case 'forms':
      // The levels changed too (promise D-048): the line says so, not only that the listing changed.
      if (cause.into && cause.forms && cause.forms.length > 0) return `${joinAnd(cause.forms)} now listed under ${cause.into}, at one level`;
      return `Forms of ${words} now listed under one word each, at one level`;
    case 'spellings':
      return n === 1 ? '1 word that was saved twice is now saved once' : `${words} that were saved twice are now saved once`;
    case 'joined':
      return n === 1 ? '1 saved form of a word now listed under its dictionary form' : `${formatCount(n)} saved forms of words now listed under their dictionary forms`;
    case 'read-past':
      return `${words} marked ${knownName()} when you turned the page`;
    case 'rest-of-chapter':
      return `Rest of a chapter marked ${knownName()}`;
    case 'forget':
      return `${words} set back to Unknown`;
    case 'anki':
      return ankiTitle(record, cause);
  }
}

/** The words that were new here, and those that were being learned and are Known since. */
function ankiTitle(record: ChangeRecord, added: Added): string {
  const isNew = ({ before }: ChangeRecord['words'][number]) => before === UNKNOWN;
  const imported = changedText(wordCountOf(record, record.words.filter(isNew)), added);
  const raised = wordsAndPhrases(wordCountOf(record, record.words.filter((word) => !isNew(word))), 0);
  if (!raised) return `${imported} imported from Anki`;
  return imported ? `${imported} imported from Anki, and ${raised} changed to ${knownName()}` : `${raised} changed to ${knownName()} from Anki`;
}

const notesText = (n: number): string => (n === 1 ? '1 note' : `${formatCount(n)} notes`);

/** Which level words joined into one kept. */
function keptLevelText(kept: 'set' | 'further' | 'both'): string {
  if (kept === 'both') return 'each kept the level you set last, or else the higher one';
  return kept === 'set' ? 'each kept the level you set last' : 'each kept the higher level';
}

/** When, which language, and what else helps to recognise it. */
export function changeDetail(record: ChangeRecord, now = Date.now()): string {
  const parts = [whenText(record.at, now), languageName(record.language)];
  const cause = record.cause;
  const n = wordCountOf(record, record.words);
  switch (cause.kind) {
    case 'copy': {
      const added = record.words.filter((w) => w.before === 0).length;
      const took = n - added;
      const removed = record.words.filter((w) => w.after === 0).length;
      if (cause.replace) parts.push(`${formatCount(n - removed)} took the backup's level${removed > 0 ? `, ${formatCount(removed)} removed` : ''}`);
      else parts.push([added > 0 ? `${formatCount(added)} added` : '', took > 0 ? `${formatCount(took)} took the backup's level` : ''].filter(Boolean).join(', '));
      if (cause.device) parts.push(`saved on ${withArticle(cause.device as Parameters<typeof withArticle>[0])}`);
      break;
    }
    case 'forms':
      if (cause.into && n === 1)
        parts.push(`${cause.into} kept ${levelName(record.words[0]!.after)}${cause.kept === 'set' ? ', which you set last' : ', the higher level'}`);
      else parts.push(keptLevelText(cause.kept));
      break;
    case 'spellings':
      parts.push(keptLevelText(cause.kept));
      break;
    case 'joined':
      if (cause.example) parts.push(`such as ${cause.example.from} under ${cause.example.to}`);
      break;
    case 'read-past':
    case 'forget':
      if (cause.book) parts.push(cause.book);
      break;
    case 'anki': {
      const known = record.words.filter((w) => w.after === KNOWN).length;
      if (known > 0) parts.push(`${formatCount(known)} ${levelName(KNOWN)}`);
      if (n + (cause.phrases?.length ?? 0) > 0 && cause.notes) parts.push(notesText(cause.notes.length));
      break;
    }
    case 'rest-of-chapter':
      parts.push(`${formatCount(n)} ${n === 1 ? 'word' : 'words'}`);
      if (cause.book) parts.push(cause.book);
      break;
  }
  return parts.filter(Boolean).join(' · ');
}
