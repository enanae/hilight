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
import { displayLevel, readerLevels } from '../../levels/config';
import { answer, answerCard, counts, dueWords, fromLastBox, skipCard, startSession, type Session } from '../../practice/schedule';
import { cardDirection, practiceCards, practiceDirection, practiceSentence, practiceSetsLevel } from '../../practice/settings';
import { prune, records, saveRecord } from '../../practice/store';
import { hasAnalyser, tokenize, wordKey } from '../../text/tokenizer';
import { KNOWN, type Definition, type DictionaryEntry, type Level, type LookupResult } from '../../types';
import { vocabulary } from '../../vocab/vocabulary';
import { lastEncounter } from '../encounters';
import { formatCount } from '../format';
import { sentenceAround } from '../sentence';
import { language, languageName, levels, modal, openPracticeSettings, vocabularyVersion } from '../state';
import { LevelMark } from './LevelMark';
import { Modal } from './Modal';

/** A sentence with the word from the open book's shown section, or null. */
function bookSentence(word: string, lang: string): string | null {
  const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
  const span = [...(root?.querySelectorAll<HTMLElement>('.hl-word') ?? [])].find((s) => s.dataset.word === word);
  return span ? (sentenceAround(span, lang)?.text ?? null) : null;
}

/** The sentence a card shows: from the open book's section, else where the word was last looked up. */
function defaultSentence(word: string, lang: string): string | null {
  return bookSentence(word, lang) ?? lastEncounter(lang, word)?.sentence ?? null;
}

/** How the word is read, from the language's analyser (Japanese); undefined without one. */
function readingOf(word: string, lang: string): string | undefined {
  if (!hasAnalyser(lang)) return undefined;
  const readings = tokenize(word, lang).map((token) => (token.isWord ? token.reading : token.text));
  const reading = readings.every((r) => r !== undefined) ? readings.join('') : undefined;
  return reading && reading !== word ? reading : undefined;
}

interface Props {
  /** The time, injectable for tests. */
  now?: () => number;
  /** Where a card's sentence comes from, injectable for tests. */
  sentenceFor?: (word: string, lang: string) => string | null;
}

