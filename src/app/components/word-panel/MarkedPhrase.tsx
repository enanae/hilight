/**
 * The panel of a phrase the reader has marked, opened from the page (Ane, 26 Dec 2026): it opens whole, so the panel
 * leads with the phrase and not with an offer to show it. The phrase with the word after it and its definition. Its
 * sentence in English, More examples and Word by word open in place. The sentence waits for its button, also after a
 * level is picked (Ane, 28 Dec 2026: "why does it always show the translation when i go back to the phrase"), unless the
 * reader has a panel that always shows it.
 *
 * A phrase with no definition shows each of its words with one, instead of a line that says there is none.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { PhrasePlace } from '../../../phrases/also-seen';
import type { SavedPhrase } from '../../../phrases/db';
import { translationShown, type ShownDefinition } from '../../../phrases/definition';
import { isRightToLeft } from '../../../languages/writing';
import { ACTION_KEYS } from '../../action-keys';
import { mainSense, partsOfPhrase, savedPattern, textOf, type MarkedPhrase } from '../../marked-phrase';
import { lookIn } from '../../../word-panel/panel';
import { ownPanel } from '../../own-word-panel';
import { fontSize } from '../../state';
import { Icon } from '../Icon';
import { PhraseTranslation } from '../PhraseTranslation';
import { POPUP_NAME_ID } from '../popup-ids';
import { ListenButton, OpenInVocabulary, TimesInBook } from './LowButtons';
import { PhraseLine, SentenceInEnglish, WordButtons, WordsWithDefinitions } from './MarkedPhraseLines';
import { MoreExamples, useExamples, type Example } from './MoreExamples';
import { DefinitionBox, useBackFromLink, useLineTranslation } from './PhraseDefinition';
import { ShowDefinitionButton } from './ShowDefinition';
import { useInEnglish, useTranslationSupport } from './use-in-english';

const EXAMPLES_ID = 'marked-phrase-examples';
const NO_EXAMPLES: readonly Example[] = [];

/** What is open in the panel beyond its lines: one thing at a time, but the word buttons, which take the phrase's line. */
type Open = 'sentence' | 'examples' | 'translate' | 'own-definition' | null;

export interface MarkedPhraseProps {
  phrase: MarkedPhrase;
  /** The saved phrase; null once it is forgotten while the panel is open. */
  row: SavedPhrase | null;
  text: string;
  lang: string;
  definition: ShownDefinition | null;
  /** The dictionary is still being asked. */
  looking: boolean;
  covered: boolean;
  onShow(): void;
  /** Every place the phrase is in the book; null until found. */
  places: readonly PhrasePlace[] | null;
  /** Hears a translation of the phrase made here, which is kept with it. */
  onTranslated(text: string): void;
  onOwn(text: string): void;
  onVocabulary: (() => void) | null;
  onResize(): void;
  /** Just before the panel grows at the reader's press (see LowActions). */
  onHold?: () => void;
}

