/**
 * A book's cover, drawn from its title: a board in a soft colour of its own
 * with a darker spine, the title in the book face and the author below. The
 * same title always gets the same colour, so a reader learns their books by
 * colour. Its size is one of three
 * (see .book-cover-large and the others).
 */
export function BookCover({
  title,
  author,
  language,
  size,
  titleClass,
  languageName,
}: {
  title: string;
  author: string;
  language: string;
  /** 'shelf': the reading screen's shelf (RunningHead.tsx), title at the foot, no author. */
  size: 'large' | 'medium' | 'small' | 'shelf';
  /** A class for the title, for finding it in the page. */
  titleClass?: string;
  /** The language's name under the title, on a shelf of more than one language. */
  languageName?: string;
}) {
  return (
    <span class={`book-cover book-cover-${size}`} style={{ '--cover-hue': coverHue(title) }}>
      <span class={titleClass ? `book-cover-title ${titleClass}` : 'book-cover-title'} lang={language} style={{ fontSize: `${titleScale(title)}em` }}>
        {title}
      </span>
      {languageName && <span class="book-cover-language">{languageName}</span>}
      {author && (
        <span class="book-cover-author" lang={language}>
          {author}
        </span>
      )}
    </span>
  );
}

/** As many letters as fit on one line of a cover at the title's full size. */
const LETTERS_ON_A_LINE = 10;
const SMALLEST_TITLE = 0.8;
/** Scripts written without spaces, or broken anywhere: a run of their letters is not one word. */
const WRITTEN_WITHOUT_SPACES = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}]/u;

/**
 * The title's size, in em: a little smaller when its longest word is just too wide for the cover, so that the word is
 * not cut before its last letter ("Opiskelija / n hetkiä"). A longer word is still hyphenated.
 */
export function titleScale(title: string): number {
  if (WRITTEN_WITHOUT_SPACES.test(title)) return 1;
  const longest = Math.max(...title.split(/[\s-]+/).map((word) => word.length));
  const scale = LETTERS_ON_A_LINE / longest;
  return scale < SMALLEST_TITLE ? 1 : Math.min(1, scale);
}

/** A hue from 0 to 359 for a title: the same title always gives the same hue. */
export function coverHue(title: string): number {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) % 360;
  return hash;
}
