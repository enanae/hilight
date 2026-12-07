/**
 * The book card at the top of "Try on your book" (story S2): a few lines of
 * the reader's own book, from the first word on screen, set as the book is
 * (its size, line spacing, edge and colours), with a small copy of the
 * toolbar at its top or bottom, where the reader put it. A chapter's number
 * and title are left out, so that it shows running text. The text scrolls up
 * and down, in a frame that ends at a whole line. Without a book open, the language's sample sentence.
 *
 * Its words answer as words in the book do, following the gesture map
 * (design rule 1, story S4): a tap or click gives the meaning (a bubble at the
 * card's foot) or moves the word one level along; a finger held on a word
 * opens the strip of levels above it, or gives the meaning, and a right-click
 * does the opposite of a click. A level set here is the word's real level.
 * Each gesture says which square of the map it was (`onGesture`).
 */
import { Icon } from '../Icon';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { nextLevelOnPath, offPath, shownLevels } from '../../level-order';
import { tapResult } from '../../tap-marks';
import { blockOf } from '../../../text/blocks';
import { LONG_PRESS_MS } from '../../../reader/gestures';
import { isVocabularySpan, wordSpans } from '../../../reader/highlighter';
import { createSectionView } from '../../../reader/section-view';
import { holdTook } from '../../../sound/feedback';
import type { Level } from '../../../types';
import { undoSet, vocabulary } from '../../../vocab/vocabulary';
import { levelName } from '../LevelMark';
import { PlacedMessage } from '../PlacedMessage';
import { reader } from '../../actions';
import { lastEncounter } from '../../encounters';
import { gestureScheme, tapGivesMeaning } from '../../gesture-scheme';
import { clickChangesLevel, closeRing, hoverRing, levelRing, pinRing, showRing } from '../../level-ring';
import { levelSetBy } from '../../level-source';
import { LINE_SPACINGS, fontSample, fontSize, justify, language, levels, lineSpacing, showError, showLastSeen, showUndo, vocabularyVersion } from '../../state';
import { shortGloss, useLookup } from '../vocab/meaning';
import { titleOf } from '../../book-titles';

/** A row and a column of the gesture map. */
export interface GestureUsed {
  row: 'finger' | 'mouse';
  column: 'tap' | 'hold';
}

/** What a gesture on the card does: the definition, one level along (a click), the tap rule (QM3), or the strip of levels. */
type CardAction = 'meaning' | 'step' | 'mark' | 'strip';

/** The most paragraphs taken from the book: enough to scroll through at the smallest text size. */
const BLOCKS_TAKEN = 8;
/** The most headings and short lines left out before the running text starts. */
const HEADINGS_SKIPPED = 4;
/** A block with fewer words than this, at the start, is a chapter number or title. */
const RUNNING_TEXT_WORDS = 6;
/** A finger that moves further than this before the hold time is up is not holding. */
const MOVE_TOLERANCE_PX = 10;
/** Paragraphs run on without a gap in the card, so that the lines it shows stay whole. */
const CARD_CSS = '.book-content{max-width:none;margin:0;padding:12px 16px 0}.book-content>*{margin-top:0!important;margin-bottom:0!important}';

/** Where the card's own messages are said. */
const CARD_KEY = 'book-card';

