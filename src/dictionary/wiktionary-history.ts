/**
 * A word's history (its etymology), read from the Etymology section of a
 * language's part of a Wiktionary page (story WH2). Nothing is made up: a word
 * whose page has no history, or whose history Wiktionary failed to draw,
 * gets none.
 *
 * Besides the plain text, the history keeps what the page marks up, so it can
 * be drawn rather than read:
 * - the steps back in time ("From Old Spanish fazer, from Latin facere"):
 *   each language name on the page (span.etyl) followed by the word in that
 *   language (a "mention");
 * - the parts a word is built from ("un- + glauben + -lich"): mentions in the
 *   word's own language joined by "+".
 */
import { sectionRoot } from './wiktionary-page';

/** One step back in time: "Latin facere". */
export interface HistoryStep {
  language: string;
  word: string;
  /** The page's short gloss for it, where it gives one: "wind" for Latin ventus. */
  gloss?: string;
}

/** One part a word is built from: "glauben". */
export interface HistoryPart {
  word: string;
  gloss?: string;
}

export interface WordHistory {
  /** The first sentence, in plain words: "From Old Spanish fazer, from Latin facere." */
  first: string;
  /** Whether the page says more than the first sentence. */
  more: boolean;
  /** Oldest first, not counting the word itself. Empty when the page names no steps. */
  steps: HistoryStep[];
  /** In the order they are written. Empty unless the word is built from two parts or more. */
  parts: HistoryPart[];
}

/** One "Etymology" section and the parts of speech under it ("Etymology 1": Noun, Verb). */
export interface HistoryGroup {
  history: WordHistory;
  partsOfSpeech: string[];
}

/** A history that only points elsewhere: "See the etymology of the corresponding lemma form." (Arabic plurals, verb forms). */
const POINTER = /^See the etymology of the (?:corresponding|main) (?:lemma|entry|form)\b/i;

/** Wiktionary's own words that a reader would not know, said plainly. */
const PLAIN_WORDS: [RegExp, string][] = [
  [/^Inherited from\b/, 'From'],
  [/^Learned borrowing from\b/, 'Borrowed from'],
  [/^Semi-learned borrowing from\b/, 'Borrowed from'],
  [/^Orthographic borrowing from\b/, 'Borrowed from'],
  [/\bSinitic\b/g, 'Chinese'],
];

/** Elements whose text is not part of the history: notes, style, readings over characters (ruby), tables of characters, drawn trees. */
const NOT_TEXT = 'style, script, link, sup, rp, rt, table, .NavFrame, .etytree, .mw-editsection, .maintenance-line';

function headingOf(element: Element): string | null {
  if (/^H[2-6]$/.test(element.tagName)) return element.textContent?.trim() ?? '';
  if (element.classList.contains('mw-heading')) return element.querySelector('h2, h3, h4, h5, h6')?.textContent?.trim() ?? '';
  return null;
}

/**
 * Middle Korean pitch dots (U+302E, U+302F), written beside a syllable as in 구〮룸. Phone fonts have no shape for them, so
 * they showed as an empty box; Wiktionary's own page for the word leaves them out of its title (구룸), and so do we.
 */
const PITCH_DOTS = /[\u302E\u302F]/g;

/** An element's text as shown: trimmed, without marks no font can draw. */
function shownText(el: Element): string | undefined {
  return el.textContent?.replace(PITCH_DOTS, '').trim();
}

/** A paragraph's text in plain words, without the marks Wiktionary hides inside it (left-to-right marks, pitch dots). */
function plainText(paragraph: Element): string {
  const copy = paragraph.cloneNode(true) as Element;
  for (const el of copy.querySelectorAll(NOT_TEXT)) el.remove();
  let text = (copy.textContent ?? '').replace(/[‎‏]/g, '').replace(PITCH_DOTS, '').replace(/\s+/g, ' ').trim();
  for (const [pattern, plain] of PLAIN_WORDS) text = text.replace(pattern, plain);
  return text;
}

