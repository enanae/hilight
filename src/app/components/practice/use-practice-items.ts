import { useEffect, useState } from 'preact/hooks';
import { displayLevel, type LevelConfig } from '../../../levels/config';
import { bookOrder } from '../../../practice/ahead';
import { dueParts, dueWords, knownToday, oftenMissed, recordIn, type PracticeRecord } from '../../../practice/schedule';
import { newWordsLeft } from '../../../practice/new-words';
import { practiceMovesLevels, practicePhrases } from '../../../practice/settings';
import { BUILT_IN_ID, builtInSession, keptSessions, sessionsVersion, type FirstOrder, type KeptSession } from '../../../practice/sessions';
import { orderedFirst } from '../../../practice/session-words';
import { PHRASE_PRACTICE_KEY, records } from '../../../practice/store';
import { phraseStore } from '../../../phrases/store';
import { KNOWN, type Level } from '../../../types';
import { bookWordsOf } from '../../../vocab/db';
import { vocabulary } from '../../../vocab/vocabulary';
import { listsVersion, wordList, wordLists } from '../../../vocab/word-lists';
import { openBookWords } from '../../book-words';
import { shelfIdOf } from '../../shelf';
import { shownBook } from '../../what-is-open';
import { inTurn, isPractised, phraseIdOf, phraseItem, practisedStarts, warmUpItems, type PagesAhead } from '../../warm-up';
import type { Source } from './StartChoice';

/**
 * What each row of Practice's start screen holds (story TP4 to TP6, R21 D, FS4): the reader's practised words and
 * phrases, due ones first, the ones they often miss, their lists and kept sessions, and the warm-up's items; with the
 * practice records they are ordered by, as they are at each draw.
 */
interface PracticeItemsOf {
  lang: string;
  config: LevelConfig;
  starts: ReturnType<typeof practisedStarts>;
  ahead: PagesAhead | null;
  now: () => number;
}

/** The due items, then today's new ones. With none due, every new one: the reader comes to Practice to ask for them. */
function dueThenNew(lang: string, { due, fresh }: { due: string[]; fresh: string[] }, now: number): string[] {
  return due.length === 0 ? fresh : [...due, ...fresh.slice(0, newWordsLeft(lang, due.length, now))];
}

