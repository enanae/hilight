import type { ComponentChildren } from 'preact';
import { whileWorking } from '../while-working';
import { useEffect, useRef, useState } from 'preact/hooks';
import { percentText } from '../../percent';
import { noTranslationLine, type NoTranslation } from '../../phrases/why-none';
import { dictionaryAnsweredLately } from '../../dictionary/lookup';
import { fillInAfterDownload } from '../../phrases/fill-in';
import { downloadAccepted, downloadDeclined, type downloadUnasked } from '../translation-invite';
import { SourceLabel } from './word-panel/PhraseDefinition';
import type { DownloadBytes, DownloadProgress } from '../../downloads/file-store';
import { DOWNLOAD_FAILURE_MESSAGES } from '../../translate/files';
import { NotTranslatedError, translatePhrase } from '../../phrases/translate-phrase';
import { stopTranslationDownload, targetLanguage, translate, TranslationDownloadError, translationLink, translationSupport } from '../../translate/translator';
import { language, languageName } from '../state';
import { sheetSaid } from '../announce';
import { Icon } from './Icon';
import { deviceSaysOffline } from '../../dictionary/network';
import { WaitWords } from './WaitWords';

export type State =
  | { kind: 'idle' }
  /** The same as 'ask', where nobody asked for a translation: a button, and the question once it is pressed. */
  | { kind: 'offer'; downloadMb: number; memoryMb: number }
  /** Translating here first needs a download: the reader is asked before it starts. */
  | { kind: 'ask'; downloadMb: number; memoryMb: number }
  /** `bytes`: how much of the files has arrived, when known. */
  | { kind: 'working'; progress: number | null; bytes?: DownloadBytes }
  | { kind: 'done'; text: string }
  /** No translation can be made here, and why: a link to a translation site is offered. */
  | { kind: 'link'; why: NoTranslation }
  /** The download of the translation files failed: the reason, a way to try again, and the link. */
  | { kind: 'failed'; message: string }
  /** Needs a download that nobody asked for and the reader said No thanks to before: nothing is shown. */
  | { kind: 'left out' }
  /** The reader said No thanks to the download: why a phrase has no translation (PD3), Download and the link. */
  | { kind: 'declined'; downloadMb: number }
  /** A phrase on a device that is offline and has no translation ready: it is added when back online (PD3). */
  | { kind: 'offline' };

const NO_TRANSLATOR: State = { kind: 'link', why: { kind: 'none' } };

/** Why no translation came; null while one may still come. */
function whyNoTranslation(state: State): NoTranslation | { kind: 'failed'; message: string } | null {
  if (state.kind === 'link') return state.why;
  if (state.kind === 'declined') return { kind: 'download', mb: state.downloadMb };
  return state.kind === 'failed' || state.kind === 'offline' ? state : null;
}

/** What is shown after a translation failed. */
function stateAfter(error: unknown): State {
  if (error instanceof TranslationDownloadError) return { kind: 'failed', message: error.message };
  return error instanceof NotTranslatedError ? { kind: 'link', why: { kind: 'not-translated' } } : NO_TRANSLATOR;
}

/**
 * Whether to offer sending the text to another app: on a touch device whose
 * browser has a share sheet (a phone's, which lists its translation apps), not
 * on a desktop browser that has one too.
 */
function offersShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches === true;
}

/**
 * A download from which nothing has arrived after this long has not started (story RT5: a few seconds), and one that
 * has received nothing more for STALLED_MS has stopped: the sheet says so and offers Try again and the link.
 */
export const NOT_STARTED_MS = 6_000;
export const STALLED_MS = 15_000;
/**
 * Translating with the files in place answers within seconds; after this long the sheet stops waiting and says so,
 * with Try again and the link (R17: "Translating..." stayed for minutes, and a phrase was saved with nothing).
 */
export const TRANSLATING_MS = 20_000;
export const TRANSLATION_TOO_SLOW = 'Translating took too long, so HiLight stopped. Try again, or use Google Translate.';

/**
 * What the sheet's live region says for a state of the translation, or null to say nothing new: the progress of a
 * download when it passes a quarter (25, 50, 75 %), then the translation, the question, or why there is none;
 * each as the sheet shows it.
 */
