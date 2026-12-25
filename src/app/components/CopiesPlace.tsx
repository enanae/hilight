/**
 * Copies of your words (stories KW3, KW4, KW5): a desk place, not Settings, which hold choices only. It says when a
 * copy was last saved and how many words changed since, saves and opens copies, shows what a copy would do before it
 * changes anything, and lists the changes to many words at once, each with an Undo that lasts 30 days.
 */
import { addToGroup } from '../../groups';
import { pressedFirst, whileWorking } from '../while-working';
import { Fragment, type JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CopyAnswer, CopyPreview, LanguagePreview } from '../backup';
import type { Clash } from '../../vocab/newer-wins';
import { levelOrder } from '../../vocab/vocabulary';
import { PickOne } from './PickOne';
import { backupNotes } from '../backup-settings';
import { levelName as nameOfLevel } from './LevelMark';
import { isStoredLevel, type Level, type WordLevel } from '../../types';
import { changesSinceBackup, copySavedVersion, lastCopySaved } from '../backup-reminder';
import { CHANGES_MESSAGE, COPY_MESSAGE, changeShown, copyQuestion, openCopyFile } from '../copies';
import { deviceHere, sendFileStep, sendsCopies, withArticle } from '../../device-kind';
import { formatCount } from '../format';
import { pressWord } from '../input-modality';
import { LANGUAGES, languageName, levels, modal, sayInPlace, vocabularyVersion } from '../state';
import { KEEP_CHANGES_DAYS, changesVersion, listChanges, planUndo, undoChange, forgetChange, type ChangeRecord, type UndoPlan } from '../../vocab/changes';
import { changedWords, namesOf, rowsWordCount } from '../../vocab/word-count';
import { vocabulary } from '../../vocab/vocabulary';
import { listUpdateCopies, updateCopies, type UpdateCopy } from '../update-copy';
import { Modal } from './Modal';
import { PlacedMessage } from './PlacedMessage';
import { BookSection } from './settings/parts';
import { PanelTapHint } from './vocab/PanelTapHint';
import { PanelWord } from './vocab/PanelWord';

/** Changes shown before "See all". */
const FIRST_CHANGES = 3;

export function CopiesPlace(): JSX.Element {
  const question = copyQuestion.value;
  const close = () => {
    question?.answer(null);
    modal.value = null;
  };
  return (
    <Modal
      title={question ? `Restore this ${copyNoun(question.preview)}?` : 'Backups'}
      class="copies-place"
      place="copies"
      onClose={close}
      // Looking at a copy is one step in: "‹ Backups" goes back and opens nothing.
      back={question ? { label: 'Backups', onBack: () => question.answer(null) } : null}
    >
      {question ? <CopyQuestion preview={question.preview} answer={question.answer} replaceFirst={question.replaceFirst} /> : <CopiesMain />}
    </Modal>
  );
}

// ─── The place ────────────────────────────────────────────────────────

function CopiesMain(): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  void copySavedVersion.value;
  void vocabularyVersion.value;
  const open = async (field: HTMLInputElement) => {
    const file = field.files?.[0];
    field.value = '';
    if (file) await openCopyFile(file);
  };
  const save = whileWorking(() => import('../backup').then((m) => m.saveCopy(COPY_MESSAGE)));
  return (
    <div class="book-page-body copies">
      <BookSection title="Backups">
        <p class="copies-last">{lastCopyLine()}</p>
        <div class="copies-actions">
          <button type="button" class="btn btn-primary" onClick={save}>
            Back up now
          </button>
          <button type="button" class="btn btn-secondary" onClick={() => input.current?.click()}>
            Restore from backup
          </button>
          <input
            ref={input}
            type="file"
            class="backup-open-input"
            aria-label="Choose a backup file to restore"
            accept=".json"
            hidden
            onChange={(e) => void open(e.currentTarget)}
          />
        </div>
        <PlacedMessage place="copies" itemKey={COPY_MESSAGE.key} class="data-row-message" />
        <p class="ink-note">{`A backup holds ${holdsText()}, with your place in each book. You save the file yourself, and HiLight never uploads it.`}</p>
      </BookSection>
      <MoveSection onSave={save} />
      <ChangesSection />
      <UpdateCopiesSection />
    </div>
  );
}

