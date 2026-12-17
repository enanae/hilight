/**
 * Where your data goes, drawn (grey-text story GT7, study 7B): the reader's phone as an ink-outlined box ("On this
 * phone · stored here only") with what stays in it, then a dashed edge ("Services HiLight connects to"),
 * then one card per outside service by name, with what each gets: Wiktionary (or the reader's own dictionary),
 * GoatCounter, GitHub, and in dashed cards, because they get something only when the reader asks: Google Translate, an
 * online voice for Listen, and the app the reader picks in the phone's share sheet.
 *
 * With `controls`, the cards hold the settings that change what goes out: the dictionary choice, looking words up
 * ahead, and Count my visit. Help's colophon shows the drawing without them.
 *
 * Keep it true: every request the app makes is one of these cards (src/dictionary/wiktionary-client.ts, the custom
 * dictionary, src/app/visit-count.ts, the app's own files, the Google Translate link of translator.ts), or goes out
 * through the browser at the reader's request (Listen's voice, PanelHead.tsx; the share sheet, backup.ts and
 * PhraseTranslation.tsx).
 */
import type { ComponentChildren, JSX } from 'preact';
import { getDictionarySetting } from '../../../dictionary/settings';
import { browserAsksNotToTrack, setVisitCount, visitCountOn } from '../../visit-count';
import { pressWord } from '../../input-modality';
import { language } from '../../state';
import { DictionaryLinkField, DictionaryPill, FetchAheadPill, OWN_DICTIONARY, looksUpOwnDictionary, usesOwnDictionary } from './DictionaryChoices';
import { deviceNoun } from './DataPage';

export function WhereDataGoes({ controls = false }: { controls?: boolean }): JSX.Element {
  const noun = deviceNoun();
  return (
    <div class="data-map">
      <section class="data-device" aria-label={`On this ${noun}`}>
        <p class="data-device-head">
          <DeviceIcon />
          <b>On this {noun}</b>
          <span class="data-ink2">Stored only on this device</span>
        </p>
        <ul class="data-device-items">
          <li>
            <BookIcon />
            Books
          </li>
          <li>
            <span class="data-word" aria-hidden="true">
              Aa
            </span>
            Your words and their levels
          </li>
          <li>
            <NoteIcon />
            Notes
          </li>
          <li>
            <TranslateIcon />
            Sentence translations
          </li>
        </ul>
        <p class="data-device-stays">
          <LockIcon />
          These stay on this {noun} unless you share a backup yourself
        </p>
        <p class="data-device-stays data-device-none">
          <span aria-hidden="true">✕</span> No account, no cookies and no ads. Once a day, HiLight counts that it was opened, and you can turn that off.
        </p>
      </section>
      <p class="data-edge">
        Services HiLight connects to
      </p>
      <DictionaryCard controls={controls} />
      {controls && (
        <div class="data-ahead">
          <span class="data-ahead-text">
            Download definitions ahead
            <span class="data-ahead-hint">HiLight looks up the new words on your page, a few at a time.</span>
          </span>
          <FetchAheadPill />
        </div>
      )}
      <VisitCard controls={controls} />
      <Service direction="in" name="GitHub" kind="website hosting">
        your browser downloads HiLight from here, like any website
      </Service>
      <Service direction="out" name="Google Translate" maybe>
        only if you {pressWord().toLowerCase()} a Google Translate button: the sentence or phrase then opens on Google’s website
      </Service>
      <Service direction="out" name="Online voices" maybe>
        only if you {pressWord().toLowerCase()} Listen and this {noun} has no voice for the language: the word then goes to the company that runs the online voice
      </Service>
      <Service direction="out" name="An app you choose" maybe>
        only if you share a backup or a sentence from a phone or tablet: it goes to the app you pick
      </Service>
    </div>
  );
}

/** Wiktionary, or the reader's own dictionary by its address's name, and what it gets: each word looked up. */
function DictionaryCard({ controls }: { controls: boolean }): JSX.Element {
  const lang = language.value;
  const own = usesOwnDictionary(lang);
  // The card names where words go now: Wiktionary until a link of the reader's own is saved (F-039).
  const name = looksUpOwnDictionary(lang) ? (hostOf(getDictionarySetting(lang)?.customUrl) ?? 'Your dictionary') : 'Wiktionary';
  return (
    <Service
      direction="out"
      name={name}
      kind="dictionary"
      control={
        controls && (
          <div class="data-service-under">
            <DictionaryPill name={own ? `Dictionary: ${OWN_DICTIONARY}` : 'Dictionary: Wiktionary'} shown={own ? 'Change dictionary' : 'Use another dictionary'} />
            <DictionaryLinkField />
          </div>
        )
      }
    >
      receives each word you look up, such as <span class="data-word">casa</span>, to show its definition
    </Service>
  );
}

