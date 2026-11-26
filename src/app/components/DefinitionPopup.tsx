import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { partOfSpeechLabel } from '../../dictionary/wiktionary';
import type { Definition, DictionaryEntry, LookupResult } from '../../types';
import { pressedWordRect, pressedWordScroller, retryDefinition } from '../actions';
import { lastInput } from '../input-modality';
import { definition, language, type DefinitionPopup as DefinitionPopupState } from '../state';
import { Icon } from './Icon';
import { NameButton, WordFix } from './WordFix';

/** The space between the popup and the word, the bars and the screen's edges. */
const GAP = 8;
/** Below this window width the popup is a sheet at the bottom of the screen. */
const SHEET_BELOW_WIDTH = 600;
/** The sheet's share of the visible height, and the least it keeps when it must stay clear of a word it cannot move. */
const SHEET_SHARE = 0.5;
const SHEET_LEAST_SHARE = 0.3;
const CARD_WIDTH = 360;
/** The card's share of the visible height. */
const CARD_SHARE = 0.6;
/** How far the pressed word's outline reaches beyond the word (2 px away, 2 px wide; book-words.css): the card's gap is measured from it. */
const OUTLINE_REACH = 4;
/** Narrower than this beside a column of vertical text, the card goes above or below the word instead. */
const CARD_LEAST_WIDTH = 240;
/** How many definitions of each part of a compound are shown. */
const PART_DEFINITIONS = 3;
/** How many form-of lines ("plural of casa") are shown before "N more forms". */
const SHOWN_FORMS = 2;

/** A box on screen, in the coordinates of getBoundingClientRect. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where the popup goes: its top edge, or its bottom edge when it grows upwards. */
export type Placement = {
  left: number;
  width: number;
  /** Beyond this height the popup's body scrolls. */
  maxHeight: number;
} & ({ top: number } | { bottom: number });

/**
 * The sheet at the bottom of a phone's screen: full width, on
 * the bottom of `room` (the visible area less the bars), at most half the
 * visible height. `word`, when given, is a word that could not be scrolled
 * clear of it (vertical text, the end of a chapter): the sheet is lowered
 * to stay below it, down to 30 % of the visible height.
 */
export function placeSheet(room: Box, area: Box, word: Box | null = null): Placement {
  const visible = area.bottom - area.top;
  let maxHeight = Math.min(SHEET_SHARE * visible, room.bottom - room.top - GAP);
  if (word && word.top >= room.top && word.bottom + GAP > room.bottom - maxHeight) {
    maxHeight = Math.max(Math.min(SHEET_LEAST_SHARE * visible, maxHeight), room.bottom - word.bottom - GAP);
  }
  return { left: area.left, width: area.right - area.left, bottom: room.bottom, maxHeight: Math.max(0, maxHeight) };
}

/**
 * The card on a wider screen, inside `room` (the visible area less the bars)
 * and never over the word, 8 px from the word's outline. The side follows
 * from the room around the word, not the content's height, so the card stays
 * put while its content arrives: below, if the room there takes the card at
 * its largest or is more than above; else above. Below, its top
 * edge stays under the word; above, its bottom edge stays over it, so that
 * growing ("Fix this word") takes it away from the word. Beside a column of
 * vertical text, on the right if it fits there (the text already read), else
 * on the left. At most 60 % of the visible height; the body scrolls.
 */
