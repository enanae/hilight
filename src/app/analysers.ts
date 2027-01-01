/**
 * The optional word analysers: the reader's answer per language, loading an
 * analyser in the background, and moving saved words to their dictionary
 * forms the first time one is in use. The page follows through wordSplitting
 * (see actions.ts).
 */
import { hasTwoSetsOfCharacters } from '../languages/writing';
import { computed, effect, signal } from '@preact/signals';
import { currentPlace } from '../home-screen';
import { packsHeld } from '../big-workers';
import { failedWith } from './download-state';
import { lightVisit } from './crash-guard';
import { readStored, writeStored } from '../storage';
import { setChineseReading, setChineseScript } from '../text/chinese-script';
import {
  analyserBytesStored,
  analyserFor,
  analyserTimings,
  analyserWasStarted,
  isAnalyserDownloaded,
  isAnalyserLoaded,
  loadAnalyser,
  analyserBookText,
  analyserHoldsShownBook,
  analyserOpensKeptBook,
  analyserRefined,
  otherAnalyserHeld,
  prepareAnalyser,
  prepareAnalyserWords,
  remakeWords,
  removeAnalyserData,
  removeOtherLanguagePacks,
  setLanguagePack,
  unloadAnalyser,
  type ChoiceLanguage,
  type LanguagePackChoices,
} from '../text/analysers/index';
import { levelRank } from '../levels/config';
import { conversionEntries, planConversion } from '../vocab/convert';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import type { Book, WordLevel } from '../types';
import { isKeptWhole } from '../text/analysers/kept-splits';
import { inTime } from '../in-time';
import { whileItMoves } from '../while-it-moves';
import { oneTabAtATime } from '../other-tabs';
import { keptBookName, namedAs, namingShownBook } from './shown-book-name';
import { keepAsOneWord } from './corrections';
import { bothPacksFromBackup, readAsThePackDoes, readByWordsMarkedBefore } from './both-japanese-packs';
import { CONVERTED_KEY, convertedLanguages, entriesMovingTo, forgetMarkedWithoutPack, markedWithoutPackSince, planMarkedWithoutPack, splitByThePack, wordsMarkedSince } from './marked-without-pack';
import {
  ANALYSER_TIMINGS_KEY,
  analyserDownloaded,
  analyserLeftovers,
  analyserHeld,
  analyserTimes,
  analyserQuestion,
  storedTimings,
  analyserStates,
  chineseReadingStyle,
  chineseVariant,
  japaneseWordData,
  languageName,
  levels,
  modal,
  showError,
  showUndo,
  shownBookSplitting,
  wordSplitting,
  type AnalyserState,
} from './state';

const ANSWERS_KEY = 'hilight-analysers';

type Answer = 'yes' | 'no';

function storedAnswers(): Record<string, Answer> {
  try {
    const parsed: unknown = JSON.parse(readStored(ANSWERS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, Answer] => e[1] === 'yes' || e[1] === 'no'));
  } catch {
    return {};
  }
}

/** The reader's answer to whether to use the language's analyser; null when never asked. */
export function analyserAnswer(language: string): Answer | null {
  return storedAnswers()[language] ?? null;
}

function setState(language: string, state: AnalyserState): void {
  analyserStates.value = { ...analyserStates.value, [language]: state };
}

function setHeld(language: string, held: boolean): void {
  if ((analyserHeld.value[language] ?? false) !== held) analyserHeld.value = { ...analyserHeld.value, [language]: held };
}

/** Keep how long the last start took, for Settings to show after a reload too. */
function saveTimings(language: string): void {
  const timing = analyserTimings(language);
  if (!timing) return;
  // Added to what is stored now, so that another tab's timings are kept.
  analyserTimes.value = { ...analyserTimes.value, ...storedTimings(), [language]: timing };
  // Not kept when storage is refused: the number shows until the page is closed.
  writeStored(ANALYSER_TIMINGS_KEY, JSON.stringify(analyserTimes.value));
}

/** Check whether the language's analyser file is stored on this device and record the answer. */
export async function refreshAnalyserDownloaded(language: string): Promise<void> {
  const stored = await isAnalyserDownloaded(language);
  const leftover = stored ? 0 : await analyserBytesStored(language);
  analyserDownloaded.value = { ...analyserDownloaded.value, [language]: stored };
  analyserLeftovers.value = { ...analyserLeftovers.value, [language]: leftover };
}

