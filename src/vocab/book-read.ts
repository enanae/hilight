/**
 * What one read of a book leaves behind: which word stands where. Everything that asks about the whole book asks this
 * (the footline's counts, Vocabulary, Sort, a word's sentences, a phrase's places, Practice's examples), so the text
 * is split into words once, not again for every question. A question about a word finds the paragraphs that hold it
 * here (SectionRead.blocksHolding), and only those are looked at closely.
 *
 * Kept small, as it stays in memory while the book is open: each different word is kept once, by number (Lexicon), and
 * the running words are lists of those numbers. A book of a million characters takes 4 to 8 MB; with an object for
 * every sentence and a string for every running word it took 20 to 45 MB.
 */
import { opensSentenceAt } from '../dictionary/casing';
import { capitalised, countWord, emptyCapitals, type CapitalCounts } from '../text/book-names';
import { tokenizeBlock } from '../text/book-text';
import { stopsAfterWords } from '../text/sentence-stops';
import { textHash } from '../text/text-hash';
import { isSplitSettled, isVocabulary, sentenceBounds, wordKey } from '../text/tokenizer';
import { searchFold } from '../text/word-key';

/** Each different word of a book, by key (wordKey), once, with its number: the order in which they first come. */
class Lexicon {
  private readonly numbers = new Map<string, number>();

  constructor(readonly words: string[] = []) {
    words.forEach((word, number) => this.numbers.set(word, number));
  }

  numberOf(word: string): number {
    let number = this.numbers.get(word);
    if (number === undefined) {
      number = this.words.length;
      this.words.push(word);
      this.numbers.set(word, number);
    }
    return number;
  }

  /** The word's number, or undefined when the book does not have it. */
  find(word: string): number | undefined {
    return this.numbers.get(word);
  }
}

/** Some of a book's words, chosen by BookRead.wordsWhere: a mark at each chosen word's number. */
export type ChosenWords = Uint8Array;

/** One place a chosen word stands in a paragraph. */
export interface WordPlace {
  word: string;
  /** How many words with the same key come before it in its section: which of the section's word spans it is. */
  nth: number;
  /** Where the printed word starts and ends in the paragraph's text. */
  start: number;
  end: number;
  /** Whether it is there as a name the reader set aside (Token.isName). */
  isName: boolean;
}

/** A paragraph that holds chosen words, with each place they stand, in reading order. */
export interface BlockHolding {
  block: number;
  /** Where the paragraph's text starts in the section's. */
  textStart: number;
  places: WordPlace[];
}

/** One paragraph's words in reading order, for finding saved phrases in it (src/phrases/book-cover.ts). */
export interface BlockWords {
  words: string[];
  /** Whether each word is one that gets a level (isVocabulary), and so is counted. */
  counted: boolean[];
  /** Whether a stop (sentence-stops.ts) follows each word. */
  stops: boolean[];
}

const COUNTED = 1;
const STOP_AFTER = 2;
const NAME = 4;
/** Between two sentences in a section's folded text: no text typed in a search holds it. */
const SENTENCE_GAP = '\u0000';

/** One section's words and sentences as plain lists, which can be kept on the device (KeptBookRead). */
interface SectionLists {
  /** Every word in reading order, by its number, and its marks (COUNTED, STOP_AFTER, NAME). */
  numbers: Uint32Array;
  marks: Uint8Array;
  /** Where each word ends in the section's text. */
  ends: Uint32Array;
  /** Each word's length as printed. */
  lengths: Uint32Array;
  /** Each paragraph's first word, and where its text starts in the section's. */
  blockStarts: Uint32Array;
  textStarts: Uint32Array;
  /** The section's text in characters. */
  length: number;
  sentences: FoldedSentences;
}

/** One section of the book: its words in reading order, and its sentences for a search. */
export class SectionRead {
  constructor(
    private readonly lexicon: Lexicon,
    readonly lists: SectionLists,
  ) {}

  /** The section's text in characters. */
  get length(): number {
    return this.lists.length;
  }

  /** Each word that gets a level, in reading order, with where it ends in the section's text. */
  eachCounted(visit: (word: string, end: number) => void): void {
    this.lists.numbers.forEach((number, i) => {
      if (this.lists.marks[i]! & COUNTED) visit(this.lexicon.words[number]!, this.lists.ends[i]!);
    });
  }

  /** Whether the section has any word that gets a level. */
  hasCounted(): boolean {
    return this.lists.marks.some((mark) => (mark & COUNTED) !== 0);
  }