export function usePracticeItems({ lang, config, starts, ahead, now }: PracticeItemsOf) {
  // The word counts of the reader's other books, for the order of words never practised (bookCounts).
  const [shelfWords, setShelfWords] = useState<Map<string, Map<string, number>> | null>(null);
  useEffect(() => {
    let live = true;
    bookWordsOf(lang).then((found) => live && setShelfWords(found), () => {});
    return () => {
      live = false;
    };
  }, [lang]);

  const saved = vocabulary.saved(lang);
  const allPhrases = phraseStore.list(lang);
  const withPhrases = practicePhrases.value !== 'off';

  // Words due today: the practised words and phrases due now, the longest waiting first, in turn.
  // The level the word shows in the book: a form kept apart from its dictionary form shows its own (R22 hana-5: "vokst",
  // Learning, was drawn Unknown, the level of "vokse", which has no row of its own).
  const levelOfWord = (word: string) => displayLevel(config, vocabulary.level(lang, word));
  const wordRecords = records(lang);
  const phraseRecords = records(lang, PHRASE_PRACTICE_KEY);
  /** An item's practice record: a phrase's by its id, a word's under the word its level belongs to, as answers keep it. */
  const recordOf = (item: string): PracticeRecord | undefined => {
    const id = phraseIdOf(item);
    return id !== null ? recordIn(phraseRecords)(id) : recordIn(wordRecords)(vocabulary.levelWord(lang, item));
  };
  // The due ones first, then those never practised (rule 9, dueParts): "All due" takes the due ones. Each saved word
  // once, under the word its level belongs to, as the reader's words are counted (rule 8): two saved forms of one word
  // are one word due.
  // With "Let Practice move words between levels" on, a word Practice made Known keeps coming back when due, at its
  // long gaps, so that a word forgotten can move down again; a word the reader marked Known never comes.
  const movesLevels = practiceMovesLevels.value;
  const madeKnown = (level: Level, record: PracticeRecord | undefined) => movesLevels && level === KNOWN && record?.level === KNOWN;
  const anyParts = (): { due: string[]; fresh: string[] } => {
    const words = [
      ...new Map(
        saved
          .filter((s) => isPractised(starts, displayLevel(config, s.level)) || madeKnown(displayLevel(config, s.level), recordIn(wordRecords)(vocabulary.levelWord(lang, s.word))))
          .map((s) => [vocabulary.levelWord(lang, s.word), s.word]),
      ).values(),
    ];
    const phrases = withPhrases
      ? [...allPhrases]
          .reverse()
          .filter((p) => isPractised(starts, displayLevel(config, p.level)) || madeKnown(displayLevel(config, p.level), recordIn(phraseRecords)(p.id)))
          .map((p) => phraseItem(p.id))
      : [];
    const wordParts = dueParts(words, recordOf, now());
    // Words never practised come in the order the open book gives them: the most frequent first (Ane, 10 Dec).
    wordParts.fresh = bookOrder(bookCounts(), wordParts.fresh, (word) => vocabulary.levelWord(lang, word));
    const phraseParts = dueParts(phrases, recordOf, now());
    return { due: inTurn(wordParts.due, phraseParts.due), fresh: inTurn(wordParts.fresh, phraseParts.fresh) };
  };
  /**
   * How often each word (under the word its level belongs to) comes up in the reader's books in this language: the open
   * book as read now, and the other books on the shelf as their words were kept when they were read. So the order holds
   * when Practice is opened from the start page with no book open, or before the open book's words are read (Ane, 10 Dec:
   * "i hardly think these are the most frequent words?"). The open book's words come first among words as frequent.
   */
  const bookWordsNow = openBookWords();
  const openId = shelfIdOf(shownBook.value);
  const bookCounts = (): Map<string, number> => {
    const counts = new Map<string, number>();
    const add = (words: ReadonlyMap<string, number>) => {
      for (const [key, n] of words) {
        const word = vocabulary.levelWord(lang, key);
        counts.set(word, (counts.get(word) ?? 0) + n);
      }
    };
    if (bookWordsNow) add(bookWordsNow);
    for (const [id, words] of shelfWords ?? []) if (!(bookWordsNow && id === openId)) add(words);
    return counts;
  };
  const anyItems = (): string[] => dueThenNew(lang, anyParts(), now());

  // My phrases: every practised saved phrase not known today, the due ones first, then the soonest due (FS4).
  const practisedPhrases = allPhrases.filter((p) => isPractised(starts, displayLevel(config, p.level)));
  const myPhraseItems = (): string[] => {
    const ids = [...practisedPhrases].reverse().map((p) => p.id).filter((id) => !knownToday(phraseRecords[id], now()));
    const due = dueWords(ids, phraseRecords, now());
    const later = ids.filter((id) => !due.includes(id)).sort((a, b) => phraseRecords[a]!.due - phraseRecords[b]!.due);
    return [...due, ...later].map(phraseItem);
  };

  // Words you often miss (R21 D): the practised words and phrases missed often lately, due or not, the most missed first.
  const missedItems = (): string[] => {
    const words = saved.filter((s) => isPractised(starts, displayLevel(config, s.level))).map((s) => s.word);
    const phrases = withPhrases ? [...allPhrases].reverse().filter((p) => isPractised(starts, displayLevel(config, p.level))).map((p) => p.id) : [];
    return inTurn(oftenMissed(words, wordRecords), oftenMissed(phrases, phraseRecords).map(phraseItem));
  };

  // Targeted sessions (TP4 to TP6): the reader's practised levels, their lists, the built-in session and those they kept.
  listsVersion.value;
  sessionsVersion.value;
  const practisedLevels = config.filter((level) => isPractised(starts, level.id)).map((level) => level.id);
  const builtIn = practisedLevels.length > 0 ? builtInSession(practisedLevels[0]!) : null;
  const lists = wordLists(lang);
  const kept = keptSessions(lang).filter((one) => (one.words.list === undefined ? practisedLevels.includes(one.words.level) : lists.some((list) => list.id === one.words.list)));
  const sessionOf = (id: string): KeptSession | null => (id === BUILT_IN_ID ? builtIn : (kept.find((one) => one.id === id) ?? null));
  const orderFacts = () => ({
    counts: bookCounts(),
    keyOf: (item: string) => vocabulary.levelWord(lang, item),
    recordOf,
    markedAt: (item: string) => (phraseIdOf(item) === null ? vocabulary.changedAt(lang, vocabulary.levelWord(lang, item)) : undefined),
  });
  /** The words at one level that are due or never practised (TP5), each once under the word its level belongs to. */
  const wordsAtLevel = (level: Level): string[] => {
    const words = [...new Set(saved.filter((s) => displayLevel(config, s.level) === level).map((s) => vocabulary.levelWord(lang, s.word)))];
    const { due, fresh } = dueParts(words, recordOf, now());
    return [...due, ...fresh];
  };
  /** The words and phrases on a list that are saved at a practised level and were not known today. */
  const wordsOnList = (id: string): string[] => {
    const list = wordList(lang, id);
    if (!list) return [];
    return list.items.filter((item) => {
      const phrase = phraseIdOf(item);
      const level = phrase === null ? displayLevel(config, vocabulary.level(lang, item)) : displayLevel(config, phraseStore.get(lang, phrase)?.level ?? 0);
      if (phrase !== null && !phraseStore.get(lang, phrase)) return false;
      return isPractised(starts, level) && !knownToday(recordOf(item), now());
    });
  };
  /** A session's words, the ones it takes first at the front. */
  const sessionItems = (session: Pick<KeptSession, 'words' | 'first'>): string[] =>
    orderedFirst(session.words.list === undefined ? wordsAtLevel(session.words.level) : wordsOnList(session.words.list), session.first, orderFacts());
  /** A list's own row: its words, the longest waiting first, so that a word due comes before one practised yesterday. */
  const listOrder: FirstOrder = 'waiting';

  function itemsOf(chosen: Source): string[] {
    if (chosen.startsWith('session:')) {
      const session = sessionOf(chosen.slice('session:'.length));
      return session ? sessionItems(session) : [];
    }
    if (chosen.startsWith('list:')) return sessionItems({ words: { list: chosen.slice('list:'.length) }, first: listOrder });
    if (chosen === 'phrases') return myPhraseItems();
    if (chosen === 'missed') return missedItems();
    if (chosen === 'ahead') return ahead ? warmUpItems(ahead, config, withPhrases, now()) : [];
    return anyItems();
  }

  /** How many of `items` are due (rule 9, dueParts): the rest of Words due today were never practised. */
  const dueCountOf = (items: readonly string[]): number => dueParts(items, recordOf, now()).due.length;

  return { saved, allPhrases, withPhrases, levelOfWord, phraseRecords, recordOf, movesLevels, practisedPhrases, missedItems, practisedLevels, builtIn, lists, sessionOf, sessionItems, itemsOf, dueCountOf, kept };
}

export type PracticeItems = ReturnType<typeof usePracticeItems>;
