import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { partOfSpeechLabel } from '../../dictionary/wiktionary';
import type { Definition, DictionaryEntry, LookupResult } from '../../types';
import { pressedWordRect, retryDefinition } from '../actions';
import { definition, language, type DefinitionPopup as DefinitionPopupState } from '../state';
import { WordFix } from './WordFix';

const MARGIN = 10;
const GAP = 4;
/** The share of the viewport's height the popup may always take, covering the word if it must. */
const MIN_HEIGHT_SHARE = 0.6;
/** How many definitions of each part of a compound are shown. */
const PART_DEFINITIONS = 3;
/** How many form-of lines ("plural of casa") are shown before "N more forms". */
const SHOWN_FORMS = 2;

interface Size {
  width: number;
  height: number;
}

export interface Placement {
  left: number;
  top: number;
  /** Beyond this height the popup's body scrolls. */
  maxHeight: number;
}

/**
 * Where the popup goes and how tall it may be, inside the viewport. The side
 * follows from the word alone, so the popup stays put while its content
 * arrives: below the word, unless the room below is less than 60 % of the
 * viewport and the room above is larger. Below, the top edge stays under the
 * word; above, the bottom edge stays over it. Content taller than the room
 * on its side may cover the word to reach 60 % of the viewport, and scrolls.
 */
export function placePopup(anchor: Pick<DOMRect, 'left' | 'top' | 'bottom'>, popup: Size, viewport: Size): Placement {
  const left = Math.max(MARGIN, Math.min(anchor.left, viewport.width - popup.width - MARGIN));
  const least = Math.min(MIN_HEIGHT_SHARE * viewport.height, viewport.height - 2 * MARGIN);
  const below = anchor.bottom + GAP;
  const roomBelow = viewport.height - MARGIN - below;
  const roomAbove = anchor.top - GAP - MARGIN;
  const above = roomBelow < least && roomAbove > roomBelow;
  const height = Math.min(popup.height, Math.max(above ? roomAbove : roomBelow, least));
  const top = Math.max(MARGIN, above ? anchor.top - GAP - height : Math.min(below, viewport.height - MARGIN - height));
  return { left, top, maxHeight: Math.max(0, viewport.height - MARGIN - top) };
}

const close = () => (definition.value = null);

/** The part of the page on screen: smaller than the window while a phone's keyboard is open, or zoomed in. */
function visibleArea(): { left: number; top: number; width: number; height: number } {
  const view = window.visualViewport;
  if (view) return { left: view.offsetLeft, top: view.offsetTop, width: view.width, height: view.height };
  return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}

/** The focused element, inside shadow roots too. */
function focusedElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/** Whether the reader last used the keyboard or a pointer: the popup takes focus only when opened from the keyboard. */
let lastInput: 'keyboard' | 'pointer' = 'pointer';
const onInputKey = () => (lastInput = 'keyboard');
const onInputPointer = () => (lastInput = 'pointer');

/** Stop the click that ends a press, so that tapping a word to close the popup does not also change its level. */
function swallowNextClick(): void {
  const swallow = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
    stop();
  };
  const stop = () => {
    window.removeEventListener('click', swallow, true);
    window.removeEventListener('pointercancel', stop, true);
  };
  window.addEventListener('click', swallow, true);
  window.addEventListener('pointercancel', stop, true);
}

/**
 * The dictionary entry of a word, next to the word, placed again when the
 * visible area changes. It closes on its close button, a press outside it, a
 * scroll outside it, or a key press (see shortcuts.ts). Its body scrolls when
 * the entry is taller than the room. A non-modal dialog: opened from the
 * keyboard it takes focus, opened by a pointer it leaves focus where it is
 * until Tab moves it in; on closing, focus goes back to where it was.
 */
