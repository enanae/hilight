import type { Book, BookLocation, Section, TocItem } from '../types';
import { hasScheme, resolvePath, splitHref } from './paths';
import { blockTexts } from '../text/blocks';
import { cleanCss, sanitizeBody } from './sanitize';
import { joinCjkLineBreaks } from './cjk-line-breaks';
import { joinDropCaps } from './drop-caps';
import { cutIntoParts, cutLongParagraphs, PART_CHARS } from './long-files';
import { fittedPicture } from './pictures';
import { entriesFromContentsPage, namesContents } from './contents-in-text';
import { openZip, UnsafeArchiveError, type Zip } from './zip';

const XLINK = 'http://www.w3.org/1999/xlink';
const OPS = 'http://www.idpf.org/2007/ops';

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif',
};

/** An opening <html> or <body> tag, with or without a namespace prefix. */
const ROOT_TAG = /<(?:[\w.-]+:)?(?:html|body)\b[^>]*>/gi;
const ID_ATTR = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
/** How much of a section's stored data is unpacked to find the ids on its <html> and <body> tags. */
const HEAD_BYTES = 8192;
/** An "&" that does not start an entity or character reference. */
const BARE_AMP = /&(?![a-zA-Z][\w.-]*;|#\d+;|#x[\da-fA-F]+;)/g;

interface ManifestItem {
  path: string;
  mediaType: string;
  properties: string[];
}

/** The name of the error for a book whose text a shop has locked (DRM) so that only its own app can read it (story O4). */
export const LOCKED_BOOK = 'LockedBookError';

class LockedBookError extends Error {
  constructor() {
    super('The book is locked (DRM)');
    this.name = LOCKED_BOOK;
  }
}

/** How fonts are hidden in an epub (font obfuscation): the text stays readable. Any other encryption locks the text. */
const FONT_OBFUSCATION = new Set(['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']);

/** Whether the epub's text is locked: Adobe's rights file, or encryption of anything but its fonts. */
async function isLocked(zip: Zip): Promise<boolean> {
  if (zip.key('META-INF/rights.xml') !== undefined) return true;
  const encryption = await zip.text('META-INF/encryption.xml');
  if (encryption === undefined) return false;
  const methods = all(parseXml(encryption, 'encryption.xml'), 'EncryptionMethod').map((m) => m.getAttribute('Algorithm') ?? '');
  return methods.some((method) => !FONT_OBFUSCATION.has(method));
}

/** Open an epub. Rejects with an Error when the data is not a readable epub, named LOCKED_BOOK when its text is locked. */
export async function openEpub(data: Blob | ArrayBuffer | Uint8Array): Promise<Book> {
  let zip: Zip;
  try {
    zip = await openZip(data);
  } catch (error) {
    if (error instanceof UnsafeArchiveError) throw error;
    throw new Error('Not an epub: the file is not a zip archive');
  }

  const container = await zip.text('META-INF/container.xml');
  if (container === undefined) throw new Error('Not an epub: META-INF/container.xml is missing');
  if (await isLocked(zip)) throw new LockedBookError();
  const rootfile = first(parseXml(container, 'container.xml'), 'rootfile')?.getAttribute('full-path');
  const opfPath = rootfile ? zip.key(resolvePath('', rootfile)) : undefined;
  if (opfPath === undefined) throw new Error('Not an epub: the package (OPF) file is missing');
  const opf = parseXml((await zip.text(opfPath)) ?? '', opfPath);

  const manifest = new Map<string, ManifestItem>();
  for (const item of all(first(opf, 'manifest') ?? opf, 'item')) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (!id || !href) continue;
    const path = resolvePath(opfPath, href);
    manifest.set(id, {
      path: zip.key(path) ?? path,
      mediaType: item.getAttribute('media-type') ?? '',
      properties: (item.getAttribute('properties') ?? '').split(/\s+/),
    });
  }
  const mediaTypes = new Map([...manifest.values()].map((item) => [item.path, item.mediaType]));

  const spine = first(opf, 'spine');
  const sectionPaths = all(spine ?? opf, 'itemref').flatMap((ref) => {
    const item = manifest.get(ref.getAttribute('idref') ?? '');
    return item && /html/i.test(item.mediaType) && zip.key(item.path) !== undefined ? [item.path] : [];
  });
  if (sectionPaths.length === 0) throw new Error('Not an epub: the spine lists no readable sections');

  /** The ids on the <html> and <body> tags of the section files whose text has been read. */
  const rootIdsByPath = new Map<string, Set<string>>();

  /** A section file's document, as it is shown: pictures of drop capitals turned to letters, CJK lines joined. */
  async function prepared(path: string): Promise<Document> {
    const text = (await zip.text(path)) ?? '';
    rootIdsByPath.set(path, rootIds(text));
    const doc = parseMarkup(text);
    joinDropCaps(doc);
    joinCjkLineBreaks(doc);
    // A paragraph of a whole chapter (a PDF set without gaps or indents, a web novel copied as one line) froze the page
    // for 12 s on a slowed phone, whatever the file's size: every section's long paragraphs are cut.
    const body = first(doc, 'body');
    if (body) cutLongParagraphs(body);
    return doc;
  }

  /** The start of a section's markup, enough to tell a page holding only a title; a file that cannot be read counts as a picture. */
  async function sectionHead(index: number): Promise<string> {
    const at = sections[index];
    const part = at && split.get(at.file)?.parts[at.part];
    if (part !== undefined) return part.slice(0, HEAD_BYTES * 4);
    return (await zip.head(pathOf(index) ?? '', HEAD_BYTES).catch(() => undefined)) ?? '<img>';
  }

  /**
   * A file too long to show at once is shown in parts (long-files.ts), each a section of the book. Here a file's parts are
   * kept as markup of their own, made once while the book opens: only files that unpack to more than PART_CHARS bytes
   * are read for it, so most books open as before, each file one section.
   */
  const split = new Map<number, { parts: string[]; partById: Map<string, number> }>();
  for (const [file, path] of sectionPaths.entries()) {
    if ((zip.size(path) ?? 0) <= PART_CHARS) continue;
    const doc = await prepared(path);
    const body = first(doc, 'body');
    if (!body) continue;
    const { bodies, partById } = cutIntoParts(body);
    // Each part is a whole document again: the file's <html> tag and <head> (its stylesheets), then the part's body.
    const serializer = new XMLSerializer();
    const root = doc.documentElement.cloneNode(false) as Element;
    const open = serializer.serializeToString(root).replace(/\s*\/>$/, '>').replace(/<\/[^>]+>$/, '');
    const head = first(doc, 'head');
    const before = `${open}${head ? serializer.serializeToString(head) : ''}`;
    split.set(file, { parts: bodies.map((part) => `${before}${serializer.serializeToString(part)}</${root.tagName}>`), partById });
  }
  /** Each section's file (an index into sectionPaths) and its part of that file. */
  const sections = sectionPaths.flatMap((_, file) => Array.from({ length: split.get(file)?.parts.length ?? 1 }, (_, part) => ({ file, part })));
  /** The first section of each file. */
  const firstSection: number[] = [];
  for (const [index, { file, part }] of sections.entries()) if (part === 0) firstSection[file] = index;
  const pathOf = (index: number): string | undefined => sectionPaths[sections[index]?.file ?? -1];
  const sectionIndexes = new Map(sectionPaths.map((path, file) => [path, file]));


  /**
   * The location with a null fragment when the fragment names its section's
   * <html> or <body>: those elements are not carried into the page, and the
   * place they mark is the section's top. For a section whose text has not
   * been read the fragment is kept; the reader, not finding it in the page,
   * also shows the top.
   */
  const atRoot = (location: BookLocation): BookLocation => {
    const { sectionIndex, fragment } = location;
    const isRoot = fragment !== null && rootIdsByPath.get(pathOf(sectionIndex) ?? '')?.has(fragment) === true;
    return isRoot ? { sectionIndex, fragment: null } : location;
  };

  /** Where `href`, found in the file `base`, leads in the spine. */
  const locate = (base: string, href: string): BookLocation | null => {
    if (hasScheme(href)) return null;
    const { path, fragment } = splitHref(href);
    const target = path ? zip.key(resolvePath(base, path)) : base;
    const file = target === undefined ? undefined : sectionIndexes.get(target);
    if (file === undefined) return null;
    const part = (fragment !== null ? split.get(file)?.partById.get(fragment) : undefined) ?? 0;
    return atRoot({ sectionIndex: firstSection[file]! + part, fragment });
  };

  const items = [...manifest.values()];
  const nav = items.find((item) => item.properties.includes('nav'));
  const ncx = manifest.get(spine?.getAttribute('toc') ?? '')
    ?? items.find((item) => item.mediaType === 'application/x-dtbncx+xml');
  const navDoc = nav && (await markupFile(zip, nav.path));
  let toc = nav && navDoc ? navToc(navDoc, (href) => locate(nav.path, href)) : [];
  const ncxDoc = ncx && toc.length === 0 ? await markupFile(zip, ncx.path) : undefined;
  if (ncx && ncxDoc) toc = ncxToc(ncxDoc, (href) => locate(ncx.path, href));
  // Learn the root ids of the sections the contents point into with a fragment, from the start of each file.
  const targets = new Set(fragmentSections(toc).flatMap((index) => pathOf(index) ?? []));
  await Promise.all([...targets].map(async (path) => {
    rootIdsByPath.set(path, rootIds((await zip.head(path, HEAD_BYTES).catch(() => undefined)) ?? ''));
  }));
  toc = mapLocations(toc, atRoot);
  // A file that cannot be read counts as a picture: neither title-only nor running text.
  toc = await skipTitlePages(toc, async (index) =>
    sectionHead(index));
  // A contents page written as plain lines (many Gutenberg books): its lines become the entries (contents-in-text.ts).
  toc = await withContentsFromText(toc, async (at) => {
    const path = pathOf(at.sectionIndex);
    const doc = path === undefined ? undefined : await markupFile(zip, path);
    if (path === undefined || !doc) return [];
    return entriesFromContentsPage(doc, at.fragment).flatMap(({ label, id }) => {
      const location = locate(path, `#${id}`);
      return location ? [{ label, location, children: [] }] : [];
    });
  });

  const metadata = first(opf, 'metadata') ?? opf;
  // Only a well-formed language subtag counts as the book's label: a field left empty by the tool that made the book
  // reads "undefined", "null" or "und", which say no language (the opening message said "The book said undefined.").
  const subtag = first(metadata, 'language')?.textContent?.trim().split(/[-_]/)[0]?.toLowerCase();
  const language = subtag && /^[a-z]{2,3}$/.test(subtag) && subtag !== 'und' ? subtag : null;
  const vertical = await isVertical(zip, metadata, spine, items);

  const blobUrls = new Map<string, string>();
  /**
   * The sections read last, as promises, most recent last: reading a long one costs a phone a quarter of a second,
   * and the reader goes back to the same few (the one shown, the next one read ahead, a contents check of either).
   */
  const recentSections = new Map<number, Promise<Section>>();
  /**
   * Each section's text blocks once read, kept for the book's life. The whole book is read through several times while
   * it is opened and read (its words, its coverage, the language pack, Sort, examples), and each read of a section parsed
   * its markup into a document of its own: 123 documents while a book of a million characters opened (20 Dec 2026),
   * and Safari keeps a parsed document's memory long after it is no longer used. The text itself is small: about two
   * bytes a character.
   */
  const keptBlocks = new Map<number, Promise<string[]>>();
  /** A blob URL for the image `href` found in `base`, or undefined when it is not in the zip or cannot be read. */
  const imageUrl = async (base: string, href: string): Promise<string | undefined> => {
    if (hasScheme(href)) return undefined;
    const key = zip.key(resolvePath(base, splitHref(href).path));
    if (key === undefined || blobUrls.has(key)) return key && blobUrls.get(key);
    const bytes = await zip.bytes(key).catch(() => undefined);
    // Another section may have made the URL while this one waited.
    if (bytes === undefined || blobUrls.has(key)) return blobUrls.get(key);
    const type = mediaTypes.get(key) || IMAGE_TYPES[key.split('.').pop()?.toLowerCase() ?? ''] || '';
    const picture = await fittedPicture(new Blob([bytes.slice()], { type }));
    if (blobUrls.has(key)) return blobUrls.get(key);
    const url = URL.createObjectURL(picture);
    blobUrls.set(key, url);
    return url;
  };

  const load = async (index: number): Promise<{ path: string; doc: Document }> => {
    const path = pathOf(index);
    if (path === undefined) throw new RangeError(`No section ${index}`);
    const { file, part } = sections[index]!;
    const parts = split.get(file)?.parts;
    return { path, doc: parts ? parseMarkup(parts[part]!) : await prepared(path) };
  };

  /** A section read from the book: its body made safe, its pictures given blob URLs, its stylesheets gathered. */
  async function readSection(index: number): Promise<Section> {
    const { path, doc } = await load(index);
    for (const el of Array.from(doc.querySelectorAll('[srcset]'))) el.removeAttribute('srcset');
    for (const img of all(doc, 'img')) {
      const src = img.getAttribute('src');
      if (src === null || /^data:/i.test(src)) continue;
      const url = await imageUrl(path, src);
      if (!url) {
        img.removeAttribute('src');
        continue;
      }
      img.setAttribute('src', url);
      // Not loading="lazy": a picture loaded late shows a white box before its ink-only copy in dark and sepia
      // (markLineArt), and grows from no height above the reading place. Pictures are shrunk instead (pictures.ts).
      img.setAttribute('decoding', 'async');
    }
    for (const image of all(doc, 'image')) {
      const href = image.getAttributeNS(XLINK, 'href') ?? image.getAttribute('href');
      image.removeAttributeNS(XLINK, 'href');
      image.removeAttribute('href');
      const url = href === null ? undefined : await imageUrl(path, href);
      if (url) image.setAttribute('href', url);
    }

    const css: string[] = [];
    for (const el of Array.from(first(doc, 'head')?.children ?? [])) {
      const rel = (el.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
      const href = el.getAttribute('href');
      if (el.localName === 'style') css.push(el.textContent ?? '');
      else if (el.localName === 'link' && rel.includes('stylesheet') && href && !hasScheme(href)) {
        css.push((await zip.text(resolvePath(path, splitHref(href).path))) ?? '');
      }
    }

    const body = first(doc, 'body') ?? doc.documentElement;
    // The text direction is usually set on <html> or <body>, which are not carried over.
    const dir = (body.getAttribute('dir') ?? doc.documentElement.getAttribute('dir'))?.toLowerCase();
    const html = sanitizeBody(body);
    return {
      index,
      html: dir === 'rtl' || dir === 'ltr' ? `<div dir="${dir}">${html}</div>` : html,
      css: cleanCss(css.join('\n')),
    };
  }

  return {
    title: first(metadata, 'title')?.textContent?.trim() || 'Untitled',
    author: first(metadata, 'creator')?.textContent?.trim() ?? '',
    language,
    vertical,
    toc,
    sectionCount: sections.length,

    partOf(index: number): { number: number; of: number } | null {
      const at = sections[index];
      const parts = at && split.get(at.file)?.parts.length;
      return at && parts ? { number: at.part + 1, of: parts } : null;
    },

    section(index: number): Promise<Section> {
      const kept = recentSections.get(index);
      if (kept) {
        // Kept as the most recent: the map's order is the order of use.
        recentSections.delete(index);
        recentSections.set(index, kept);
        return kept;
      }
      const read = readSection(index);
      recentSections.set(index, read);
      read.catch(() => recentSections.delete(index));
      for (const old of recentSections.keys()) {
        if (recentSections.size <= RECENT_SECTIONS) break;
        recentSections.delete(old);
      }
      return read;
    },

    async textBlocks(index: number): Promise<string[]> {
      let blocks = keptBlocks.get(index);
      if (!blocks) {
        blocks = load(index).then(({ doc }) => blockTexts(first(doc, 'body') ?? doc.documentElement));
        keptBlocks.set(index, blocks);
        // A section that could not be read is tried again next time.
        blocks.catch(() => keptBlocks.get(index) === blocks && keptBlocks.delete(index));
      }
      // A copy: a caller that changes its list changes no other caller's.
      return [...(await blocks)];
    },

    resolve(href: string, fromSection: number): BookLocation | null {
      const base = pathOf(fromSection);
      return base === undefined ? null : locate(base, href);
    },

    close(): void {
      recentSections.clear();
      keptBlocks.clear();
      for (const url of blobUrls.values()) URL.revokeObjectURL(url);
      blobUrls.clear();
    },
  };

}

/** How many sections are kept once read (see recentSections). */
const RECENT_SECTIONS = 3;

function all(root: Document | Element, localName: string): Element[] {
  return Array.from(root.getElementsByTagNameNS('*', localName));
}

function first(root: Document | Element, localName: string): Element | undefined {
  return root.getElementsByTagNameNS('*', localName)[0];
}

/** Whether the element is named `localName`, ignoring case: the HTML parser lower-cases names like navMap. */
function named(el: Element, localName: string): boolean {
  return el.localName.toLowerCase() === localName.toLowerCase();
}

function childrenNamed(parent: Element, localName: string): Element[] {
  return Array.from(parent.children).filter((child) => named(child, localName));
}

/** The `localName` elements below `parent` that are not inside another one below `parent`. */
function nearest(parent: Element, localName: string): Element[] {
  return Array.from(parent.children).flatMap((child) => (named(child, localName) ? [child] : nearest(child, localName)));
}

/** How many stylesheets of a right-to-left book are searched for vertical text. */
const VERTICAL_CSS_FILES = 8;
const VERTICAL_RL = /writing-mode\s*:\s*vertical-rl/i;

/**
 * Whether the book is set top to bottom: the metadata says primary-writing-mode
 * vertical-rl, or the spine pages right to left and one of the book's first
 * stylesheets declares writing-mode (or -epub-/-webkit-writing-mode) vertical-rl.
 * Stylesheets are only read for a right-to-left spine, which is rare.
 */
async function isVertical(zip: Zip, metadata: Element | Document, spine: Element | undefined, items: ManifestItem[]): Promise<boolean> {
  const mode = all(metadata, 'meta').find(
    (meta) => meta.getAttribute('name') === 'primary-writing-mode' || meta.getAttribute('property') === 'primary-writing-mode',
  );
  const modeValue = (mode?.getAttribute('content') ?? mode?.textContent ?? '').trim().toLowerCase();
  if (modeValue === 'vertical-rl') return true;
  if (spine?.getAttribute('page-progression-direction')?.toLowerCase() !== 'rtl') return false;
  const stylesheets = items.filter((item) => item.mediaType === 'text/css').slice(0, VERTICAL_CSS_FILES);
  for (const { path } of stylesheets) {
    const css = (await zip.text(path).catch(() => undefined)) ?? '';
    if (VERTICAL_RL.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))) return true;
  }
  return false;
}

