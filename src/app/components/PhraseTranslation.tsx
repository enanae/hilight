import { useEffect, useState } from 'preact/hooks';
import { targetLanguage, translate, TranslationDownloadError, translationLink, translationSupport } from '../../translate/translator';
import { language, languageName } from '../state';

type State =
  | { kind: 'idle' }
  /** Translating here first needs a download: the reader is asked before it starts. */
  | { kind: 'ask'; downloadMb: number; memoryMb: number }
  | { kind: 'working'; progress: number | null }
  | { kind: 'done'; text: string }
  /** The browser cannot translate this pair: a link to a translation site is offered. */
  | { kind: 'link' }
  /** The download of the translation files failed: the reason, a way to try again, and the link. */
  | { kind: 'failed'; message: string };

/**
 * Whether to offer sending the text to another app: on a touch device whose
 * browser has a share sheet (a phone's, which lists its translation apps), not
 * on a desktop browser that has one too.
 */
function offersShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches === true;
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
export function PhraseTranslation({ text, noun, onResize, onTranslated }: { text: string; noun: 'phrase' | 'sentence'; onResize(): void; onTranslated?(text: string): void }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const from = language.value;
  const to = targetLanguage(from);

  useEffect(onResize, [state.kind]);
  useEffect(() => {
    void run();
  }, []);

  async function run(): Promise<void> {
    const support = await translationSupport(from, to);
    if (support === 'none') {
      setState({ kind: 'link' });
      return;
    }
    if (typeof support === 'object') {
      setState({ kind: 'ask', downloadMb: support.downloadMb, memoryMb: support.memoryMb });
      return;
    }
    await go(support === 'download');
  }

  async function go(downloading: boolean): Promise<void> {
    setState({ kind: 'working', progress: downloading ? 0 : null });
    try {
      const translated = await translate(text, from, to, (progress) => setState({ kind: 'working', progress: progress < 1 ? progress : null }));
      setState({ kind: 'done', text: translated });
      onTranslated?.(translated);
    } catch (error) {
      console.error('[hilight] translation failed:', error);
      setState(error instanceof TranslationDownloadError ? { kind: 'failed', message: error.message } : { kind: 'link' });
    }
  }

  const link = (
    <a class="popup-link" href={translationLink(text, from, to)} target="_blank" rel="noopener noreferrer">
      Open the {noun} in Google Translate
    </a>
  );
  return (
    <div class="phrase-translation" role="status">
      {(state.kind === 'idle' || (state.kind === 'working' && state.progress === null)) && <p class="hint">Translating...</p>}
      {state.kind === 'working' && state.progress !== null && (
        <p class="hint">
          Getting {languageName(from)} to {languageName(to)} ready: {Math.round(state.progress * 100)}%
        </p>
      )}
      {state.kind === 'ask' && (
        <>
          <p class="question-main">
            To translate {languageName(from)} into {languageName(to)} on this device, a one-time download is needed.
          </p>
          <p class="question-detail">
            Download size: {state.downloadMb} MB (stays on your device and works offline afterwards). It uses about {state.memoryMb} MB of memory while
            translating.
          </p>
          <div class="phrase-translation-actions">
            <button type="button" class="btn-secondary" onClick={() => void go(true)}>
              Download and translate
            </button>
            <button type="button" class="popup-link" onClick={() => setState({ kind: 'link' })}>
              No thanks
            </button>
          </div>
        </>
      )}
      {state.kind === 'done' && (
        <p class="sentence-translation-text" lang={to} dir="auto">
          {state.text}
        </p>
      )}
      {state.kind === 'failed' && (
        <>
          <p class="hint">{state.message}</p>
          <div class="phrase-translation-actions">
            <button type="button" class="btn-secondary" onClick={() => void go(true)}>
              Try again
            </button>
            {link}
          </div>
        </>
      )}
      {state.kind === 'link' && (
        <>
          <p class="hint">This browser cannot translate {languageName(from)} here.</p>
          <div class="phrase-translation-actions">
            {link}
            {offersShare() && (
              <button type="button" class="popup-link" onClick={() => void navigator.share({ text }).catch(() => {})}>
                Send it to an app on this phone
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