export function MarkedPhrasePanel(props: MarkedPhraseProps) {
  const { phrase, row, text, lang, looking, covered, onShow, places, onTranslated, onOwn, onVocabulary, onResize, onHold } = props;
  const [open, setOpen] = useState<Open>(null);
  const [wordByWord, setWordByWord] = useState(false);
  const [asked, setAsked] = useState(0);
  const support = useTranslationSupport(lang, asked);
  const sentence = textOf(phrase.sentence);
  const made = useLineTranslation(props.definition || looking ? null : text, lang, sentence);
  useEffect(() => {
    if (made.kind === 'done') onTranslated(made.text);
  }, [made]);
  const definition = props.definition ?? (made.kind === 'done' ? translationShown(made.text) : null);
  const waiting = !definition && (looking || made.kind === 'working');
  const level = row?.level ?? null;

  const sentences = useMemo(() => [phrase.sentence], [phrase]);
  const own = ownPanel(lang);
  const alwaysInEnglish = own !== null && lookIn(own, 'sentence') === 'full';
  const wantsEnglish = support === 'ready' && !covered && (alwaysInEnglish || open === 'sentence');
  const translated = useInEnglish(sentences, definition, lang, wantsEnglish);
  const english = wantsEnglish ? (translated.all[0] ?? null) : null;
  // Pressed for and not made here: the part that can say why, and try again.
  const couldNotTranslate = open === 'sentence' && wantsEnglish && !translated.working && !english;
  const examples = useExamples(row, places, sentence, lang);
  const examplesInEnglish = useInEnglish(examples ?? NO_EXAMPLES, definition, lang, support === 'ready' && open === 'examples');
  const showsExamples = open === 'examples' && examples !== null && !examplesInEnglish.working;

  /** Open a part of the panel, or close it when it is the open one; the panel keeps its foot, so the button stays under the finger. */
  const toggle = (part: Exclude<Open, null>) => {
    onHold?.();
    setOpen(open === part ? null : part);
  };
  const [working, setWorking] = useState<number | null>(null);
  const wentAway = useBackFromLink(() => setOpen('own-definition'));
  useLayoutEffect(onResize, [open, showsExamples, wordByWord, waiting, definition, translated.working, support, covered]);

  const line = useRef<HTMLDivElement>(null);
  const [lineHeight, setLineHeight] = useState(0);
  const switchWordByWord = () => {
    onHold?.();
    if (!wordByWord) setLineHeight(line.current?.querySelector('.marked-phrase-line')?.getBoundingClientRect().height ?? 0);
    setWordByWord(!wordByWord);
  };
  const listenButton = <ListenButton say={textOf(phrase.line)} lang={lang} />;
  const count = places !== null && places.length > 0 ? <TimesInBook times={places.length} /> : null;
  // Its words stand in for the definition only once it is known that there is none.
  const showsWords = !definition && !waiting && !covered;
  const parts = useMemo(() => (showsWords ? partsOfPhrase(phrase.words.filter(({ own }) => own), lang) : []), [phrase, lang, showsWords]);

  return (
    <div class="word-panel-low marked-phrase" style={{ '--panel-book-size': `${fontSize.value}px` }} onClick={(event) => event.stopPropagation()}>
      <div ref={line} class="marked-phrase-head" dir={isRightToLeft(lang) ? 'rtl' : undefined}>
        {showsWords ? (
          <WordsWithDefinitions id={POPUP_NAME_ID} name={textOf(phrase.line)} parts={parts} level={level} lang={lang}>
            {listenButton}
          </WordsWithDefinitions>
        ) : wordByWord && !covered ? (
          <WordButtons id={POPUP_NAME_ID} name={textOf(phrase.line)} words={phrase.words} lang={lang} least={lineHeight} />
        ) : (
          <PhraseLine id={POPUP_NAME_ID} pieces={phrase.line} level={level} lang={lang}>
            {listenButton}
          </PhraseLine>
        )}
        {count && (showsWords || !wordByWord || covered) && <span class="marked-phrase-count">{count}</span>}
        {covered ? null : definition ? (
          <p class="marked-phrase-definition" dir="auto">
            {row && savedPattern(row) ? mainSense(definition.shown) : definition.shown}
          </p>
        ) : (
          waiting && <p class="marked-phrase-definition hl-wait-words">Looking up…</p>
        )}
        {definition && english && (open === 'sentence' || !samePhrase(english.text, definition.shown)) && <SentenceInEnglish english={english} at={placeIn(phrase)} />}
      </div>
      {showsExamples && <MoreExamples id={EXAMPLES_ID} examples={examples} english={examplesInEnglish.all} level={level} lang={lang} onResize={onResize} />}
      {(open === 'translate' || couldNotTranslate) && (
        <div class="word-panel-low-translation">
          <PhraseTranslation
            text={definition ? sentence : text}
            sentence={definition ? null : sentence}
            noun={definition ? 'sentence' : 'phrase'}
            saved={row !== null}
            language={lang}
            compact
            onResize={onResize}
            onWorking={setWorking}
            onLink={wentAway}
            onTranslated={(result) => {
              if (!definition) onTranslated(result);
              setOpen(null);
              setAsked(asked + 1);
            }}
          />
        </div>
      )}
      {open === 'own-definition' && (
        <DefinitionBox
          class="phrase-low-box"
          buttonClass="panel-button"
          initial=""
          placeholder="Your definition"
          onDone={(own) => {
            setOpen(null);
            onOwn(own);
          }}
          onLeave={() => setOpen(null)}
        />
      )}
      <div class="marked-phrase-buttons">
        {covered ? (
          <ShowDefinitionButton onShow={onShow} />
        ) : (
          <>
            {support !== null && support !== 'ready' ? (
              <TranslateButton pressed={open === 'translate'} working={open === 'translate' ? working : null} onPress={() => toggle('translate')} />
            ) : (
              definition && (
                <>
                  {!alwaysInEnglish && (
                    <div class="marked-phrase-translate">
                      <OpensButton label="Translate the sentence" shortcut={ACTION_KEYS.translate} open={open === 'sentence'} busy={open === 'sentence' && translated.working} controls={POPUP_NAME_ID} hidden={support === null} onPress={() => toggle('sentence')} />
                    </div>
                  )}
                  {(examples === null || examples.length > 0) && (
                    <OpensButton label="More examples" open={open === 'examples'} busy={open === 'examples' && !showsExamples} controls={EXAMPLES_ID} hidden={support === null || examples === null} onPress={() => toggle('examples')} />
                  )}
                </>
              )
            )}
            {definition && <OpensButton label="Word by word" open={wordByWord} controls={POPUP_NAME_ID} onPress={switchWordByWord} />}
            {showsWords && (
              <button type="button" class="panel-button" aria-pressed={open === 'own-definition'} onClick={() => toggle('own-definition')}>
                Add a definition
              </button>
            )}
          </>
        )}
        {onVocabulary && <OpenInVocabulary onPress={onVocabulary} />}
      </div>
    </div>
  );
}

