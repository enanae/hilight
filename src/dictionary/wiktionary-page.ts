/**
 * Reading a language's entry from a whole Wiktionary page, through the
 * MediaWiki API. Used when the definition endpoint has no entry for the
 * language although the page may have one.
 */
import { isRecord, type Section } from './wiktionary';

const API = 'https://en.wiktionary.org/w/api.php';

/** The headings under which a page lists definitions. Letter, Kanji readings and the like are left out. */
const PARTS_OF_SPEECH = new Set([
  'Noun',
  'Verb',
  'Adjective',
  'Adverb',
  'Pronoun',
  'Preposition',
  'Postposition',
  'Conjunction',
  'Article',
  'Determiner',
  'Interjection',
  'Particle',
  'Numeral',
  'Proper noun',
  'Contraction',
  'Classifier',
  'Counter',
  'Adnominal',
  // Korean sound and manner words (살금살금 "stealthily"), which Wiktionary heads Ideophone.
  'Ideophone',
  // Finnish tullut, voinut: "past active participle of tulla" is all their page says (root-cause check, 14 Dec 2026).
  'Participle',
  'Predicative',
  'Kanji',
  'Definitions',
]);

/** The heading of the last section on a page whose other languages were moved to subpages. */
const SPLIT_PAGE_FOOTER = 'More languages';

function parseUrl(params: Record<string, string>): string {
  return `${API}?${new URLSearchParams({ ...params, format: 'json', origin: '*' })}`;
}

/** The URL listing a page's sections. */
export function pageSectionsUrl(page: string): string {
  return parseUrl({ action: 'parse', page, prop: 'sections', redirects: '1' });
}

/** The URL of one section's HTML. */
export function sectionTextUrl(page: string, index: string): string {
  return parseUrl({ action: 'parse', page, section: index, prop: 'text', redirects: '1' });
}

/** The URL listing the subpages that hold a split page's other languages, such as "a/languages M to Z". */
export function subpagesUrl(word: string): string {
  return parseUrl({ action: 'query', list: 'allpages', apnamespace: '0', apprefix: `${word}/languages ` });
}

/** The level-2 sections of a sections answer; empty for an error answer such as a missing page. */
function topSections(data: unknown): { index: string; line: string }[] {
  if (!isRecord(data) || !isRecord(data.parse) || !Array.isArray(data.parse.sections)) return [];
  return data.parse.sections.flatMap((s) =>
    isRecord(s) && s.level === '2' && typeof s.line === 'string' && typeof s.index === 'string'
      ? [{ index: s.index, line: s.line }]
      : [],
  );
}

/** The index of the section headed by the language name, or by the first of several names that the page has; null when none. */
export function languageSectionIndex(data: unknown, languageName: string | readonly string[]): string | null {
  const sections = topSections(data);
  for (const name of typeof languageName === 'string' ? [languageName] : languageName) {
    const index = sections.find((s) => s.line === name && s.index !== '')?.index;
    if (index) return index;
  }
  return null;
}

/** Whether the page keeps most of its languages on subpages (Wiktionary does this for very long pages such as "a"). */
export function isSplitPage(data: unknown): boolean {
  return topSections(data).some((s) => s.line === SPLIT_PAGE_FOOTER);
}

/** The subpage whose alphabetical range ("languages A to L") covers the language name, from a subpages answer. */
export function subpageFor(data: unknown, word: string, languageName: string): string | null {
  if (!isRecord(data) || !isRecord(data.query) || !Array.isArray(data.query.allpages)) return null;
  const name = languageName.toUpperCase();
  const prefix = `${word}/languages `;
  for (const page of data.query.allpages) {
    if (!isRecord(page) || typeof page.title !== 'string' || !page.title.startsWith(prefix)) continue;
    const range = /^(\S+) to (\S+)$/.exec(page.title.slice(prefix.length));
    if (!range) continue;
    const from = (range[1] ?? '').toUpperCase();
    const to = (range[2] ?? '').toUpperCase();
    if (name >= from && name.slice(0, to.length) <= to) return page.title;
  }
  return null;
}

/** The text of a heading (a bare h2 to h6, or the div.mw-heading that wraps one), or null for any other element. */
function headingText(element: Element): string | null {
  if (/^H[2-6]$/.test(element.tagName)) return element.textContent?.trim() ?? '';
  if (element.classList.contains('mw-heading')) return element.querySelector('h2, h3, h4, h5, h6')?.textContent?.trim() ?? '';
  return null;
}

/** Links of a definition to its own page: the forms of this page's word it is about (Arabic أَنِكْ, أُنَكْ). */
export const OWN_FORM_LINKS = 'a.mw-selflink, a.mw-selflink-fragment, strong.selflink';