/** The ids on a file's <html> and <body> tags, found by a text search so the file is not parsed. */
function rootIds(text: string): Set<string> {
  const ids = new Set<string>();
  for (const [tag] of text.matchAll(ROOT_TAG)) {
    const match = ID_ATTR.exec(tag);
    const id = match?.[1] ?? match?.[2] ?? match?.[3];
    if (id) ids.add(id);
  }
  return ids;
}

/** The text from its first "<" on, which drops a byte-order mark and any stray text before the markup. */
function fromFirstTag(text: string): string {
  const start = text.indexOf('<');
  return start < 0 ? '' : text.slice(start);
}

function hasParserError(doc: Document): boolean {
  return doc.getElementsByTagNameNS('*', 'parsererror').length > 0;
}

/** Parse as XML, then once more with each bare "&" escaped; null when neither is well-formed. */
function tryXml(text: string, type: 'application/xml' | 'application/xhtml+xml'): Document | null {
  const doc = new DOMParser().parseFromString(text, type);
  if (!hasParserError(doc)) return doc;
  const repaired = text.replace(BARE_AMP, '&amp;');
  if (repaired === text) return null;
  const again = new DOMParser().parseFromString(repaired, type);
  return hasParserError(again) ? null : again;
}

function parseXml(text: string, name: string): Document {
  const doc = tryXml(fromFirstTag(text), 'application/xml');
  if (!doc) throw new Error(`Not an epub: ${name} is not well-formed XML`);
  return doc;
}

