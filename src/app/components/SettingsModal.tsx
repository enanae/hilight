import type { Book } from '../../types';
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { connectionKnowledge, type ConnectionInfo } from '../../dictionary/fetch-ahead';
import { fetchAheadSetting, getDictionarySetting, setDictionarySetting, type FetchAheadValue } from '../../dictionary/settings';
import { analyserFor } from '../../text/analysers/index';
import { modelBase } from '../../translate/model-base';
import { removeTranslationData, translationDataOnDevice } from '../../translate/translator';
import { reader } from '../actions';
import { analyserAnswer, analyserState, refreshAnalyserDownloaded, removeAnalyserFile, setAnalyserEnabled } from '../analysers';
import { formTableBytes, formTableLoads, formTablesEnabled, formTablesManifest, refreshFormTables, removeFormTableData, setFormTablesEnabled } from '../form-tables';
import type { TableFile } from '../../forms/download';
import {
  LANGUAGES,
  analyserDownloaded,
  analyserHeld,
  analyserTimes,
  justify,
  language,
  languageName,
  modal,
  showLastSeen,
  closeSettings,
  settingsFromPractice,
  toolbarBottom,
  verticalText,
  type AnalyserState,
  type AnalyserTiming,
  type Justify,
} from '../state';
import { phraseWordCards } from '../../practice/phrase-words';
import { CARD_COUNTS, practiceCards, practiceDirection, practicePhrases, practiceSentence, practiceSetsLevel, type Direction, type PhraseOrder } from '../../practice/settings';
import { LineSpacingChoice, TextSize } from './AppearanceControls';
import { CorrectionSettings } from './CorrectionSettings';
import { LanguageSelect } from './Header';
import { Modal } from './Modal';
import { SegmentedChoice, ThemeChoice } from './ThemeChoice';
import { moveAfterMark, stopAtKnown } from '../word-mode';
import { tapChangesLevel } from '../level-ring';
import { strongerMarks } from '../mark-strength';
import { gestureScheme } from '../gesture-scheme';
import type { GestureScheme } from '../../reader/gestures';
import { WordLevelSettings } from './WordLevelSettings';
import { UseRecordSettings } from './UseRecordSettings';
import { SoundSettings } from './SoundSettings';

/** How long "Saved" shows beside a dictionary field after a change. */
const SAVED_SHOWN_MS = 2000;

const GESTURE_OPTIONS: { value: GestureScheme; label: string }[] = [
  { value: 'hold-menu', label: 'Tap for definition' },
  { value: 'ring', label: 'Tap to change level' },
];

/** What each choice of touch gestures does, under the choice. */
const GESTURE_HINTS: Partial<Record<GestureScheme, string>> = {
  'hold-menu': 'Tap a word for its definition. Hold a word, then slide up to Learning or Known to mark it, or slide along the line to select a phrase.',
  ring: 'Tap a word to move it to the next level. Hold a word for its definition, or hold and slide to choose a level. Slide along the line to select a phrase.',
};

