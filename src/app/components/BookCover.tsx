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
}: {
  title: string;
  author: string;
  language: string;
  size: 'large' | 'medium' | 'small';
  /** A class for the title, for finding it in the page. */
  titleClass?: string;
}) {
  return (
    <span class={`book-cover book-cover-${size}`} style={{ '--cover-hue': coverHue(title) }}>
      <span class={titleClass ? `book-cover-title ${titleClass}` : 'book-cover-title'} lang={language}>
        {title}
      </span>
      {author && (
        <span class="book-cover-author" lang={language}>
          {author}
        </span>
      )}
    </span>
  );
}

/** A hue from 0 to 359 for a title: the same title always gives the same hue. */
export function coverHue(title: string): number {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) % 360;
  return hash;
}