  /** The paragraphs that hold a chosen word, in reading order. */
  blocksHolding(chosen: ChosenWords): BlockHolding[] {
    const found: BlockHolding[] = [];
    const seen = new Map<number, number>();
    for (let block = 0; block < this.lists.blockStarts.length; block++) {
      const places: WordPlace[] = [];
      for (let i = this.lists.blockStarts[block]!; i < this.endOf(block); i++) {
        const number = this.lists.numbers[i]!;
        if (!chosen[number]) continue;
        const nth = seen.get(number) ?? 0;
        seen.set(number, nth + 1);
        const end = this.lists.ends[i]! - this.lists.textStarts[block]!;
        places.push({ word: this.lexicon.words[number]!, nth, start: end - this.lists.lengths[i]!, end, isName: (this.lists.marks[i]! & NAME) !== 0 });
      }
      if (places.length > 0) found.push({ block, textStart: this.lists.textStarts[block]!, places });
    }
    return found;
  }

  blockWords(block: number): BlockWords {
    const from = this.lists.blockStarts[block]!;
    const to = this.endOf(block);
    const marks = [...this.lists.marks.subarray(from, to)];
    return {
      words: Array.from(this.lists.numbers.subarray(from, to), (number) => this.lexicon.words[number]!),
      counted: marks.map((mark) => (mark & COUNTED) !== 0),
      stops: marks.map((mark) => (mark & STOP_AFTER) !== 0),
    };
  }

  /** Add to `found` the words that get a level in each sentence whose folded text holds `wanted` (folded too). */
  addWordsBeside(wanted: string, found: Set<string>): void {
    const { text, starts, firstWords } = this.lists.sentences;
    let sentence = 0;
    for (let at = text.indexOf(wanted); at !== -1; at = text.indexOf(wanted, starts[sentence + 1])) {
      while (sentence + 1 < starts.length && starts[sentence + 1]! <= at) sentence++;
      const end = firstWords[sentence + 1] ?? this.lists.numbers.length;
      for (let i = firstWords[sentence]!; i < end; i++) if (this.lists.marks[i]! & COUNTED) found.add(this.lexicon.words[this.lists.numbers[i]!]!);
      if (sentence + 1 >= starts.length) return;
    }
  }

  private endOf(block: number): number {
    return this.lists.blockStarts[block + 1] ?? this.lists.numbers.length;
  }
}

/** A section's sentences by the search fold (searchFold), as one text, with where each starts in it and its first word. */
interface FoldedSentences {
  text: string;
  starts: Uint32Array;
  firstWords: Uint32Array;
}

/** A read as plain values, as it is kept on the device (kept-reads.ts). */
export interface KeptBookRead {
  words: string[];
  capitals: CapitalCounts;
  blocks: Float64Array;
  sections: SectionLists[];
}

/** A book as one read gives it, in one language and with one word splitting. */
export class BookRead {
  readonly sections: SectionRead[] = [];
  /** Sections that could not be read: they count as empty. */
  readonly unread = new Set<number>();
  /** How the book prints its words with capitals, for finding its names (text/book-names.ts). */
  readonly capitals: CapitalCounts;
  /** Whether every paragraph's words were known for good when it was read, not guessed until a language pack answered. */
  settled = true;
  private readonly lexicon: Lexicon;
  /** Every paragraph read, by its hash: enough to tell whether a text is one of them. */
  private readonly blocks: Set<number>;
  private counts: Map<string, number> | null = null;

  /** An empty read to be filled a section at a time, or the read kept on the device earlier. */
  constructor(
    readonly language: string,
    kept?: KeptBookRead,
  ) {
    this.capitals = kept?.capitals ?? emptyCapitals();
    this.lexicon = new Lexicon(kept?.words);
    this.blocks = new Set(kept?.blocks);
    for (const lists of kept?.sections ?? []) this.sections.push(new SectionRead(this.lexicon, lists));
  }

  toKeep(): KeptBookRead {
    return { words: this.lexicon.words, capitals: this.capitals, blocks: Float64Array.from(this.blocks), sections: this.sections.map((section) => section.lists) };
  }

  /** Whether the text is one of the paragraphs read so far. */
  holdsBlock(text: string): boolean {
    return this.blocks.has(textHash(text));
  }

  /** Start on the next section: add its paragraphs one at a time, then end it. */
  startSection(): SectionBuilder {
    return new SectionBuilder(this.language, this.lexicon, this.capitals, {
      block: (text) => this.note(text),
      section: (section) => this.sections.push(section),
    });
  }

  private note(block: string): void {
    this.blocks.add(textHash(block));
    this.settled &&= isSplitSettled(block, this.language);
  }

  /** Every word that gets a level with how often it comes, in the order they first come: the same map each time. */
  get words(): ReadonlyMap<string, number> {
    return (this.counts ??= this.countsFrom(0));
  }