export function translationSaid(state: State, quarter: { current: number }, from: string, to: string, noun: 'phrase' | 'sentence' = 'phrase'): string | null {
  if (state.kind === 'working') {
    if (state.progress === null) return null;
    const reached = Math.floor(state.progress * 4);
    if (reached <= quarter.current || reached === 0 || reached >= 4) {
      if (quarter.current < 0) quarter.current = 0;
      return null;
    }
    quarter.current = reached;
    return `Downloading the ${languageName(from)} to ${languageName(to)} translation: ${reached * 25}%`;
  }
  quarter.current = -1;
  if (state.kind === 'done') return state.text;
  if (state.kind === 'ask') return `Translating ${languageName(from)} into ${languageName(to)} on this device needs a one-time download.`;
  if (state.kind === 'failed') return state.message;
  if (state.kind === 'link' && state.why.kind === 'not-translated') return noTranslationLine(state.why, languageName(from), false);
  if (state.kind === 'link') return `This browser cannot translate ${languageName(from)} here.`;
  if (state.kind === 'declined' || state.kind === 'offline') return noun === 'phrase' ? waitingLine(state, from, false) : null;
  return null;
}

/** Why a phrase has no translation yet, after No thanks or offline. A sentence has only its buttons then. */
function waitingLine(state: Extract<State, { kind: 'declined' | 'offline' }>, from: string, saved: boolean): string {
  return noTranslationLine(state.kind === 'offline' ? state : { kind: 'download', mb: state.downloadMb }, languageName(from), saved);
}

/** Megabytes, with one decimal under 10. */
function megabytes(bytes: number): string {
  const mb = bytes / 1e6;
  return mb < 10 ? mb.toFixed(1) : String(Math.round(mb));
}

/** The question before a translation that needs a download first, with the size of it. */
function DownloadQuestion({ from, to, size, extra, onDownload, onNoThanks }: {
  from: string;
  to: string;
  size: { downloadMb: number; memoryMb: number };
  extra: ComponentChildren;
  onDownload: ReturnType<typeof whileWorking>;
  onNoThanks(): void;
}) {
  return (
    <>
      <p class="question-main">
        To translate {languageName(from)} into {languageName(to)} on this device, a one-time download is needed.
      </p>
      <div class="phrase-translation-actions">
        <button type="button" class="btn-secondary" onClick={onDownload}>
          Download and translate
        </button>
        <button type="button" class="btn btn-secondary btn-small" onClick={onNoThanks}>
          No thanks
        </button>
        {extra}
      </div>
      {/* The size after the buttons: on a short phone the question and its buttons stay whole above the levels and
          Close (the ergonomics round, PR 636, made that band taller); the size sits just under them. */}
      <p class="question-detail">
        The download is {size.downloadMb} MB. It stays on your device, so translating works offline after that. Translating uses about{' '}
        {size.memoryMb} MB of memory.
      </p>
    </>
  );
}

/**
 * The translation of a phrase or a whole sentence in the phrase's sheet
 * (PhraseSheet.tsx), started at once. Translating on this device may first need
 * a download, which the reader is asked about; then its progress, the
 * translation, or, when it fails, the reason with Try again and a link to a
 * translation site. `onResize` re-places the sheet when its height changes;
 * `onTranslated` hears the translation (the sheet keeps it when the phrase is
 * saved). `noun`: what the link opens ("phrase" or "sentence").
 */
