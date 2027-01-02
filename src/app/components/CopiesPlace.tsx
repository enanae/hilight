/**
 * Copies of your words (stories KW3, KW4, KW5): a desk place, not Settings, which hold choices only. It says when a
 * copy was last saved and how many words changed since, saves and opens copies, shows what a copy would do before it
 * changes anything, and lists the changes to many words at once, each with an Undo that lasts 30 days.
 */
import { whileWorking } from '../while-working';
import { Fragment, type JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { CopyAnswer, CopyPreview, LanguagePreview } from '../backup';
import type { Clash } from '../../vocab/newer-wins';
import { levelOrder } from '../../vocab/vocabulary';
import { PickOne } from './PickOne';
import { backupNotes } from '../backup-settings';
import { changesSinceBackup, copySavedVersion, lastCopySaved, savedChanges } from '../backup-tally';
import { aboutBackups, riskClues, sinceLastBackup, whereWordsAre } from '../backup-risk';
import { COPY_MESSAGE, copyQuestion, openCopyFile } from '../copies';
import { deviceHere, sendsCopies, withArticle } from '../../device-kind';
import { formatCount, joinAnd } from '../format';
import { pressWord } from '../input-modality';
import { languageName, levels, modal, openSettingsAt, vocabularyVersion } from '../state';
import { Modal } from './Modal';
import { FrameSlot } from './frame/FrameSlot';
import { PlacedMessage } from './PlacedMessage';
import { knownName, levelName, RecentChanges } from './copies/RecentChanges';
import { MoveSteps, moveButtonName } from './copies/MoveSteps';
import { ignoredIn } from '../../vocab/ignored-words';
import { UpdateCopiesSection } from './copies/UpdateCopies';
import { dayAndTime, shortDay } from '../day-text';
import { BookSection } from './settings/parts';
import { PLACE_NAMES } from '../place-names';

export function CopiesPlace(): JSX.Element {
  const question = copyQuestion.value;
  const close = () => {
    question?.answer(null);
    modal.value = null;
  };
  return (
    <Modal
      title={question ? `Restore this ${copyNoun(question.preview)}?` : PLACE_NAMES.copies}
      class="copies-place"
      place="copies"
      onClose={close}
      // Looking at a copy is one step in: "‹ Backups" goes back and opens nothing.
      back={question ? { label: PLACE_NAMES.copies, onBack: () => question.answer(null) } : null}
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
      <BookSection title={PLACE_NAMES.copies}>
        <p class="copies-last">{lastCopyLine()}</p>
        <p class="ink-note">{aboutBackups(riskClues(), lastCopySaved() !== undefined && changesSinceBackup() === 0)}</p>
        <div class="copies-actions">
          <FrameSlot name="last-start">
            <button type="button" class="btn btn-primary" onClick={save}>
              Back up now
            </button>
          </FrameSlot>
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
        {/* The reminder, and what a backup holds: looked for here first by 3 of 3 readers (25 Dec 2026). */}
        <div class="copies-actions">
          <button type="button" class="btn btn-secondary" onClick={() => openSettingsAt({ page: 'backup-options' }, 'copies')}>
            Backup options
          </button>
        </div>
      </BookSection>
      <BookSection title="Move to another device">
        {/* On a computer, Back up now above saves it; on a phone this one goes on to Send. */}
        <MoveSteps />
        {sendsCopies() && (
          <div class="copies-actions">
            <button type="button" class="btn btn-secondary" onClick={save}>
              {moveButtonName()}
            </button>
          </div>
        )}
      </BookSection>
      <BookSection title="Recent changes">
        <RecentChanges />
      </BookSection>
      <UpdateCopiesSection />
    </div>
  );
}

/** What a backup holds, as the reader chose in Settings (KW15). */
function holdsText(): string {
  const parts = ['your words', 'phrases', ...(backupNotes.value ? ['notes'] : []), 'practice history'];
  return `${parts.join(', ')} and books`;
}

/** "Your last backup was on Thu 27 Nov, 21:40. Since then, 46 words have changed." */
function lastCopyLine(): string {
  const saved = lastCopySaved();
  if (saved === undefined) return `You have no backup yet. ${whereWordsAre(riskClues())}`;
  return `Your last backup was on ${dayAndTime(saved)}. ${sinceLastBackup(savedChanges())}`;
}

// ─── Opening a copy (story KW3) ───────────────────────────────────────

/** The list of words with another level is shown up to this many words in a language (KW10); over it, the newer change is kept for all. */
export const MOST_CLASHES = 20;

type LanguagePicks = ReadonlyMap<string, ReadonlyMap<string, 'copy' | 'here'>>;

function CopyQuestion({ preview, answer, replaceFirst = false }: { preview: CopyPreview; answer(open: CopyAnswer | null): void; replaceFirst?: boolean }): JSX.Element {
  const [picks, setPicks] = useState<LanguagePicks>(new Map());
  const [keepSettings, setKeepSettings] = useState(false);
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
  const add = () => answer({ kind: 'add', picks, keepSettings });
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
      {preview.settingsChange && <SettingsQuestion names={preview.settingsChange} keep={keepSettings} onPick={setKeepSettings} />}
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
    </div>
  );
}

/** Settings named before Add changes them; more than this are counted (D-054: one short line). */
const SETTINGS_NAMED = 3;

/** Whether the settings change with the words: on a new device they should, and a reader who wants only the words keeps their own. */
function SettingsQuestion({ names, keep, onPick }: { names: readonly string[]; keep: boolean; onPick(keep: boolean): void }): JSX.Element {
  return (
    <div class="copies-settings">
      <p class="copies-settings-change" id="copies-settings-change">{settingsChangeText(names)}</p>
      <PickOne
        labelledBy="copies-settings-change"
        options={[
          { value: false, label: 'Match the backup' },
          { value: true, label: 'Keep my settings' },
        ]}
        value={keep}
        onChange={onPick}
      />
    </div>
  );
}

/** "These settings are different in the backup: text size and colours." Only those with another value here (D-054). */
export function settingsChangeText(names: readonly string[]): string {
  const named = names.length <= SETTINGS_NAMED + 1 ? [...names] : [...names.slice(0, SETTINGS_NAMED), `${formatCount(names.length - SETTINGS_NAMED)} more`];
  return `${names.length === 1 ? 'This setting is' : 'These settings are'} different in the backup: ${joinAnd(named)}.`;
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
  const ignored = ignoredIn(lang.language);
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
    // Known is counted in words, ignored words left out, as previewCopy counts it (rule 8): a clash is one word, under its key.
    if (ignored(clash.word)) continue;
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

/** "3 days", "7 weeks", "5 months". */
export function gapText(ms: number): string {
  const days = Math.round(ms / (24 * 60 * 60 * 1000));
  if (days < 1) return 'less than a day';
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 61) return `${Math.round(days / 7)} weeks`;
  return `${Math.round(days / 30)} months`;
}