/** What a backup holds, as the reader chose in Settings (KW15). */
function holdsText(): string {
  const parts = ['your words', 'phrases', ...(backupNotes.value ? ['notes'] : []), 'practice history'];
  return `${parts.join(', ')} and books`;
}

/**
 * Moving to another device, for new-phone day (story KW13): three steps, and Back up now that sends on a phone (the
 * share sheet, so the reader never needs that word). Before the old phone is reset.
 */
function MoveSection({ onSave }: { onSave(event: MouseEvent): void }): JSX.Element {
  const phone = sendsCopies();
  return (
    <BookSection title="Move to another device">
      <ol class="copies-move-steps">
        <li>{sendFileStep()}</li>
        <li>On the other device, open HiLight and choose Restore from backup.</li>
        <li>Do this before you reset the old device.</li>
      </ol>
      {/* On a computer, Back up now above saves it; on a phone this one goes on to Send. */}
      {phone && (
        <div class="copies-actions">
          <button type="button" class="btn btn-secondary" onClick={onSave}>
            Back up and send
          </button>
        </div>
      )}
    </BookSection>
  );
}

/** "Your last backup was on Thu 27 Nov, 21:40. Since then, 46 words have changed." */
function lastCopyLine(): string {
  const saved = lastCopySaved();
  if (saved === undefined) return `You have no backup yet, so your words are only on ${deviceHere()}.`;
  const changed = changesSinceBackup();
  const since = changed === 0 ? 'No word levels have changed since then.' : `Since then, ${formatCount(changed)} ${changed === 1 ? 'word has' : 'words have'} changed.`;
  return `Your last backup was on ${dayAndTime(saved)}. ${since}`;
}

// ─── Changes (story KW4) ──────────────────────────────────────────────

function ChangesSection(): JSX.Element {
  const version = changesVersion.value;
  const [list, setList] = useState<ChangeRecord[] | null>(null);
  const [all, setAll] = useState(false);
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
  const shown = list && !all ? list.slice(0, FIRST_CHANGES) : list;
  return (
    <BookSection title="Recent changes">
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
    </BookSection>
  );
}

// ─── Copies from before updates (docs/keeping-words-safe.md, threat 4) ───

