import { unzipSync } from 'fflate';
import type { Book, BookLocation, Section, TocItem } from '../types';
import { hasScheme, resolvePath, splitHref } from './paths';
import { blockTexts, cleanCss, sanitizeBody } from './sanitize';

const XLINK = 'http://www.w3.org/1999/xlink';
const OPS = 'http://www.idpf.org/2007/ops';

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif',
};

interface ManifestItem {
  path: string;
  mediaType: string;
  properties: string[];
}

/** The zip's entries, found by exact name or, failing that, case-insensitively. */
class Archive {
  private readonly files: Map<string, Uint8Array>;
  private readonly lowerCase = new Map<string, string>();

  constructor(files: Record<string, Uint8Array>) {
    this.files = new Map(Object.entries(files));
    for (const name of this.files.keys()) {
      if (!this.lowerCase.has(name.toLowerCase())) this.lowerCase.set(name.toLowerCase(), name);
    }
  }

  /** The entry name that `path` refers to, or undefined. */
  key(path: string): string | undefined {
    return this.files.has(path) ? path : this.lowerCase.get(path.toLowerCase());
  }

  bytes(path: string): Uint8Array | undefined {
    const key = this.key(path);
    return key === undefined ? undefined : this.files.get(key);
  }

  text(path: string): string | undefined {
    const bytes = this.bytes(path);
    return bytes && new TextDecoder().decode(bytes);
  }
}

