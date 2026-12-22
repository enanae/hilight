/**
 * A contents page written as text (red team 21 Dec, F8). Many Project Gutenberg books list their stories under a
 * "Contents" heading as plain lines, without links, and their own contents (toc) has one entry for that heading: the
 * Finnish starter's footer read "SISÄLTÖ:" ("Contents:") for all 73 pages, and its stories could not be reached from
 * Contents. Where every line of such a list, or nearly every one, is found again further on as a short element of its
 * own with an id (the story's heading), the list's lines become the book's entries, each leading to its heading.
 */

/** "Contents" in the languages HiLight reads, in lower case and without a closing colon or full stop. */
const CONTENTS_WORDS = new Set([
  'contents', 'table of contents', 'sisältö', 'sisällys', 'inhalt', 'inhaltsverzeichnis', 'índice', 'indice', 'sommaire',
  'table des matières', 'innhold', 'indhold', 'innehåll', 'inhoud', 'содержание', 'оглавление', 'içindekiler',
  'spis treści', 'conteúdo', 'sumário', 'obsah', 'tartalom', 'tartalomjegyzék', 'περιεχόμενα', '목차', '目次', '目录', '目錄',
  'المحتويات', 'فهرس', 'विषय सूची', 'สารบัญ', 'mục lục',
]);

/** The fewest lines a list has to have, and the share of them found again, to count as the book's contents. */
const LEAST_LINES = 3;
const LEAST_FOUND = 0.6;
/** A story's heading is short: a longer element holding the same words is running text that mentions the title. */
const HEADING_MOST_CHARS = 200;

export interface TextEntry {
  label: string;
  id: string;
}

/** A label that names the contents ("SISÄLTÖ:", "Contents."). */
export function namesContents(label: string): boolean {
  return CONTENTS_WORDS.has(shape(label));
}

/** Text in one shape for comparing: spaces collapsed, lower case, without the full stop or colon at its end. */
function shape(text: string): string {
  return text.replace(/\s+/gu, ' ').trim().replace(/[.:。：]+$/u, '').trim().toLocaleLowerCase();
}

/**
 * The entries a contents page in `doc` lists: the heading `headingId` names (or, without an id, the first heading that
 * says "Contents"), the lines after it up to the next heading, and for each line the first later element with an id
 * whose text is that line. Empty when the page is not such a list.
 */
export function entriesFromContentsPage(doc: Document, headingId: string | null): TextEntry[] {
  const heading = contentsHeading(doc, headingId);
  if (!heading) return [];
  const { lines, end } = listAfter(heading);
  if (lines.length < LEAST_LINES) return [];
  const candidates = laterElementsWithIds(end ?? heading);
  const entries: TextEntry[] = [];
  let from = 0;
  for (const line of lines) {
    const wanted = shape(line);
    const at = candidates.findIndex((el, i) => i >= from && shape(el.textContent ?? '') === wanted);
    if (at < 0) continue;
    entries.push({ label: line.replace(/\s+/gu, ' ').trim().replace(/[.:]+$/u, ''), id: candidates[at]!.id });
    from = at + 1;
  }
  return entries.length / lines.length >= LEAST_FOUND ? entries : [];
}

function isHeading(el: Element): boolean {
  return /^h[1-6]$/iu.test(el.localName);
}

function contentsHeading(doc: Document, headingId: string | null): Element | null {
  const byId = headingId ? doc.getElementById(headingId) : null;
  if (byId && namesContents(byId.textContent ?? '')) return byId;
  return [...doc.querySelectorAll('h1, h2, h3, h4, h5, h6, p')].find((el) => namesContents(el.textContent ?? '')) ?? null;
}

/**
 * The lines of the elements after `heading` (a line per <br>, list item or paragraph), up to the next heading or the
 * first element that repeats a line already listed: the first entry's own heading, where the text begins.
 */
function listAfter(heading: Element): { lines: string[]; end: Element | null } {
  const lines: string[] = [];
  const seen = new Set<string>();
  let el = heading.nextElementSibling;
  let end: Element | null = null;
  while (el && !isHeading(el)) {
    const own = linesOf(el).filter((line) => line.length > 0);
    if (own.some((line) => seen.has(shape(line)))) break;
    for (const line of own) seen.add(shape(line));
    lines.push(...own);
    end = el;
    el = el.nextElementSibling;
  }
  return { lines, end };
}

function linesOf(el: Element): string[] {
  const items = el.querySelectorAll('li');
  if (items.length > 0) return [...items].map((li) => (li.textContent ?? '').replace(/\s+/gu, ' ').trim());
  const parts: string[] = [''];
  const walk = (node: Node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) parts[parts.length - 1] += child.textContent ?? '';
      else if ((child as Element).localName === 'br') parts.push('');
      else walk(child);
    }
  };
  walk(el);
  return parts.map((part) => part.replace(/\s+/gu, ' ').trim());
}

/** The short elements with an id that come after `after` in the document, in reading order. */
function laterElementsWithIds(after: Element): Element[] {
  const all = [...(after.ownerDocument?.querySelectorAll('[id]') ?? [])];
  return all.filter(
    (el) =>
      (after.compareDocumentPosition(el) & 4) !== 0 && !after.contains(el) && (el.textContent ?? '').length <= HEADING_MOST_CHARS,
  );
}
