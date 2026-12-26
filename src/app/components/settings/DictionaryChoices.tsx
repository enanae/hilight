/**
 * The two settings that send words out, as ink pills: where words are looked
 * up, and when they are fetched ahead. Both the Language sentence (Fix) and
 * the Wiktionary card of what leaves the device (Data) show them; they read and write the same settings, so a
 * change on one page shows on the other.
 */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import { Icon } from '../Icon';
import { connectionKnowledge, type ConnectionInfo } from '../../../dictionary/fetch-ahead';
import { fetchAheadSetting, getDictionarySetting, setDictionarySetting, type FetchAheadValue } from '../../../dictionary/settings';
import { language } from '../../state';
import { InkPill } from '../InkPill';
import { WEB_ADDRESS } from '../../typing-help';

/** Bumped when the dictionary setting changes, so that every pill showing it is drawn again. */
const dictionaryVersion = signal(0);

/** Wiktionary, or the reader's own link; "own" before a link is typed, so that the field for it shows. */
const ownChosen = signal<Record<string, true>>({});

type Dictionary = 'wiktionary' | 'own';

const DICTIONARY_OPTIONS: { value: Dictionary; label: string }[] = [
  { value: 'wiktionary', label: 'Wiktionary' },
  // Named for what it takes (F-039): a service that answers in JSON, as dictionary/lookup.ts reads it, not a web page.
  { value: 'own', label: 'your own dictionary service (one that returns JSON)' },
];

/** The choice's name, as the pill and the Data page show it. */
export const OWN_DICTIONARY = 'your own dictionary service (one that returns JSON)';

/**
 * Whether words in this language go to the reader's own dictionary now: only once a link is saved. Until then they
 * still go to Wiktionary, and Data and Privacy say so (F-039).
 */
export function looksUpOwnDictionary(lang: string): boolean {
  void dictionaryVersion.value;
  return getDictionarySetting(lang) !== null;
}

/** Whether the current language looks words up at the reader's own link (chosen, typed or not). */
export function usesOwnDictionary(lang: string): boolean {
  void dictionaryVersion.value;
  return getDictionarySetting(lang) !== null || ownChosen.value[lang] === true;
}

export function DictionaryPill({ name, shown, then }: { name?: string; shown?: string; then?: string }): JSX.Element {
  const lang = language.value;
  const own = usesOwnDictionary(lang);
  return (
    <InkPill
      name={name ?? 'Dictionary'}
      shown={shown}
      then={then}
      question="Which dictionary should HiLight use?"
      options={DICTIONARY_OPTIONS}
      value={own ? 'own' : 'wiktionary'}
      onChange={(choice) => {
        if (choice === 'wiktionary') {
          setDictionarySetting(lang, null);
          const { [lang]: _, ...rest } = ownChosen.value;
          ownChosen.value = rest;
        } else ownChosen.value = { ...ownChosen.value, [lang]: true };
        dictionaryVersion.value++;
      }}
    />
  );
}

const FETCH_OPTIONS: { value: FetchAheadValue; label: string }[] = [
  { value: 'always', label: 'always' },
  { value: 'wifi', label: 'on Wi-Fi' },
  { value: 'off', label: 'never' },
];

export function FetchAheadPill({ then }: { then?: string } = {}): JSX.Element {
  return (
    <InkPill
      then={then}
      name="Download definitions ahead"
      question="When should HiLight download definitions ahead?"
      options={FETCH_OPTIONS}
      value={fetchAheadSetting.value}
      onChange={(v) => (fetchAheadSetting.value = v)}
    />
  );
}

/** What "on Wi-Fi" means in this browser, when it cannot tell Wi-Fi from mobile data: a sentence's ending, or nothing. */
export function wifiHint(): string {
  const known = connectionKnowledge((navigator as Navigator & { connection?: ConnectionInfo }).connection);
  if (known === 'type') return '.';
  return known === 'speed'
    ? '. This browser can’t tell Wi-Fi from mobile data, so “on Wi-Fi” means on any fast connection.'
    : '. This browser can’t tell Wi-Fi from mobile data, so “on Wi-Fi” works like “always”.';
}

/** How long "Saved" shows beside the link after a change. */
const SAVED_SHOWN_MS = 2000;

/**
 * The reader's own dictionary link, under the sentence while "your own
 * dictionary service" is chosen: saved when the field is left or Enter is
 * pressed; an empty link is not saved and says so.
 */
export function DictionaryLinkField(): JSX.Element | null {
  const lang = language.value;
  const saved = getDictionarySetting(lang);
  const [url, setUrl] = useState(saved?.customUrl ?? '');
  const [missing, setMissing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const id = useId();
  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), SAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [justSaved]);
  if (!usesOwnDictionary(lang)) return null;

  function commit(): void {
    const template = url.trim();
    if (!template) return setMissing(true);
    if (getDictionarySetting(lang)?.customUrl === template) return;
    setDictionarySetting(lang, { customUrl: template });
    dictionaryVersion.value++;
    setJustSaved(true);
  }

  return (
    <div class="dictionary-link">
      <p class="try-label-line">
        <label class="try-label" for={id}>
          Dictionary link
        </label>
        <span class="settings-saved" role="status">
          {justSaved ? 'Saved' : ''}
        </span>
      </p>
      <input
        id={id}
        {...WEB_ADDRESS}
        class="input-full"
        placeholder="https://api.example.com/{lang}/{word}"
        value={url}
        aria-invalid={missing}
        aria-describedby={`${id}-hint`}
        onInput={(event) => {
          setUrl(event.currentTarget.value);
          setMissing(false);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          // Enter saves; Escape closes the dialog, so what was typed is saved first.
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape' && url.trim()) commit();
        }}
      />
      {missing && (
        <p class="field-error" role="alert">
          <Icon name="alert" size={20} />
          Enter a dictionary link above, or choose Wiktionary.
        </p>
      )}
      <p id={`${id}-hint`} class="ink-note">
        Use <code>{'{word}'}</code> where the word goes and <code>{'{lang}'}</code> for the two-letter language code.
      </p>
    </div>
  );
}