  /** As `words`, counted from a section on to the end of the book. */
  countsFrom(section: number): Map<string, number> {
    const counts = new Map<string, number>();
    for (const read of this.sections.slice(Math.max(0, section))) read.eachCounted((word) => counts.set(word, (counts.get(word) ?? 0) + 1));
    return counts;
  }

  /**
   * The book's words that `matches` takes, for blocksHolding: asked once for each different word, not for each running
   * one. `pause` gives the browser a turn now and then (slicePauses).
   */
  async wordsWhere(matches: (word: string) => boolean, pause: () => Promise<void> | void = () => {}): Promise<ChosenWords> {
    const { words } = this.lexicon;
    const chosen = new Uint8Array(words.length);
    for (let i = 0; i < words.length; i++) {
      if (matches(words[i]!)) chosen[i] = 1;
      if (i % WORDS_ASKED_AT_ONCE === 0) await pause();
    }
    return chosen;
  }

  /** These words of the book, by key, for blocksHolding: at once, as none of the others is asked about. */
  chosen(words: Iterable<string>): ChosenWords {
    const chosen = new Uint8Array(this.lexicon.words.length);
    for (const word of words) {
      const number = this.lexicon.find(word);
      if (number !== undefined) chosen[number] = 1;
    }
    return chosen;
  }
}

/** Words asked about between two looks at the clock. */
const WORDS_ASKED_AT_ONCE = 200;

/** One section while it is read, a paragraph at a time. */
export class SectionBuilder {
  private readonly numbers: number[] = [];
  private readonly marks: number[] = [];
  private readonly ends: number[] = [];
  private readonly lengths: number[] = [];
  private readonly blockStarts: number[] = [];
  private readonly textStarts: number[] = [];
  private length = 0;
  private readonly folded: string[] = [];
  private readonly sentenceStarts: number[] = [];
  private readonly firstWords: number[] = [];
  private foldedLength = 0;

  constructor(
    private readonly language: string,
    private readonly lexicon: Lexicon,
    private readonly capitals: CapitalCounts,
    private readonly tell: { block(text: string): void; section(read: SectionRead): void },
  ) {}

  /** Add a paragraph. What is not the book's text (another language, initials) is left out by tokenizeBlock. */
  add(block: string): void {
    this.tell.block(block);
    const tokens = tokenizeBlock(block, this.language);
    const words = tokens.filter((token) => token.isWord);
    const stops = stopsAfterWords(tokens);
    const first = this.numbers.length;
    const starts: number[] = [];
    this.blockStarts.push(first);
    this.textStarts.push(this.length);
    let at = 0;
    for (const token of tokens) {
      const start = at;
      at += token.text.length;
      if (!token.isWord) continue;
      const nth = starts.push(start) - 1;
      const beside = capitalised(words[nth - 1]?.text ?? '') || capitalised(words[nth + 1]?.text ?? '');
      countWord(this.capitals, this.language, token.text, opensSentenceAt(block, start), beside);
      this.numbers.push(this.lexicon.numberOf(wordKey(token, this.language)));
      this.marks.push((isVocabulary(token) ? COUNTED : 0) | (stops[nth] ? STOP_AFTER : 0) | (token.isName ? NAME : 0));
      this.ends.push(this.length + at);
      this.lengths.push(token.text.length);
    }
    this.addSentences(block, first, starts);
    this.length += block.length;
  }

  end(): SectionRead {
    const section = new SectionRead(this.lexicon, {
      numbers: Uint32Array.from(this.numbers),
      marks: Uint8Array.from(this.marks),
      ends: Uint32Array.from(this.ends),
      lengths: Uint32Array.from(this.lengths),
      blockStarts: Uint32Array.from(this.blockStarts),
      textStarts: Uint32Array.from(this.textStarts),
      length: this.length,
      sentences: { text: this.folded.join(SENTENCE_GAP), starts: Uint32Array.from(this.sentenceStarts), firstWords: Uint32Array.from(this.firstWords) },
    });
    this.tell.section(section);
    return section;
  }

  /** The paragraph's sentences for a search; `starts` says where each of its words starts, `first` is its first word. */
  private addSentences(block: string, first: number, starts: readonly number[]): void {
    let word = 0;
    for (const { start, end } of sentenceBounds(block, this.language)) {
      const folded = searchFold(block.slice(start, end).trim(), this.language);
      this.folded.push(folded);
      this.sentenceStarts.push(this.foldedLength);
      this.firstWords.push(first + word);
      this.foldedLength += folded.length + SENTENCE_GAP.length;
      while (word < starts.length && starts[word]! < end) word++;
    }
  }
}
