import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { getDictionarySetting, setDictionarySetting } from '../../dictionary/settings';
import { createSectionView, type SectionView } from '../../reader/section-view';
import { analyserFor } from '../../text/analysers/index';
import { reader } from '../actions';
import { analyserAnswer, analyserState, refreshAnalyserDownloaded, removeAnalyserFile, setAnalyserEnabled } from '../analysers';
import {
  FONT_SIZE,
  LANGUAGES,
  LINE_SPACINGS,
  analyserDownloaded,
  analyserHeld,
  analyserTimes,
  fontSize,
  fontSample,
  justify,
  language,
  languageName,
  lineSpacing,
  markUnknown, showLastSeen,
  modal,
  toolbarBottom,
  verticalText,
  type AnalyserState,
  type AnalyserTiming,
  type Justify,
  type LineSpacing,
} from '../state';
import { CARD_COUNTS, practiceCards, practiceDirection, practiceSentence, practiceSetsLevel, type Direction } from '../../practice/settings';
import { CorrectionSettings } from './CorrectionSettings';
import { LanguageSelect } from './Header';
import { Modal } from './Modal';
import { SegmentedChoice, ThemeChoice } from './ThemeChoice';
import { WordLevelSettings } from './WordLevelSettings';

/** How long "Saved" shows beside a dictionary field after a change. */
const SAVED_SHOWN_MS = 2000;

const LINE_SPACING_OPTIONS: { value: LineSpacing; label: string }[] = [
  { value: 'tight', label: 'Tight' },
  { value: 'normal', label: 'Normal' },
  { value: 'loose', label: 'Loose' },
];

const JUSTIFY_OPTIONS: { value: Justify; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

/** Appearance, the book's language, the word analysers, word corrections and the dictionary; every change applies at once. */
export function SettingsModal() {
  const book = reader.book.value;
  return (
    <Modal title="Settings" class="settings-content" onClose={() => (modal.value = null)}>
      <SettingsSection title="Appearance">
        <ThemeChoice />
        <TextSize />
        <SegmentedChoice label="Line spacing" options={LINE_SPACING_OPTIONS} value={lineSpacing.value} onChange={(v) => (lineSpacing.value = v)} />
        <SegmentedChoice
          label="Justify text"
          options={JUSTIFY_OPTIONS}
          value={justify.value}
          onChange={(v) => (justify.value = v)}
          hint="Automatic: uneven right edge on phones, aligned on both edges on wider screens. Chinese and Japanese are always aligned on both edges."
        />
        <SwitchRow
          label="Underline unknown words"
          checked={markUnknown.value}
          onChange={(on) => (markUnknown.value = on)}
          hint="When off, only words you are learning are highlighted—you can still tap any word."
        />
        <SwitchRow
          label="Show last lookup"
          checked={showLastSeen.value}
          onChange={(on) => (showLastSeen.value = on)}
          hint="In a definition: the sentence where you last looked the word up, from any book."
        />
        <SwitchRow
          label="Vertical text"
          checked={verticalText.value === 'book'}
          onChange={(on) => (verticalText.value = on ? 'book' : 'off')}
          hint="Display text top-to-bottom in Japanese and Chinese books designed for vertical reading."
        />
        {/* Placeholder text, for the writer's review. */}
        <SwitchRow
          label="Toolbar at the bottom"
          checked={toolbarBottom.value}
          onChange={(on) => (toolbarBottom.value = on)}
          hint="On a phone, puts Contents, Mark known, Review, Vocab and More within thumb reach."
        />
      </SettingsSection>
      <WordLevelSettings />
      <PracticeSettings />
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
      <AnalyserSettings />
      <CorrectionSettings />
      <DictionarySettings key={language.value} languageCode={language.value} languageName={languageName(language.value)} />
    </Modal>
  );
}

const DIRECTION_OPTIONS: { value: Direction; label: string }[] = [
  { value: 'word', label: 'Word first' },
  { value: 'meaning', label: 'Meaning first' },
  { value: 'mixed', label: 'Mixed' },
];

const CARD_OPTIONS = CARD_COUNTS.map((n) => ({ value: String(n), label: String(n) }));

/** Practice with cards (story 22.1). Placeholder text, for the writer's review. */
function PracticeSettings() {
  return (
    <SettingsSection title="Practice">
      <SegmentedChoice label="Direction" options={DIRECTION_OPTIONS} value={practiceDirection.value} onChange={(v) => (practiceDirection.value = v)} stacked />
      <SwitchRow
        label="Sentence on cards"
        checked={practiceSentence.value}
        onChange={(on) => (practiceSentence.value = on)}
        hint="A sentence from the open book, or where you last looked the word up."
      />
      <SegmentedChoice label="Cards per session" options={CARD_OPTIONS} value={String(practiceCards.value)} onChange={(v) => (practiceCards.value = Number(v))} />
      <SwitchRow
        label="Answers change levels"
        checked={practiceSetsLevel.value}
        onChange={(on) => (practiceSetsLevel.value = on)}
        hint="Knowing a word in the last box marks it known."
      />
    </SettingsSection>
  );
}

/** A titled group of settings. */
function SettingsSection({ title, children }: { title: string; children: ComponentChildren }) {
  const id = useId();
  return (
    <section class="settings-section" aria-labelledby={id}>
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

/** "A−", the size, "A+", and under them a sample sentence set as the book is. */
function TextSize() {
  const id = useId();
  const sample = fontSample(language.value);
  const size = fontSize.value;
  const step = (by: number) => (fontSize.value = Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, size + by)));
  return (
    <div class="setting-row setting-text-size" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} class="setting-label">
        Text size
      </span>
      <div class="settings-stepper">
        <button type="button" class="btn-secondary" aria-label="Smaller text" disabled={size <= FONT_SIZE.min} onClick={() => step(-1)}>
          A−
        </button>
        <output class="settings-stepper-value" aria-live="polite" aria-label={`Text size ${size}`}>
          {size}
        </output>
        <button type="button" class="btn-secondary settings-stepper-larger" aria-label="Larger text" disabled={size >= FONT_SIZE.max} onClick={() => step(1)}>
          A+
        </button>
      </div>
      <FontPreview text={sample.text} lang={sample.lang} dir={sample.dir} />
    </div>
  );
}