/** GoatCounter and its tick box; when the browser asks sites not to track it, nothing is sent and the box is not ticked. */
function VisitCard({ controls }: { controls: boolean }): JSX.Element {
  const notTracked = browserAsksNotToTrack();
  return (
    <Service
      direction="out"
      name="GoatCounter"
      kind="visitor count"
      side={
        controls && (
          <input
            type="checkbox"
            class="tick-box data-visit-switch"
            aria-label="Share anonymous usage data"
            checked={visitCountOn.value && !notTracked}
            disabled={notTracked}
            onChange={(event) => setVisitCount(event.currentTarget.checked)}
          />
        )
      }
    >
      {notTracked
        ? 'nothing is sent, because your browser is set to “Do Not Track”'
        : `when ${controls ? 'this' : 'Share anonymous usage data in Settings, under Data,'} is on, HiLight tells GoatCounter once a day that it was opened, to count how many people use it. No personal details are sent.`}
    </Service>
  );
}

interface ServiceProps {
  direction: 'out' | 'in';
  name: string;
  kind?: string;
  /** Asked for only by the reader, each time: a dashed card. */
  maybe?: boolean;
  /** A control on the card's right (a switch). */
  side?: ComponentChildren;
  /** Controls under what it gets (the dictionary choice). */
  control?: ComponentChildren;
  children: ComponentChildren;
}

function Service({ direction, name, kind, maybe = false, side, control, children }: ServiceProps): JSX.Element {
  return (
    <section class={maybe ? 'data-service data-service-maybe' : 'data-service'} aria-label={name}>
      <span class="data-service-dir">{direction === 'out' ? <OutIcon /> : <InIcon />}</span>
      <p class="data-service-name">
        <b>{name}</b>
        {kind && <span class="data-ink2"> · {kind}</span>}
      </p>
      {side && <span class="data-service-side">{side}</span>}
      <p class="data-service-what">{children}</p>
      {control}
    </section>
  );
}

/** "dict.example.org" from the reader's dictionary link; null when it is not a link. */
function hostOf(template: string | undefined): string | null {
  if (!template) return null;
  try {
    return new URL(template.replace(/\{[^}]*\}/g, 'x')).hostname.replace(/^www\./u, '');
  } catch {
    return null;
  }
}

/* The drawing's icons: the line-icon family (24 grid, stroke 1.75); the arrows a little heavier, as signs. */
const LINE = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

function DeviceIcon(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" {...LINE}>
      <rect x="6.5" y="3" width="11" height="18" rx="2.5" />
      <path d="M10.5 5.5h3" />
    </svg>
  );
}

function BookIcon(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...LINE}>
      <path d="M4 5.5c3-1 5.5-.5 8 1.5 2.5-2 5-2.5 8-1.5V18c-3-1-5.5-.5-8 1.5-2.5-2-5-2.5-8-1.5Z M12 7v12.5" />
    </svg>
  );
}

function NoteIcon(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...LINE}>
      <path d="M6 4h9l3 3v13H6Z M9 10h6 M9 14h6" />
    </svg>
  );
}

function TranslateIcon(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...LINE}>
      <path d="M4 6h9 M8.5 4v2 M6 6c.5 3 2.5 5.5 5 6.5 M11 6c-.5 3-2.5 5.5-5 7 M13 20l3.5-8 3.5 8 M14.2 17.5h4.6" />
    </svg>
  );
}

function LockIcon(): JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...LINE}>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </svg>
  );
}

function OutIcon(): JSX.Element {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" {...LINE} stroke-width="2.2">
      <path d="M12 3v17 M6 14l6 6 6-6" />
    </svg>
  );
}

function InIcon(): JSX.Element {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" class="data-in-backing" />
      <path d="M12 20V4 M6 10l6-6 6 6" {...LINE} stroke-width="2.2" />
    </svg>
  );
}