/** The copies HiLight kept just before each of its last updates, each restored as a backup is; nothing until one is kept. */
function UpdateCopiesSection(): JSX.Element | null {
  const list = updateCopies.value;
  // Words are counted under their dictionary form, which needs each language's words read first (N-home-01).
  const [, setLoaded] = useState(0);
  useEffect(() => {
    void listUpdateCopies();
  }, []);
  useEffect(() => {
    let live = true;
    const languages = new Set(list.flatMap((copy) => [...copyRowsByLanguage(copy.backup.words).keys()]));
    void Promise.all([...languages].map((language) => vocabulary.load(language))).then(() => live && setLoaded((n) => n + 1));
    return () => {
      live = false;
    };
  }, [list]);
  if (list.length === 0) return null;
  const restore = (copy: UpdateCopy) => {
    const name = `HiLight words, before the update of ${dayAndTime(copy.saved)}.json`;
    void openCopyFile(new File([JSON.stringify(copy.backup)], name, { type: 'application/json' }), undefined, { replaceFirst: true });
  };
  return (
    <BookSection title="Before each update">
      <p class="try-hint">Your words as they were just before each of the last updates of HiLight.</p>
      <ul class="copies-changes copies-before-updates">
        {list.map((copy) => (
          <li key={copy.saved} class="copies-change">
            <div class="copies-change-line">
              <span class="copies-change-text">
                {dayAndTime(copy.saved)}
                <span class="try-hint">{wordsText(copyWordCount(copy.backup.words))}</span>
              </span>
              <span class="copies-change-buttons">
                <button type="button" class="btn btn-secondary btn-small" onClick={() => restore(copy)}>
                  Restore
                </button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </BookSection>
  );
}

const wordsText = (n: number): string => `${formatCount(n)} ${n === 1 ? 'word' : 'words'}`;

/** A copy's stored rows by language, those in the app's languages with a level only. */
function copyRowsByLanguage(rows: readonly unknown[]): Map<string, WordLevel[]> {
  const codes = new Set<string>(LANGUAGES.map(({ code }) => code));
  const byLanguage = new Map<string, WordLevel[]>();
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;
    const { language, word, level } = row as Record<string, unknown>;
    if (typeof language !== 'string' || !codes.has(language) || typeof word !== 'string' || !isStoredLevel(level)) continue;
    addToGroup(byLanguage, language, { word, level });
  }
  return byLanguage;
}

/**
 * The words in a copy kept before an update, counted as Vocabulary and the restore preview's "Words in it" count them
 * (N-home-01, docs/numbers.md): each word once per language, forms, names and rows at level 0 left out.
 */
export function copyWordCount(rows: readonly unknown[]): number {
  let total = 0;
  for (const [language, languageRows] of copyRowsByLanguage(rows)) total += rowsWordCount(language, languageRows);
  return total;
}

/** Words shown first when a change's words are opened; "Show all" lists the rest. */
const SHOWN_WORDS = 60;

function ChangeRow({ record }: { record: ChangeRecord }): JSX.Element {
  const [plan, setPlan] = useState<UndoPlan | null>(null);
  // Opened from a message about this change (R23 nina-3): its words listed, and brought into view.
  const [open, setOpen] = useState(() => changeShown.peek() === record.id);
  const row = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (changeShown.peek() !== record.id) return;
    changeShown.value = null;
    row.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  const ask = async () => setPlan(await planUndo(record, vocabulary));
  const undo = async () => {
    const n = wordCountOf(record, await undoChange(record, vocabulary));
    sayInPlace('copies', CHANGES_MESSAGE.key, n === 0 ? 'Nothing was undone.' : `Undid the change to ${formatCount(n)} ${n === 1 ? 'word' : 'words'}.`);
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
            <button type="button" class="btn btn-secondary btn-small" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? 'Hide words' : 'Show words'}
            </button>
            {/* Forms joined at one level are one word: there is nothing to give back (R22 hana-1). */}
            {record.cause.kind !== 'joined' && (
              <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(ask)}>
                Undo
              </button>
            )}
          </span>
        )}
      </div>
      {open && <ChangeWords record={record} />}
      {plan && (
        <UndoQuestion
          back={wordCountOf(record, plan.back)}
          total={wordCountOf(record, record.words)}
          onCancel={() => setPlan(null)}
          onUndo={undo}
          onForget={() => forgetChange(record.id)}
        />
      )}
    </li>
  );
}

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
  onCancel,
  onUndo,
  onForget,
}: {
  /** Words that still have the level the change gave them. */
  back: number;
  total: number;
  onCancel(): void;
  onUndo(): Promise<void>;
  onForget(): Promise<void>;
}): JSX.Element {
  const n = back;
  // The words changed since: every word of the change that does not go back.
  const stay = Math.max(0, total - n);
  if (n === 0) {
    return (
      <div class="copies-undo-question" role="group">
        <p>{`You have changed ${total === 1 ? 'this word' : `all ${formatCount(total)} words`} since then, so Undo would change nothing.`}</p>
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
  const words = (k: number) => `${formatCount(k)} ${k === 1 ? 'word' : 'words'}`;
  const stayText = stay === 0 ? '' : ` You have changed ${formatCount(stay)} of them since then, so ${stay === 1 ? 'it stays as it is' : 'those stay as they are'}.`;
  return (
    <div class="copies-undo-question" role="group">
      <p>{`Undo ${words(total)}?${stayText}`}</p>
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

/** How many days a change can be undone, as the changes store keeps them (B2 leftover: the text said 30 on its own). */

const knownName = (): string => levels.value.at(-1)!.name;
/** A level's name as the reader set it, for any stored id (one the levels leave out has the level it is shown at). */
const levelName = (id: Level): string => nameOfLevel(levels.value, id);

/** The line in the reader's words: what changed, not how. */
export function changeTitle(record: ChangeRecord): string {
  const n = (record.cause.kind === 'forget' && record.cause.count) || wordCountOf(record, record.words);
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
    case 'joined':
      return n === 1 ? '1 saved form of a word now listed under its dictionary form' : `${formatCount(n)} saved forms of words now listed under their dictionary forms`;
    case 'read-past':
      return `${words} marked ${knownName()} when you turned the page`;
    case 'rest-of-chapter':
      return `Rest of a chapter marked ${knownName()}`;
    case 'forget':
      return `${words} set back to Unknown`;
  }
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
      else parts.push(cause.kept === 'set' ? 'each kept the level you set last' : cause.kept === 'further' ? 'each kept the higher level' : 'each kept the level you set last, or else the higher one');
      break;
    case 'joined':
      if (cause.example) parts.push(`such as ${cause.example.from} under ${cause.example.to}`);
      break;
    case 'read-past':
    case 'forget':
      if (cause.book) parts.push(cause.book);
      break;
    case 'rest-of-chapter':
      parts.push(`${formatCount(n)} ${n === 1 ? 'word' : 'words'}`);
      if (cause.book) parts.push(cause.book);
      break;
  }
  return parts.filter(Boolean).join(' · ');
}

function joinAnd(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

// ─── Opening a copy (story KW3) ───────────────────────────────────────

/** The list of words with another level is shown up to this many words in a language (KW10); over it, the newer change is kept for all. */
export const MOST_CLASHES = 20;

type LanguagePicks = ReadonlyMap<string, ReadonlyMap<string, 'copy' | 'here'>>;

function CopyQuestion({ preview, answer, replaceFirst = false }: { preview: CopyPreview; answer(open: CopyAnswer | null): void; replaceFirst?: boolean }): JSX.Element {
  const [picks, setPicks] = useState<LanguagePicks>(new Map());
  // Replace asks first (KW9): which language, when the backup holds several, then the numbers. A copy kept before an
  // update opens at that question: Add keeps the newer change of each word, so it could not undo what an update did.
  const replaceAt = (): string | 'which' => (preview.languages.length === 1 ? preview.languages[0]!.language : 'which');
  const [replacing, setReplacing] = useState<string | 'which' | null>(replaceFirst && preview.languages.length > 0 ? replaceAt() : null);
  const before =
    preview.savedAt !== undefined && preview.lastChangeHere !== undefined && preview.savedAt < preview.lastChangeHere
      ? gapText(preview.lastChangeHere - preview.savedAt)
      : null;
  const shown = preview.languages.map((lang) => withLanguagePicks(lang, picks.get(lang.language)));
  const noWordNewer = shown.length > 0 && shown.every((l) => l.added === 0 && l.newer === 0);
  // Phrases and books the backup has that are not here are something newer too: Add brings them (promise D-052).
  const count = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;
  const extras = [
    preview.phrasesNew && count(preview.phrasesNew, 'phrase', 'phrases'),
    preview.booksNew && count(preview.booksNew, 'book', 'books'),
  ].filter((part): part is string => Boolean(part));
  const nothingNewer = noWordNewer && extras.length === 0;
  const add = () => answer({ kind: 'add', picks });
  const pick = (language: string, word: string, side: 'copy' | 'here') => {
    const next = new Map(picks);
    next.set(language, new Map(picks.get(language)).set(word, side));
    setPicks(next);
  };
  if (replacing === 'which') return <WhichLanguage preview={preview} onPick={setReplacing} onCancel={() => setReplacing(null)} />;
  if (replacing !== null) {
    const lang = preview.languages.find((l) => l.language === replacing)!;
    return <ReplaceQuestion preview={preview} lang={lang} onKeep={() => answer(null)} onReplace={() => answer({ kind: 'replace', language: replacing })} />;
  }
  const replace = () => setReplacing(replaceAt());
  const noun = copyNoun(preview);
  return (
    <div class="book-page-body copies">
      {preview.languages.length === 0 && <p class="copies-none">This {noun} holds no words.</p>}
      {shown.map((lang, i) => (
        <Fragment key={lang.language}>
          {/* Said once, in the first language's card: an older backup is what the reader most needs to see. */}
          <LanguageQuestion preview={preview} lang={lang} note={i === 0 && before ? `Saved ${before} before your last change here.` : null} />
          {lang.clashes.length > 0 && lang.clashes.length <= MOST_CLASHES && (
            <Clashes noun={noun} lang={lang} picks={picks.get(lang.language)} onPick={(word, side) => pick(lang.language, word, side)} />
          )}
        </Fragment>
      ))}
      {nothingNewer && <p class="copies-warning copies-nothing-newer">Nothing in this {noun} is newer than your words here.</p>}
      {noWordNewer && extras.length > 0 && (
        <p class="copies-warning copies-nothing-newer">
          No word in this {noun} is newer than your words here, but it has {joinAnd(extras)} that {(preview.phrasesNew ?? 0) + (preview.booksNew ?? 0) === 1 ? 'is' : 'are'} not here.
        </p>
      )}
      <p class="try-hint">Where a word differs, the newer change is kept. Notes from both are kept.</p>
      {/* A backup with nothing newer makes keeping the words as they are the main answer (step 1 walk, Priya). */}
      <div class="copies-actions">
        {nothingNewer ? (
          <>
            <button type="button" class="btn btn-primary" onClick={() => answer(null)}>
              Keep my words as they are
            </button>
            <button type="button" class="btn btn-secondary" onClick={add}>
              Add from this {noun}
            </button>
          </>
        ) : (
          <button type="button" class="btn btn-primary" onClick={add}>
            Add from this {noun}
          </button>
        )}
        {preview.languages.length > 0 && (
          <button type="button" class="btn btn-secondary" onClick={replace}>
            Replace my words with this {noun}…
          </button>
        )}
        {!nothingNewer && (
          <button type="button" class="btn btn-secondary" onClick={() => answer(null)}>
            Cancel
          </button>
        )}
      </div>
      {preview.settingsChange && <p class="try-hint copies-settings-change">{settingsChangeText(preview.settingsChange)}</p>}
    </div>
  );
}

/** Settings named before Add changes them; more than this are counted (D-054: one short line). */
const SETTINGS_NAMED = 3;

/** "These settings will change to match the backup: text size and colours." Only those with another value here (D-054). */
export function settingsChangeText(names: readonly string[]): string {
  const named = names.length <= SETTINGS_NAMED + 1 ? [...names] : [...names.slice(0, SETTINGS_NAMED), `${formatCount(names.length - SETTINGS_NAMED)} more`];
  return `These settings will change to match the backup: ${joinAnd(named)}.`;
}

/** What the file is called: an older word list holds words only, and is not called a backup. */
function copyNoun(preview: CopyPreview): 'backup' | 'word list' {
  return preview.kind === 'words' ? 'word list' : 'backup';
}

/** A language's counts with the reader's picks in its list of words with another level. */
export function withLanguagePicks(lang: LanguagePreview, picks: ReadonlyMap<string, 'copy' | 'here'> | undefined): LanguagePreview {
  if (!picks || picks.size === 0) return lang;
  const known = levels.value.at(-1)!.id;
  let { newer, keptHere, knownAfter } = lang;
  const names = namesOf(lang.language);
  for (const clash of lang.clashes) {
    const side = picks.get(clash.word);
    if (side === undefined || side === clash.kept) continue;
    const from = side === 'here' ? clash.copy.level : clash.here.level;
    const to = side === 'here' ? clash.here.level : clash.copy.level;
    if (side === 'here') {
      newer--;
      keptHere++;
    } else {
      newer++;
      keptHere--;
    }
    // Known is counted in words, names left out, as previewCopy counts it (rule 8): a clash is one word, under its key.
    if (names?.has(clash.word)) continue;
    if (from === known && to !== known) knownAfter--;
    else if (from !== known && to === known) knownAfter++;
  }
  return { ...lang, newer, keptHere, knownAfter };
}

/** Up to 20 words with another level in the backup: both sides, the newer one picked; a tap picks the other (KW10). */
function Clashes({ noun, lang, picks, onPick }: { noun: string; lang: LanguagePreview; picks: ReadonlyMap<string, 'copy' | 'here'> | undefined; onPick(word: string, side: 'copy' | 'here'): void }): JSX.Element {
  const n = lang.clashes.length;
  // Words that would go down a level come first: those are the ones a reader most needs to see.
  const goesDown = (c: Clash) => (c.kept === 'copy' && levelOrder(c.copy.level) < levelOrder(c.here.level) ? 0 : 1);
  const clashes = [...lang.clashes].sort((a, b) => goesDown(a) - goesDown(b));
  const takes = lang.newer;
  return (
    <BookSection title={`${formatCount(n)} ${n === 1 ? 'word has' : 'words have'} another level in the ${noun} · ${languageName(lang.language)}`}>
      <p class="try-hint">{`HiLight picked the newer level for each word. ${pressWord()} the other level to keep it instead.`}</p>
      <ul class="copies-clashes" lang={lang.language}>
        {clashes.map((clash) => (
          <li key={clash.word} class="copies-clash">
            <span class="copies-clash-word">{clash.word}</span>
            <PickOne
              label={clash.word}
              value={picks?.get(clash.word) ?? clash.kept}
              onChange={(side) => onPick(clash.word, side)}
              options={[
                { value: 'copy' as const, label: levelName(clash.copy.level), detail: <span class="cell-detail">{sideDetail(`In the ${noun}`, clash.copy.changed)}</span> },
                { value: 'here' as const, label: levelName(clash.here.level), detail: <span class="cell-detail">{sideDetail(`On ${deviceHere()}`, clash.here.changed)}</span> },
              ]}
            />
          </li>
        ))}
      </ul>
      <p class="copies-clash-total">
        {takes === 0 ? `No word will get the ${noun}’s level.` : `${formatCount(takes)} ${takes === 1 ? 'word' : 'words'} will get the ${noun}’s level.`}
      </p>
    </BookSection>
  );
}

function sideDetail(where: string, changed: number | undefined): string {
  return changed === undefined ? where : `${where}, ${shortDay(changed)}`;
}

/** A backup with several languages: which one to replace (KW9). A backup never touches another language's words. */
function WhichLanguage({ preview, onPick, onCancel }: { preview: CopyPreview; onPick(language: string): void; onCancel(): void }): JSX.Element {
  return (
    <div class="book-page-body copies">
      <BookSection title="Words in which language?">
        <p class="try-hint">Only the words in that language are replaced. The others stay as they are.</p>
        <div class="copies-actions">
          {preview.languages.map((lang) => (
            <button key={lang.language} type="button" class="btn btn-secondary" onClick={() => onPick(lang.language)}>
              {languageName(lang.language)}
            </button>
          ))}
        </div>
      </BookSection>
      <div class="copies-actions">
        <button type="button" class="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Replace asks with numbers and the language; keeping the words as they are is the main answer (KW9). */
function ReplaceQuestion({ preview, lang, onKeep, onReplace }: { preview: CopyPreview; lang: LanguagePreview; onKeep(): void; onReplace(): void }): JSX.Element {
  const name = languageName(lang.language);
  const day = preview.savedAt !== undefined ? shortDay(preview.savedAt) : null;
  const { changeLevel, added, removed, knownAfter } = lang.replace;
  const count = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;
  const facts = [
    changeLevel > 0 && `${count(changeLevel, 'word', 'words')} will change level.`,
    added > 0 && `${count(added, 'word', 'words')} from the ${copyNoun(preview)} will be added.`,
    removed > 0 && `${count(removed, 'word', 'words')} you added after the ${copyNoun(preview)} was saved will be removed.`,
    lang.knownBefore !== knownAfter && `${knownName()}: ${formatCount(lang.knownBefore)} → ${formatCount(knownAfter)}.`,
  ].filter(Boolean);
  const others = preview.languages.filter((l) => l.language !== lang.language).map((l) => languageName(l.language));
  const nothing = changeLevel === 0 && added === 0 && removed === 0;
  const noun = copyNoun(preview);
  return (
    <div class="book-page-body copies">
      <BookSection title={`Replace your ${name} words with the ${noun}${day ? ` from ${day}` : ''}?`}>
        <p class="copies-replace-facts">{nothing ? `Your ${name} words already match this ${noun}.` : facts.join(' ')}</p>
        <p class="try-hint">
          HiLight first saves your word levels as they are now, so Undo under Recent changes can bring them back.
          {others.length > 0 && ` Your ${joinAnd(others)} words are not touched.`}
        </p>
      </BookSection>
      <div class="copies-actions">
        <button type="button" class="btn btn-primary" onClick={onKeep}>
          Keep my words as they are
        </button>
        {!nothing && (
          <button type="button" class="btn btn-secondary" onClick={onReplace}>
            {day ? `Replace with ${day}` : 'Replace my words'}
          </button>
        )}
      </div>
    </div>
  );
}

function LanguageQuestion({ preview, lang, note }: { preview: CopyPreview; lang: LanguagePreview; note: string | null }): JSX.Element {
  const name = languageName(lang.language);
  const rows: [string, string][] = [];
  if (preview.device || preview.savedAt !== undefined) {
    rows.push([preview.device ? `Saved on ${withArticle(preview.device)}` : 'Saved', preview.savedAt !== undefined ? dayAndTime(preview.savedAt) : '']);
  }
  rows.push(['Words in it', formatCount(lang.inCopy)], [`Words on ${deviceHere()}`, formatCount(lang.here)]);
  const noun = copyNoun(preview);
  const plan: [string, string][] = [
    [`New words from the ${noun}`, formatCount(lang.added)],
    [`Newer in the ${noun}, so they take its level`, formatCount(lang.newer)],
    [`Changed here since the ${noun}, so they stay as they are`, formatCount(lang.keptHere)],
    [knownName(), lang.knownBefore === lang.knownAfter ? formatCount(lang.knownBefore) : `${formatCount(lang.knownBefore)} → ${formatCount(lang.knownAfter)}`],
  ];
  return (
    <>
      <BookSection title={`The ${noun} · ${name}`}>
        <Rows rows={rows} />
        {note && <p class="copies-warning">{note}</p>}
      </BookSection>
      <BookSection title={`If you add from this ${noun}`}>
        <Rows rows={plan} />
      </BookSection>
    </>
  );
}

function Rows({ rows }: { rows: [string, string][] }): JSX.Element {
  return (
    <dl class="copies-rows">
      {rows.map(([name, value]) => (
        <div class="copies-row" key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// ─── Dates ────────────────────────────────────────────────────────────

/** "Thu 27 Nov, 21:40"; with the year when it is not this year's. */
export function dayAndTime(at: number, now = Date.now()): string {
  const date = new Date(at);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  const day = date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(!sameYear && { year: 'numeric' }),
  });
  const time = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${day}, ${time}`;
}

/** "13 Oct". */
function shortDay(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

/** "Today, 11:02", "Yesterday", "5 Dec". */
export function whenText(at: number, now = Date.now()): string {
  const date = new Date(at);
  const today = new Date(now);
  if (date.toDateString() === today.toDateString()) return `Today, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return shortDay(at);
}

/** "3 days", "7 weeks", "5 months". */
export function gapText(ms: number): string {
  const days = Math.round(ms / (24 * 60 * 60 * 1000));
  if (days < 1) return 'less than a day';
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 61) return `${Math.round(days / 7)} weeks`;
  return `${Math.round(days / 30)} months`;
}