/** Turn the analyser off, as the switch does, and delete its stored file. */
export async function removeAnalyserFile(language: string): Promise<void> {
  setAnalyserEnabled(language, false);
  await removeAnalyserData(language);
  await refreshAnalyserDownloaded(language);
}

/** What the language's analyser is doing. */
export function analyserState(language: string): AnalyserState {
  return analyserStates.value[language] ?? { kind: 'off' };
}

/**
 * For a book shown in this language: load the analyser if the reader said
 * yes, ask if they were never asked, else nothing. Does not wait for the load.
 */
export function offerAnalyser(language: string): void {
  const info = analyserFor(language);
  if (!info) return;
  if (isAnalyserLoaded(language)) {
    if (!analyserHoldsShownBook(language)) void prepareShownBook(language);
    return;
  }
  const answer = analyserAnswer(language);
  void refreshAnalyserDownloaded(language);
  // A light visit after HiLight closed unexpectedly (crash-guard.ts): the reader turns it back on from the message. A
  // pack that keeps its splits on the device is loaded all the same, held back: the words it kept show as before, so
  // that marked words keep their highlights, and nothing is downloaded or started for it.
  if (answer === 'yes') {
    if (!lightVisit.value) void startAnalyser(language);
    else if (info.keepsSplits) void startHeldBack(language);
  } else if (answer === null) {
    analyserQuestion.value = language;
    modal.value = 'analyser';
  }
}

/**
 * For Practice, which may open with no book shown: start the language's pack when the reader said yes and it is on the
 * device, so that the words of a card's sentence are found as in the book. Nothing is asked or downloaded, and the page
 * is not reloaded for it (startAnalyser reloads when another language's pack is held).
 */
export async function packForPractice(language: string): Promise<void> {
  if (isAnalyserLoaded(language) || analyserAnswer(language) !== 'yes' || lightVisit.peek() || otherAnalyserHeld(language) !== null) return;
  if (await isAnalyserDownloaded(language).catch(() => false)) await startAnalyser(language);
}

/**
 * Before a book on the shelf is shown: the language pack ready for it, when all it split of the book is kept on the
 * device. The page is then split once, with the pack's words, instead of first without them. Any other book is shown
 * first, and the pack splits it then (offerAnalyser), since that may take minutes. So is this one when the pack is late:
 * the device's storage may not answer, or the pack may have to be downloaded again.
 */
export async function packForKeptBook(book: Book, language: string): Promise<void> {
  const name = keptBookName(book, packName());
  if (name === null || !(await isBookKeptWhole(book, language))) return;
  if (isAnalyserLoaded(language)) {
    // The book before, still being split, comes to its end first (prepareShownBook).
    if (shownBookSplitting.peek() === null) await inTime(analyserOpensKeptBook(language, name), KEPT_PACK_WAIT_MS);
  } else if (startsBeforeThePage(language)) await namedAs(book, () => inTime(startAnalyser(language), KEPT_PACK_WAIT_MS));
}

/** How long a book waits for each step of readying its pack before it is shown without it, ms. */
export const KEPT_PACK_WAIT_MS = 5000;

/**
 * Whether a book on the shelf is known, without its text being read, to have every split kept on the device; undefined
 * when the device's storage does not answer in time.
 */
export async function isBookKeptWhole(book: Book, language: string): Promise<boolean | undefined> {
  const name = keptBookName(book, packName());
  return name === null ? false : inTime(isKeptWhole(language, name), KEPT_PACK_WAIT_MS);
}

/** Whether nothing is asked, held back or left to be moved before the pack is used. */
function startsBeforeThePage(language: string): boolean {
  const usual = analyserFor(language) !== null && analyserAnswer(language) === 'yes' && !lightVisit.peek();
  return usual && !savedWordsToConvert(language) && otherAnalyserHeld(language) === null;
}

/** A book opening that waits for the reader's answer about its language's word list (story O3); null while none does. */
export interface WordListQuestion {
  language: string;
  title: string;
  author: string;
  answer(enabled: boolean): void;
}
export const wordListQuestion = signal<WordListQuestion | null>(null);

/** Whether opening a book in this language asks first about its word list: it has one, not in use, never answered. */
export function asksForWordList(language: string): boolean {
  return analyserFor(language) !== null && !isAnalyserLoaded(language) && analyserAnswer(language) === null;
}

