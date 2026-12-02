/**
 * How each starter book is cut from its Gutenberg file (see clean-starters.mjs).
 *
 * - `from`: the first element of the first story. Everything before it goes:
 *   title pages, contents, prefaces, notes from the transcriber.
 * - `until`: the first element after the last story, or null for the end of the
 *   book. It and everything after it go: vocabularies, notes, advertisements.
 * - `story`: whether an element starts a new story (or chapter). Each story
 *   becomes its own file, so that "Next chapter" goes to the next story.
 * - `drop`: elements to take out inside the stories, if any.
 * - `paragraph`: elements set as headings that are lines of the text, if any.
 *
 * The functions get an element of the book and say yes or no. `text(el)` is
 * its text with spaces collapsed.
 */

const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const byId = (...ids) => (el) => ids.includes(el.id);
const isTag = (el, ...names) => names.includes(el.localName);
const styled = (el, pattern) => pattern.test(el.getAttribute('style') ?? '');

export const BOOKS = {
  en: {
    from: byId('id00007'),
    until: null,
    // Two tales start with an h3 where the book runs on from the tale before.
    story: (el) => (isTag(el, 'h2') && el.id !== 'id00165') || byId('id00588', 'id00674')(el),
  },
  es: {
    // One tale. Before its first line: the title page, the printer, a dedication to a prince, a motto.
    from: (el) => isTag(el, 'p') && el.classList.contains('nind') && el.querySelector('img[alt="E"]') !== null,
    until: null,
    story: () => false,
  },
  fr: {
    from: byId('pgepubid00011'),
    // The English vocabulary, notes and the publisher's lists of books.
    until: byId('pgepubid00036'),
    story: (el) => isTag(el, 'h2'),
  },
  de: {
    from: byId('pgepubid00003'),
    // The English vocabulary, the notes after it.
    until: byId('pgepubid00033'),
    story: (el) => isTag(el, 'h2'),
  },
  it: {
    from: byId('pgepubid00011'),
    // The publisher's advertisement.
    until: (el) => isTag(el, 'div') && el.querySelector('[title*="Prezzo"]') !== null,
    story: (el) => isTag(el, 'h2'),
  },
  pt: {
    // The book holds its text twice: in the old spelling, then in the spelling of today. The second is kept.
    from: byId('pgepubid00158'),
    until: (el) => /^(ÍNDICE|Lista de erros corrigidos)$/.test(text(el)),
    story: (el) => isTag(el, 'h2'),
  },
  ja: {
    // One story. Before it: the digitizer's note, in English.
    from: byId('id00006'),
    until: null,
    story: () => false,
  },
  zh: {
    // The author's preface goes too: the first story starts the book.
    from: byId('id00110'),
    until: null,
    // The text's lines are indented four spaces; a story's title, a short line, at most one.
    story: (el) => isTag(el, 'p', 'h5') && /^ ?\S/.test(el.textContent) && text(el).length < 20,
    // The conversion from plain text set some lines of the stories as headings.
    paragraph: (el) => isTag(el, 'h4', 'h5') && /^\s{2}/.test(el.textContent),
  },
  nl: {
    from: byId('pgepubid00008'),
    // The transcriber's list of corrections.
    until: byId('pgepubid00132'),
    // Each chapter has two headings, its number and its name; the number (which has an id) starts it.
    story: (el) => isTag(el, 'h2') && /^pgepubid/.test(el.id),
  },
  sv: {
    from: byId('pgepubid00001'),
    // The contents and the transcriber's notes, in English.
    until: byId('pgepubid00010'),
    story: (el) => isTag(el, 'h2'),
  },
  nb: {
    from: byId('pgepubid00001'),
    until: null,
    story: (el) => isTag(el, 'h2'),
  },
  da: {
    from: byId('pgepubid00002'),
    // The afterword stays; the contents and the transcriber's corrections go.
    until: byId('pgepubid00032'),
    story: (el) => isTag(el, 'h2'),
  },
  fi: {
    from: byId('id00010'),
    until: null,
    // A tale's title is a paragraph set far apart from the text before it.
    story: (el) => isTag(el, 'p') && styled(el, /margin-top:\s*4em/),
  },
  pl: {
    from: byId('id00007'),
    until: null,
    story: (el) => isTag(el, 'h1', 'h3'),
  },
};