/** Open an epub. Rejects with an Error when the data is not a readable epub. */
export async function openEpub(data: Blob | ArrayBuffer | Uint8Array): Promise<Book> {
  const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : new Uint8Array(data);
  let zip: Archive;
  try {
    zip = new Archive(unzipSync(bytes));
  } catch {
    throw new Error('Not an epub: the file is not a zip archive');
  }

  const container = zip.text('META-INF/container.xml');
  if (container === undefined) throw new Error('Not an epub: META-INF/container.xml is missing');
  const rootfile = first(parseXml(container, 'container.xml'), 'rootfile')?.getAttribute('full-path');
  const opfPath = rootfile ? zip.key(resolvePath('', rootfile)) : undefined;
  if (opfPath === undefined) throw new Error('Not an epub: the package (OPF) file is missing');
  const opf = parseXml(zip.text(opfPath) ?? '', opfPath);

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
  const sectionIndexes = new Map(sectionPaths.map((path, index) => [path, index]));

  /** Where `href`, found in the file `base`, leads in the spine. */
  const locate = (base: string, href: string): BookLocation | null => {
    if (hasScheme(href)) return null;
    const { path, fragment } = splitHref(href);
    const target = path ? zip.key(resolvePath(base, path)) : base;
    const sectionIndex = target === undefined ? undefined : sectionIndexes.get(target);
    return sectionIndex === undefined ? null : { sectionIndex, fragment };
  };

  const items = [...manifest.values()];
  const nav = items.find((item) => item.properties.includes('nav'));
  const ncx = manifest.get(spine?.getAttribute('toc') ?? '')
    ?? items.find((item) => item.mediaType === 'application/x-dtbncx+xml');
  const navText = nav && zip.text(nav.path);
  const ncxText = ncx && zip.text(ncx.path);
  let toc = nav && navText !== undefined
    ? navToc(parseMarkup(navText), (href) => locate(nav.path, href))
    : [];
  if (toc.length === 0 && ncx && ncxText !== undefined) {
    toc = ncxToc(parseMarkup(ncxText), (href) => locate(ncx.path, href));
  }

  const metadata = first(opf, 'metadata') ?? opf;
  const language = first(metadata, 'language')?.textContent?.trim().split(/[-_]/)[0]?.toLowerCase();

  const blobUrls = new Map<string, string>();
  /** A blob URL for the image `href` found in `base`, or undefined when it is not in the zip. */
  const imageUrl = (base: string, href: string): string | undefined => {
    if (hasScheme(href)) return undefined;
    const key = zip.key(resolvePath(base, splitHref(href).path));
    const bytes = key === undefined ? undefined : zip.bytes(key);
    if (key === undefined || bytes === undefined) return undefined;
    let url = blobUrls.get(key);
    if (url === undefined) {
      const type = mediaTypes.get(key) || IMAGE_TYPES[key.split('.').pop()?.toLowerCase() ?? ''] || '';
      url = URL.createObjectURL(new Blob([bytes.slice()], { type }));
      blobUrls.set(key, url);
    }
    return url;
  };

  const load = (index: number): { path: string; doc: Document } => {
    const path = sectionPaths[index];
    if (path === undefined) throw new RangeError(`No section ${index}`);
    return { path, doc: parseMarkup(zip.text(path) ?? '') };
  };

  return {
    title: first(metadata, 'title')?.textContent?.trim() || 'Untitled',
    author: first(metadata, 'creator')?.textContent?.trim() ?? '',
    language: language || null,
    toc,
    sectionCount: sectionPaths.length,

    async section(index: number): Promise<Section> {
      const { path, doc } = load(index);
      for (const el of Array.from(doc.querySelectorAll('[srcset]'))) el.removeAttribute('srcset');
      for (const img of all(doc, 'img')) {
        const src = img.getAttribute('src');
        if (src === null || /^data:/i.test(src)) continue;
        const url = imageUrl(path, src);
        if (url) img.setAttribute('src', url);
        else img.removeAttribute('src');
      }
      for (const image of all(doc, 'image')) {
        const href = image.getAttributeNS(XLINK, 'href') ?? image.getAttribute('href');
        image.removeAttributeNS(XLINK, 'href');
        image.removeAttribute('href');
        const url = href === null ? undefined : imageUrl(path, href);
        if (url) image.setAttribute('href', url);
      }

      const css: string[] = [];
      for (const el of Array.from(first(doc, 'head')?.children ?? [])) {
        const rel = (el.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
        const href = el.getAttribute('href');
        if (el.localName === 'style') css.push(el.textContent ?? '');
        else if (el.localName === 'link' && rel.includes('stylesheet') && href && !hasScheme(href)) {
          css.push(zip.text(resolvePath(path, splitHref(href).path)) ?? '');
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
    },

    async textBlocks(index: number): Promise<string[]> {
      const { doc } = load(index);
      return blockTexts(first(doc, 'body') ?? doc.documentElement);
    },

    resolve(href: string, fromSection: number): BookLocation | null {
      const base = sectionPaths[fromSection];
      return base === undefined ? null : locate(base, href);
    },

    close(): void {
      for (const url of blobUrls.values()) URL.revokeObjectURL(url);
      blobUrls.clear();
    },
  };
}

function all(root: Document | Element, localName: string): Element[] {
  return Array.from(root.getElementsByTagNameNS('*', localName));
}

function first(root: Document | Element, localName: string): Element | undefined {
  return root.getElementsByTagNameNS('*', localName)[0];
}

function childrenNamed(parent: Element, localName: string): Element[] {
  return Array.from(parent.children).filter((child) => child.localName === localName);
}

function hasParserError(doc: Document): boolean {
  return doc.getElementsByTagNameNS('*', 'parsererror').length > 0;
}

function parseXml(text: string, name: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (hasParserError(doc)) throw new Error(`Not an epub: ${name} is not well-formed XML`);
  return doc;
}

/** Parse as XHTML, or as HTML when the file is not well-formed. */
function parseMarkup(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xhtml+xml');
  return hasParserError(doc) ? new DOMParser().parseFromString(text, 'text/html') : doc;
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

/** The EPUB 2 NCX navMap. */
function ncxToc(doc: Document, locate: Locate): TocItem[] {
  const navMap = first(doc, 'navMap');
  return navMap ? navPoints(navMap, locate) : [];
}

function navPoints(parent: Element, locate: Locate): TocItem[] {
  return childrenNamed(parent, 'navPoint').map((point) => {
    const navLabel = childrenNamed(point, 'navLabel')[0];
    const src = childrenNamed(point, 'content')[0]?.getAttribute('src');
    return {
      label: label(navLabel && first(navLabel, 'text')),
      location: src ? locate(src) : null,
      children: navPoints(point, locate),
    };
  });
}
