import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Definition, LookupResult } from '../../types';
import { retryDefinition } from '../actions';
import { definition, type DefinitionPopup as DefinitionPopupState } from '../state';

const MARGIN = 10;
const GAP = 4;

interface Size {
  width: number;
  height: number;
}

/** Where the popup goes: below the word, or above it when there is no room below, inside the viewport. */
export function placePopup(anchor: DOMRect, popup: Size, viewport: Size): { left: number; top: number } {
  const left = Math.max(MARGIN, Math.min(anchor.left, viewport.width - popup.width - MARGIN));
  const below = anchor.bottom + GAP;
  const top = below + popup.height > viewport.height - MARGIN ? Math.max(GAP, anchor.top - popup.height - GAP) : below;
  return { left, top };
}

const close = () => (definition.value = null);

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
 * The dictionary entry of a word, next to the word. It closes on its close
 * button, a press outside it, a scroll, or a key press (see shortcuts.ts).
 */
export function DefinitionPopup() {
  const popup = definition.value;
  const element = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = element.current;
    if (!popup || !el) return;
    const { width, height } = el.getBoundingClientRect();
    setPosition(placePopup(popup.anchor, { width, height }, { width: window.innerWidth, height: window.innerHeight }));
  }, [popup]);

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
      if (!inside(event)) close();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [popup !== null]);

  if (!popup) return null;
  const { left, top } = position ?? { left: popup.anchor.left, top: popup.anchor.bottom + GAP };
  const heading = popup.printed !== undefined || popup.reading !== undefined || popup.lookup !== undefined;

  return (
    <div
      ref={element}
      class="hl-popup"
      role="dialog"
      aria-label={`Definition of ${popup.printed ?? popup.word}`}
      style={{ left: `${left}px`, top: `${top}px` }}
    >
      <button type="button" class="hl-popup-close" aria-label="Close definition" onClick={close}>
        ✕
      </button>
      {heading && <Heading popup={popup} />}
      {popup.gloss && (
        <ul class="hl-popup-defs">
          <li>{popup.gloss}</li>
        </ul>
      )}
      {popup.gloss && popup.glossSource && <div class="hl-popup-phonetic hl-popup-source">{popup.glossSource}</div>}
      {popup.result ? (
        <Result result={popup.result} word={popup.lookup ?? popup.word} headword={!heading} glossShown={popup.gloss !== undefined} />
      ) : (
        <div class="hl-popup-loading">Looking up...</div>
      )}
    </div>
  );
}

/**
 * "言い聞かせた · いいきかせた → 言い聞かせる": the printed form, its reading, and
 * the dictionary form that is looked up. A separate lookup form follows the
 * word in brackets: "电话 (電話) · diànhuà".
 */
function Heading({ popup }: { popup: DefinitionPopupState }) {
  return (
    <div class="hl-popup-word">
      {popup.printed ?? popup.word}
      {popup.lookup && <> ({popup.lookup})</>}
      {popup.reading && <> <span class="hl-popup-phonetic">· {popup.reading}</span></>}
      {popup.printed !== undefined && (
        <>
          {' '}
          <span class="hl-popup-lemma">→ {popup.word}</span>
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
 */
function Result({ result, word, headword, glossShown }: { result: LookupResult; word: string; headword: boolean; glossShown: boolean }) {
  if (!result.ok) {
    if (result.reason === 'not-found') {
      if (glossShown) return null;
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
  const { entry } = result;
  const showHeadword = headword || entry.word !== word || entry.phonetic !== '';
  return (
    <>
      <Entry headword={showHeadword ? entry.word : null} phonetic={entry.phonetic} definitions={entry.definitions} />
      {entry.lemma && entry.lemmaDefinitions && entry.lemmaDefinitions.length > 0 && (
        <div class="hl-popup-related">
          <Entry headword={entry.lemma} phonetic="" definitions={entry.lemmaDefinitions} />
        </div>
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
      <ul class="hl-popup-defs">
        {definitions.map((d, i) => (
          <li key={i}>
            {d.partOfSpeech && <><em>{d.partOfSpeech}</em> </>}
            {d.text}
          </li>
        ))}
      </ul>
    </>
  );
}
