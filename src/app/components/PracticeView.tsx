/**
 * Practice with cards made from the saved words of the current language
 * (story 22.1, a prototype). A start screen picks the levels and shows how
 * many cards are due; a card shows the word (or, the other way round, its
 * definitions with the word hidden), the reader reveals the other side and
 * says whether they knew it; the schedule is in src/practice/schedule.ts.
 * Keys: Space or Enter reveals, 1 did not know, 2 knew it, Escape closes.
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { peekDefinition } from '../../dictionary/definition-memory';
import { lookupWord } from '../../dictionary/lookup';
import { partOfSpeechLabel } from '../../dictionary/wiktionary';
import { displayLevel, levelRank, readerLevels } from '../../levels/config';
import { answer, answerCard, counts, dueWords, fromLastBox, skipCard, startSession, type Session } from '../../practice/schedule';
import { cardDirection, mixCards, practiceCards, practiceDirection, practicePhrases, practiceSentence, practiceSetsLevel } from '../../practice/settings';
import { PHRASE_PRACTICE_KEY, prune, records, saveRecord } from '../../practice/store';
import { phraseStore, phrasesVersion, type SavedPhrase } from '../../phrases/store';
import { grammarWords } from '../../phrases/grammar-words';
import { wordIndex } from '../../phrases/word-index-live';
import { isPhraseWordKey, PHRASE_WORD_PRACTICE_KEY, phraseWordCards, phraseWordCardsOf } from '../../practice/phrase-words';
import { parseCardKey, PhraseWordCard } from './PhraseWordCard';
import { hasAnalyser, tokenize, wordKey } from '../../text/tokenizer';
import { KNOWN, type Definition, type DictionaryEntry, type Level, type LookupResult } from '../../types';
import { vocabulary } from '../../vocab/vocabulary';
import { cardSentence } from '../card-sentence';
import { standsFor } from '../../vocab/stands-for';
import { formatCount } from '../format';
import { language, languageName, levels, modal, openPracticeSettings, vocabularyVersion } from '../state';
import { LevelMark } from './LevelMark';
import { Modal } from './Modal';
import { answerShown, practiceAnswered, practiceRoundDone } from '../../sound/feedback';

/** How the word is read, from the language's analyser (Japanese); undefined without one. */
function readingOf(word: string, lang: string): string | undefined {
  if (!hasAnalyser(lang)) return undefined;
  const readings = tokenize(word, lang).map((token) => (token.isWord ? token.reading : token.text));
  const reading = readings.every((r) => r !== undefined) ? readings.join('') : undefined;
  return reading && reading !== word ? reading : undefined;
}

/** A card's item is a saved word, or a saved phrase as this prefix and its id (no word holds a line break). */
const PHRASE_ITEM = 'phrase\n';
const phraseItem = (id: string) => PHRASE_ITEM + id;
const phraseIdOf = (item: string) => (item.startsWith(PHRASE_ITEM) ? item.slice(PHRASE_ITEM.length) : null);

/** Finds a card's example sentence, at once or later; null when there is none. */
type FindSentence = (word: string, lang: string, signal: AbortSignal) => string | null | Promise<string | null>;

/** The example sentence for the card's word, once found; null while looking, or when none is found or none is wanted. */
function useCardSentence(word: string, lang: string, find: FindSentence | null): string | null {
  const [found, setFound] = useState<{ word: string; text: string | null } | null>(null);
  useEffect(() => {
    if (!find) return;
    const controller = new AbortController();
    const show = (text: string | null) => controller.signal.aborted || setFound({ word, text });
    const result = find(word, lang, controller.signal);
    if (result instanceof Promise) result.then(show, () => show(null));
    else show(result);
    return () => controller.abort();
  }, [word, lang, find]);
  return find && found?.word === word ? found.text : null;
}

/** The two kinds of session: saved words (and saved phrases, as Settings says), or words inside their saved phrases. */
type SessionType = 'words' | 'in-phrases';

interface Props {
  /** The time, injectable for tests. */
  now?: () => number;
  /** Where a card's sentence comes from (src/app/card-sentence.ts), injectable for tests. */
  sentenceFor?: FindSentence;
}