/** Ends the question asked now, with the reader's answer, or null when it went unanswered. */
let endQuestion: ((enabled: boolean | null) => void) | null = null;

/**
 * Ask, in the page's place before the book's first page, whether to download its language's word list (story O3);
 * resolves with the answer, which is kept, or null when another book opened meanwhile. The word list itself starts
 * once the book is shown (see offerAnalyser).
 */
export function askForWordList(language: string, book: { title: string; author: string }): Promise<boolean | null> {
  dropWordListQuestion();
  void refreshAnalyserDownloaded(language);
  return new Promise((resolve) => {
    endQuestion = (enabled) => {
      endQuestion = null;
      wordListQuestion.value = null;
      if (enabled !== null) keepAnswer(language, enabled);
      resolve(enabled);
    };
    wordListQuestion.value = { language, ...book, answer: (enabled) => endQuestion?.(enabled) };
  });
}

/** Another book opened while the question was asked: it goes, unanswered. */
export function dropWordListQuestion(): void {
  endQuestion?.(null);
}

function keepAnswer(language: string, enabled: boolean): void {
  writeStored(ANSWERS_KEY, JSON.stringify({ ...storedAnswers(), [language]: enabled ? 'yes' : 'no' }));
}

/** Keep the reader's answer, then load or unload the analyser to match it. */
export function setAnalyserEnabled(language: string, enabled: boolean): void {
  keepAnswer(language, enabled);
  if (enabled) {
    setHeld(language, false);
    void startAnalyser(language);
  } else {
    const wasLoaded = isAnalyserLoaded(language);
    // Also cancels a load in progress, which then rejects.
    unloadAnalyser(language);
    attempts.delete(language);
    setState(language, { kind: 'off' });
    setHeld(language, analyserWasStarted(language) && !isAnalyserLoaded(language));
    if (wasLoaded) splittingChanged(language);
  }
}

/** Stops the split of the book shown, made by prepareShownBook. */
let bookClosed = new AbortController();

/** The book shown is closed: what the language pack has split of it is kept, and the rest waits until it is opened again. */
export function stopSplittingBook(): void {
  bookClosed.abort();
}

/**
 * For an analyser that splits ahead of time (Kiwi): split a newly shown book in the background. The analyser itself
 * tells which texts it gave the page otherwise than it split them (analyserRefined), so a book whose splits were kept
 * is not split, nor read through, again.
 */
async function prepareShownBook(language: string): Promise<void> {
  stopSplittingBook();
  const closed = new AbortController();
  bookClosed = closed;
  const splitting = { language };
  shownBookSplitting.value = splitting;
  try {
    const texts = await analyserBookText.blocks();
    if (!closed.signal.aborted) await prepareAnalyser(language, texts, closed.signal);
  } catch (error) {
    console.error('[hilight] could not split the book ahead of time:', error);
  } finally {
    if (shownBookSplitting.peek() === splitting) shownBookSplitting.value = null;
  }
}

/** The language pack in use, as the names of the books it splits say it: Japanese has two. */
const packName = (): string => japanesePack.peek();
analyserBookText.naming = () => namingShownBook(packName);

analyserRefined.notify = (language, texts) => {
  if (isAnalyserLoaded(language)) splittingChanged(language, texts, texts !== undefined && !analyserBookText.holdsAny(texts));
};

/**
 * The shown section is split again: only the blocks that hold one of `texts`, when given. `outsideBook`: none of
 * `texts` is one of the book's blocks, so the reads of the whole book stay (see bookSplitting in state.ts).
 */
function splittingChanged(language: string, texts?: readonly string[], outsideBook = false): void {
  // Peeked: effects call this, and one that read the count here would set itself off again ("Cycle detected", 25 Dec 2026).
  const count = wordSplitting.peek().count + 1;
  wordSplitting.value = { count, language, ...(texts && { texts }), ...(outsideBook && { outsideBook: true as const }) };
}

/**
 * A page holds one analyser at a time (safety epic, S13). Japanese, Chinese
 * and Korean analysers are WebAssembly, whose memory (100 to 300 MB) cannot
 * be given back without a reload; an iPhone closes a tab that holds two.
 * So when another language's analyser has started in this page, the page
 * reloads instead, once the book shown is kept, and the book opens again
 * where it was with only this language's analyser. When the book could not
 * be kept (no room), the analyser starts here, as before.
 */
