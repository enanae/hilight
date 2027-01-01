/**
 * A text the reader pasted (a message, a song, an article) as a book. It has no file and so no name: it is called by
 * its own first words.
 */
import { epubFile, type DraftBook } from './book-file';
import { chaptersOf, isChapterHeading, paragraphsOf } from './plain-text';

/** The longest title made from a text's first words, in characters: about one line on a phone. */
const TITLE_LENGTH = 40;
/** A first line with one of these at its end is part of the text, not a title over it: a sentence, or "Hej mor,". */
const NOT_A_TITLE = /[.!?,;:。！？，、；：…]["'”’»」』)]*$/u;

/** Whether there is anything to read in what was pasted. */
export const hasWords = (text: string): boolean => /\p{L}/u.test(text);

/** The first words of `text`, cut between two words (or, in a script without spaces, two characters) and ended with "…". */
function firstWords(text: string): string {
  const characters = [...text];
  if (characters.length <= TITLE_LENGTH) return text;
  const start = characters.slice(0, TITLE_LENGTH).join('');
  const cutInWord = /\S/u.test(characters[TITLE_LENGTH]!);
  const whole = cutInWord ? start.replace(/\s\S*$/u, '') : start;
  return `${whole.replace(/[\s\p{P}]+$/u, '')}…`;
}

/** `title`, with a number when another book has or had it: a book's place is kept under its title, so two may not share one. */
function unusedTitle(title: string, taken: readonly string[]): string {
  if (!taken.includes(title)) return title;
  let number = 2;
  while (taken.includes(`${title} (${number})`)) number++;
  return `${title} (${number})`;
}

/**
 * The pasted text as a book. A title line over the text names the book and is shown as its heading. Any other text is
 * named by its first words and has no heading, which would only say those words twice.
 */
export function pastedBook(text: string, takenTitles: readonly string[] = []): DraftBook {
  const paragraphs = paragraphsOf(text.trim());
  const [first = '', ...rest] = paragraphs;
  const titled = rest.length > 0 && [...first].length <= TITLE_LENGTH && !NOT_A_TITLE.test(first) && !isChapterHeading(first);
  const title = unusedTitle(titled ? first : firstWords(paragraphs.join(' ')), takenTitles);
  const chapters = chaptersOf(titled ? rest : paragraphs, titled ? first : '');
  return { title, author: '', chapters };
}

/** The pasted text as an epub file, which opens like any other book. */
export function pastedFile(text: string, takenTitles: readonly string[] = []): File {
  const book = pastedBook(text, takenTitles);
  return epubFile(book, `${book.title}.epub`);
}