export function PracticeView({ now = Date.now, sentenceFor = cardSentence }: Props) {
  const lang = language.value;
  const config = levels.value;
  vocabularyVersion.value;
  const [picked, setPicked] = useState<ReadonlySet<Level>>(() => new Set(readerLevels(config).map((l) => l.id)));
  const [session, setSession] = useState<Session | null>(null);
  const [sessionType, setSessionType] = useState<SessionType>('words');
  const [revealed, setRevealed] = useState(false);
  // Changes after each stored answer, so the start screen counts again.
  const [answers, setAnswers] = useState(0);
  const lookups = useRef(new Map<string, LookupResult | null>());
  const [, setLooked] = useState(0);

  useEffect(() => void vocabulary.load(lang), [lang]);
  phrasesVersion.value;
  useEffect(() => void phraseStore.load(lang).then(() => phrasesVersion.value++), [lang]);

  const saved = vocabulary.saved(lang);
  const phraseOrder = practicePhrases.value;
  const savedPhrases = phraseOrder === 'off' ? [] : phraseStore.list(lang);
  const byLevel = useMemo(() => {
    const map = new Map<Level, string[]>();
    for (const { word, level } of saved) {
      const shown = displayLevel(config, level);
      map.set(shown, [...(map.get(shown) ?? []), word]);
    }
    return map;
  }, [saved.length, config, vocabularyVersion.value]);
  const stored = useMemo(() => records(lang), [lang, answers, session === null]);
  const storedPhrases = useMemo(() => records(lang, PHRASE_PRACTICE_KEY), [lang, answers, session === null]);
  const candidates = config.filter((l) => picked.has(l.id)).flatMap((l) => byLevel.get(l.id) ?? []);
  // Phrases of the levels picked, oldest saved first.
  const phraseCandidates = [...savedPhrases].reverse().filter((p) => picked.has(displayLevel(config, p.level))).map((p) => p.id);
  const due = mixCards(dueWords(candidates, stored, now()), dueWords(phraseCandidates, storedPhrases, now()).map(phraseItem), phraseOrder);

  // Words in phrases: cards made from every saved phrase of the language, whatever the "Saved phrases" setting says.
  const allPhrases = phraseStore.list(lang);
  const formOf = (word: string) => vocabulary.levelWord(lang, word);
  const kinds = phraseWordCards.value;
  const inPhraseCards = useMemo(
    () =>
      phraseWordCardsOf([...allPhrases].reverse(), wordIndex(lang), {
        formOf,
        levelOf: (form) => vocabulary.level(lang, form),
        rank: (level) => levelRank(config, level),
        isGrammar: grammarWords(lang),
        kinds,
      }),
    [lang, phrasesVersion.value, vocabularyVersion.value, config, kinds],
  );
  const storedInPhrases = useMemo(() => records(lang, PHRASE_WORD_PRACTICE_KEY), [lang, answers, session === null]);
  const dueInPhrases = dueWords(
    inPhraseCards.map((card) => card.key),
    storedInPhrases,
    now(),
  );

  function start(): void {
    const words = new Set(saved.map((s) => s.word));
    if (words.size > 0) prune(lang, words);
    const phrases = new Set(phraseStore.list(lang).map((p) => p.id));
    if (phrases.size > 0) prune(lang, phrases, PHRASE_PRACTICE_KEY);
    lookups.current.clear();
    setRevealed(false);
    if (sessionType === 'in-phrases') {
      // Records of cards whose phrase is gone are dropped; the others stay, also while a card is not offered (its word known now).
      const kept = Object.keys(records(lang, PHRASE_WORD_PRACTICE_KEY)).filter((key) => {
        const id = parseCardKey(key)?.phraseId;
        return id === undefined || phrases.has(id);
      });
      prune(lang, new Set(kept), PHRASE_WORD_PRACTICE_KEY);
      setSession(startSession(dueInPhrases, practiceCards.value));
      return;
    }
    setSession(startSession(due, practiceCards.value));
  }

  const word = session?.queue[0];
  const next = session?.queue[1];

  // A card's definition is looked up when it comes, and the next card's ahead of it.
  function look(target: string | undefined, fresh = false): void {
    // A phrase's card shows what was saved with it, and a card of words in phrases looks its word up itself: nothing to look up.
    if (target === undefined || target.includes('\n') || (!fresh && lookups.current.has(target))) return;
    // An entry this session already has in memory is there at once, without placeholders.
    const entry = fresh ? null : peekDefinition(lang, target);
    lookups.current.set(target, entry ? { ok: true, entry } : null);
    setLooked((n) => n + 1);
    void lookupWord(lang, target, { fresh }).then((result) => {
      lookups.current.set(target, result);
      setLooked((n) => n + 1);
    });
  }
  useEffect(() => {
    look(word);
    look(next);
  }, [word, next]);

  function grade(correct: boolean): void {
    if (!session || word === undefined || !revealed) return;
    if (counts(session)) {
      const phrase = phraseIdOf(word);
      if (isPhraseWordKey(word)) {
        // A word in its phrases: the card's own record; no level changes.
        saveRecord(lang, word, answer(records(lang, PHRASE_WORD_PRACTICE_KEY)[word], correct, now()), PHRASE_WORD_PRACTICE_KEY);
      } else if (phrase !== null) {
        // A phrase's answers move it through the boxes; its level stays.
        saveRecord(lang, phrase, answer(records(lang, PHRASE_PRACTICE_KEY)[phrase], correct, now()), PHRASE_PRACTICE_KEY);
      } else {
        // The word's level may have moved to its dictionary form since the session started (a lookup found it to
        // be a form of another, and moveRecords moved its record): the answer goes where the level is now.
        const saved = vocabulary.levelWord(lang, word);
        const before = records(lang)[saved];
        saveRecord(lang, saved, answer(before, correct, now()));
        if (correct && practiceSetsLevel.value && fromLastBox(before)) void vocabulary.set(lang, [{ word: saved, level: KNOWN }]);
      }
      setAnswers((n) => n + 1);
    }
    practiceAnswered(correct);
    moveOn(answerCard(session, correct));
  }

  function skip(): void {
    if (!session) return;
    moveOn(skipCard(session));
  }

  /** The next card, or the round's end, marked here inside the reader's tap (an iPhone vibrates only inside one). */
  function moveOn(after: Session): void {
    setRevealed(false);
    setSession(after);
    // Every card skipped (none could be shown) is no round to mark.
    if (after.queue.length === 0 && after.answered.length > 0) practiceRoundDone();
  }

  function reveal(): void {
    setRevealed(true);
    answerShown();
  }

  // Keys while a card is shown; Escape is the dialog's own.
  useEffect(() => {
    if (!session || word === undefined) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as Element | null;
      if (target?.closest('input, select, textarea')) return;
      if (!revealed && (event.key === ' ' || event.key === 'Enter')) {
        // A focused button other than "Show answer" (Close, say) keeps its own Space and Enter.
        if (target?.closest('button') && !target.closest('.practice-reveal')) return;
        event.preventDefault();
        reveal();
      } else if (revealed && (event.key === '1' || event.key === '2')) {
        event.preventDefault();
        grade(event.key === '2');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Enter on the start screen presses Start, also while the focus is still on the close button where the dialog put
  // it (fix story S13). Once Tab has moved the focus, the focused control keeps its own Enter.
  const canStart = !session && (sessionType === 'in-phrases' ? dueInPhrases.length : due.length) > 0;
  const tabbed = useRef(false);
  useEffect(() => {
    if (!canStart) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') tabbed.current = true;
      if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target as Element | null;
      if (target?.closest('input, select, textarea')) return;
      if (tabbed.current && target?.closest('button, a')) return;
      event.preventDefault();
      start();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  const close = () => (modal.value = null);
  let body: JSX.Element;
  if (!session) {
    body = (
      <StartScreen
        lang={lang}
        savedCount={saved.length + allPhrases.length}
        type={allPhrases.length > 0 ? sessionType : null}
        onType={setSessionType}
        noKinds={kinds.length === 0}
        picked={picked}
        dueByLevel={(id) =>
          // Phrases are counted at their level too, as the total counts them (fix story S9).
          dueWords(byLevel.get(id) ?? [], stored, now()).length +
          dueWords(savedPhrases.filter((p) => displayLevel(config, p.level) === id).map((p) => p.id), storedPhrases, now()).length
        }
        due={sessionType === 'in-phrases' ? dueInPhrases.length : due.length}
        onPick={(id) => {
          const nextPicked = new Set(picked);
          if (nextPicked.has(id)) nextPicked.delete(id);
          else nextPicked.add(id);
          setPicked(nextPicked);
        }}
        onStart={start}
      />
    );
  } else if (word === undefined) {
    body = <SessionEnd session={session} onAgain={() => setSession(null)} onClose={close} />;
  } else if (isPhraseWordKey(word)) {
    body = (
      <PhraseWordCard
        key={`${word}:${session.shown}`}
        lang={lang}
        item={word}
        position={`${session.shown + 1} of ${session.shown + session.queue.length}`}
        index={wordIndex(lang)}
        formOf={formOf}
        showSentence={practiceSentence.value}
        revealed={revealed}
        onReveal={reveal}
        onGrade={grade}
        onSkip={skip}
      />
    );
  } else if (phraseIdOf(word) !== null) {
    const id = phraseIdOf(word)!;
    const row = phraseStore.get(lang, id);
    if (!row) {
      // Forgotten during the session.
      body = <SessionEnd session={session} onAgain={() => setSession(null)} onClose={close} />;
    } else {
      body = (
        <PhraseCard
          key={`${word}:${session.shown}`}
          row={row}
          position={`${session.shown + 1} of ${session.shown + session.queue.length}`}
          direction={cardDirection(practiceDirection.value, session.shown)}
          showSentence={practiceSentence.value}
          revealed={revealed}
          onReveal={reveal}
          onGrade={grade}
        />
      );
    }
  } else {
    const total = session.shown + session.queue.length;
    body = (
      <Card
        key={`${word}:${session.shown}`}
        lang={lang}
        word={word}
        position={`${session.shown + 1} of ${total}`}
        direction={cardDirection(practiceDirection.value, session.shown)}
        findSentence={practiceSentence.value ? sentenceFor : null}
        result={lookups.current.get(word) ?? null}
        revealed={revealed}
        onReveal={reveal}
        onGrade={grade}
        onSkip={skip}
        onRetry={() => look(word, true)}
      />
    );
  }

  return (
    <Modal title="Practice" class="practice-content" onClose={close}>
      <div class="practice">{body}</div>
    </Modal>
  );
}

/**
 * Placeholder text, for the writer's review: one number for what Start gives (fix story S9). With more cards ready
 * than a session takes (Settings → Practice), the session's size comes first.
 */
export function readyText(ready: number, session: number): string {
  const cards = (n: number) => `${formatCount(n)} ${n === 1 ? 'card' : 'cards'}`;
  if (ready === 0) return 'Nothing to practise today.';
  if (session >= ready) return `${cards(ready)} ready to practise today.`;
  return `This session: ${formatCount(session)} of the ${cards(ready)} ready today.`;
}

function StartScreen(props: {
  lang: string;
  savedCount: number;
  /** The session type chosen; null when there are no saved phrases to make "Words in phrases" from. */
  type: SessionType | null;
  onType(type: SessionType): void;
  /** No kind of card is on for "Words in phrases" (Settings → Practice). */
  noKinds: boolean;
  picked: ReadonlySet<Level>;
  dueByLevel(id: Level): number;
  due: number;
  onPick(id: Level): void;
  onStart(): void;
}) {
  const config = levels.value;
  // Unknown words are not saved, so unknown is not offered.
  const offered = config.slice(1);
  if (props.savedCount === 0) {
    return <p class="practice-note">No saved words yet in {languageName(props.lang)}.</p>;
  }
  const size = Math.min(props.due, practiceCards.value);
  const inPhrases = props.type === 'in-phrases';
  return (
    <>
      {props.type !== null && (
        <div class="segmented practice-type" role="group" aria-label="Session">
          {(
            [
              ['words', 'Saved words'],
              ['in-phrases', 'Words in phrases'],
            ] as const
          ).map(([value, label]) => (
            <button type="button" key={value} class={props.type === value ? 'active' : undefined} aria-pressed={props.type === value} onClick={() => props.onType(value)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {inPhrases ? (
        <p class="practice-note">
          {props.noKinds ? 'All card types are turned off. Turn on at least one in Practice settings.' : 'Cards for the words you do not know yet, inside the phrases you saved.'}
        </p>
      ) : (
      <div class="practice-levels vocab-level-chips" role="group" aria-label="Levels to practise">
        {offered.map((level) => (
          <button
            type="button"
            key={level.id}
            class={'vocab-lvl-btn' + (props.picked.has(level.id) ? ' active' : '')}
            aria-pressed={props.picked.has(level.id)}
            onClick={() => props.onPick(level.id)}
          >
            <LevelMark level={level.id} class="vocab-lvl-name">
              {level.name}
            </LevelMark>{' '}
            {/* Placeholder text, for the writer: the count is of the cards (words and phrases) ready now, not of the words saved at the level. */}
            <span class="vocab-lvl-count">{formatCount(props.dueByLevel(level.id))} ready</span>
          </button>
        ))}
      </div>
      )}
      <p class="practice-due" role="status">
        {readyText(props.due, size)}
      </p>
      <div class="practice-actions">
        <button type="button" class="btn-primary practice-start" disabled={props.due === 0} onClick={props.onStart}>
          Start
        </button>
      </div>
      {/* Placeholder text, for the writer's review. */}
      <button type="button" class="popup-link practice-settings-link" onClick={openPracticeSettings}>
        Practice settings
      </button>
    </>
  );
}

function Card(props: {
  lang: string;
  word: string;
  position: string;
  direction: 'word' | 'meaning';
  /** Finds the example sentence; null to show none. */
  findSentence: FindSentence | null;
  result: LookupResult | null;
  revealed: boolean;
  onReveal(): void;
  onGrade(correct: boolean): void;
  onSkip(): void;
  onRetry(): void;
}) {
  const { lang, word, direction, result, revealed } = props;
  const sentence = useCardSentence(word, lang, props.findSentence);
  const reveal = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // Focus on "Show answer", then on the card itself: a Space that revealed must not press the button put in its place.
  useLayoutEffect(() => {
    (revealed ? card : reveal).current?.focus({ preventScroll: true });
  }, [revealed]);

  const reading = readingOf(word, lang);
  const failed = result !== null && !result.ok;
  const hidden = direction === 'meaning' && !revealed;
  const level = shownLevel(lang, word);
  const headword = (
    <div class="practice-word book-lang" lang={lang} dir="auto">
      <LevelMark level={level}>{word}</LevelMark>
      {/* The reading gives the answer away for a word in kanji: it shows with the back of the card (fix story S8). */}
      {reading && revealed && <span class="practice-reading"> · {reading}</span>}
    </div>
  );
  const definitions =
    result === null ? (
      <CardPlaceholder />
    ) : result.ok ? (
      <CardDefinitions lang={lang} entry={result.entry} hide={hidden ? [word, result.entry.word, result.entry.lemma ?? ''] : []} />
    ) : (
      <p class="practice-note">{result.reason === 'not-found' ? 'No definition found.' : 'Could not reach the dictionary.'}</p>
    );

  return (
    <>
      <p class="practice-position">{props.position}</p>
      <div ref={card} class="practice-card" tabIndex={-1}>
        {direction === 'word' || failed ? (
          <>
            {headword}
            {sentence && <CardSentence text={sentence} word={word} lang={lang} level={level} blank={false} />}
            {(revealed || failed) && <div class="practice-back">{definitions}</div>}
          </>
        ) : (
          <>
            {definitions}
            {sentence && <CardSentence text={sentence} word={word} lang={lang} level={level} blank={!revealed} />}
            {revealed && <div class="practice-back">{headword}</div>}
          </>
        )}
      </div>
      <div class="practice-actions">
        {failed ? (
          <>
            <button type="button" class="btn-secondary" onClick={props.onSkip}>
              Skip
            </button>
            {result.reason !== 'not-found' && (
              <button type="button" class="btn-secondary" onClick={props.onRetry}>
                Try again
              </button>
            )}
          </>
        ) : !revealed ? (
          <button ref={reveal} type="button" class="btn-primary practice-reveal" onClick={props.onReveal}>
            Show answer <kbd>Space</kbd>
          </button>
        ) : (
          <>
            <button type="button" class="btn-secondary practice-missed" onClick={() => props.onGrade(false)}>
              Did not know <kbd>1</kbd>
            </button>
            <button type="button" class="btn-primary practice-knew" onClick={() => props.onGrade(true)}>
              Knew it <kbd>2</kbd>
            </button>
          </>
        )}
      </div>
    </>
  );
}

/**
 * A saved phrase's card: the phrase, and on the back the translation saved
 * with it (or, the other way round, the translation first). The sentence it
 * came from, with the phrase in it, when the setting shows sentences.
 * Placeholder text, for the writer.
 */
function PhraseCard(props: {
  row: SavedPhrase;
  position: string;
  direction: 'word' | 'meaning';
  showSentence: boolean;
  revealed: boolean;
  onReveal(): void;
  onGrade(correct: boolean): void;
}) {
  const { row, direction, revealed } = props;
  const reveal = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    (revealed ? card : reveal).current?.focus({ preventScroll: true });
  }, [revealed]);
  // Without a translation there is only one side: the phrase first.
  const meaningFirst = direction === 'meaning' && row.translation !== null;
  const level = displayLevel(levels.value, row.level);
  const phrase = (
    <div class="practice-word book-lang practice-phrase" lang={row.language} dir="auto">
      <LevelMark level={level}>{row.text}</LevelMark>
    </div>
  );
  const translation = <p class="practice-note practice-translation">{row.translation ?? 'No translation was saved for this phrase.'}</p>;
  const sentence = props.showSentence && row.sentence && row.sentence !== row.text ? <PhraseSentence text={row.sentence} phrase={row.text} lang={row.language} level={level} blank={meaningFirst && !revealed} /> : null;
  // A second example: the shape last kept as the same expression (src/phrases/variants.ts), in its sentence when sentences are shown.
  const variant = row.variants?.at(-1);
  const hidden = meaningFirst && !revealed;
  const second = !variant ? null : props.showSentence && variant.sentence ? (
    <PhraseSentence text={variant.sentence} phrase={variant.text} lang={row.language} level={level} blank={hidden} />
  ) : hidden ? null : (
    <p class="practice-sentence practice-variant">
      Also as{' '}
      <span lang={row.language} dir="auto">
        {variant.text}
      </span>
    </p>
  );
  return (
    <>
      <p class="practice-position">{props.position}</p>
      <div ref={card} class="practice-card" tabIndex={-1}>
        {meaningFirst ? (
          <>
            {translation}
            {sentence}
            {second}
            {revealed && <div class="practice-back">{phrase}</div>}
          </>
        ) : (
          <>
            {phrase}
            {sentence}
            {second}
            {revealed && <div class="practice-back">{translation}</div>}
          </>
        )}
      </div>
      <div class="practice-actions">
        {!revealed ? (
          <button ref={reveal} type="button" class="btn-primary practice-reveal" onClick={props.onReveal}>
            Show answer <kbd>Space</kbd>
          </button>
        ) : (
          <>
            <button type="button" class="btn-secondary practice-missed" onClick={() => props.onGrade(false)}>
              Did not know <kbd>1</kbd>
            </button>
            <button type="button" class="btn-primary practice-knew" onClick={() => props.onGrade(true)}>
              Knew it <kbd>2</kbd>
            </button>
          </>
        )}
      </div>
    </>
  );
}

/** The level a saved word is shown at: the level of the word it follows (its dictionary form, when known). */
function shownLevel(lang: string, word: string): Level {
  return displayLevel(levels.value, vocabulary.level(lang, vocabulary.levelWord(lang, word)));
}

/** The sentence a phrase came from, with the phrase in its level's mark, or blanked out while it is the answer. */
function PhraseSentence({ text, phrase, lang, level, blank }: { text: string; phrase: string; lang: string; level: Level; blank: boolean }) {
  const at = text.indexOf(phrase);
  if (at < 0) {
    return (
      <p class="practice-sentence" lang={lang} dir="auto">
        {text}
      </p>
    );
  }
  return (
    <p class="practice-sentence" lang={lang} dir="auto">
      {text.slice(0, at)}
      {blank ? (
        <span class="practice-blank" aria-label="hidden phrase">
          ___
        </span>
      ) : (
        <mark class="practice-mark">
          <LevelMark level={level}>{phrase}</LevelMark>
        </mark>
      )}
      {text.slice(at + phrase.length)}
    </p>
  );
}

/** The sentence with the word (in any form that shows its level) in its level's mark, as on the page, or blanked out while it is the answer. */
function CardSentence({ text, word, lang, level, blank }: { text: string; word: string; lang: string; level: Level; blank: boolean }) {
  return (
    <p class="practice-sentence" lang={lang} dir="auto">
      {tokenize(text, lang).map((token, i) =>
        token.isWord && standsFor(wordKey(token, lang), word, lang) ? (
          blank ? (
            <span key={i} class="practice-blank" aria-label="missing word">
              ___
            </span>
          ) : (
            <mark key={i} class="practice-mark">
              <LevelMark level={level}>{token.text}</LevelMark>
            </mark>
          )
        ) : (
          token.text
        ),
      )}
    </p>
  );
}

/** A text with every verbatim occurrence of the hidden words (any case) replaced by a blank. */
function withHidden(text: string, hide: string[]): JSX.Element | string {
  const words = hide.filter((w) => w.length > 0).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return text;
  const parts = text.split(new RegExp(`(${words.join('|')})`, 'giu'));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} class="practice-blank" aria-label="missing word">
            ___
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** The room of a typical card's definitions, as grey bars (style.css, .hl-ph-line); a screen reader hears "Looking up". */
function CardPlaceholder() {
  return (
    <div class="practice-defs hl-placeholder">
      <span class="visually-hidden">Looking up…</span>
      <ul class="hl-popup-defs hl-ph-list" aria-hidden="true">
        {['90%', '75%', '55%'].map((width) => (
          <li key={width}>
            <span class="hl-ph-line" style={{ width }} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The entry's definitions as the popup lists them: its senses, its dictionary form's senses, then the forms it is. */
function CardDefinitions({ lang, entry, hide }: { lang: string; entry: DictionaryEntry; hide: string[] }) {
  const senses = entry.definitions.filter((d) => !d.formOf);
  const forms = entry.definitions.filter((d) => d.formOf);
  const lemma = entry.lemma && entry.lemma !== entry.word ? (entry.lemmaDefinitions ?? []) : [];
  const list = (definitions: Definition[], extra = '') =>
    definitions.length > 0 && (
      <ul class={`hl-popup-defs${extra}`}>
        {definitions.map((d, i) => {
          const label = partOfSpeechLabel(d.partOfSpeech);
          return (
            <li key={i}>
              {label && <><em>{label}</em> </>}
              {withHidden(d.text, hide)}
            </li>
          );
        })}
      </ul>
    );
  return (
    <div class="practice-defs">
      {hide.length === 0 && entry.phonetic && <p class="practice-reading">{entry.phonetic}</p>}
      {list(senses)}
      {lemma.length > 0 && (
        <div class={senses.length > 0 ? 'hl-popup-related' : undefined}>
          {hide.length === 0 && <div class="hl-popup-word book-lang" lang={lang}>{entry.lemma}</div>}
          {list(lemma)}
        </div>
      )}
      {list(forms, ' hl-popup-forms')}
    </div>
  );
}

/** What was practised, by kind: "3 words", "2 phrases", "3 words and 2 phrases", or "4 cards" for words in phrases. */
export function answeredText(items: readonly string[]): string {
  const count = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;
  const inPhrases = items.filter(isPhraseWordKey).length;
  const phrases = items.filter((item) => phraseIdOf(item) !== null).length;
  const words = items.length - inPhrases - phrases;
  const parts: string[] = [];
  if (words > 0 || items.length === 0) parts.push(count(words, 'word', 'words'));
  if (phrases > 0) parts.push(count(phrases, 'phrase', 'phrases'));
  if (inPhrases > 0) parts.push(count(inPhrases, 'card', 'cards'));
  return parts.join(' and ');
}

function SessionEnd({ session, onAgain, onClose }: { session: Session; onAgain(): void; onClose(): void }) {
  const done = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => done.current?.focus({ preventScroll: true }), []);
  const answered = session.answered.length;
  const missed = session.missed.length;
  return (
    <>
      {/* Read with Close, which takes focus when the session ends. */}
      <p id="practice-summary" class="practice-summary">
        Session done. {answeredText(session.answered)}, {formatCount(answered - missed)} known, {formatCount(missed)} missed.
      </p>
      <div class="practice-actions practice-end-actions">
        <button ref={done} type="button" class="btn-primary" aria-describedby="practice-summary" onClick={onClose}>
          Close
        </button>
        <button type="button" class="btn-secondary" onClick={onAgain}>
          Practise again
        </button>
      </div>
    </>
  );
}