/** The sample sentence set as the book is: the book's own stylesheet in a shadow root, with the reader's size and line spacing. */
function FontPreview({ text, lang, dir }: { text: string; lang: string; dir: 'ltr' | 'rtl' }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<SectionView | null>(null);
  useLayoutEffect(() => {
    view.current ??= createSectionView(host.current!);
    const { content } = view.current;
    content.lang = lang;
    content.dir = dir;
    // One sentence, ragged: broken at spaces, never inside a word, and no wide gaps from justifying two lines.
    content.style.setProperty('hyphens', 'manual');
    content.style.setProperty('-webkit-hyphens', 'manual');
    content.style.setProperty('--book-align', 'start');
    const p = content.ownerDocument.createElement('p');
    p.textContent = text;
    content.replaceChildren(p);
  }, [text, lang, dir]);
  return (
    <div
      ref={host}
      class="font-preview"
      data-preview=""
      style={{ '--hl-font-size': `${fontSize.value}px`, '--hl-line-factor': String(LINE_SPACINGS[lineSpacing.value]) }}
    />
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
          ? 'Turned off—reload the page to free up memory'
          : waiting
            ? `Ready—starts automatically when you open a ${name} book`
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
                  <button type="button" class="btn-quiet" onClick={() => location.reload()}>
                    Reload
                  </button>
                )}
                {state.kind === 'failed' && (
                  <button type="button" class="btn-quiet" onClick={() => setAnalyserEnabled(info.language, true)}>
                    Try again
                  </button>
                )}
                {state.kind !== 'loading' && onDevice && (
                  <button type="button" class="btn-quiet" onClick={() => void removeAnalyserFile(info.language)}>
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

type SavedField = 'provider' | 'url' | null;

/** "Saved" for a moment beside the field that was changed; a status, so a screen reader says it. */
function SavedNote({ shown }: { shown: boolean }) {
  return (
    <span class="settings-saved" role="status">
      {shown ? 'Saved' : ''}
    </span>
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
          <button type="button" class="btn-quiet" onClick={reset}>
            Reset to default
          </button>
        </div>
      )}
    </SettingsSection>
  );
}