export function DefinitionPopup() {
  const popup = definition.value;
  const element = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  /** What had focus when the popup opened. */
  const opener = useRef<HTMLElement | null>(null);
  /** Set when the popup opens from the keyboard, until it has taken focus. */
  const takeFocus = useRef(false);
  /** Whether focus was last inside the popup; it stays set when the focused control is removed. */
  const focusInside = useRef(false);
  /** Set when the visible area changed, so that the focused field is shown again after placing. */
  const revealFocus = useRef(false);

  const place = () => {
    const el = element.current;
    const inner = body.current;
    if (!popup || !el || !inner) return;
    const { width, height } = el.getBoundingClientRect();
    // The height the content needs, also while the body scrolls.
    const needed = height + inner.scrollHeight - inner.clientHeight;
    // The word, measured again in case the page moved under it (a turned phone).
    const word = pressedWordRect() ?? popup.anchor;
    const area = visibleArea();
    const shifted = { left: word.left - area.left, top: word.top - area.top, bottom: word.bottom - area.top };
    const placed = placePopup(shifted, { width, height: needed }, area);
    setPlacement({ ...placed, left: placed.left + area.left, top: placed.top + area.top });
  };
  /** A control that had focus and was replaced (Try again, N more forms, Fix this word) hands focus to the popup. */
  const keepFocus = () => {
    const el = element.current;
    if (el && focusInside.current && focusedElement() === null) el.focus({ preventScroll: true });
  };
  const settle = () => {
    place();
    keepFocus();
  };
  useLayoutEffect(settle, [popup]);
  const latestPlace = useRef(place);
  latestPlace.current = place;

  useLayoutEffect(() => {
    if (!revealFocus.current) return;
    revealFocus.current = false;
    const field = focusedElement();
    if (field && element.current?.contains(field)) (field.closest('form') ?? field).scrollIntoView?.({ block: 'nearest' });
  }, [placement]);

  useLayoutEffect(() => {
    if (!takeFocus.current || !element.current) return;
    takeFocus.current = false;
    element.current.focus({ preventScroll: true });
  }, [popup?.anchor]);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      focusInside.current = element.current !== null && event.composedPath().includes(element.current);
    };
    window.addEventListener('keydown', onInputKey, true);
    window.addEventListener('pointerdown', onInputPointer, true);
    window.addEventListener('focusin', onFocusIn, true);
    // Runs as soon as the popup opens, moves or closes, before it is drawn or removed.
    let shown: DOMRect | null = null;
    const stop = definition.subscribe((next) => {
      const anchor = next?.anchor ?? null;
      if (anchor === shown) return;
      const active = focusedElement();
      const hadFocus = active !== null && element.current !== null && element.current.contains(active);
      if (!anchor) {
        if (hadFocus && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
        opener.current = null;
        focusInside.current = false;
      } else {
        if (!hadFocus) opener.current = active;
        takeFocus.current = hadFocus || lastInput === 'keyboard';
      }
      shown = anchor;
    });
    return () => {
      stop();
      window.removeEventListener('keydown', onInputKey, true);
      window.removeEventListener('pointerdown', onInputPointer, true);
      window.removeEventListener('focusin', onFocusIn, true);
    };
  }, []);

  useEffect(() => {
    if (!popup) return;
    const replace = () => {
      revealFocus.current = true;
      latestPlace.current();
    };
    const view = window.visualViewport;
    window.addEventListener('resize', replace);
    view?.addEventListener('resize', replace);
    view?.addEventListener('scroll', replace);
    return () => {
      window.removeEventListener('resize', replace);
      view?.removeEventListener('resize', replace);
      view?.removeEventListener('scroll', replace);
    };
  }, [popup !== null]);

  useEffect(() => {
    if (!popup) return;
    const inside = (event: Event) => element.current !== null && event.composedPath().includes(element.current);
    const onPointerDown = (event: PointerEvent) => {
      if (inside(event)) return;
      const target = event.composedPath()[0];
      if (target instanceof Element && target.closest('.hl-word')) swallowNextClick();
      close();
    };
    const onScroll = (event: Event) => {
      // A phone scrolls the page to show a focused field above its keyboard; that is no reason to close.
      if (!inside(event) && !element.current?.contains(document.activeElement)) close();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [popup !== null]);

  if (!popup) return null;
  const { left, top, maxHeight } = placement ?? { left: popup.anchor.left, top: popup.anchor.bottom + GAP, maxHeight: null };
  const heading = popup.printed !== undefined || popup.reading !== undefined || popup.lookup !== undefined;

  return (
    <div
      ref={element}
      class="hl-popup"
      role="dialog"
      tabIndex={-1}
      aria-label={`Definition of ${popup.printed ?? popup.word}`}
      style={{ left: `${left}px`, top: `${top}px`, maxHeight: maxHeight === null ? '' : `${maxHeight}px` }}
    >
      <button type="button" class="hl-popup-close" aria-label="Close definition" onClick={close}>
        ✕
      </button>
      {heading && <Heading popup={popup} />}
      <div ref={body} class="hl-popup-body">
        {popup.gloss && (
          <ul class="hl-popup-defs">
            {popup.gloss.split('\n').map((line, i) => {
              const tab = line.indexOf('\t');
              return (
                <li key={i}>
                  {tab >= 0 && <><span class="hl-popup-phonetic">{line.slice(0, tab)}</span> </>}
                  {line.slice(tab + 1)}
                </li>
              );
            })}
          </ul>
        )}
        {popup.gloss && popup.glossSource && <div class="hl-popup-phonetic hl-popup-source">{popup.glossSource}</div>}
        {popup.result ? (
          <Result
            result={popup.result}
            word={popup.lookup ?? popup.word}
            headword={!heading}
            glossShown={popup.gloss !== undefined}
            partEntries={popup.partEntries ?? []}
            onResize={settle}
          />
        ) : (
          <div class="hl-popup-loading">Looking up...</div>
        )}
        <WordFix popup={popup} onResize={settle} />
      </div>
      {/* Says when the lookup has finished; empty while it runs, so that opening says nothing extra. */}
      <div class="visually-hidden" aria-live="polite">
        {popup.result && lookupOutcome(popup.result)}
      </div>
    </div>
  );
}

/** Short, and unlike any text shown, so the popup's own message is read where it stands. */
function lookupOutcome(result: LookupResult): string {
  return result.ok ? 'Definition loaded.' : 'Lookup finished without a definition.';
}

/**
 * "言い聞かせた · いいきかせた → 言い聞かせる · いいきかせる": the printed form,
 * its reading, and the dictionary form that is looked up, with its reading. A separate lookup form follows the
 * word in brackets: "电话 (電話) · diànhuà".
 */
function Heading({ popup }: { popup: DefinitionPopupState }) {
  return (
    // The word is in the book's language, so a screen reader reads it with that voice.
    <div class="hl-popup-word" lang={language.value}>
      {popup.printed ?? popup.word}
      {popup.lookup && <> ({popup.lookup})</>}
      {popup.reading && <> <span class="hl-popup-phonetic">· {popup.reading}</span></>}
      {popup.printed !== undefined && (
        <>
          {' '}
          <span class="hl-popup-lemma">→ {popup.word}</span>
          {popup.wordReading && <> <span class="hl-popup-phonetic">· {popup.wordReading}</span></>}
        </>
      )}
    </div>
  );
}

const FAILURE_MESSAGES = {
  offline: 'Could not connect. Check your internet connection.',
  timeout: 'The dictionary is slow to answer.',
};

/**
 * `headword`: whether to name the entry's word; false when the heading above already does.
 * `glossShown`: a gloss from the analyser is already on screen, so a miss says nothing.
 * `partEntries`: the entries of a compound's parts, shown when the compound itself was not found.
 * `onResize`: re-places the popup when more form-of lines are shown.
 */
function Result(props: {
  result: LookupResult;
  word: string;
  headword: boolean;
  glossShown: boolean;
  partEntries: DictionaryEntry[];
  onResize(): void;
}) {
  const { result, word, headword, glossShown, partEntries, onResize } = props;
  if (!result.ok) {
    if (result.reason === 'not-found') {
      if (glossShown) return null;
      if (partEntries.length > 0) {
        return (
          <>
            <div class="hl-popup-empty">
              No definition found for "<strong>{word}</strong>". Its parts:
            </div>
            {partEntries.map((entry) => (
              <Entry key={entry.word} headword={entry.word} phonetic={entry.phonetic} definitions={entry.definitions.slice(0, PART_DEFINITIONS)} />
            ))}
          </>
        );
      }
      return (
        <div class="hl-popup-empty">
          No definition found for "<strong>{word}</strong>"
        </div>
      );
    }
    return (
      <>
        <div class="hl-popup-empty">{FAILURE_MESSAGES[result.reason]}</div>
        <button type="button" class="hl-popup-retry" onClick={retryDefinition}>
          Try again
        </button>
      </>
    );
  }
  // An inflected form: its own meanings, if any, then the dictionary form's meanings, then the forms it is.
  const { entry } = result;
  const showHeadword = headword || entry.word !== word || entry.phonetic !== '';
  const senses = entry.definitions.filter((d) => !d.formOf);
  const forms = entry.definitions.filter((d) => d.formOf);
  const lemmaDefinitions = entry.lemma && entry.lemma !== entry.word ? (entry.lemmaDefinitions ?? []) : [];
  return (
    <>
      {/* The printed form has no entry; this one was found through its inflection table and may be the wrong word. */}
      {entry.via === 'search' && <div class="hl-popup-phonetic hl-popup-source">Dictionary form found by search</div>}
      <Entry headword={showHeadword ? entry.word : null} phonetic={entry.phonetic} definitions={senses} />
      {entry.lemma && lemmaDefinitions.length > 0 && (
        <div class={senses.length > 0 ? 'hl-popup-related' : undefined}>
          <Entry headword={entry.lemma} phonetic="" definitions={lemmaDefinitions} />
        </div>
      )}
      {forms.length > 0 && <Forms key={entry.word} forms={forms} onResize={onResize} />}
    </>
  );
}

/** The form-of lines of an entry, the first two at once and the rest on request. */
function Forms({ forms, onResize }: { forms: Definition[]; onResize(): void }) {
  const [all, setAll] = useState(false);
  useLayoutEffect(onResize, [all]);
  const shown = all ? forms : forms.slice(0, SHOWN_FORMS);
  const hidden = forms.length - shown.length;
  return (
    <>
      <Definitions class="hl-popup-defs hl-popup-forms" definitions={shown} />
      {hidden > 0 && (
        <button type="button" class="hl-popup-more" onClick={() => setAll(true)}>
          {hidden} more {hidden === 1 ? 'form' : 'forms'}
        </button>
      )}
    </>
  );
}

function Entry({ headword, phonetic, definitions }: { headword: string | null; phonetic: string; definitions: Definition[] }) {
  return (
    <>
      {headword !== null && (
        <div class="hl-popup-word">
          {headword}
          {phonetic && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
        </div>
      )}
      {definitions.length > 0 && <Definitions class="hl-popup-defs" definitions={definitions} />}
    </>
  );
}

function Definitions(props: { class: string; definitions: Definition[] }) {
  return (
    <ul class={props.class}>
      {props.definitions.map((d, i) => {
        // Entries cached before section titles such as "Definitions" were left out may still carry them.
        const label = partOfSpeechLabel(d.partOfSpeech);
        return (
          <li key={i}>
            {label && <><em>{label}</em> </>}
            {d.text}
          </li>
        );
      })}
    </ul>
  );
}