export function BookCard({ onGesture }: { onGesture(used: GestureUsed): void }): JSX.Element {
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [meaningOf, setMeaningOf] = useState<string | null>(null);
  const lang = language.value;

  useLayoutEffect(() => fillCard(host.current!, lang), [lang]);
  // A level changed anywhere (here, or by an undo): the card's words wear their levels now.
  useEffect(() => {
    void vocabularyVersion.value;
    const content = host.current?.shadowRoot?.getElementById('hilight-book');
    if (content) paintLevels(content, lang);
  }, [vocabularyVersion.value, lang]);
  useLayoutEffect(() => keepWholeLines(frame.current!, host.current!), [fontSize.value, lineSpacing.value, justify.value, lang]);
  // A window made wider or narrower can change the book's size (book-theme.css) and so the lines that fit.
  useEffect(() => {
    const fit = () => keepWholeLines(frame.current!, host.current!);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  useCardGestures(host, lang, onGesture, setMeaningOf);

  return (
    <div class="book-card">
      <MiniRunningHead />
      <div ref={frame} class="book-card-text">
        <div
          ref={host}
          data-justify={justify.value === 'auto' ? undefined : justify.value}
          style={{ '--hl-font-size': `${fontSize.value}px`, '--hl-line-factor': String(LINE_SPACINGS[lineSpacing.value]) }}
        />
      </div>
      <MiniFootline />
      {meaningOf !== null && <MeaningBubble key={meaningOf} word={meaningOf} lang={lang} onClose={() => setMeaningOf(null)} />}
      {/* A level set here, said where the definition would show, so the tabs under the card never move (MA4). */}
      {meaningOf === null && <PlacedMessage place="setting" itemKey={CARD_KEY} class="book-card-said" />}
    </div>
  );
}

/** The reading screen's top line, small: the book's title. Only a picture of the page around the text. */
function MiniRunningHead(): JSX.Element {
  const title = (reader.book.value && titleOf(reader.book.value)) ?? 'Your book';
  return (
    <div class="book-card-head" aria-hidden="true">
      <span class="book-card-title">
        {title}
        <Icon name="chevron-down" class="book-card-caret" />
      </span>
    </div>
  );
}

/** The footline's look, small: a bar and ⋯ (Footline.tsx). Only a picture of where the footline is. */
function MiniFootline(): JSX.Element {
  return (
    <div class="book-card-foot" aria-hidden="true">
      <span class="book-card-bar" />
      <span>⋯</span>
    </div>
  );
}

/** The word's short meaning and, when the reader asked for it, where they last looked it up. */
function MeaningBubble({ word, lang, onClose }: { word: string; lang: string; onClose(): void }): JSX.Element {
  const result = useLookup(lang, word, 0);
  const gloss = result === null ? '…' : result.ok ? shortGloss(result.entry) || 'No short definition' : 'No definition found';
  const seen = showLastSeen.value ? lastEncounter(lang, word) : null;
  return (
    <div class="book-card-bubble" role="status">
      <button type="button" class="book-card-bubble-close" aria-label="Close the definition" onClick={onClose}>
        ×
      </button>
      <span class="book-card-bubble-word" lang={lang}>
        {word}
      </span>{' '}
      <span class="book-card-bubble-gloss">· {gloss}</span>
      {showLastSeen.value && (
        <span class="book-card-bubble-seen">{seen ? `Last looked up${seen.book ? ` in ${seen.book}` : ''}, ${new Date(seen.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : 'Not looked up before'}</span>
      )}
    </div>
  );
}

/** The card's text: the paragraphs from the first word on screen, with the book's own styles, or the sample sentence. */
function fillCard(host: HTMLElement, lang: string): void {
  const view = createSectionView(host);
  const { content } = view;
  const shadow = host.shadowRoot!;
  // The paragraphs after the screen may not have their words marked yet: the card needs them to wear their levels.
  if (reader.book.value) reader.finishMarking();
  const first = reader.book.value ? reader.firstWordOnScreen() : null;
  const bookStyle = first ? (first.getRootNode() as ShadowRoot).querySelector('style')?.textContent ?? '' : '';
  shadow.querySelector('style')!.textContent = bookStyle;
  const cardStyle = host.ownerDocument.createElement('style');
  cardStyle.textContent = CARD_CSS;
  shadow.append(cardStyle);
  content.lang = lang;
  content.replaceChildren(...(first ? bookBlocks(first) : sampleBlock(lang)));
  // The reader's alignment wins over the book's own, as on the page (book-theme.css): the copies are plain paragraphs, none centred.
  content.dataset.hlProbed = '';
  paintLevels(content, lang);
}

/**
 * Copies of the paragraph holding `first` and the next ones, up to BLOCKS_TAKEN.
 * Chapter numbers and titles at the start are left out, so that the card
 * shows running text even at the top of a chapter; a chapter that is all
 * headings keeps them.
 */
function bookBlocks(first: HTMLElement): Node[] {
  const blocks: Element[] = [];
  const root = first.getRootNode() as ShadowRoot;
  const words = wordSpans(root.getElementById('hilight-book') ?? root);
  for (let i = words.indexOf(first); i >= 0 && i < words.length && blocks.length < BLOCKS_TAKEN + HEADINGS_SKIPPED; i++) {
    const block = blockOf(words[i]!);
    if (!blocks.includes(block)) blocks.push(block);
  }
  const textStart = blocks.findIndex((block) => !isHeading(block));
  const shown = (textStart > 0 && textStart <= HEADINGS_SKIPPED ? blocks.slice(textStart) : blocks).slice(0, BLOCKS_TAKEN);
  return shown.map((block) => {
    const copy = block.ownerDocument.createElement('p');
    copy.innerHTML = block.innerHTML;
    for (const marked of copy.querySelectorAll('.hl-pressed, .hl-held, .hl-found')) marked.classList.remove('hl-pressed', 'hl-held', 'hl-found');
    return copy;
  });
}

/** A heading, or a line as short as a chapter number or title ("1", "El niño que vivió"). */
function isHeading(block: Element): boolean {
  if (block.closest('h1, h2, h3, h4, h5, h6, header, hgroup, [role="heading"]')) return true;
  return wordSpans(block).length < RUNNING_TEXT_WORDS;
}

/** The language's sample sentence, each word a span as the book's words are. */
function sampleBlock(lang: string): Node[] {
  const { text, dir } = fontSample(lang);
  const p = document.createElement('p');
  p.dir = dir;
  for (const piece of text.split(/(\s+)/)) {
    const word = piece.replace(/[.,!?;:«»"“”。、]/g, '');
    if (!word.trim()) {
      p.append(piece);
      continue;
    }
    const span = document.createElement('span');
    span.className = 'hl-word';
    span.dataset.word = word.toLowerCase();
    span.textContent = piece;
    p.append(span);
  }
  return [p];
}

/** Each word wears its saved level. */
function paintLevels(content: HTMLElement, lang: string): void {
  for (const span of content.querySelectorAll<HTMLElement>('.hl-word')) {
    if (span.dataset.word && isVocabularySpan(span)) span.dataset.level = String(vocabulary.level(lang, span.dataset.word));
  }
}

/** The text's frame is as tall as the whole lines that fit the card, so that no line shows cut. */
function keepWholeLines(frame: HTMLElement, host: HTMLElement): void {
  frame.style.height = '';
  frame.style.flex = '';
  const content = host.shadowRoot?.getElementById('hilight-book');
  if (!content) return;
  const style = getComputedStyle(content);
  const lineHeight = parseFloat(style.lineHeight);
  const top = parseFloat(style.paddingTop) || 0;
  const room = frame.clientHeight;
  if (!(lineHeight > 0) || room === 0) return;
  const lines = Math.max(1, Math.floor((room - top) / lineHeight));
  frame.style.height = `${top + lines * lineHeight}px`;
  frame.style.flex = 'none';
}

/** What a press is doing. */
interface Press {
  id: number;
  mouse: boolean;
  x: number;
  y: number;
  span: HTMLElement;
  timer: ReturnType<typeof setTimeout>;
  held: CardAction | null;
}

/** The gestures on the card's words, as the gesture map sets them. */
function useCardGestures(host: { current: HTMLElement | null }, lang: string, onGesture: (used: GestureUsed) => void, showMeaning: (word: string | null) => void): void {
  useEffect(() => {
    const content = host.current?.shadowRoot?.getElementById('hilight-book');
    if (!content) return;
    let press: Press | null = null;

    const wordAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('.hl-word') : null);
    const fingerHold = (): CardAction => (tapGivesMeaning(gestureScheme.value) ? 'strip' : 'meaning');
    const fingerTap = (): CardAction => (tapGivesMeaning(gestureScheme.value) ? 'meaning' : 'mark');
    const click = (): CardAction => (clickChangesLevel.value ? 'step' : 'meaning');
    const rightClick = (): CardAction => (clickChangesLevel.value ? 'meaning' : 'step');

    function act(action: CardAction, span: HTMLElement): void {
      const word = span.dataset.word;
      if (!word) return;
      if (action === 'mark') {
        // As a tap on the page marks (QM3): its next level, or its definition on a Known word or a name.
        const result = isVocabularySpan(span) ? tapResult(levels.value, offPath.value, vocabulary.level(lang, word)) : 'definition';
        if (result === 'definition') return showMeaning(word);
        showMeaning(null);
        return void store(span, result.level);
      }
      if (action === 'meaning') return showMeaning(word);
      showMeaning(null);
      if (!isVocabularySpan(span)) return;
      if (action === 'step') return void store(span, nextLevelOnPath(vocabulary.level(lang, word)));
      openStrip(span);
    }

    function openStrip(span: HTMLElement): void {
      const card = host.current!.closest('.book-card') ?? host.current!;
      showRing(span.getBoundingClientRect(), card.getBoundingClientRect(), vocabulary.level(lang, span.dataset.word!), levels.value.length, 'horizontal');
      holdTook();
    }

    /**
     * A level set while trying a setting is the word's real level (rule 1), so it is said, with Undo: a reader trying
     * Taps should not change a word without knowing (R16 S1, snag audit RC13).
     */
    async function store(span: HTMLElement, level: Level): Promise<void> {
      const word = span.dataset.word!;
      const previous = [{ word, level: vocabulary.level(lang, word) }];
      if (previous[0]!.level === level) return;
      levelSetBy('tap', span);
      try {
        await vocabulary.set(lang, [{ word, level }]);
      } catch {
        return showError('Could not save that change. Please try again.');
      }
      showUndo(`“${span.textContent ?? word}” is now ${levelName(levels.value, level)}`, undoSet(vocabulary, lang, previous), { place: 'setting', key: CARD_KEY });
    }

    function pick(span: HTMLElement): (index: number) => void {
      return (index) => {
        const level = shownLevels.value[index]?.id;
        if (level !== undefined) void store(span, level);
      };
    }

    function cancel(): void {
      if (!press) return;
      clearTimeout(press.timer);
      if (press.held === 'strip' && levelRing.value && !levelRing.value.pick) closeRing(null);
      press = null;
    }

    function onDown(event: PointerEvent): void {
      cancel();
      if (event.button !== 0) return;
      const span = wordAt(event.target);
      if (!span) return;
      const mouse = event.pointerType === 'mouse';
      const current: Press = { id: event.pointerId, mouse, x: event.clientX, y: event.clientY, span, held: null, timer: setTimeout(() => hold(current), LONG_PRESS_MS) };
      press = current;
      content!.setPointerCapture?.(event.pointerId);
    }

    function hold(current: Press): void {
      if (press !== current) return;
      // A mouse held down gives the meaning, as in the book; it is not a square of the map.
      if (current.mouse) {
        press = null;
        return act('meaning', current.span);
      }
      current.held = fingerHold();
      onGesture({ row: 'finger', column: 'hold' });
      if (current.held === 'strip') act('strip', current.span);
    }

    function onMove(event: PointerEvent): void {
      if (!press || press.id !== event.pointerId) return;
      if (press.held === 'strip') return hoverRing(event.clientX, event.clientY);
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_TOLERANCE_PX) cancel();
    }

    function onUp(event: PointerEvent): void {
      const current = press;
      if (!current || current.id !== event.pointerId) return;
      clearTimeout(current.timer);
      press = null;
      if (current.held === 'strip') {
        const chosen = levelRing.value?.hover ?? null;
        if (chosen === null) return pinRing(pick(current.span));
        closeRing(null);
        return pick(current.span)(chosen);
      }
      if (current.held === 'meaning') return act('meaning', current.span);
      onGesture({ row: current.mouse ? 'mouse' : 'finger', column: 'tap' });
      act(current.mouse ? click() : fingerTap(), current.span);
    }

    function onContextMenu(event: MouseEvent): void {
      event.preventDefault();
      const span = wordAt(event.target);
      // A finger's long press brings a context menu on some phones: the hold decides there.
      if (!span || press) return;
      onGesture({ row: 'mouse', column: 'hold' });
      act(rightClick(), span);
    }

    // While a finger holds the strip open, it slides into the strip instead of scrolling the page.
    const onTouchMove = (event: TouchEvent) => press?.held === 'strip' && event.preventDefault();
    const listeners = [
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', cancel],
      ['contextmenu', onContextMenu],
    ] as const;
    for (const [type, listener] of listeners) content.addEventListener(type, listener as EventListener);
    content.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      cancel();
      for (const [type, listener] of listeners) content.removeEventListener(type, listener as EventListener);
      content.removeEventListener('touchmove', onTouchMove);
    };
  }, [lang]);
}