/** A button that opens a part of the panel, with an arrow that says which way. `hidden`: its room is kept while it is not known whether it is needed. */
function OpensButton({ label, shortcut, open, controls, busy = false, hidden = false, onPress }: { label: string; shortcut?: string; open: boolean; controls: string; busy?: boolean; hidden?: boolean; onPress(): void }) {
  return (
    <button type="button" class={`panel-button marked-phrase-opens${busy ? ' word-panel-low-working' : ''}`} style={hidden ? { visibility: 'hidden' } : undefined} title={shortcut && `${label} (${shortcut})`} aria-keyshortcuts={shortcut} aria-expanded={open} aria-controls={controls} aria-busy={busy} onClick={onPress}>
      {label}
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={14} />
    </button>
  );
}

/** Translate: today's question about the download, or a link where this device cannot. Its progress is drawn inside it. */
function TranslateButton({ pressed, working, onPress }: { pressed: boolean; working: number | null; onPress(): void }) {
  const busy = working !== null;
  return (
    <button
      type="button"
      class={busy ? 'panel-button word-panel-low-working' : 'panel-button'}
      aria-pressed={pressed}
      aria-busy={busy}
      title={`Translate (${ACTION_KEYS.translate})`}
      aria-keyshortcuts={ACTION_KEYS.translate}
      style={busy && working > 0 ? { '--done': `${Math.round(working * 100)}%` } : undefined}
      onClick={onPress}
    >
      Translate
    </button>
  );
}

/** How far into its sentence the phrase stands, 0 to 1: its English stands about as far into the translation. */
function placeIn({ sentence }: MarkedPhrase): number {
  const at = sentence.findIndex(({ own }) => own);
  return textOf(sentence.slice(0, at)).length / Math.max(1, textOf(sentence).length);
}

/** Whether the sentence says no more than the phrase: a reader's own phrase that is a whole sentence. */
function samePhrase(a: string, b: string): boolean {
  const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return bare(a) === bare(b);
}
