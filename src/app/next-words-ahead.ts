/**
 * The next words looked up while the reader reads the one in the word panel, so that Next word (or a mark that moves
 * on) finds its definition ready. Fetch-ahead (dictionary/fetch-ahead.ts) waits for the page to be still for a moment
 * with no word open, so it never ran while a reader stepped from word to word: every step waited for the dictionary
 * from the start, a round trip or two to Wiktionary each (Ane's iPhone, "Looking up…", 11 Dec 2026).
 *
 * The words are the next stops of the word-by-word mode after the word in focus, in reading order, as the panel looks
 * them up. They are looked up in the background, side by side, under the same rules as fetch-ahead: the setting,
 * data saver, the connection and the tab. A word already cached or known to have no entry costs nothing; a word the
 * reader then opens while it is on its way joins that lookup (dictionary/shared-lookups.ts). Where HiLight's own voice
 * reads words aloud, their sound is made ahead as well (app/listen.ts).
 */
import { stopsAt, type StopRule } from '../reader/word-stops';
import { CHUNK_CLASS } from '../phrases/chunks';
import { lookupWord } from '../dictionary/lookup';
import { isLookupCached } from '../dictionary/cached-lookup';
import { fetchAheadKey, mayLookAhead, printedAt } from '../dictionary/fetch-ahead-page';
import { missedLately, rememberMissed } from '../dictionary/missed-words';
import { listenAhead } from './listen';
import { FEWEST_AHEAD } from './step-pace';

/** How many words after the one in focus are looked up at reading pace (more when the reader presses quickly, step-pace.ts). */
export const WORDS_AHEAD = FEWEST_AHEAD;
/** How many word spans are walked past at most to find them: a stretch of known words is passed over by Next. */
const MAX_SPANS_WALKED = 400;

/** The next `count` stops after `from` in reading order (words only: a saved phrase's stop opens the phrase instead). */
export function nextStops(from: HTMLElement, rule: StopRule, count = WORDS_AHEAD): HTMLElement[] {
  const root = from.getRootNode();
  if (!(root instanceof ShadowRoot || root instanceof Document)) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => ((node as Element).classList.contains('hl-word') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
  });
  walker.currentNode = from;
  const found: HTMLElement[] = [];
  const seen = new Set<string>([from.dataset.word ?? '']);
  for (let walked = 0; found.length < count && walked < MAX_SPANS_WALKED; walked++) {
    const span = walker.nextNode() as HTMLElement | null;
    if (!span) break;
    if (span.dataset.cont !== undefined || span.closest(`.${CHUNK_CLASS}`)) continue;
    const word = span.dataset.lookup ?? span.dataset.word;
    if (!word || seen.has(word) || !stopsAt(span, rule)) continue;
    seen.add(word);
    found.push(span);
  }
  return found;
}

/** The word whose next words are being looked up, and how many; a newer one takes over. */
let current: HTMLElement | null = null;
let reach = 0;

/** Look up the next `count` words after the word in focus, in the background. */
export function lookUpNextWords(from: HTMLElement, language: string, rule: StopRule, count = WORDS_AHEAD): void {
  if (current === from && reach >= count) return;
  current = from;
  reach = count;
  const next = nextStops(from, rule, count);
  // Their sound too, when HiLight's voice is reading words aloud: made on the device, so the lookup's rules do not apply.
  // The word in focus comes first: the reader may still ask to hear it.
  listenAhead([from, ...next].map((span) => printedAt(span)?.text.trim() || span.dataset.word!), language);
  if (!mayLookAhead()) return;
  for (const span of next) void lookUp(span, language, from);
}

/** Look one word up in the background, unless it is cached, known to have no entry, or the reader has moved on. */
async function lookUp(span: HTMLElement, language: string, from: HTMLElement): Promise<void> {
  const word = span.dataset.lookup ?? span.dataset.word!;
  const key = fetchAheadKey(language, word);
  if (missedLately(key)) return;
  const printed = printedAt(span);
  const print = printed ? { printed: printed.text, opening: printed.opening, before: printed.before } : {};
  if (await isLookupCached(language, word, print).catch(() => false)) return;
  if (current !== from || !mayLookAhead()) return;
  const result = await lookupWord(language, word, { background: true, ...print }).catch(() => null);
  if (result && !result.ok && result.reason === 'not-found') rememberMissed(key);
}

/** Forget the word in focus, so that opening it again looks its next words up again. */
export function forgetNextWords(): void {
  current = null;
  reach = 0;
}