export function PracticeView({ now = Date.now, sentenceFor = defaultSentence }: Props) {
  const lang = language.value;
  const config = levels.value;
  vocabularyVersion.value;
  const [picked, setPicked] = useState<ReadonlySet<Level>>(() => new Set(readerLevels(config).map((l) => l.id)));
  const [session, setSession] = useState<Session | null>(null);
  const [revealed, setRevealed] = useState(false);
  // Changes after each stored answer, so the start screen counts again.
  const [answers, setAnswers] = useState(0);
  const lookups = useRef(new Map<string, LookupResult | null>());
  const [, setLooked] = useState(0);

  useEffect(() => void vocabulary.load(lang), [lang]);

  const saved = vocabulary.saved(lang);
  const byLevel = useMemo(() => {
    const map = new Map<Level, string[]>();
    for (const { word, level } of saved) {
      const shown = displayLevel(config, level);
      map.set(shown, [...(map.get(shown) ?? []), word]);
    }
    return map;
  }, [saved.length, config, vocabularyVersion.value]);
  const stored = useMemo(() => records(lang), [lang, answers, session === null]);
  const candidates = config.filter((l) => picked.has(l.id)).flatMap((l) => byLevel.get(l.id) ?? []);
  const due = dueWords(candidates, stored, now());

  function start(): void {
    const words = new Set(saved.map((s) => s.word));
    if (words.size > 0) prune(lang, words);
    lookups.current.clear();
    setRevealed(false);
    setSession(startSession(due, practiceCards.value));
  }

  const word = session?.queue[0];
  const next = session?.queue[1];

  // A card's definition is looked up when it comes, and the next card's ahead of it.
  function look(target: string | undefined, fresh = false): void {
    if (target === undefined || (!fresh && lookups.current.has(target))) return;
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
      const before = records(lang)[word];
      saveRecord(lang, word, answer(before, correct, now()));
      if (correct && practiceSetsLevel.value && fromLastBox(before)) void vocabulary.set(lang, [{ word, level: KNOWN }]);
      setAnswers((n) => n + 1);
    }
    setRevealed(false);
    setSession(answerCard(session, correct));
  }

  function skip(): void {
    if (!session) return;
    setRevealed(false);
    setSession(skipCard(session));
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
        setRevealed(true);
      } else if (revealed && (event.key === '1' || event.key === '2')) {
        event.preventDefault();
        grade(event.key === '2');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const close = () => (modal.value = null);
  let body: JSX.Element;
  if (!session) {
    body = (
      <StartScreen
        lang={lang}
        savedCount={saved.length}
        picked={picked}
        dueByLevel={(id) => dueWords(byLevel.get(id) ?? [], stored, now()).length}
        due={due.length}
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
  } else {
    const total = session.shown + session.queue.length;
    body = (
      <Card
        key={`${word}:${session.shown}`}
        lang={lang}
        word={word}
        position={`${session.shown + 1} of ${total}`}
        direction={cardDirection(practiceDirection.value, session.shown)}
        sentence={practiceSentence.value ? sentenceFor(word, lang) : null}
        result={lookups.current.get(word) ?? null}
        revealed={revealed}
        onReveal={() => setRevealed(true)}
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

function StartScreen(props: {
  lang: string;
  savedCount: number;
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
    return <p class="practice-note">No saved words in {languageName(props.lang)} yet.</p>;
  }
  const size = Math.min(props.due, practiceCards.value);
  return (
    <>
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
            <span class="vocab-lvl-count">{formatCount(props.dueByLevel(level.id))}</span>
          </button>
        ))}
      </div>
      <p class="practice-due" role="status">
        {props.due === 0 ? 'Nothing due.' : `${formatCount(props.due)} due. This session: ${formatCount(size)} ${size === 1 ? 'card' : 'cards'}.`}
      </p>
      <div class="practice-actions">
        <button type="button" class="btn-primary practice-start" disabled={props.due === 0} onClick={props.onStart}>
          Start
        </button>
      </div>
      {/* Placeholder text, for the writer's review. */}
      <button type="button" class="btn-quiet practice-settings-link" onClick={openPracticeSettings}>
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
  sentence: string | null;
  result: LookupResult | null;
  revealed: boolean;
  onReveal(): void;
  onGrade(correct: boolean): void;
  onSkip(): void;
  onRetry(): void;
}) {
  const { lang, word, direction, sentence, result, revealed } = props;
  const reveal = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // Focus on "Show answer", then on the card itself: a Space that revealed must not press the button put in its place.
  useLayoutEffect(() => {
    (revealed ? card : reveal).current?.focus({ preventScroll: true });
  }, [revealed]);

  const reading = readingOf(word, lang);
  const failed = result !== null && !result.ok;
  const hidden = direction === 'meaning' && !revealed;
  const headword = (
    <div class="practice-word" lang={lang}>
      {word}
      {reading && <span class="practice-reading"> · {reading}</span>}
    </div>
  );
  const definitions =
    result === null ? (
      <CardPlaceholder />
    ) : result.ok ? (
      <CardDefinitions entry={result.entry} hide={hidden ? [word, result.entry.word, result.entry.lemma ?? ''] : []} />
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
            {sentence && <CardSentence text={sentence} word={word} lang={lang} blank={false} />}
            {(revealed || failed) && <div class="practice-back">{definitions}</div>}
          </>
        ) : (
          <>
            {definitions}
            {sentence && <CardSentence text={sentence} word={word} lang={lang} blank={!revealed} />}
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

/** The sentence with the word marked, or blanked out while it is the answer. */
function CardSentence({ text, word, lang, blank }: { text: string; word: string; lang: string; blank: boolean }) {
  return (
    <p class="practice-sentence" lang={lang} dir="auto">
      {tokenize(text, lang).map((token, i) =>
        token.isWord && wordKey(token, lang) === word ? (
          blank ? (
            <span key={i} class="practice-blank" aria-label="hidden word">
              ___
            </span>
          ) : (
            <mark key={i} class="practice-mark">
              {token.text}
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
          <span key={i} class="practice-blank" aria-label="hidden word">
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
function CardDefinitions({ entry, hide }: { entry: DictionaryEntry; hide: string[] }) {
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
          {hide.length === 0 && <div class="hl-popup-word">{entry.lemma}</div>}
          {list(lemma)}
        </div>
      )}
      {list(forms, ' hl-popup-forms')}
    </div>
  );
}

function SessionEnd({ session, onAgain, onClose }: { session: Session; onAgain(): void; onClose(): void }) {
  const done = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => done.current?.focus({ preventScroll: true }), []);
  const words = session.answered.length;
  const missed = session.missed.length;
  return (
    <>
      <p class="practice-summary" role="status">
        Session done. {formatCount(words)} {words === 1 ? 'word' : 'words'}, {formatCount(words - missed)} known, {formatCount(missed)} missed.
      </p>
      <div class="practice-actions practice-end-actions">
        <button ref={done} type="button" class="btn-primary" onClick={onClose}>
          Close
        </button>
        <button type="button" class="btn-secondary" onClick={onAgain}>
          Practise again
        </button>
      </div>
    </>
  );
}