const JUSTIFY_OPTIONS: { value: Justify; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

/**
 * The Vertical text switch's hint. With a Japanese or Chinese book open that is set horizontally, it says why the
 * switch changes nothing for it (fix story S8). Placeholder text, for the writer's review.
 */
function verticalHint(book: Book | null): string {
  const general = 'Display text top-to-bottom in Japanese and Chinese books designed for vertical reading.';
  const lang = book?.language?.split('-')[0];
  if (book && book.vertical !== true && (lang === 'ja' || lang === 'zh')) {
    return `${general} This book is set left to right, so it stays that way.`;
  }
  return general;
}

/** Appearance, the book's language, the word analysers, word corrections and the dictionary; every change applies at once. */
export function SettingsModal() {
  const book = reader.book.value;
  return (
    <Modal title="Settings" class="settings-content" onClose={closeSettings}>
      {/* The book's language is set here only (no longer in the toolbar's More menu): first while a book is open. */}
      {book && <LanguageSection book />}
      <SettingsSection title="Appearance">
        <ThemeChoice />
        <TextSize />
        <LineSpacingChoice />
        <SegmentedChoice
          label="Justify text"
          options={JUSTIFY_OPTIONS}
          value={justify.value}
          onChange={(v) => (justify.value = v)}
          hint="Automatic: uneven right edge on phones, aligned on both edges on wider screens. Chinese and Japanese are always aligned on both edges."
        />
        {/* Placeholder text, for the writer. */}
        <SwitchRow
          label="Stronger word marks"
          checked={strongerMarks.value}
          onChange={(on) => (strongerMarks.value = on)}
          hint="Makes the line under unknown words bolder and adds a line under tinted words, so the marks stand out more. Always on when your device is set to increase contrast."
        />
        <SwitchRow
          label="Show last lookup"
          checked={showLastSeen.value}
          onChange={(on) => (showLastSeen.value = on)}
          hint="In a definition: the sentence where you last looked the word up, from any book."
        />
        <SegmentedChoice
          label="Touch gestures"
          options={GESTURE_OPTIONS}
          value={gestureScheme.value}
          onChange={(v) => (gestureScheme.value = v)}
          hint={GESTURE_HINTS[gestureScheme.value]}
        />
        <SwitchRow
          label="Click or tap a word to change its level"
          checked={tapChangesLevel.value}
          onChange={(on) => (tapChangesLevel.value = on)}
          hint="When on, a mouse click moves a word to the next level, and so does a tap when “Tap to change level” is chosen above. Turn it off to change levels only in the definition."
        />
        <SwitchRow
          label="Vertical text"
          checked={verticalText.value === 'book'}
          onChange={(on) => (verticalText.value = on ? 'book' : 'off')}
          hint={verticalHint(book)}
        />
        {/* Placeholder text, for the writer's review. */}
        <SwitchRow
          label="Toolbar at the bottom"
          checked={toolbarBottom.value}
          onChange={(on) => (toolbarBottom.value = on)}
          hint="On a phone, moves Contents, Text, Word by word, Vocab and More to the bottom of the screen, within reach of your thumb."
        />
      </SettingsSection>
      <WordLevelSettings />
      <WordModeSettings />
      <PracticeSettings />
      <SoundSettings />
      {!book && <LanguageSection book={false} />}
      <AnalyserSettings />
      <TranslationDataSettings />
      <FormTableSettings />
      <CorrectionSettings />
      <UseRecordSettings />
      <DictionarySettings key={language.value} languageCode={language.value} languageName={languageName(language.value)} />
      {/* Placeholder text, for the writer's review. */}
      <SettingsSection title="Privacy">
        <p class="setting-hint">
          Your books, notes and words stay on this device. Only the words you look up are sent, to Wiktionary or to your own dictionary if you set one above.{' '}
          <button type="button" class="upload-link" onClick={() => (modal.value = 'privacy')}>
            Privacy & data
          </button>
        </p>
      </SettingsSection>
    </Modal>
  );
}

/** "This book" with the book's language while a book is open; else the language for books that do not name theirs. */
function LanguageSection({ book }: { book: boolean }) {
  return (
    <SettingsSection title={book ? 'This book' : 'Default language'}>
      <div class="setting-row">
        <label class="setting-label" for="settings-lang">
          {book ? 'Book language' : 'Default book language'}
        </label>
        <LanguageSelect id="settings-lang" class="settings-select" />
        <p class="setting-hint">
          {book
            ? 'Controls how words are split, which dictionary is used, and which vocabulary list your words are saved to. Remembered for this book.'
            : 'Used when opening a book that does not specify its language.'}
        </p>
      </div>
    </SettingsSection>
  );
}

/** The word-by-word mode (word-mode.ts). Placeholder text, for the writer, including the mode's name. */
function WordModeSettings() {
  return (
    <SettingsSection title="Word by word">
      <SwitchRow
        label="Include known words"
        checked={stopAtKnown.value}
        onChange={(on) => (stopAtKnown.value = on)}
        hint="When off, words you already know are skipped. You can also switch this in a definition’s ⋯ menu, or with the A key."
      />
      <SwitchRow
        label="Go to the next word after marking"
        checked={moveAfterMark.value}
        onChange={(on) => (moveAfterMark.value = on)}
        hint="When off, the definition stays on the word after you choose a level. Hold Shift and press a number to mark the word and go on."
      />
    </SettingsSection>
  );
}

const DIRECTION_OPTIONS: { value: Direction; label: string }[] = [
  { value: 'word', label: 'Word first' },
  { value: 'meaning', label: 'Meaning first' },
  { value: 'mixed', label: 'Mixed' },
];

const PHRASE_OPTIONS: { value: PhraseOrder; label: string }[] = [
  { value: 'after', label: 'After single words' },
  { value: 'mixed', label: 'Mixed' },
  { value: 'off', label: 'Off' },
];

const CARD_OPTIONS = CARD_COUNTS.map((n) => ({ value: String(n), label: String(n) }));

/** Practice with cards (story 22.1). Placeholder text, for the writer's review. */
function PracticeSettings() {
  const section = useRef<HTMLElement>(null);
  // Opened from the practice dialog: this section at the top.
  useEffect(() => {
    if (settingsFromPractice.value) section.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  return (
    <SettingsSection title="Practice" sectionRef={section}>
      <SegmentedChoice label="Card direction" options={DIRECTION_OPTIONS} value={practiceDirection.value} onChange={(v) => (practiceDirection.value = v)} />
      <SwitchRow
        label="Sentence on cards"
        checked={practiceSentence.value}
        onChange={(on) => (practiceSentence.value = on)}
        hint="A sentence from the open book, or where you last looked the word up."
      />
      <SegmentedChoice label="Saved phrases" options={PHRASE_OPTIONS} value={practicePhrases.value} onChange={(v) => (practicePhrases.value = v)} />
      {/* The cards of a "Words in phrases" session (src/practice/phrase-words.ts). */}
      {(
        [
          ['gap', 'Words in phrases: gap', 'A saved phrase with one word hidden. Its translation is the clue.'],
          ['meaning', 'Words in phrases: meaning', 'A saved phrase with the word highlighted: what does it mean there?'],
          ['side', 'Words in phrases: side by side', 'All your saved phrases that contain the word, when it is in two or more.'],
        ] as const
      ).map(([kind, label, hint]) => (
        <SwitchRow
          key={kind}
          label={label}
          checked={phraseWordCards.value.includes(kind)}
          onChange={(on) => (phraseWordCards.value = on ? [...phraseWordCards.value, kind] : phraseWordCards.value.filter((k) => k !== kind))}
          hint={hint}
        />
      ))}
      <SegmentedChoice label="Cards per session" options={CARD_OPTIONS} value={String(practiceCards.value)} onChange={(v) => (practiceCards.value = Number(v))} />
      <SwitchRow
        label="Answers change levels"
        checked={practiceSetsLevel.value}
        onChange={(on) => (practiceSetsLevel.value = on)}
        hint="When you know a word again and again over spaced reviews, it is marked Known."
      />
    </SettingsSection>
  );
}

/** A titled group of settings. */
export function SettingsSection({ title, children, sectionRef }: { title: string; children: ComponentChildren; sectionRef?: Ref<HTMLElement> }) {
  const id = useId();
  return (
    <section class="settings-section" aria-labelledby={id} ref={sectionRef}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );
}

/**
 * One on/off setting: its name on the left, a switch on the right, and under
 * the name a muted line for a hint or the setting's state, with any actions
 * at the end of that line. `details` are quieter lines under the row.
 */
export function SwitchRow(props: {
  label: string;
  checked: boolean;
  onChange(on: boolean): void;
  hint?: ComponentChildren;
  actions?: ComponentChildren;
  details?: ComponentChildren;
  class?: string;
}) {
  const id = useId();
  const { label, checked, onChange, hint, actions, details } = props;
  return (
    <div class={props.class ? `setting-row setting-switch ${props.class}` : 'setting-row setting-switch'}>
      <label class="setting-label" for={id}>
        {label}
      </label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        class="switch"
        checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      {(hint || actions) && (
        <div class="setting-hint">
          {hint && <span id={`${id}-hint`}>{hint}</span>}
          {actions && <span class="setting-actions">{actions}</span>}
        </div>
      )}
      {details}
    </div>
  );
}

const ANALYSER_STATES: Record<AnalyserState['kind'], string> = {
  off: 'Not in use',
  loading: 'Downloading',
  on: 'Active',
  failed: 'Could not be loaded',
};

function analyserStateText(state: AnalyserState): string {
  return state.kind === 'loading' ? `Downloading ${Math.round(state.progress * 100)}%` : ANALYSER_STATES[state.kind];
}

const seconds = (ms: number) => (ms / 1000).toFixed(1);

/** One line on how long the last start took, split into getting the file and starting it. */
function timingText(t: AnalyserTiming): string {
  const first = t.cached ? 'from device storage' : 'to download';
  return `Last loaded in ${seconds(t.downloadMs + t.startMs)} seconds (${seconds(t.downloadMs)} s ${first}, ${seconds(t.startMs)} s to prepare).`;
}

/** Each language that has a word analyser: a switch, its state, its size, whether its data is on this device, and a way to remove the data. */
function AnalyserSettings() {
  const analysers = LANGUAGES.flatMap((l) => analyserFor(l.code) ?? []);
  useEffect(() => {
    for (const info of analysers) void refreshAnalyserDownloaded(info.language);
  }, []);
  if (analysers.length === 0) return null;
  return (
    <SettingsSection title="Word data">
      {analysers.map((info) => {
        const state = analyserState(info.language);
        const name = languageName(info.language);
        const held = state.kind === 'off' && analyserHeld.value[info.language] === true;
        const timing = analyserTimes.value[info.language];
        const onDevice = analyserDownloaded.value[info.language] === true;
        // Switched on, and not started in this page yet: an analyser starts with the first book in its language.
        const waiting = state.kind === 'off' && analyserAnswer(info.language) === 'yes';
        const stateText = held
          ? 'Turned off. Reload the page to free up memory.'
          : waiting
            ? `Ready. Starts by itself when you open a ${name} book.`
            : analyserStateText(state);
        return (
          <SwitchRow
            key={info.language}
            class="analyser-row"
            label={name}
            checked={analyserAnswer(info.language) === 'yes'}
            onChange={(on) => setAnalyserEnabled(info.language, on)}
            hint={<span class={`analyser-state analyser-${state.kind}`}>{stateText}</span>}
            actions={
              <>
                {held && (
                  <button type="button" class="popup-link" onClick={() => location.reload()}>
                    Reload
                  </button>
                )}
                {state.kind === 'failed' && (
                  <button type="button" class="popup-link" onClick={() => setAnalyserEnabled(info.language, true)}>
                    Try again
                  </button>
                )}
                {state.kind !== 'loading' && onDevice && (
                  <button type="button" class="popup-link" onClick={() => void removeAnalyserFile(info.language)}>
                    Remove data
                  </button>
                )}
              </>
            }
            details={
              <>
                <p class="setting-detail">
                  {info.benefit} {onDevice ? `Already on this device (${info.sizeMb} MB).` : `Download size: ${info.sizeMb} MB.`} Uses about {info.memoryMb} MB of memory while active.
                </p>
                {timing && <p class="setting-detail">{timingText(timing)}</p>}
              </>
            }
          />
        );
      })}
    </SettingsSection>
  );
}

/** "about 58 MB", or "under 1 MB" for a small amount. */
function sizeText(bytes: number): string {
  const mb = Math.round(bytes / 1e6);
  return mb < 1 ? 'under 1 MB' : `about ${mb} MB`;
}

/**
 * The files of sentence translation on this device (src/translate/): whether
 * any are stored, about how much, and a way to remove them after one
 * confirmation. Shown when this build can download them or some are stored.
 * Placeholder text, for the writer.
 */
function TranslationDataSettings() {
  const [data, setData] = useState<{ files: number; bytes: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const refresh = () => translationDataOnDevice().then(setData, () => setData({ files: 0, bytes: 0 }));
  useEffect(() => void refresh(), []);
  if (data === null || (data.files === 0 && !modelBase())) return null;
  const stored = data.files > 0;

  async function remove(): Promise<void> {
    setRemoving(true);
    try {
      await removeTranslationData();
    } finally {
      setRemoving(false);
      setConfirming(false);
      await refresh();
    }
  }

  return (
    <SettingsSection title="Offline translation data">
      <div class="setting-row">
        <div class="setting-hint" role="status">
          {confirming
            ? `Remove ${sizeText(data.bytes)} of translation data? Translating a sentence on this device needs a new download afterwards.`
            : stored
              ? `On this device: ${sizeText(data.bytes)}. It lets sentences be translated without a connection.`
              : 'Nothing is stored on this device.'}
          {stored && (
            <span class="setting-actions">
              {confirming ? (
                <>
                  <button type="button" class="popup-link" disabled={removing} onClick={() => void remove()}>
                    Remove
                  </button>
                  <button type="button" class="popup-link" disabled={removing} onClick={() => setConfirming(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" class="popup-link" onClick={() => setConfirming(true)}>
                  Remove translation data
                </button>
              )}
            </span>
          )}
        </div>
      </div>
    </SettingsSection>
  );
}

/** "1.4 MB", "0.7 MB": the tables are near 1 MB, where "about 1 MB" would say little. */
function megabytes(bytes: number): string {
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

/**
 * The tables of word forms (src/app/form-tables.ts), per language that has
 * one: a switch for using it, whether it is on this device and its size, a
 * way to remove it after one confirmation, and the sources and licences of
 * the tables. Shown once the list of tables is known (read when Settings
 * opens). Placeholder text, for the writer.
 */
function FormTableSettings() {
  useEffect(() => void refreshFormTables(), []);
  const manifest = formTablesManifest.value;
  if (!manifest) return null;
  const entries = Object.entries(manifest.languages);
  if (entries.length === 0) return null;
  const files = entries.flatMap(([, { files }]) => files);
  return (
    <SettingsSection title="Word forms">
      <p class="setting-hint">Recognises plurals, verb forms and other forms of a word without looking them up online, so they share one level. Downloaded when you open a book in that language.</p>
      {entries.map(([code, { files }]) => (
        <FormTableRow key={code} code={code} files={files} />
      ))}
      <details class="setting-detail form-table-sources">
        <summary>Sources and licences</summary>
        {[...new Map(files.map((file) => [`${file.credit}\n${file.changes}`, file])).values()].map((file) => (
          <p key={file.path} class="setting-detail">
            {file.credit} Licence:{' '}
            <a href={file.licenceUrl} target="_blank" rel="noopener noreferrer">
              {file.licence}
            </a>
            . Changes: {file.changes}
          </p>
        ))}
        <p class="setting-detail">
          <a href={`${import.meta.env.BASE_URL}forms/${manifest.notice}`} target="_blank" rel="noopener noreferrer">
            Full notice
          </a>
        </p>
      </details>
    </SettingsSection>
  );
}

function FormTableRow({ code, files }: { code: string; files: TableFile[] }) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const name = languageName(code);
  const bytes = formTableBytes.value[code] ?? 0;
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  const load = formTableLoads.value[code];
  const enabled = formTablesEnabled(code);
  const state =
    load === 'loading'
      ? `Downloading (${megabytes(total)}).`
      : bytes > 0
        ? `On this device: ${megabytes(bytes)}.${load === 'failed' ? ' Could not be read; tried again when you open a book.' : ''}`
        : load === 'failed'
          ? `Not on this device: the download failed. Tried again when you open a ${name} book.`
          : `Not downloaded yet (${megabytes(total)}).`;

  async function remove(): Promise<void> {
    setRemoving(true);
    try {
      await removeFormTableData(code);
    } finally {
      setRemoving(false);
      setConfirming(false);
    }
  }

  return (
    <SwitchRow
      label={`${name} word forms`}
      checked={enabled}
      onChange={(on) => setFormTablesEnabled(code, on, reader.book.value ? language.value : undefined)}
      hint={confirming ? `Remove ${megabytes(bytes)} of ${name} word forms? Forms of a word will no longer share a level.` : state}
      actions={
        bytes > 0 &&
        (confirming ? (
          <>
            <button type="button" class="popup-link" disabled={removing} onClick={() => void remove()}>
              Remove
            </button>
            <button type="button" class="popup-link" disabled={removing} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" class="popup-link" onClick={() => setConfirming(true)}>
            Remove
          </button>
        ))
      }
    />
  );
}

type SavedField = 'provider' | 'url' | null;

/** "Saved" for a moment beside the field that was changed; a status, so a screen reader says it. */
function SavedNote({ shown }: { shown: boolean }) {
  return (
    <span class="settings-saved" role="status">
      {shown ? 'Saved' : ''}
    </span>
  );
}

const FETCH_AHEAD_OPTIONS: { value: FetchAheadValue; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'wifi', label: 'On Wi-Fi' },
  { value: 'always', label: 'Always' },
];

/**
 * Settings → Look up words in advance (fetch-ahead.ts). The hint says how "On
 * Wi-Fi" is decided in this browser. Placeholder text, for the writer.
 */
function FetchAheadChoice() {
  const info = (navigator as Navigator & { connection?: ConnectionInfo }).connection;
  const known = connectionKnowledge(info);
  const wifiNote =
    known === 'type'
      ? ''
      : known === 'speed'
        ? ' Your browser only reports connection speed, so “On Wi-Fi” means on any fast connection.'
        : ' Your browser does not report the connection type, so “On Wi-Fi” works like “Always”.';
  return (
    <SegmentedChoice
      label="Look up words in advance"
      options={FETCH_AHEAD_OPTIONS}
      value={fetchAheadSetting.value}
      onChange={(v) => (fetchAheadSetting.value = v)}
      hint={`Looks up a few unknown words on the page in advance, so their definitions open at once. Paused when your device’s data saver is on.${wifiNote}`}
    />
  );
}

/**
 * The dictionary of the current language. A change applies at once: the
 * provider when it is chosen, the custom address when the field is left or
 * Enter is pressed in it. An empty address is not saved and says so.
 */
function DictionarySettings(props: { languageCode: string; languageName: string }) {
  const { languageCode, languageName } = props;
  const saved = getDictionarySetting(languageCode);
  const [custom, setCustom] = useState(saved !== null);
  const [url, setUrl] = useState(saved?.customUrl ?? '');
  const [savedField, setSavedField] = useState<SavedField>(null);
  // The address field was left or submitted empty with Custom URL chosen.
  const [missing, setMissing] = useState(false);
  const providerId = useId();
  const urlId = useId();
  const errorId = useId();
  const hintId = useId();

  useEffect(() => {
    if (savedField === null) return;
    const timer = setTimeout(() => setSavedField(null), SAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [savedField]);

  function store(setting: { customUrl: string } | null, field: SavedField): void {
    const current = getDictionarySetting(languageCode);
    if ((current?.customUrl ?? null) === (setting?.customUrl ?? null)) return;
    setDictionarySetting(languageCode, setting);
    setSavedField(field);
  }

  function chooseProvider(value: string): void {
    const isCustom = value === 'custom';
    setCustom(isCustom);
    setMissing(false);
    if (!isCustom) store(null, 'provider');
    // Custom with an address already typed: that address applies now.
    else if (url.trim()) store({ customUrl: url.trim() }, 'provider');
  }

  function commitUrl(): void {
    const template = url.trim();
    if (!template) {
      setMissing(true);
      return;
    }
    store({ customUrl: template }, 'url');
  }

  function reset(): void {
    setCustom(false);
    setUrl('');
    setMissing(false);
    store(null, 'provider');
  }

  return (
    <SettingsSection title="Dictionary">
      <FetchAheadChoice />
      <div class="setting-row">
        <div class="setting-label-line">
          <label class="setting-label" for={providerId}>
            Dictionary for {languageName}
          </label>
          <SavedNote shown={savedField === 'provider'} />
        </div>
        <select id={providerId} class="settings-select" value={custom ? 'custom' : 'wiktionary'} onChange={(e) => chooseProvider(e.currentTarget.value)}>
          <option value="wiktionary">Wiktionary</option>
          <option value="custom">Custom web link</option>
        </select>
      </div>
      {custom && (
        <div class="setting-row setting-stacked">
          <div class="setting-label-line">
            <label class="setting-label" for={urlId}>
              URL template
            </label>
            <SavedNote shown={savedField === 'url'} />
          </div>
          <input
            id={urlId}
            type="url"
            class="input-full"
            placeholder="https://api.example.com/{lang}/{word}"
            value={url}
            aria-invalid={missing}
            aria-describedby={missing ? `${errorId} ${hintId}` : hintId}
            onInput={(e) => {
              setUrl(e.currentTarget.value);
              setMissing(false);
            }}
            onBlur={commitUrl}
            onKeyDown={(e) => {
              // Enter saves; Escape closes the dialog (Modal), so what was typed is saved first.
              if (e.key === 'Enter') {
                e.preventDefault();
                commitUrl();
              } else if (e.key === 'Escape' && url.trim()) commitUrl();
            }}
          />
          {missing && (
            <p id={errorId} class="field-error" role="alert">
              Enter a dictionary link above, or switch back to Wiktionary.
            </p>
          )}
          <p id={hintId} class="setting-hint hint">
            Use <code>{'{word}'}</code> where the word should go and <code>{'{lang}'}</code> for the two-letter language code.
          </p>
        </div>
      )}
      {(custom || saved !== null) && (
        <div class="settings-reset">
          <button type="button" class="popup-link" onClick={reset}>
            Reset to default
          </button>
        </div>
      )}
    </SettingsSection>
  );
}