/**
 * A definition's HTML without its quotations and examples (nested lists) and without embedded CSS. The forms of
 * this page's word that its nested lists name ("inflection of نَاكَ:", then أَنِكْ and أُنَكْ) are kept in an empty
 * element's data-own-forms, without text, so that a word printed with its vowels can still be told from them (see
 * arabic-vowels.ts).
 */
function definitionHtml(item: Element): string {
  const copy = item.cloneNode(true) as Element;
  const nestedForms = [...copy.querySelectorAll('ol, ul')].flatMap((list) => [...list.querySelectorAll(OWN_FORM_LINKS)].map((a) => a.textContent?.trim() ?? ''));
  for (const el of copy.querySelectorAll('ul, ol, dl, style, script, link')) el.remove();
  const forms = nestedForms.filter(Boolean);
  if (forms.length > 0) {
    const holder = copy.ownerDocument.createElement('span');
    holder.dataset.ownForms = forms.join('|');
    copy.append(holder);
  }
  return copy.innerHTML;
}

/** The labels a definition line may carry in place of a definition: "(Modern Standard Polish)", "(countable)". */
const LABEL_ONLY = '.usage-label-sense, .qualifier-content, .label-content, .ib-content, .ib-brac';

/** Whether a definition line holds only labels, or only a heading, over the senses nested under it. */
function isLabelsOver(item: Element): boolean {
  const own = [...item.children].find((child) => child.tagName === 'OL');
  if (!own) return false;
  const copy = item.cloneNode(true) as Element;
  for (const el of copy.querySelectorAll(`ul, ol, dl, style, script, link, ${LABEL_ONLY}`)) el.remove();
  const text = (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
  // A heading over grouped senses: draw's "Senses relating to exerting force or pulling." over its senses of pulling,
  // tell's italic "Mental senses related to determining, reckoning, or perceiving" (English check, 17 Dec 2026: the
  // heading was all the panel showed of the verb).
  const heading = [...copy.querySelectorAll(`${GROUP_HEADING}, :scope > i`)].some((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim() === text);
  return !/\p{L}/u.test(text) || heading;
}

/** A description written in place of a definition: over nested senses it is their heading. */
const GROUP_HEADING = '.use-with-mention:not(.form-of-definition)';

/**
 * The definition lines of a list. A line that holds only labels stands over the senses nested under it: Polish
 * entries put every sense of ziemia under "(Modern Standard Polish)", then "(countable)" (sprint 2, 15 Dec 2026:
 * ziemia, głowa and sprawa showed no definition). Those senses are the definitions.
 */
function definitionItems(list: Element): Element[] {
  return [...list.children]
    .filter((li) => li.tagName === 'LI')
    .flatMap((li) => {
      const nested = [...li.children].find((child) => child.tagName === 'OL');
      if (!nested) return [li];
      if (isLabelsOver(li)) return definitionItems(nested);
      return isFormWithSenses(li) ? [li, ...definitionItems(nested)] : [li];
    });
}

/**
 * Whether a line names the word a form of another and gives its senses under it, as the definition endpoint gives them
 * too: Arabic أقل is "elative degree of قَلِيل:", then "fewer, less". Under "inflection of قَالَ:" stand only its forms.
 */
function isFormWithSenses(item: Element): boolean {
  const said = item.querySelector(':scope > .form-of-definition')?.textContent?.trim() ?? '';
  return said !== '' && !/^inflection of /u.test(said);
}

/**
 * Each section answer's parsed content, kept as long as the answer is. The pages of the most common words are the
 * largest: Chinese 一's section is 1.3 MB of HTML, 20,000 elements, a quarter of a second to parse on a phone, and one
 * look-up read the same answer up to three times (its definitions, its "see" boxes, the page it points to), each
 * parse holding up the screen (crash red team, 21 Dec 2026).
 */
const parsedSections = new WeakMap<object, Element | null>();

/**
 * Parts of a section that HiLight never reads, by their heading: lists of other words. On the pages of the most common
 * words they are most of the page (一: Compounds and Synonyms are 870 KB of its 1.3 MB).
 */
const UNREAD_PARTS = new Set(['Compounds', 'Synonyms', 'Antonyms', 'Hyponyms', 'Hypernyms', 'Coordinate terms', 'Derived terms', 'Related terms', 'Descendants', 'Translations', 'Anagrams', 'References']);

/** A heading in a section's HTML: its level and title, from the start of its wrapper (div.mw-heading) when it has one. */
const HEADING = /(<div class="mw-heading mw-heading\d"[^>]*>\s*)?<h([2-6])\b[^>]*>([\s\S]*?)<\/h\2>/gu;

/** The section's HTML without the parts it never reads (UNREAD_PARTS): each from its heading to the next heading of its level or higher. */
export function withoutUnreadParts(html: string): string {
  const headings = [...html.matchAll(HEADING)].map((m) => ({ at: m.index, level: Number(m[2]), title: m[3]!.replace(/<[^>]*>/gu, '').trim() }));
  let kept = '';
  let from = 0;
  for (const [i, heading] of headings.entries()) {
    if (heading.at < from || !UNREAD_PARTS.has(heading.title)) continue;
    const next = headings.slice(i + 1).find((later) => later.level <= heading.level);
    kept += html.slice(from, heading.at);
    from = next?.at ?? html.length;
  }
  return from === 0 ? html : kept + html.slice(from);
}

/** The parsed content of a section answer, or null for an error answer. Parsed once per answer. */
export function sectionRoot(data: unknown): Element | null {
  if (!isRecord(data) || !isRecord(data.parse) || !isRecord(data.parse.text)) return null;
  const text = data.parse.text;
  if (parsedSections.has(text)) return parsedSections.get(text)!;
  const html = text['*'];
  if (typeof html !== 'string') return null;
  const doc = new DOMParser().parseFromString(withoutUnreadParts(html), 'text/html');
  const root = doc.querySelector('.mw-parser-output') ?? doc.body;
  parsedSections.set(text, root);
  return root;
}

/**
 * A Chinese entry's Mandarin reading in its Pronunciation box: the tone-marked pinyin, then the same with numbers. Its
 * class names the forms it is the reading of: traditional and simplified (地), or one of them (還, whose simplified
 * form is 还).
 */
const MANDARIN_READING = 'span.pinyin-ts-form-of, span.pinyin-t-form-of, span.pinyin-s-form-of';

/** The tone-marked pinyin of a Mandarin reading box ("de, di (de5／de0, di5／di0)" is de and di), lower case. */
function mandarinReadings(box: Element): string[] {
  return [...box.querySelectorAll('a')].map((a) => (a.textContent ?? '').trim().normalize('NFC').toLowerCase()).filter((text) => text && !/\d/.test(text));
}

/** A heading that starts an entry with readings of its own: "Etymology 2", or "Pronunciation 2" under one etymology (還 huán, hái). */
const ENTRY_START = /^(Etymology|Pronunciation)( \d+)?$/;

/**
 * The elements that shape a section answer, in document order: headings, headwords and definition lists. They are
 * not all children of the page's root: a page whose HTML leaves an element open (the etymology tree on تمساح) has the
 * browser nest everything after it one level down, so the page is read in order, not by its top-level elements.
 * Lists inside a definition (quotations, forms) and anything in the contents box or a table are not part of it.
 */
const PAGE_PARTS = `div.mw-heading, h2, h3, h4, h5, h6, strong.headword, ol, ${MANDARIN_READING}`;

function pageParts(root: Element): Element[] {
  return [...root.querySelectorAll(PAGE_PARTS)].filter(
    (element) =>
      !element.closest('#toc') &&
      !(element.closest('table') && !element.matches(MANDARIN_READING)) &&
      !(element.tagName === 'OL' && element.parentElement?.closest('ol')) &&
      !(/^H[2-6]$/.test(element.tagName) && element.parentElement?.classList.contains('mw-heading')),
  );
}

/**
 * The parts of speech in a section answer's HTML. A part-of-speech heading is
 * followed by a headword line and an ordered list; each top-level item of the
 * first list is a definition. The headword is kept with its section.
 */
export function sectionsFromPageHtml(data: unknown): Section[] {
  const root = sectionRoot(data);
  if (!root) return [];

  const sections: Section[] = [];
  let partOfSpeech: string | null = null;
  let headword: string | undefined;
  // The Mandarin readings of the entry being read: each "Etymology N" or "Pronunciation N" starts one.
  let readings: string[] = [];
  for (const element of pageParts(root)) {
    const heading = headingText(element);
    if (heading !== null) {
      partOfSpeech = PARTS_OF_SPEECH.has(heading) ? heading : null;
      headword = undefined;
      if (ENTRY_START.test(heading)) readings = [];
    } else if (element.matches(MANDARIN_READING)) {
      readings = [...new Set([...readings, ...mandarinReadings(element)])];
    } else if (partOfSpeech && element.tagName === 'OL') {
      const definitions = definitionItems(element).map(definitionHtml);
      if (definitions.length > 0) sections.push({ partOfSpeech, definitions, ...(headword && { headword }), ...(readings.length > 0 && { readings }) });
      partOfSpeech = null;
    } else if (partOfSpeech && headword === undefined && element.tagName === 'STRONG') {
      headword = element.textContent?.trim() || undefined;
    }
  }
  return sections;
}