export function placeCard(pressed: Box, room: Box, area: Box, height: number, vertical = false): Placement {
  const word = { left: pressed.left - OUTLINE_REACH, top: pressed.top - OUTLINE_REACH, right: pressed.right + OUTLINE_REACH, bottom: pressed.bottom + OUTLINE_REACH };
  const cap = CARD_SHARE * (area.bottom - area.top);
  const width = Math.max(0, Math.min(CARD_WIDTH, room.right - room.left - 2 * GAP));
  if (vertical) {
    const roomRight = room.right - GAP - (word.right + GAP);
    const roomLeft = word.left - GAP - (room.left + GAP);
    if (Math.max(roomRight, roomLeft) >= CARD_LEAST_WIDTH) {
      const right = roomRight >= width || roomRight >= roomLeft;
      const sideWidth = Math.min(width, right ? roomRight : roomLeft);
      const maxHeight = Math.max(0, Math.min(cap, room.bottom - room.top - 2 * GAP));
      const top = Math.max(room.top + GAP, Math.min(pressed.top, room.bottom - GAP - Math.min(height, maxHeight)));
      return { left: right ? word.right + GAP : word.left - GAP - sideWidth, top, width: sideWidth, maxHeight };
    }
  }
  // Lined up with the word itself, not its outline.
  const left = Math.max(room.left + GAP, Math.min(pressed.left, room.right - GAP - width));
  const roomBelow = room.bottom - GAP - (word.bottom + GAP);
  const roomAbove = word.top - GAP - (room.top + GAP);
  const below = roomBelow >= cap || roomBelow >= roomAbove;
  const maxHeight = Math.max(0, Math.min(cap, below ? roomBelow : roomAbove));
  return below ? { left, width, maxHeight, top: word.bottom + GAP } : { left, width, maxHeight, bottom: word.top - GAP };
}

const close = () => (definition.value = null);

/** The part of the page on screen: smaller than the window while a phone's keyboard is open, or zoomed in. */
function visibleArea(): Box {
  const view = window.visualViewport;
  if (view) return { left: view.offsetLeft, top: view.offsetTop, right: view.offsetLeft + view.width, bottom: view.offsetTop + view.height };
  return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
}

/** The visible area less the toolbar above the reader and the bottom bar (with the review buttons) below it. */
function roomBetweenBars(area: Box): Box {
  let { top, bottom } = area;
  const middle = (area.top + area.bottom) / 2;
  for (const bar of document.querySelectorAll('.reader-toolbar, #focus-bar, #bottom-bar')) {
    const r = bar.getBoundingClientRect();
    // A bar collapsed in focus mode, or not shown, takes no room.
    if (r.height <= 0 || r.width <= 0) continue;
    if (r.bottom <= middle) top = Math.max(top, r.bottom);
    else if (r.top >= middle) bottom = Math.min(bottom, r.top);
  }
  return { left: area.left, right: area.right, top, bottom };
}

/** The height of the layout viewport, which a fixed element's `bottom` is measured from. */
const layoutHeight = () => document.documentElement.clientHeight || window.innerHeight;

/** Whether the popup is the sheet at the bottom of a phone's screen. */
const asSheet = () => window.innerWidth < SHEET_BELOW_WIDTH;

