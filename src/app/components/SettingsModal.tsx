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
  markUnknown,
  modal,
  verticalText,
  type AnalyserState,
  type AnalyserTiming,
  type Justify,
  type LineSpacing,
} from '../state';
import { CorrectionSettings } from './CorrectionSettings';
import { LanguageSelect } from './Header';
import { Modal } from './Modal';
import { SegmentedChoice, ThemeChoice } from './ThemeChoice';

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
          hint="Automatic: ragged on a phone, justified on a wider screen. Chinese and Japanese are always justified."
        />
        <SwitchRow
          label="Mark unknown words"
          checked={markUnknown.value}
          onChange={(on) => (markUnknown.value = on)}
          hint="Off: only words you are learning are marked."
        />
        <SwitchRow
          label="Vertical text"
          checked={verticalText.value === 'book'}
          onChange={(on) => (verticalText.value = on ? 'book' : 'off')}
          hint="For Japanese and Chinese books set that way."
        />
      </SettingsSection>
      <SettingsSection title="This book">
        <div class="setting-row">
          <label class="setting-label" for="settings-lang">
            Read this book as
          </label>
          <LanguageSelect id="settings-lang" class="settings-select" />
          <p class="setting-hint">
            Words, word splitting and the dictionary follow this language.{book ? ' Your choice is kept for this book.' : ''}
          </p>
        </div>
      </SettingsSection>
      <AnalyserSettings />
      <CorrectionSettings />
      <DictionarySettings key={language.value} languageCode={language.value} languageName={languageName(language.value)} />
    </Modal>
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
  on: 'In use',
  failed: 'Could not be loaded',
};

function analyserStateText(state: AnalyserState): string {
  return state.kind === 'loading' ? `Downloading ${Math.round(state.progress * 100)}%` : ANALYSER_STATES[state.kind];
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** One line on how long the last start took, split into getting the file and starting it. */
function timingText(t: AnalyserTiming): string {
  const first = t.cached ? 'to read the file from this device' : 'to download';
  return `Last start: ${seconds(t.downloadMs + t.startMs)} (${seconds(t.downloadMs)} ${first}, ${seconds(t.startMs)} to start).`;
}

/** Each language that has a word analyser: a switch, its state, its size, whether its data is on this device, and a way to remove the data. */
function AnalyserSettings() {
  const analysers = LANGUAGES.flatMap((l) => analyserFor(l.code) ?? []);
  useEffect(() => {
    for (const info of analysers) void refreshAnalyserDownloaded(info.language);
  }, []);
  if (analysers.length === 0) return null;
  return (
    <SettingsSection title="Word analysis">
      {analysers.map((info) => {
        const state = analyserState(info.language);
        const name = languageName(info.language);
        const held = state.kind === 'off' && analyserHeld.value[info.language] === true;
        const timing = analyserTimes.value[info.language];
        const onDevice = analyserDownloaded.value[info.language] === true;
        // Switched on, and not started in this page yet: an analyser starts with the first book in its language.
        const waiting = state.kind === 'off' && analyserAnswer(info.language) === 'yes';
        const stateText = held
          ? 'Not in use. Its memory is freed when the page reloads.'
          : waiting
            ? `Starts when you open a ${name} book`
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
                  {info.benefit} {info.sizeMb} MB{onDevice ? ', on this device.' : ' download.'} It takes about {info.memoryMb} MB of memory while in use.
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
          <option value="custom">Custom URL</option>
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
              Enter the URL template, or choose Wiktionary.
            </p>
          )}
          <p id={hintId} class="setting-hint hint">
            Use <code>{'{word}'}</code> for the word and <code>{'{lang}'}</code> for the language code.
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