/** Parse as XHTML, or as HTML when the file is not well-formed. */
function parseMarkup(text: string): Document {
  const markup = fromFirstTag(text);
  return tryXml(markup, 'application/xhtml+xml') ?? new DOMParser().parseFromString(markup, 'text/html');
}

async function markupFile(zip: Zip, path: string): Promise<Document | undefined> {
  const text = await zip.text(path);
  return text === undefined ? undefined : parseMarkup(text);
}

function label(el: Element | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

type Locate = (href: string) => BookLocation | null;

/** The EPUB 3 nav document's toc list. */
function navToc(doc: Document, locate: Locate): TocItem[] {
  const navs = all(doc, 'nav');
  const isToc = (nav: Element) =>
    (nav.getAttributeNS(OPS, 'type') ?? nav.getAttribute('epub:type') ?? '').split(/\s+/).includes('toc');
  const nav = navs.find(isToc) ?? navs[0];
  const list = nav && first(nav, 'ol');
  return list ? navList(list, locate) : [];
}

function navList(list: Element, locate: Locate): TocItem[] {
  return childrenNamed(list, 'li').flatMap((li) => {
    const link = childrenNamed(li, 'a')[0] ?? childrenNamed(li, 'span')[0];
    const href = link?.getAttribute('href');
    const sublist = childrenNamed(li, 'ol')[0];
    const children = sublist ? navList(sublist, locate) : [];
    const text = label(link);
    if (!text && children.length === 0) return [];
    return [{ label: text, location: href ? locate(href) : null, children }];
  });
}

/** The sections that table-of-contents entries point into with a fragment. */
function fragmentSections(items: TocItem[]): number[] {
  return items.flatMap((item) => [
    ...(item.location?.fragment ? [item.location.sectionIndex] : []),
    ...fragmentSections(item.children),
  ]);
}

/** A section with at most this many characters of text, not counting spaces, and no picture holds only a title. */
const TITLE_ONLY_CHARS = 100;
/** How many sections a title page may lie before the text it stands for. */
const TITLE_PAGE_REACH = 30;
const PICTURE_TAG = /<(?:[\w.-]+:)?(?:img|image|svg|video|object)\b/i;

/** A file's markup from its <body> tag on (all of it when there is none), without scripts and styles. */
function bodyMarkup(markup: string): string {
  const bodyAt = markup.search(/<(?:[\w.-]+:)?body\b/i);
  return (bodyAt < 0 ? markup : markup.slice(bodyAt)).replace(/<(script|style|head)\b[\s\S]*?<\/\1\s*>/gi, '');
}

/** The characters of text in a piece of markup, not counting spaces; an entity counts as one. */
function textLength(markup: string): number {
  return markup.replace(/<[^>]*>?/g, '').replace(/&[^;\s]{1,10};/g, '.').replace(/\s+/gu, '').length;
}

/**
 * Whether the start of a section file, as markup, holds only a title: little
 * text and no picture. A file longer than the part read has more text than that.
 */
function isTitleOnly(markup: string): boolean {
  const body = bodyMarkup(markup);
  return !PICTURE_TAG.test(body) && textLength(body) <= TITLE_ONLY_CHARS;
}

/**
 * Whether the start of a section file has running text before the element
 * with the given id: more than TITLE_ONLY_CHARS characters, so more than a
 * heading. When the id is not in the part read, everything read comes before it.
 */
function hasTextBefore(markup: string, id: string): boolean {
  const body = bodyMarkup(markup);
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const at = body.search(new RegExp(`<[^>]*\\sid\\s*=\\s*["']?${escaped}["'\\s/>]`));
  return textLength(at < 0 ? body : body.slice(0, at)) > TITLE_ONLY_CHARS;
}

/**
 * Contents entries that point at a page holding only a chapter's title, with
 * the chapter's text in a later section, moved to where that text starts.
 *
 * An entry is moved when: it points at the top of a section (no fragment);
 * the next entry in reading order points into a later section with a
 * fragment, so that section's top is not claimed by another entry and holds
 * text that comes before the next entry's place; that section is at most
 * TITLE_PAGE_REACH sections on; the entry's section and every section between
 * are title-only (see isTitleOnly); no entry points into a section between;
 * and that section has running text before the next entry's element (see
 * hasTextBefore), so its top is the rest of a chapter, not the next entry's
 * own heading. The entry then leads to the top of the next entry's section.
 * Some converters (calibre splitting a Kindle book, for example) leave a
 * title page for chapter 1 and run chapters 1 to 5 together in one file;
 * a "Part One" divider page followed by a chapter whose id is on its
 * heading stays where it is. `head` gives the start of a section's file.
 */
async function skipTitlePages(toc: TocItem[], head: (index: number) => Promise<string>): Promise<TocItem[]> {
  const entries = flatten(toc).filter((item) => item.location !== null);
  const targeted = new Set(entries.map((item) => item.location!.sectionIndex));
  const moved = new Map<TocItem, BookLocation>();
  for (const [i, item] of entries.entries()) {
    const at = item.location!;
    const next = entries[i + 1]?.location;
    if (at.fragment !== null || !next || next.fragment === null) continue;
    const reach = next.sectionIndex - at.sectionIndex;
    if (reach < 1 || reach > TITLE_PAGE_REACH) continue;
    const between = Array.from({ length: reach - 1 }, (_, k) => at.sectionIndex + 1 + k);
    if (between.some((index) => targeted.has(index))) continue;
    const landingTopClaimed = entries.some((other) => other.location!.sectionIndex === next.sectionIndex && other.location!.fragment === null);
    if (landingTopClaimed) continue;
    const titleOnly = await Promise.all([at.sectionIndex, ...between].map(async (index) => isTitleOnly(await head(index))));
    if (!titleOnly.every(Boolean) || !hasTextBefore(await head(next.sectionIndex), next.fragment)) continue;
    moved.set(item, { sectionIndex: next.sectionIndex, fragment: null });
  }
  if (moved.size === 0) return toc;
  const rebuild = (items: TocItem[]): TocItem[] =>
    items.map((item) => ({ label: item.label, location: moved.get(item) ?? item.location, children: rebuild(item.children) }));
  return rebuild(toc);
}

/**
 * The contents with each entry that names a contents page ("Contents", "SISÄLTÖ:") and has no entries under it
 * replaced by the entries that page lists, where `read` finds them; an entry whose page lists none stays.
 */
async function withContentsFromText(toc: TocItem[], read: (at: BookLocation) => Promise<TocItem[]>): Promise<TocItem[]> {
  const out: TocItem[] = [];
  for (const item of toc) {
    const listed = item.location && item.children.length === 0 && namesContents(item.label) ? await read(item.location) : [];
    if (listed.length > 0) out.push(...listed);
    else out.push({ ...item, children: await withContentsFromText(item.children, read) });
  }
  return out;
}

/** Every entry, parents before their children, in reading order. */
function flatten(items: TocItem[]): TocItem[] {
  return items.flatMap((item) => [item, ...flatten(item.children)]);
}

function mapLocations(items: TocItem[], change: (location: BookLocation) => BookLocation): TocItem[] {
  return items.map((item) => ({
    label: item.label,
    location: item.location && change(item.location),
    children: mapLocations(item.children, change),
  }));
}

/**
 * The EPUB 2 NCX navMap. Names are matched in any case and child navPoints
 * are looked for at any depth, because an NCX that only parsed as HTML has
 * lower-case names and later navPoints nested inside the unclosed <content>.
 */
function ncxToc(doc: Document, locate: Locate): TocItem[] {
  const navMap = Array.from(doc.getElementsByTagName('*')).find((el) => named(el, 'navMap'));
  return navMap ? navPoints(navMap, locate) : [];
}

function navPoints(parent: Element, locate: Locate): TocItem[] {
  return nearest(parent, 'navPoint').map((point) => {
    const navLabel = childrenNamed(point, 'navLabel')[0];
    const src = childrenNamed(point, 'content')[0]?.getAttribute('src');
    return {
      label: label(navLabel && first(navLabel, 'text')),
      location: src ? locate(src) : null,
      children: navPoints(point, locate),
    };
  });
}