export function PhraseTranslation({
  text,
  sentence = null,
  noun,
  onResize,
  onTranslated,
  compact = false,
  saved = false,
  labelled = false,
  onLink,
  extra,
  language: bookLanguage,
  noneLine,
  onNone,
  onWorking,
  needsDownload = 'ask',
}: {
  text: string;
  /** For a phrase: the sentence it is in, whose translation the phrase's is read off where it can be (translate-phrase.ts). */
  sentence?: string | null;
  noun: 'phrase' | 'sentence';
  onResize(): void;
  onTranslated?(text: string): void;
  /** In the low panel, under its line: why there is no translation in one short line, its buttons on one row, so that what is below does not move (story RT5, rule 2). */
  compact?: boolean;
  /** A phrase that is saved: the line on why there is none adds what happens next (PD3). */
  saved?: boolean;
  /** The translation wears the label Translation (PD1). */
  labelled?: boolean;
  /** Hears a press of the Google Translate link. */
  onLink?(): void;
  /** More buttons beside the sheet's own, by state (Add a definition, PD4); none while working. */
  extra?(kind: State['kind']): ComponentChildren;
  /** The book's language, when not the open book's (a saved phrase of another language). */
  language?: string;
  /** What a phrase's sheet says when nothing here can translate it, in place of the panel's line. */
  noneLine?(why: NoTranslation): string;
  /** Hears that no translation came, and why: none can be made here, the reader said No thanks, or it failed. */
  onNone?(why: NoTranslation | { kind: 'failed'; message: string }): void;
  /**
   * The button that asked for the translation shows its progress (the low word panel, word panel check 8 Dec): then
   * no line says "Translating..." or the download's progress, and the panel keeps its height. Hears 0 to 1 while
   * downloading, -1 while translating, and null when that is over.
   */
  onWorking?(progress: number | null): void;
  /**
   * What to do when a download comes first: ask, start it at once because the reader pressed Download already (the
   * low phrase panel, whose line named the download, promise A-009), or what downloadUnasked says (translation-invite.ts).
   */
  needsDownload?: 'ask' | ReturnType<typeof downloadUnasked>;
}) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  /** Saved phrases waiting for a translation got one after the download made here (PD5). */
  const [othersFilled, setOthersFilled] = useState(false);
  const from = bookLanguage ?? language.value;
  const to = targetLanguage(from);

  useEffect(onResize, [state.kind]);
  useEffect(() => {
    if (!onWorking) return;
    if (state.kind === 'idle') onWorking(-1);
    else if (state.kind === 'working') onWorking(state.progress ?? -1);
    else onWorking(null);
  }, [state]);
  useEffect(() => () => onWorking?.(null), []);
  const whyNone = whyNoTranslation(state);
  useEffect(() => void (whyNone && onNone?.(whyNone)), [state.kind]);
  // Said through the sheet's live region (DefinitionPopup.tsx): the download's progress at most every quarter, and the
  // end (the translation, or why there is none). Emptied when the sheet closes, so nothing more is said after it.
  const quarter = useRef(-1);
  useEffect(() => {
    const said = translationSaid(state, quarter, from, to, noun);
    if (said !== null) sheetSaid.value = said;
  }, [state]);
  useEffect(() => () => void (sheetSaid.value = ''), []);
  useEffect(() => {
    void run();
  }, []);

  async function run(): Promise<void> {
    // Finding out whether this device can translate can hang too (no network for the browser's own check): the same
    // wait, then the same message (R17).
    const id = attempt.current;
    const asking = setTimeout(() => {
      if (attempt.current !== id) return;
      attempt.current++;
      setState({ kind: 'failed', message: TRANSLATION_TOO_SLOW });
    }, TRANSLATING_MS);
    const support = await translationSupport(from, to).finally(() => clearTimeout(asking));
    if (attempt.current !== id) return;
    if (support === 'none') return setState(NO_TRANSLATOR);
    // Offline, a download cannot start: a phrase says it is added when back online (PD3, PD5).
    if (support !== 'ready' && noun === 'phrase' && deviceSaysOffline() && !dictionaryAnsweredLately()) {
      setState({ kind: 'offline' });
      return;
    }
    if (support === 'ready') return go(false);
    if (needsDownload === 'leave out') return setState({ kind: 'left out' });
    if (support === 'download' || needsDownload === 'start') return go(true);
    setState({ ...support, kind: needsDownload });
  }

  /** The attempt under way; an earlier one's late answer is ignored (one stopped for want of any bytes, say). */
  const attempt = useRef(0);
  // Leaving the sheet ends the wait for a download that has not started.
  useEffect(() => () => void attempt.current++, []);

  async function go(downloading: boolean): Promise<void> {
    const id = ++attempt.current;
    const current = () => attempt.current === id;
    setState({ kind: 'working', progress: downloading ? 0 : null });
    if (downloading) downloadAccepted(from);
    // Nothing arrived after NOT_STARTED_MS, or nothing more for STALLED_MS: the download is stopped, and the sheet
    // says it could not reach the files.
    let seen = { progress: 0, received: 0 };
    let stall: ReturnType<typeof setTimeout> | undefined;
    const waitFor = (ms: number, message: string = DOWNLOAD_FAILURE_MESSAGES.unreachable) => {
      clearTimeout(stall);
      stall = setTimeout(() => {
        if (!current()) return;
        attempt.current++;
        if (message === DOWNLOAD_FAILURE_MESSAGES.unreachable) void stopTranslationDownload().catch(() => {});
        setState({ kind: 'failed', message });
      }, ms);
    };
    if (downloading) waitFor(NOT_STARTED_MS);
    else waitFor(TRANSLATING_MS, TRANSLATION_TOO_SLOW);
    try {
      const onProgress: DownloadProgress = (progress, bytes) => {
        const received = bytes?.received ?? 0;
        // Once the files are all here, translating takes what it takes.
        if (progress >= 1) waitFor(TRANSLATING_MS, TRANSLATION_TOO_SLOW);
        else if (downloading && (progress > seen.progress || received > seen.received)) waitFor(STALLED_MS);
        seen = { progress: Math.max(progress, seen.progress), received: Math.max(received, seen.received) };
        if (current()) setState({ kind: 'working', progress: progress < 1 ? progress : null, ...(bytes && progress < 1 && { bytes }) });
      };
      const translated = noun === 'phrase' ? await translatePhrase(text, sentence, from, to, onProgress) : await translate(text, from, to, onProgress);
      if (!current()) return;
      setState({ kind: 'done', text: translated });
      onTranslated?.(translated);
      // After a download the reader agreed to, the saved phrases waiting for a translation get one too (PD5).
      if (downloading) void fillInAfterDownload(from).then((filled) => current() && filled > 0 && setOthersFilled(true));
    } catch (error) {
      if (!current()) return;
      console.error('[hilight] translation failed:', error);
      setState(stateAfter(error));
    } finally {
      clearTimeout(stall);
    }
  }

  const link = (
    <a class="btn btn-secondary btn-small" href={translationLink(text, from, to)} target="_blank" rel="noopener noreferrer" onClick={onLink}>
      {compact ? 'Google Translate' : `Open the ${noun} in Google Translate`}
      <Icon name="out" class="btn-arrow" />
    </a>
  );
  return (
    // The download question with its buttons is shown whole where a card has room for it (wholeHeight in popup-place.ts).
    <div class={compact ? 'phrase-translation phrase-translation-compact' : 'phrase-translation'} data-sheet-whole={state.kind === 'ask' ? '' : undefined}>
      {!onWorking && (state.kind === 'idle' || (state.kind === 'working' && state.progress === null)) && <p class="hint"><WaitWords>Translating…</WaitWords></p>}
      {!onWorking && state.kind === 'working' && state.progress !== null && (
        <p class="hint">
          {/* The low word panel's line is one line wide: the language is the book's, and the number is what matters. */}
          {compact ? 'Downloading the translation: ' : `Downloading the ${languageName(from)} to ${languageName(to)} translation: `}
          {state.bytes ? `${megabytes(state.bytes.received)} of ${megabytes(state.bytes.total)} MB` : percentText(state.progress)}
        </p>
      )}
      {state.kind === 'offer' && (
        <button type="button" class="btn btn-secondary btn-small" onClick={() => setState({ ...state, kind: 'ask' })}>Translate the sentence</button>
      )}
      {state.kind === 'ask' && (
        <DownloadQuestion
          from={from}
          to={to}
          size={state}
          extra={extra?.('ask')}
          onDownload={whileWorking(() => go(true))}
          onNoThanks={() => {
            downloadDeclined(from);
            setState({ kind: 'declined', downloadMb: state.downloadMb });
          }}
        />
      )}
      {state.kind === 'done' && (
        <>
          <p class="sentence-translation-text" lang={to} dir="auto">
            {state.text}
            {labelled && <SourceLabel source="Translation" />}
          </p>
          {othersFilled && <p class="hint">HiLight also translated your saved phrases that had no translation yet.</p>}
          {extra && <div class="phrase-translation-actions">{extra('done')}</div>}
        </>
      )}
      {(state.kind === 'declined' || state.kind === 'offline') && (
        <>
          {noun === 'phrase' && <p class="hint">{waitingLine(state, from, saved)}</p>}
          <div class="phrase-translation-actions">
            {state.kind === 'declined' && (
              <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => go(true))}>
                Download
              </button>
            )}
            {state.kind === 'declined' && link}
            {extra?.(state.kind)}
          </div>
        </>
      )}
      {state.kind === 'failed' && (
        <>
          <p class="hint">{state.message}</p>
          <div class="phrase-translation-actions">
            <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => (state.message === TRANSLATION_TOO_SLOW ? run() : go(true)))}>
              Try again
            </button>
            {link}
            {extra?.('failed')}
          </div>
        </>
      )}
      {state.kind === 'link' && (
        <>
          <p class="hint">
            {noun === 'phrase' ? (noneLine?.(state.why) ?? noTranslationLine(state.why, languageName(from), saved)) : `This browser cannot translate ${languageName(from)} here.`}
          </p>
          <div class="phrase-translation-actions">
            {link}
            {extra?.('link')}
            {!compact && offersShare() && (
              <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => navigator.share({ text }).catch(() => {}))}>
                {/* It opens the share sheet, where the reader picks an app: said as that (promise A-017). */}
                {`Share the ${noun} with another app`}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