export const reloadForAnalyser = {
  /** Resolves to whether the book shown is stored, so that a reload opens it again (set by open-book.ts). */
  shownBookKept: (): Promise<boolean> => Promise.resolve(true),
  reload: (): void => location.reload(),
};

/** The load in progress per language; a load that is no longer listed was cancelled and reports nothing. */
const attempts = new Map<string, object>();

/** Whether the language's pack is being loaded now. */
export const isAnalyserStarting = (language: string): boolean => attempts.has(language);

/** The saved words the pack moves to its dictionary forms once it is in use: all of them the first time, then those marked without it since. */
export function savedWordsToMove(language: string): WordLevel[] {
  if (!convertedLanguages().includes(conversionKey(language))) return vocabulary.saved(language);
  const since = markedWithoutPackSince(language);
  return since === undefined ? [] : wordsMarkedSince(language, since);
}

/** A light visit: load a pack that keeps its splits only when it is downloaded already. */
async function startHeldBack(language: string): Promise<void> {
  if (await isAnalyserDownloaded(language).catch(() => false)) await startAnalyser(language);
}

/**
 * The reader turned language packs back on after a light visit: the one loaded held back carries on splitting the book
 * from what it kept, and takes in the words marked meanwhile; any other starts as usual.
 */
export function resumeAnalyser(language: string): void {
  if (!isAnalyserLoaded(language)) {
    offerAnalyser(language);
    return;
  }
  void convertSavedWords(language).then(() => prepareShownBook(language));
}

/**
 * How long a language pack may get ready without getting any further, in seconds: the reader waits for it on the
 * loading page (cover.ts). Longer than its worker may be silent (ANSWER_SECONDS in prepared.ts), which gives it a new one.
 */
export const PACK_STANDSTILL_SECONDS = 60;

/** How long the page waits for the saved words before it is split again: another tab at the same work can hold them up. */
const SAVED_WORDS_WAIT_MS = 5000;

/** The saved words moved to the pack's dictionary forms, and read as it gives them. */
async function savedWordsMoved(language: string): Promise<void> {
  await convertSavedWords(language);
  if (language === 'ja') await readByMarkedJapaneseWords();
}

/** Download and start the analyser; on success convert saved words once and re-split the text, on failure say so once. */
async function startAnalyser(language: string): Promise<void> {
  if (isAnalyserLoaded(language)) {
    setState(language, { kind: 'on' });
    return;
  }
  if (attempts.has(language)) return;
  if (otherAnalyserHeld(language) !== null && (await reloadForAnalyser.shownBookKept().catch(() => false))) {
    reloadForAnalyser.reload();
    return;
  }
  if (attempts.has(language) || isAnalyserLoaded(language)) return;
  const attempt = {};
  attempts.set(language, attempt);
  const current = () => attempts.get(language) === attempt;
  // A very long book split before it was shown (split-first.ts) has the bar near its end: it goes on from there.
  const before = analyserStates.peek()[language];
  const reached = before?.kind === 'loading' ? before.progress : 0;
  setState(language, { kind: 'loading', progress: reached });
  if (language === 'ja') readAsThePackDoes();
  try {
    await whileItMoves(PACK_STANDSTILL_SECONDS, (moved) =>
      loadAnalyser(language, (progress) => {
        moved();
        if (current()) setState(language, { kind: 'loading', progress: Math.max(reached, progress) });
      }),
    );
  } catch (error) {
    if (!current()) {
      // Cancelled; an analyser that got as far as starting keeps its memory until a reload, unless a new load is under way.
      if (!attempts.has(language)) setHeld(language, analyserWasStarted(language) && !isAnalyserLoaded(language));
      return;
    }
    attempts.delete(language);
    // One that stopped answering is still loading: Try again starts afresh, and a late answer is not used.
    unloadAnalyser(language);
    console.error('[hilight] could not load the word analyser:', error);
    const failure = failedWith(error);
    setState(language, failure);
    void refreshAnalyserDownloaded(language);
    // A file that is not on the device failed to download, most often for want of a connection.
    const name = languageName(language);
    showError(
      (await inTime(isAnalyserDownloaded(language), KEPT_PACK_WAIT_MS)) !== false
        ? `Could not load the ${name} language pack, so HiLight finds words in a simpler way for now. Press Try again to load it.`
        : failure.reason === 'server' || failure.reason === 'mismatch'
          ? `Could not download the ${name} language pack from HiLight’s website. Press Try again in a few minutes.`
          : `Could not download the ${name} language pack. Check your internet connection, then press Try again.`,
      () => setAnalyserEnabled(language, true),
    );
    return;
  }
  if (!current()) return;
  setHeld(language, false);
  saveTimings(language);
  void refreshAnalyserDownloaded(language);
  // Held back, the pack splits nothing new, so saved words wait to be moved until it is turned back on (resumeAnalyser).
  const moved = packsHeld() ? Promise.resolve(true) : savedWordsMoved(language).then(() => true);
  const movedInTime = await inTime(moved, SAVED_WORDS_WAIT_MS);
  if (!current()) return;
  attempts.delete(language);
  // Together: the loading page waits for the pack, and then for the page to be split again with it (cover.ts).
  setState(language, { kind: 'on' });
  splittingChanged(language);
  if (!movedInTime) void moved.then(() => splittingChanged(language), () => {});
}

