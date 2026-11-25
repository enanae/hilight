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
import { ThemeChoice } from './ThemeChoice';

const SAVED_FLASH_MS = 600;

/** The book's language, font size, the word analysers, and the dictionary used for the current language. */
export function SettingsModal() {
  const close = () => (modal.value = null);
  const book = reader.book.value;
  const sample = fontSample(language.value);

  return (
    <Modal title="Settings" onClose={close}>
      <div class="settings-section">
        <h3>Language</h3>
        <label class="settings-label" for="settings-lang">
          Read this book as:
        </label>
        <LanguageSelect id="settings-lang" class="input-full" />
        <p class="hint">
          {book
            ? 'Words, word splitting and the dictionary follow this language. Your choice is kept for this book.'
            : 'Words, word splitting and the dictionary follow this language.'}
        </p>
      </div>
      <div class="settings-section">
        <h3>Reading</h3>
        <ThemeChoice />
        <label class="settings-label">
          Font size: <span>{fontSize.value}px</span>
          <input
            type="range"
            class="input-full"
            min={FONT_SIZE.min}
            max={FONT_SIZE.max}
            step={1}
            value={fontSize.value}
            onInput={(e) => (fontSize.value = Number(e.currentTarget.value))}
          />
        </label>
        <FontPreview text={sample.text} lang={sample.lang} dir={sample.dir} />
        <label class="settings-label">
          Line spacing
          <select class="input-full" value={lineSpacing.value} onChange={(e) => (lineSpacing.value = e.currentTarget.value as LineSpacing)}>
            <option value="tight">Tight</option>
            <option value="normal">Normal</option>
            <option value="loose">Loose</option>
          </select>
        </label>
        <label class="settings-label">
          Justify text
          <select class="input-full" value={justify.value} onChange={(e) => (justify.value = e.currentTarget.value as Justify)}>
            <option value="auto">Automatic</option>
            <option value="on">On</option>
            <option value="off">Off</option>
          </select>
        </label>
        <p class="hint">Automatic: ragged lines on a phone, justified on a wider screen. Chinese and Japanese are always justified.</p>
        <label class="settings-label settings-check">
          <input type="checkbox" role="switch" checked={markUnknown.value} onChange={(e) => (markUnknown.value = e.currentTarget.checked)} />
          Mark unknown words
        </label>
        <p class="hint">Off: only words you are learning are marked. A tap or long-press still works on every word.</p>
        <label class="settings-label settings-check">
          <input
            type="checkbox"
            role="switch"
            checked={verticalText.value === 'book'}
            onChange={(e) => (verticalText.value = e.currentTarget.checked ? 'book' : 'off')}
          />
          Show books set top to bottom that way
        </label>
        <p class="hint">
          For Japanese and Chinese books whose publisher set the text in vertical lines. The page then scrolls sideways, from right to left.
        </p>
      </div>
      <AnalyserSettings />
      <CorrectionSettings />
      <DictionarySettings key={language.value} languageCode={language.value} languageName={languageName(language.value)} onSaved={close} />
    </Modal>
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
    <div class="settings-section">
      <h3>Word analysis</h3>
      {analysers.map((info) => {
        const state = analyserState(info.language);
        const name = languageName(info.language);
        const held = state.kind === 'off' && analyserHeld.value[info.language] === true;
        const timing = analyserTimes.value[info.language];
        // Switched on, and not started in this page yet: an analyser starts with the first book in its language.
        const waiting = state.kind === 'off' && analyserAnswer(info.language) === 'yes';
        return (
          <div class="analyser-row" key={info.language}>
            <label class="analyser-switch">
              <input
                type="checkbox"
                role="switch"
                checked={analyserAnswer(info.language) === 'yes'}
                onChange={(e) => setAnalyserEnabled(info.language, e.currentTarget.checked)}
              />
              {name}
            </label>
            <span class={`analyser-state analyser-${state.kind}`}>
              {held
                ? 'Not in use. Its memory is freed when the page reloads.'
                : waiting
                  ? `Starts when you open a ${name} book`
                  : analyserStateText(state)}
            </span>
            {held && (
              <button type="button" class="btn-secondary" onClick={() => location.reload()}>
                Reload
              </button>
            )}
            {state.kind === 'failed' && (
              <button type="button" class="btn-secondary" onClick={() => setAnalyserEnabled(info.language, true)}>
                Try again
              </button>
            )}
            {state.kind !== 'loading' && analyserDownloaded.value[info.language] === true && (
              <button type="button" class="btn-secondary" onClick={() => void removeAnalyserFile(info.language)}>
                Remove data
              </button>
            )}
            <p class="hint">
              {info.benefit} {info.sizeMb} MB{analyserDownloaded.value[info.language] === true ? ', on this device.' : ' download.'} It takes about{' '}
              {info.memoryMb} MB of memory while in use.
            </p>
            {timing && <p class="hint">{timingText(timing)}</p>}
          </div>
        );
      })}
    </div>
  );
}

function DictionarySettings(props: { languageCode: string; languageName: string; onSaved(): void }) {
  const { languageCode, languageName, onSaved } = props;
  const saved = getDictionarySetting(languageCode);
  const [custom, setCustom] = useState(saved !== null);
  const [url, setUrl] = useState(saved?.customUrl ?? '');
  const [justSaved, setJustSaved] = useState(false);
  // Save was pressed with Custom URL chosen and the field empty.
  const [missing, setMissing] = useState(false);
  const urlField = useRef<HTMLInputElement>(null);
  const errorId = useId();

  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(onSaved, SAVED_FLASH_MS);
    return () => clearTimeout(timer);
  }, [justSaved]);

  function save(): void {
    const template = url.trim();
    if (custom && !template) {
      setMissing(true);
      urlField.current?.focus();
      return;
    }
    setDictionarySetting(languageCode, custom ? { customUrl: template } : null);
    setJustSaved(true);
  }

  function reset(): void {
    setDictionarySetting(languageCode, null);
    setCustom(false);
    setUrl('');
  }

  return (
    <div class="settings-section">
      <h3>Dictionary</h3>
      <p>
        Dictionary for <strong>{languageName}</strong>:
      </p>
      <label>
        Provider:
        <select class="input-full" value={custom ? 'custom' : 'wiktionary'} onChange={(e) => setCustom(e.currentTarget.value === 'custom')}>
          <option value="wiktionary">Wiktionary</option>
          <option value="custom">Custom URL</option>
        </select>
      </label>
      {custom && (
        <div class="custom-url-fields">
          <label>
            API URL template:
            <input
              ref={urlField}
              type="text"
              class="input-full"
              placeholder="https://api.example.com/{lang}/{word}"
              value={url}
              aria-invalid={missing}
              aria-describedby={missing ? errorId : undefined}
              onInput={(e) => {
                setUrl(e.currentTarget.value);
                setMissing(false);
              }}
            />
          </label>
          {missing && (
            <p id={errorId} class="field-error" role="alert">
              Enter the URL template, or choose Wiktionary.
            </p>
          )}
          <p class="hint">
            Use <code>{'{word}'}</code> for the word and <code>{'{lang}'}</code> for the language code.
          </p>
        </div>
      )}
      <div class="modal-actions">
        <button type="button" class="btn-primary" disabled={justSaved} onClick={save}>
          {justSaved ? 'Saved' : 'Save'}
        </button>
        <button type="button" class="btn-secondary" onClick={reset}>
          Reset to default
        </button>
      </div>
    </div>
  );
}
