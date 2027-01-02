/**
 * The parts of a phrase's definition shared by the phrase panel, the word list and Practice (stories PD1 to PD7): the
 * source label, the phrase's dictionary entry and the reason there is no translation, as hooks, the one-line box for
 * the reader's own definition, and the wait for the reader to come back from Google Translate.
 */
import { NotTranslatedError, translatePhrase } from '../../../phrases/translate-phrase';
import { useAnswer } from '../../use-answer';
import { whileWorking } from '../../while-working';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PhraseDefinition } from '../../../phrases/db';
import type { DefinitionSource } from '../../../phrases/definition';
import { lookUpPhrase } from '../../../phrases/dictionary';
import { translationState, type NoTranslation } from '../../../phrases/why-none';
import { targetLanguage, translationSupport } from '../../../translate/translator';
import { canPaste, copiedText } from '../../clipboard';
import { OWN_WORDS } from '../../typing-help';
import { deviceSaysOffline } from '../../../dictionary/network';

/** The small label beside a definition that names where it came from (PD1). */
export function SourceLabel({ source }: { source: DefinitionSource }): JSX.Element {
  return <span class="definition-source">{source}</span>;
}

export type LineTranslation = { kind: 'working' } | { kind: 'done'; text: string } | { kind: 'none' } | { kind: 'not-translated' };

/**
 * The phrase's translation when this device can make one without a download; null text: none wanted.
 * `sentence`: the sentence the phrase is in, whose translation the phrase's is read off where it can be (translate-phrase.ts).
 */
export function useLineTranslation(text: string | null, lang: string, sentence: string | null = null): LineTranslation {
  const state = useAnswer<LineTranslation>({ about: [text, lang, sentence], ask: text === null ? null : () => lineTranslation(text, sentence, lang) });
  return state ?? { kind: text === null ? 'none' : 'working' };
}

async function lineTranslation(text: string, sentence: string | null, lang: string): Promise<LineTranslation> {
  const to = targetLanguage(lang);
  try {
    if ((await translationSupport(lang, to)) !== 'ready') return { kind: 'none' };
    return { kind: 'done', text: await translatePhrase(text, sentence, lang, to) };
  } catch (error) {
    return { kind: error instanceof NotTranslatedError ? 'not-translated' : 'none' };
  }
}

/** The phrase's dictionary entry (PD2): 'looking' while it is asked for, null when there is none or it cannot be reached. */
export function useDictionaryEntry(lang: string, printed: string, words: readonly string[], wanted: boolean): PhraseDefinition | 'looking' | null {
  const key = wanted && words.length > 1 ? `${lang}\n${words.join(' ')}` : null;
  const online = useOnline();
  const found = useAnswer({
    about: [key],
    again: [online],
    ask: key === null ? null : () => lookUpPhrase(lang, printed, words).then((answer) => (answer.kind === 'found' ? answer.definition : null)),
  });
  if (key === null) return null;
  return found === undefined ? 'looking' : found;
}

/** Whether the device says it is online, followed as it changes. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => !deviceSaysOffline());
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** Whether this device can translate the language now, or why not (PD3); 'asking' until that is known. */
export function useTranslationState(lang: string, wanted: boolean): 'asking' | 'ready' | NoTranslation {
  return useAnswer({ about: [lang], again: [useOnline()], ask: wanted ? () => translationState(lang) : null }) ?? 'asking';
}

/** Why this device cannot translate the language now (PD3); null while asking, and when it can. */
export function useNoTranslation(lang: string, wanted: boolean): NoTranslation | null {
  const state = useTranslationState(lang, wanted);
  return typeof state === 'object' ? state : null;
}

/**
 * The one-line box for the reader's own definition (PD4): the text, Paste and Done. Done keeps what is written (an
 * empty box keeps nothing); on a laptop Enter is Done and Esc leaves the box.
 */
export function DefinitionBox({
  initial,
  onDone,
  onLeave,
  class: extra,
  buttonClass = 'btn btn-secondary btn-small',
  placeholder = 'Your definition',
}: {
  initial: string;
  /** The box's grey words before anything is typed. */
  placeholder?: string;
  onDone(text: string): void;
  onLeave(): void;
  class?: string;
  /** The buttons' look where the box is: the low panel's are its panel buttons. */
  buttonClass?: string;
}): JSX.Element {
  const [text, setText] = useState(initial);
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => field.current?.focus({ preventScroll: true }), []);
  const paste = async () => {
    const pasted = await copiedText();
    if (pasted) setText(pasted);
    field.current?.focus({ preventScroll: true });
  };
  return (
    <div class={extra ? `definition-box ${extra}` : 'definition-box'} onClick={(event) => event.stopPropagation()}>
      <input
        ref={field}
        type="text"
        value={text}
        enterKeyHint="done"
        {...OWN_WORDS}
        placeholder={placeholder}
        aria-label="Your definition"
        onInput={(event) => setText(event.currentTarget.value)}
        onKeyDown={(event) => {
          // The keys stay in the box: no level, no Next, no closing the panel.
          event.stopPropagation();
          if (event.key === 'Enter') {
            event.preventDefault();
            onDone(text);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            onLeave();
          }
        }}
      />
      {canPaste() && (
        <button type="button" class={buttonClass} onClick={whileWorking(() => paste())}>
          Paste
        </button>
      )}
      <button type="button" class={buttonClass} onClick={() => onDone(text)}>
        Done
      </button>
    </div>
  );
}

/**
 * The reader went to Google Translate from this phrase (PD4): when the app is seen again, `onBack` runs once, so the
 * box can be open, ready to paste. Returns what the link calls when pressed.
 */
export function useBackFromLink(onBack: () => void): () => void {
  const away = useRef(false);
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    const back = () => {
      if (!away.current || document.visibilityState === 'hidden') return;
      away.current = false;
      latest.current();
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, []);
  return () => {
    // The page loses focus as the link opens; it counts as away once it has.
    setTimeout(() => (away.current = true), 0);
  };
}