/** The first sentence of a text: up to the first full stop that ends a sentence (not "e.g." or "cf."). */
export function firstSentence(text: string): string {
  const match = /^.*?[^.\s]{3,}[.!?](?=\s+[A-Z(]|$)/s.exec(text) ?? /^.*?[.!?](?=\s|$)/s.exec(text);
  return (match ? match[0] : text).trim();
}

/** The gloss written right after a mention: Latin ventus (“wind”). */
function glossAfter(mention: Element): string | undefined {
  let next = mention.nextElementSibling;
  // The gloss's brackets and quotes are their own spans; the gloss is the first .mention-gloss before the next mention.
  while (next && !next.matches('.mention, .etyl')) {
    const gloss = next.matches('.mention-gloss') ? next : next.querySelector('.mention-gloss');
    if (gloss) return gloss.textContent?.trim() || undefined;
    next = next.nextElementSibling;
  }
  return undefined;
}

const isMention = (el: Element) => el.classList.contains('mention');

/** The steps the first paragraph names, newest first as written: each language name followed by its word. */
function stepsOf(paragraph: Element): HistoryStep[] {
  const steps: HistoryStep[] = [];
  const elements = [...paragraph.children];
  elements.forEach((el, i) => {
    if (!el.matches('.etyl')) return;
    const mention = elements[i + 1];
    if (!mention || !isMention(mention)) return;
    const word = shownText(mention);
    const language = el.textContent?.trim();
    if (!word || !language) return;
    const gloss = glossAfter(mention);
    steps.push(gloss ? { language: plainLanguage(language), word, gloss } : { language: plainLanguage(language), word });
  });
  return steps;
}

function plainLanguage(name: string): string {
  return name === 'Sinitic' ? 'Chinese' : name;
}

/** The parts of "un- + glauben + -lich": mentions in the word's own language, joined by "+", before any language name. */
function partsOf(paragraph: Element, language: string): HistoryPart[] {
  const parts: HistoryPart[] = [];
  for (const el of paragraph.children) {
    if (el.matches('.etyl')) break;
    if (!isMention(el) || el.getAttribute('lang') !== language) continue;
    const word = shownText(el);
    if (!word) continue;
    const gloss = glossAfter(el);
    parts.push(gloss ? { word, gloss } : { word });
  }
  const text = paragraph.textContent ?? '';
  return parts.length >= 2 && /\+/.test(text) ? parts : [];
}

/**
 * The steps of a history told as dates of first record, one paragraph each, oldest first (Korean native words: "First
 * attested in the Jīlín lèishì, 1103, as Late Old Korean 屈林." then "In the hangul script, first attested in the Worin
 * seokbo, 1459, as Middle Korean 구룸."). Each paragraph names the word as it was written then; together they are the
 * word's way to today. Null when the history is not told this way.
 */
function attested(paragraphs: Element[]): HistoryStep[] | null {
  const records = paragraphs.filter((p) => /\bfirst attested\b/i.test(plainText(p)));
  if (records.length === 0 || records[0] !== paragraphs[0]) return null;
  const steps = records.flatMap(stepsOf);
  return steps.length > 0 ? steps : null;
}

/** A history from an Etymology section's paragraphs, or null when there is nothing Wiktionary drew without error. */
function historyFrom(paragraphs: Element[], language: string): WordHistory | null {
  // A paragraph with a Lua error lost words in the middle ("From [error] 強"): leave it out rather than show half a sentence.
  const usable = paragraphs.filter((p) => !p.querySelector('.error, .scribunto-error'));
  const texts = usable.map(plainText).filter((t) => t.length > 0);
  const firstParagraph = usable[0];
  const firstText = texts[0];
  if (!firstParagraph || !firstText) return null;
  const first = firstSentence(firstText);
  // A form's page that only sends the reader to its dictionary form tells no history (useWordHistory asks that one).
  if (POINTER.test(first)) return null;
  const rest = [firstText.slice(first.length).trim(), ...texts.slice(1)].filter(Boolean);
  return {
    first,
    more: rest.length > 0,
    steps: attested(usable) ?? stepsOf(firstParagraph).reverse(),
    parts: partsOf(firstParagraph, language),
  };
}

/**
 * The histories in a language section's HTML (a section answer of the MediaWiki API), each with the parts of speech
 * that follow it. A page with one history has it under "Etymology"; a page with several numbers them, and each
 * covers the parts of speech up to the next. `language` is the Wiktionary language code of the section ("es").
 */
export function historiesFromSectionHtml(data: unknown, language: string): HistoryGroup[] {
  const root = sectionRoot(data);
  if (!root) return [];
  const groups: { paragraphs: Element[]; partsOfSpeech: string[] }[] = [];
  let reading: Element[] | null = null;
  for (const element of root.children) {
    const heading = headingOf(element);
    if (heading !== null) {
      if (/^Etymology( \d+)?$/.test(heading)) {
        reading = [];
        groups.push({ paragraphs: reading, partsOfSpeech: [] });
      } else {
        reading = null;
        groups.at(-1)?.partsOfSpeech.push(heading);
      }
    } else if (reading && element.tagName === 'P') {
      reading.push(element);
    }
  }
  return groups.flatMap(({ paragraphs, partsOfSpeech }) => {
    const history = historyFrom(paragraphs, language);
    return history ? [{ history, partsOfSpeech }] : [];
  });
}

/**
 * The history above the definition being shown: the first history whose parts of speech include it. Without a part of
 * speech, the page's only history. Anything else gets none: a wrong history is worse than none.
 */
export function historyFor(groups: HistoryGroup[], partOfSpeech: string | null): WordHistory | null {
  if (partOfSpeech) return groups.find((g) => g.partsOfSpeech.includes(partOfSpeech))?.history ?? null;
  return groups.length === 1 ? (groups[0]?.history ?? null) : null;
}