/** Words marked with the other Japanese pack stay the words they were marked as (both-japanese-packs.ts). */
function readByMarkedJapaneseWords(imported = false): Promise<boolean> {
  return readByWordsMarkedBefore(japanesePack.peek(), imported).catch(() => false);
}

/** Words came from a backup or another device: they may have been marked with the other Japanese pack. */
async function takeInJapaneseWords(): Promise<void> {
  if (isAnalyserLoaded('ja') && (await readByMarkedJapaneseWords(true))) splittingChanged('ja');
}
vocabulary.subscribe(({ language, imported }) => {
  if (language === 'ja' && imported) void takeInJapaneseWords();
});
bothPacksFromBackup.subscribe((times) => {
  if (times > 0) void takeInJapaneseWords();
});

/**
 * The entry that says a language's saved words were converted. Chinese words
 * are saved in the script the reader chose, so its entry names the script
 * (zh-tw, zh-cn): a new choice converts them again.
 */
function conversionKey(language: string): string {
  return hasTwoSetsOfCharacters(language) ? `zh-${chineseVariant.peek()}` : language;
}

function conversionMessage(language: string, count: number): string {
  const are = count === 1 ? 'word is' : 'words are';
  if (hasTwoSetsOfCharacters(language)) return `${count} saved Chinese ${are} now written in ${chineseVariant.peek() === 'tw' ? 'Traditional' : 'Simplified'} characters.`;
  return count === 1
    ? `${count} saved ${languageName(language)} word is now listed under its dictionary form.`
    : `${count} saved ${languageName(language)} words are now listed under their dictionary forms.`;
}

/** What moves to the pack's dictionary forms: every saved word the first time (and per script for Chinese), after that the words marked without the pack since. */
async function planMoves(language: string, first: boolean): Promise<{ plan: ReturnType<typeof planConversion>; entries: WordLevel[] }> {
  const saved = vocabulary.saved(language);
  if (saved.length === 0) return { plan: [], entries: [] };
  if (!first) {
    const words = wordsMarkedSince(language, markedWithoutPackSince(language) ?? Infinity);
    if (words.length === 0) return { plan: [], entries: [] };
    // A pack that works beside the page (Korean, the larger Japanese one) answers for words it has split already.
    await prepareAnalyserWords(language, words.map(({ word }) => word));
    const plan = await planMarkedWithoutPack(words, language, await analyserBookText.blocks());
    return { plan, entries: entriesMovingTo(plan, language) };
  }
  await prepareAnalyserWords(language, saved.map(({ word }) => word));
  // Chinese words change script only, which no sentence decides.
  const plan = hasTwoSetsOfCharacters(language) ? planConversion(saved, language) : await planMarkedWithoutPack(saved, language, await analyserBookText.blocks());
  return { plan, entries: conversionEntries(plan, saved, (level) => levelRank(levels.value, level)) };
}

/** Whether words were saved without the pack: all of them before its first use, or some since. */
const savedWordsToConvert = (language: string): boolean =>
  !convertedLanguages().includes(conversionKey(language)) || markedWithoutPackSince(language) !== undefined;

/** Words marked without the pack stay the words the reader marked where the pack splits them (splitByThePack). */
async function keepMarkedWordsWhole(language: string): Promise<void> {
  const since = markedWithoutPackSince(language);
  if (since === undefined) return;
  keepAsOneWord(language, await splitByThePack(wordsMarkedSince(language, since), language, await analyserBookText.blocks()));
}