/** The focused element, inside shadow roots too. */
function focusedElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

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
  const [placement, setPlacement] = useState<(Placement & { sheet: boolean }) | null>(null);
  /** What had focus when the popup opened. */
  const opener = useRef<HTMLElement | null>(null);
  /** Set when the popup opens from the keyboard, until it has taken focus. */
  const takeFocus = useRef(false);
  /** Whether focus was last inside the popup; it stays set when the focused control is removed. */
  const focusInside = useRef(false);
  /** Set when the visible area changed, so that the focused field is shown again after placing. */
  const revealFocus = useRef(false);

  /** The reader's scroller while it scrolls the word clear of the sheet; its scroll events do not close the popup. */
  const ownScroll = useRef<HTMLElement | null>(null);

  const place = () => {
    const el = element.current;
    const inner = body.current;
    if (!popup || !el || !inner) return;
    // The height the content needs, also while the body scrolls.
    const needed = el.getBoundingClientRect().height + inner.scrollHeight - inner.clientHeight;
    // The word, measured again in case the page moved under it (a turned phone).
    const word = pressedWordRect() ?? popup.anchor;
    const area = visibleArea();
    const room = roomBetweenBars(area);
    const sheet = asSheet();
    // While the reader scrolls the word up, the sheet keeps its full height.
    setPlacement({
      ...(sheet ? placeSheet(room, area, ownScroll.current ? null : word) : placeCard(word, room, area, needed, popup.vertical)),
      sheet,
    });
  };

  /** On a phone, scroll the word into the visible part above the sheet, if the sheet would cover it. */
  const reveal = () => {
    const scroller = pressedWordScroller();
    const word = pressedWordRect();
    if (!popup || !asSheet() || !scroller || !word) return;
    const area = visibleArea();
    const room = roomBetweenBars(area);
    const sheetTop = room.bottom - placeSheet(room, area).maxHeight;
    if (word.top >= room.top && word.bottom + GAP <= sheetTop) return;
    // The word's middle to the middle of the part above the sheet, as far as the scroller goes.
    const wanted = (word.top + word.bottom) / 2 - (room.top + sheetTop) / 2;
    const delta = Math.max(-scroller.scrollTop, Math.min(wanted, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
    if (Math.abs(delta) < 1) return;
    ownScroll.current = scroller;
    const done = () => {
      clearTimeout(timer);
      for (const name of ['scrollend', 'wheel', 'touchstart'] as const) scroller.removeEventListener(name, done);
      if (ownScroll.current !== scroller) return;
      ownScroll.current = null;
      latestPlace.current();
    };
    // A smooth scroll ends with scrollend; a browser without it, or a scroll cut short, by the timer.
    const timer = setTimeout(done, 1000);
    for (const name of ['scrollend', 'wheel', 'touchstart'] as const) scroller.addEventListener(name, done, { passive: true });
    const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'auto' });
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
  useLayoutEffect(reveal, [popup?.anchor]);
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
        // The popup takes focus only when opened from the keyboard.
        takeFocus.current = hadFocus || lastInput() === 'keyboard';
      }
      shown = anchor;
    });
    return () => {
      stop();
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
      // The reader scrolling the word clear of the sheet (see reveal) is no reason to close.
      if (ownScroll.current !== null && event.target === ownScroll.current) return;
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
  const heading = popup.printed !== undefined || popup.reading !== undefined || popup.lookup !== undefined;
  // Placed before it is drawn; until then, under the word. A bottom edge is measured from the bottom of the layout viewport.
  const style = !placement
    ? { left: `${popup.anchor.left}px`, top: `${popup.anchor.bottom + GAP}px` }
    : {
        left: `${placement.left}px`,
        width: `${placement.width}px`,
        maxHeight: `${placement.maxHeight}px`,
        ...('top' in placement ? { top: `${placement.top}px` } : { bottom: `${layoutHeight() - placement.bottom}px` }),
      };

  return (
    <div
      ref={element}
      class={placement?.sheet ? 'hl-popup hl-popup-sheet' : 'hl-popup'}
      role="dialog"
      tabIndex={-1}
      aria-label={`Definition of ${popup.printed ?? popup.word}`}
      style={style}
    >
      <button type="button" class="hl-popup-close" aria-label="Close definition" onClick={close}>
        <Icon name="close" />
      </button>
      {heading && <Heading popup={popup} />}
      <div ref={body} class="hl-popup-body">
        {/* The source names the block under it. */}
        {popup.gloss && popup.glossSource && <div class="hl-popup-phonetic hl-popup-source">{popup.glossSource}</div>}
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
        {popup.result ? (
          <Result
            nameButton={<NameButton popup={popup} large />}
            result={popup.result}
            word={popup.lookup ?? popup.word}
            printed={popup.context?.printed ?? popup.printed ?? popup.word}
            headword={!heading}
            gloss={popup.gloss === undefined ? null : glossSenses(popup.gloss)}
            partEntries={popup.partEntries ?? []}
            onResize={settle}
          />
        ) : (
          <div class="hl-popup-loading">Looking up…</div>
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
  return result.ok ? 'Definition loaded.' : 'No definition found.';
}

/**
 * "言い聞かせた · いいきかせた → 言い聞かせる · いいきかせる": the printed form,
 * its reading, and the dictionary form that is looked up, with its reading. A separate lookup form follows the
 * word in brackets: "电话 (電話) · diànhuà"; one that is the same as the word is not repeated.
 */
function Heading({ popup }: { popup: DefinitionPopupState }) {
  const shown = popup.printed ?? popup.word;
  return (
    // The word is in the book's language, so a screen reader reads it with that voice.
    <div class="hl-popup-word" lang={language.value}>
      {shown}
      {popup.lookup && popup.lookup !== shown && <> ({popup.lookup})</>}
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
  offline: 'Could not connect to the dictionary. Check your internet connection and try again.',
  timeout: 'The dictionary is taking too long to respond. Try again in a moment.',
};

/** Text as compared with the gloss: lower case, without punctuation or spaces at its ends. */
const plain = (text: string) => text.toLowerCase().replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '').replace(/\s+/g, ' ');
const SENSE_SEPARATOR = /[;；]/;

/** The senses of the analyser's gloss: each line without its reading, split at semicolons, as compared. */
export function glossSenses(gloss: string): Set<string> {
  const senses = gloss.split('\n').flatMap((line) => line.slice(line.indexOf('\t') + 1).split(SENSE_SEPARATOR));
  return new Set(senses.map(plain).filter(Boolean));
}

/** Whether a definition says nothing the gloss does not: every sense of it is one of the gloss's. */
export function repeatsGloss(text: string, gloss: Set<string>): boolean {
  const senses = text.split(SENSE_SEPARATOR).map(plain).filter(Boolean);
  return senses.length > 0 && senses.every((sense) => gloss.has(sense));
}

/**
 * `word`: the word looked up; `printed`: the word as the book prints it, named when nothing was found.
 * `headword`: whether to name the entry's word; false when the heading above already does.
 * `gloss`: the senses of the analyser's gloss, already on screen: a miss says nothing, and a definition that repeats it is left out.
 * `partEntries`: the entries of a compound's parts, shown when the compound itself was not found.
 * `onResize`: re-places the popup when more form-of lines are shown.
 * `nameButton`: "This is a name", under "No definition found" (most names are not in a dictionary).
 */
function Result(props: {
  nameButton: ComponentChildren;
  result: LookupResult;
  word: string;
  printed: string;
  headword: boolean;
  gloss: Set<string> | null;
  partEntries: DictionaryEntry[];
  onResize(): void;
}) {
  const { nameButton, result, word, printed, headword, gloss, partEntries, onResize } = props;
  if (!result.ok) {
    if (result.reason === 'not-found') {
      if (gloss) return null;
      if (partEntries.length > 0) {
        return (
          <>
            <div class="hl-popup-empty">
              No dictionary entry for "<strong>{printed}</strong>" as a whole. Here are its parts:
            </div>
            {nameButton}
            {partEntries.map((entry) => (
              <Entry key={entry.word} headword={entry.word} phonetic={entry.phonetic} definitions={entry.definitions.slice(0, PART_DEFINITIONS)} />
            ))}
          </>
        );
      }
      return (
        <>
          <div class="hl-popup-empty">
            No definition found for "<strong>{printed}</strong>"
          </div>
          {nameButton}
        </>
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
  // What the gloss above already says is not said twice; an entry left with nothing to add is not named either.
  const fresh = (d: Definition) => !gloss || !repeatsGloss(d.text, gloss);
  const senses = entry.definitions.filter((d) => !d.formOf && fresh(d));
  const showHeadword = (headword || entry.word !== word || entry.phonetic !== '') && (senses.length > 0 || !gloss);
  const forms = entry.definitions.filter((d) => d.formOf);
  const lemmaDefinitions = entry.lemma && entry.lemma !== entry.word ? (entry.lemmaDefinitions ?? []).filter(fresh) : [];
  return (
    <>
      {/* The printed form has no entry; this one was found through its inflection table and may be the wrong word. */}
      {entry.via === 'search' && <div class="hl-popup-phonetic hl-popup-source">Matched from a related word form—double-check that this is the right meaning</div>}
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