/**
 * Move words saved without the pack to the keys it gives, with undo. One tab at a time: a new Chinese script is followed
 * by every open tab, the one it was chosen in first, and the others then find the words moved.
 */
async function convertSavedWords(language: string): Promise<void> {
  if (savedWordsToConvert(language)) await oneTabAtATime(`convert-saved-words-${language}`, () => convertHere(language));
}

async function convertHere(language: string): Promise<void> {
  if (!savedWordsToConvert(language)) return;
  const key = conversionKey(language);
  const first = !convertedLanguages().includes(key);
  try {
    await vocabulary.load(language);
    await keepMarkedWordsWhole(language);
    const { plan, entries } = await planMoves(language, first);
    const previous = entries.length > 0 ? await vocabulary.set(language, entries) : [];
    // Read again: another tab may have converted a language meanwhile.
    const others = convertedLanguages().filter((l) => l !== language && !l.startsWith(`${language}-`));
    writeStored(CONVERTED_KEY, JSON.stringify([...others, key]));
    forgetMarkedWithoutPack(language);
    // A change of script in Settings is said under that choice (MA4).
    const inSettings = hasTwoSetsOfCharacters(language) && modal.peek() === 'settings' ? { place: 'setting' as const, key: 'zh-variant' } : undefined;
    if (previous.length > 0) showUndo(conversionMessage(language, plan.length), undoSet(vocabulary, language, previous), inSettings);
  } catch (error) {
    console.error('[hilight] converting saved words failed:', error);
    showError('Could not update your saved words to their dictionary forms. Your existing list was left unchanged.');
  }
}

/** Chinese words follow the reader's choice of script: when it changes, saved words move to the new script and the text is split again. */
effect(() => {
  setChineseScript(chineseVariant.value === 'tw' ? 'traditional' : 'simplified');
  // Saved Chinese words are shown in this script, so drawn in its face (book-lang-faces.css).
  if (typeof document !== 'undefined') document.documentElement.dataset.chineseScript = chineseVariant.value === 'tw' ? 'traditional' : 'simplified';
  if (isAnalyserLoaded('zh')) {
    remakeWords('zh');
    void convertSavedWords('zh').then(() => splittingChanged('zh'));
  }
});

/** Chinese readings follow the reader's choice of pinyin, Zhuyin or both: when it changes, the text is split again to show it. */
effect(() => {
  setChineseReading(chineseReadingStyle.value);
  if (isAnalyserLoaded('zh')) {
    remakeWords('zh');
    splittingChanged('zh');
  }
});

/**
 * The Japanese language pack follows the reader's pick in
 * Settings. A new pick unloads the one in use, deletes the other's stored
 * files, and starts the new one if the reader uses that language's pack;
 * that reloads the page when the old one's memory is held (see
 * reloadForAnalyser).
 */
const japanesePack = computed(() => (largeJapanesePackFits() ? japaneseWordData.value : 'ipadic'));
followLanguagePackPick('ja', japanesePack);

/**
 * Whether this device has the memory for the more accurate Japanese pack (Sudachi). In the iPhone simulator (20 Dec
 * 2026) it took Safari's page past 1,500 MB after 20 words, where iOS closes a page at about 1,060 MB; the smaller pack
 * stayed near 700 MB. On an iPhone or iPad the smaller pack is used, whatever was picked on another device.
 */
export function largeJapanesePackFits(): boolean {
  return currentPlace() === 'elsewhere';
}

function followLanguagePackPick<L extends ChoiceLanguage>(language: L, pick: { value: LanguagePackChoices[L]; peek(): LanguagePackChoices[L] }): void {
  let current = pick.peek();
  setLanguagePack(language, current);
  effect(() => {
    const kind = pick.value;
    if (kind === current) return;
    current = kind;
    void switchLanguagePack(language, kind);
  });
}

async function switchLanguagePack<L extends ChoiceLanguage>(language: L, kind: LanguagePackChoices[L]): Promise<void> {
  const wasLoaded = isAnalyserLoaded(language);
  unloadAnalyser(language);
  attempts.delete(language);
  setState(language, { kind: 'off' });
  setLanguagePack(language, kind);
  setHeld(language, false);
  if (wasLoaded) splittingChanged(language);
  await removeOtherLanguagePacks(language);
  await refreshAnalyserDownloaded(language);
  if (analyserAnswer(language) === 'yes') await startAnalyser(language);
}
