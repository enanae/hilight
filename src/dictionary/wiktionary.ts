import { isMadeFromVerb } from './arabic-word-class';
import { lettersLast } from './letter-names';
import { readableGloss } from '../text/cedict-wording';
import { onlyPointsToWords } from './meanings';
import { oneWordForm, withoutMarks } from '../text/word-key';
import { descriptionOf } from '../languages/all';
import { needsLanguagePack } from '../languages/words';
import type { Definition, DictionaryEntry } from '../types';

/**
 * The most definitions an entry keeps, against a page of hundreds. Every sense up to it is kept, whatever its word
 * class: a sense left out cannot be chosen for the sentence or picked in the Define tab (pas "not" came fourth, 被 "by"
 * after "quilt"). Cards show fewer (card-parts.tsx, SHOWN_SENSES).
 */
const MAX_TOTAL = 40;

/** Wiktionary's English name for each of the app's languages: the heading of its entries on a page, and the `language` of its entries under "other" in a definition response. */
export const nameOnWiktionary = (language: string): string | undefined => descriptionOf(language)?.definitions?.nameOnWiktionary;

/** The sister written standard whose entry is read when the language has none (Nynorsk for Norwegian). It comes from the same answer, so it costs no extra request. */
function sisterOf(language: string): { code: string; name: string } | null {
  const sister = descriptionOf(language)?.definitions?.secondNameOnWiktionary;
  return typeof sister === 'object' ? sister : null;
}

/** The headings a language's entry may sit under on a page, its own first: Norwegian Bokmål, then Norwegian Nynorsk. */
export function sectionNames(language: string): string[] {
  const name = nameOnWiktionary(language);
  const sister = sisterOf(language);
  return name ? [name, ...(sister ? [sister.name] : [])] : [];
}

/** One part of speech in a language's entry. */
export interface Section {
  partOfSpeech: string;
  /** Definitions as HTML. */
  definitions: string[];
  /** The headword as the page prints it (Arabic with its vowels: فَرَس, فَرَسَ); only read from the page itself. */
  headword?: string;
  /**
   * How the entry is read in Mandarin, tone-marked pinyin as its Pronunciation gives it ("dì"; "de", "di"), when the
   * page has several entries with readings of their own; only read from the page itself.
   */
  readings?: string[];
}

/** The URL of the English Wiktionary definition endpoint; it answers for words of every language. */
export function wiktionaryUrl(word: string): string {
  return `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`;
}

/** The word's page on the English Wiktionary, at the language's section when the app knows its name there. */
export function wiktionaryPageUrl(word: string, language: string): string {
  const name = nameOnWiktionary(language);
  const section = name ? `#${encodeURIComponent(name.replaceAll(' ', '_'))}` : '';
  return `https://en.wiktionary.org/wiki/${encodeURIComponent(word.replaceAll(' ', '_'))}${section}`;
}

/** The word's page on Simple English Wiktionary. */
export function simpleWiktionaryPageUrl(word: string): string {
  return `https://simple.wiktionary.org/wiki/${encodeURIComponent(word.replaceAll(' ', '_'))}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSection(value: unknown): Section | null {
  if (!isRecord(value)) return null;
  const definitions = Array.isArray(value.definitions)
    ? value.definitions.flatMap((d) =>
        isRecord(d) && typeof d.definition === 'string' && d.definition ? [d.definition] : [],
      )
    : [];
  const partOfSpeech = typeof value.partOfSpeech === 'string' ? value.partOfSpeech : '';
  return { partOfSpeech, definitions };
}

/** The name the definition endpoint gives a section of signs and codes that belong to no one language. */
const TRANSLINGUAL = 'Translingual';

/**
 * The sections of a definition response that belong to one language. The
 * response groups entries by the language code of the headword (the
 * definitions are in English); some languages come under "other" with a
 * language name. Never returns another language's entry, apart from a
 * sister standard's when the language has none (Nynorsk for Norwegian).
 */
export function sectionsFor(data: unknown, language: string): Section[] {
  const own = sectionsOfCode(data, language);
  if (own.length > 0) return own;
  const sister = sisterOf(language);
  return sister ? sectionsOfCode(data, sister.code, sister.name) : [];
}

/** The sections filed under one language code, or under "other" with the language's name. */
function sectionsOfCode(data: unknown, code: string, languageName = nameOnWiktionary(code)): Section[] {
  if (!isRecord(data)) return [];
  const own = data[code];
  // The endpoint files a page's Translingual section (ISO codes, symbols: "ISO 639-3 language code for Chitwania
  // Tharu" for "the") under the first language, often English: it is no entry of the word in that language.
  const inLanguage = Array.isArray(own) ? own.filter((s) => !(isRecord(s) && s.language === TRANSLINGUAL)) : [];
  if (inLanguage.length > 0) {
    return inLanguage.flatMap((s) => toSection(s) ?? []);
  }
  const other = data.other;
  if (languageName && Array.isArray(other)) {
    return other.flatMap((s) => (isRecord(s) && s.language === languageName ? (toSection(s) ?? []) : []));
  }
  return [];
}

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

/** Section titles that name no part of speech; some Chinese entries are titled "Definitions". */
const UNINFORMATIVE_LABELS = new Set(['Definitions', 'Definition']);

/** The part of speech to show for a section title: empty when the title names none. */
export function partOfSpeechLabel(title: string): string {
  return UNINFORMATIVE_LABELS.has(title) ? '' : title;
}

/** One definition as the entry reads it. */
interface Line {
  text: string;
  formOf: boolean;
  /** What a form-of line says the word means, in words of its own beside the form ("to him, for him" for le); '' when it says nothing more. */
  gloss: string;
  /** The word a form-of line names, as the page to look up: "فخر" for "inflection of فَخَرَ". */
  lemma: string | null;
  /** How many definitions are nested in this one; the endpoint lists each of them again after it. */
  nested: number;
  /** The labels before or in the line, without their brackets: "chiefly Mandarin", "with accusative", "colloquial". */
  labels: string[];
  /** Whether the line had a label at all: the definition endpoint keeps the label's place but not its words. */
  qualified: boolean;
  /** Whether the line is a description of the word's use in place of a gloss (DESCRIPTION). */
  describes: boolean;
}

/**
 * The page a form-of link leads to when its title is the link text without accents or vowel marks (فَخَرَ leads to
 * فخر); the link text otherwise. Both sides are compared without marks: a page name keeps the marks that make a letter
 * of its own, as Arabic hamza and madda do (أَرَادَ leads to أراد, آخَر to آخر), which a plain strip would take off
 * the link text alone (first-page check, 8 Dec 2026: every Arabic dictionary form with أ or آ had no definitions).
 */
function linkedWord(link: Element): string | null {
  const text = link.textContent?.trim() ?? '';
  const title = link.getAttribute('title')?.trim() ?? '';
  return (title !== '' && withoutMarks(title) === withoutMarks(text) ? title : text) || null;
}

/**
 * Editors' notes inside a definition: "(Should we delete this sense?)" from
 * {{rfd-sense}}, the requests for verification and cleanup, rendered as a
 * maintenance line or box.
 */
const MAINTENANCE_NOTES = '.maintenance-line, .maintenance-box';

/**
 * What Wiktionary's label templates make: {{lb}} ("(chiefly Mandarin, …)", "(colloquial)"), {{q}} and {{+obj}}
 * ("[with accusative]"). They say where or how a sense is used, not what it means.
 */
const LABELS = '.usage-label-sense, .ib-content, .qualifier-content, .object-usage-tag';

/**
 * A description in place of a gloss, from {{n-g}}: "The most common adverb of negation in French, typically translating
 * into English as not" (pas) is a definition; "referring to physical place" over nested senses (là) is a heading.
 */
const DESCRIPTION = '.use-with-mention:not(.form-of-definition)';

/** A reference under the senses ("↑ 1868, A. Brachet, An etymological dictionary …"), which the endpoint lists as one. */
const REFERENCE = '.mw-reference-text, .mw-cite-backlink';

/** The element holding a whole "[with … ]" usage note around an object tag that carries no template id of its own. */
function objectBracketAround(el: Element, body: HTMLElement): Element | null {
  if (!el.matches('.object-usage-tag')) return null;
  for (let at = el.parentElement; at && at !== body; at = at.parentElement) {
    const text = (at.textContent ?? '').trim();
    if (text.startsWith('[') && text.endsWith(']')) return at;
  }
  return null;
}

/** What a usage note's template leaves behind once its tag is gone: empty brackets ("(+ )", "[ ]"). */
export function withoutEmptyNotes(text: string): string {
  return text
    .replace(/\s*\(\s*\+?\s*\)|\s*\[\s*\]/gu, '')
    .replace(/\s+([,;.])/gu, '$1')
    .replace(/[\s,;]+$/u, '')
    .trim();
}

/**
 * The labels of a definition, taken out of it: each label element with everything its template made (Parsoid marks a
 * template's output with one `about` id, which takes the brackets and "with" of "[with accusative]" too).
 */
function takeLabels(body: HTMLElement): string[] {
  const labels: string[] = [];
  for (const el of body.querySelectorAll(LABELS)) {
    if (!el.isConnected) continue;
    // {{+obj}} nested inside another element's output ("[with de (+ infinitive) ‘to do something’]", tratar) marks only
    // its tag: the whole bracket goes, not just "infinitive", which left "[with de (+ ) …]" (Ane, 10 Dec).
    const wrapper = el.getAttribute('about') ? null : objectBracketAround(el, body);
    const about = (wrapper ?? el).getAttribute('about');
    const own = about ? [...body.querySelectorAll('[about]')].filter((part) => part.getAttribute('about') === about) : [wrapper ?? el];
    const text = bare(own.map((part) => part.textContent ?? '').join('').replace(/^[\s([]+|[\s)\]]+$/gu, ''));
    if (text) labels.push(text);
    for (const part of own) part.remove();
  }
  // Brackets a label template left behind outside its marked parts.
  for (const el of body.querySelectorAll('.ib-brac, .qualifier-brac, .label-brac')) el.remove();
  return labels;
}

/**
 * A definition line cut before each label that follows words of its own and a comma or semicolon: "(transitive) to put (cause to assume a
 * specified state), (reflexive) to become, to get" is two lines, each with its label. A line with senses nested in it
 * is left whole.
 */
export function splitAtLaterLabels(html: string): string[] {
  if (!html.includes('usage-label-sense')) return [html];
  const { body } = parseHtml(html);
  if (body.querySelector('li')) return [html];
  const cuts = [...body.querySelectorAll('.usage-label-sense')].filter((label) => {
    const range = body.ownerDocument.createRange();
    range.setStart(body, 0);
    range.setEndBefore(label);
    const before = range.cloneContents();
    for (const el of before.querySelectorAll(`${LABELS}, .ib-brac, .qualifier-brac, .label-brac`)) el.remove();
    // Words, then a comma or semicolon: the label starts a sense of its own ("【止まる】 (of a bird) to perch" is one).
    return /\p{L}.*[,;]\s*$/su.test(before.textContent ?? '');
  });
  if (cuts.length === 0) return [html];
  const parts: string[] = [];
  let from: Node | null = null;
  for (const cut of [...cuts, null]) {
    const range = body.ownerDocument.createRange();
    if (from) range.setStartBefore(from);
    else range.setStart(body, 0);
    if (cut) range.setEndBefore(cut);
    else range.setEnd(body, body.childNodes.length);
    const holder = body.ownerDocument.createElement('div');
    holder.append(range.cloneContents());
    // The comma or semicolon that joined the two parts belongs to neither.
    parts.push(holder.innerHTML.replace(/[\s,;]+$/u, ''));
    from = cut;
  }
  return parts;
}

/** An italic lead-in that says what the word goes with: "Chiefly preceded by", "Usually followed by", "Used with". */
const USE_LEAD_IN = /^(?:(?:chiefly|usually|often|mostly|especially|always) )?(?:(?:preceded|followed) by|used with)$/iu;

/**
 * Takes away a lead-in that says what the word goes with, and the words it names, up to its colon: least's line
 * "<i>Chiefly preceded by</i> <b>the</b>: superlative form of little: most little." showed only "Chiefly preceded by
 * the" (English check, 17 Dec 2026).
 */
function withoutUseLeadIn(body: HTMLElement): void {
  const first = body.firstElementChild;
  if (!first || first.tagName !== 'I' || !USE_LEAD_IN.test((first.textContent ?? '').trim())) return;
  if ((body.textContent ?? '').trim().indexOf((first.textContent ?? '').trim()) !== 0) return;
  const removed: ChildNode[] = [];
  for (let node: ChildNode | null = first; node; node = node.nextSibling) {
    removed.push(node);
    if (node.nodeType === 3 && (node.textContent ?? '').includes(':')) {
      const rest = (node.textContent ?? '').slice((node.textContent ?? '').indexOf(':') + 1);
      for (const gone of removed.slice(0, -1)) gone.remove();
      node.textContent = rest;
      return;
    }
    if (removed.length > 4) return;
  }
}

/**
 * The gender printed after a definition goes, where a noun's senses differ in it: Swedish värme was "heat, warmth (high
 * temperature) c", and "What is the c?" (first-visit interviews, 24 Dec 2026).
 */
function withoutLastGender(body: HTMLElement): void {
  if (body.querySelector(REFERENCE)) return;
  const last = [...body.querySelectorAll('.gender')].at(-1);
  if (last && (body.textContent ?? '').trimEnd().endsWith(last.textContent ?? '') && (last.textContent ?? '').trim() !== (body.textContent ?? '').trim()) last.remove();
}

/**
 * A definition's own text, without the definitions nested in it, editors' notes or labels. Wiktionary embeds <style>
 * elements in definitions; their CSS is not text.
 */
function readDefinition(html: string): Line {
  const { body } = parseHtml(html);
  const nested = body.querySelectorAll('li').length;
  for (const el of body.querySelectorAll(`ol, ul, style, script, ${MAINTENANCE_NOTES}`)) el.remove();
  withoutUseLeadIn(body);
  withoutLastGender(body);
  const reference = body.querySelector(REFERENCE) !== null;
  const qualified = body.querySelector(LABELS) !== null;
  const labels = takeLabels(body);
  // Over nested senses, a description alone is their heading, not a definition of its own.
  const heading = nested > 0 && [...body.querySelectorAll(DESCRIPTION)].some((el) => (el.textContent ?? '').trim() === (body.textContent ?? '').trim());
  const link = formOfLink(body);
  let text = reference || heading ? '' : withoutEmptyNotes(tidyDefinition((body.textContent ?? '').replace(/\s+/g, ' ').replace(/^[\s;,:]+/u, '').trim()));
  // "inflection of فَخَرَ (faḵara):" introduced the nested list.
  if (nested > 0) text = text.replace(/\s*:$/, '');
  const formOf = link !== null || body.querySelector('.form-of-definition') !== null;
  const describes = !formOf && text !== '' && [...body.querySelectorAll(DESCRIPTION)].some((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim() === text);
  return { text, formOf, gloss: formOf ? glossBeside(body, text, link) : '', lemma: link && linkedWord(link), nested, labels, qualified, describes };
}

/**
 * A pointer to a part of Wiktionary's page the app does not show: "river, especially a smaller river. See usage note."
 * (河; Ane, 17 Dec 2026). The reader has no usage note to see.
 */
export function withoutPointers(text: string): string {
  return text.replace(/\s*\(?\b(?:see|cf\.?) (?:the )?(?:usage|etymology|derivation) (?:notes?|section)(?: below| above)?\.?\)?/giu, '').trim();
}

/** A Chinese classifier list, "(Classifier: 條／条 m c; 道 m)", as Wiktionary's {{zh-mw}} prints it. */
const MEASURE_WORDS = /\(\s*Classifiers?\s*:\s*([^)]*)\)/gu;

/**
 * A Chinese definition's classifier list, made readable: only the measure words Mandarin uses ("m"), without the
 * dialect letters ("m c": Mandarin, Cantonese) that the page explains only on hover, under the name learners know
 * them by. "(Classifier: 條／条 m c; 道 m)" becomes "(measure words: 條／条, 道)"; a list with none for Mandarin goes
 * (河 and 地; Ane, 17 Dec 2026). Works on the text alone, so that definitions kept from before read the same.
 */
export function readableMeasureWords(text: string): string {
  return text.replace(MEASURE_WORDS, (_, inside: string) => {
    const kept: string[] = inside
      .split(';')
      .map((item) => {
        const dialects: string[] = item.match(/(?<=\s)[a-z]{1,2}(?=\s|$)/gu) ?? [];
        const words = item.replace(/(?<=\s)[a-z]{1,2}(?=\s|$)/gu, '').replace(/\s*[／/]\s*/gu, '／').replace(/\s+/g, ' ').trim();
        return { words, dialects };
      })
      .filter((item) => item.words && (item.dialects.length === 0 || item.dialects.includes('m')))
      .map((item) => item.words);
    return kept.length === 0 ? '' : `(${kept.length > 1 ? 'measure words' : 'measure word'}: ${kept.join(', ')})`;
  }).replace(/\s+([,;.])/gu, '$1').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Where a word came from, in square brackets inside a definition, as Wiktionary's name templates print it: "a female
 * given name from Old Spanish [in turn from Basque], variant of Jimena" (Ximena; 17 Dec 2026). It says nothing of what
 * the word means, and the reader cannot tell what the brackets are. Only a note that names a language or a people goes
 * ("[from Basque]", "[of Arabic origin]"); "to take [something] from [someone]" keeps its brackets.
 */
const ORIGIN_NOTE = /\s*\[(?:(?:in turn|ultimately|originally|itself|probably|possibly) )?(?:(?:(?:borrowed|derived) )?(?:from|via) (?:the )?\p{Lu}[^\]]*|of (?:the )?\p{Lu}[^\]]* origin|in turn [^\]]*)\]/gu;

/**
 * When the word had this meaning, or the number of a footnote, in square brackets: "[from 850]", "[since c. 2008]",
 * "[14th–19th c.]", "[note 1]" (readers, 25 Dec 2026). "[2,3-b]" in a chemical name and "[2.5 liters]" stay.
 */
const YEARS = String.raw`(?:(?:from|since|until|till|before|after|attested in) (?:the )?(?:(?:c\.|ca\.|circa|mid|late|early|at least)[\s-]*)*\d[^\]]*|[^\]]*\d(?:st|nd|rd|th)(?: (?:c\.|centur(?:y|ies)))[^\]]*)`;
const PERIOD_NOTE = new RegExp(String.raw`\s*\[(?:(?:first|chiefly) )?(?:note \d+|${YEARS})\]`, 'gu');

/**
 * How the word is built into a sentence, in square brackets, which never says what it means: what it is used with ("to
 * ask (for), request [with or ‘who is asked’, along with ‘for something’]", Finnish pyytää, 18 Dec 2026; "[+direct
 * object]", "[transitive or with con]") and its helping verb (Italian udire "to hear [auxiliary avere]", asked so in
 * Practice, 28 Dec 2026). The note may hold brackets of its own.
 */
const USE_NOTE = /\s*\[(?:\([^()]*\) )?(?:with\b|auxiliary |\+|(?:in)?transitive\b|reciprocal\b)(?:[^[\]]|\[[^\]]*\])*\]/gu;

/** Words of a bracket that says how or of what a word is used, which its synonyms leave out: "(of an animal …)", "(polite, …)". */
const USE_WORDS = String.raw`refers?|impl(?:y|ies|ying)|used|uses|formal|polite|plural|singular|case|clause|speaker|sentence|slang|derogatory|translated|connotation|when|if|only|not|e\.g|i\.e`;
const USE_OPENS = String.raw`of|in|on|for|from|with|before|after|always|also|as|both|either|or|someone|sometimes|often|usually|typically|chiefly|mainly|especially|esp|introduc\w+`;

/**
 * A long explanation in round brackets, after two or more English words that already say the same: "list, register,
 * roll (register or roll of paper consisting of an enumeration or compilation of a set of possible items)" (Russian
 * список, 28 Dec 2026). It explains the English words, which the reader knows. One word alone keeps its explanation,
 * which tells which of its meanings is meant ("party (a political group …)"), and so do a name ("Frankfurt, Frankfurt
 * am Main (the largest city in Hesse …)"), an example with its translation ("(word: translation)") and a note on use.
 */
const LONG_EXPLANATION = new RegExp(
  String.raw`(?=\s*\()(?<=(?:^|; )\p{Ll}[^;()]*, [^;()]*)\s*\((?!(?:${USE_OPENS})\b)(?![^:“"]*[:“"][^)]*\))(?!(?:[^()]|\([^()]*\))*\b(?:${USE_WORDS})\b)(?:[^()]|\([^()]*\)){41,}\)`,
  'gu',
);

/** Words that open a note on a word instead of its meaning, before a colon: "passive of", "used to express", "generally". */
const NOTE_WORDS = String.raw`of|in|also|genitive|sense|title|used|uses?|with|as|about|after|before|forms?|prefix|suffix|particle|followed|indicat\w*|express\w*|marks?|denotes|only|especially|generally|rare|very|short|lit|kind|type|name|someone|something|person|any|command|question|pronoun|marker|abbreviation|introduc\w*|that|which|who|nouns?|verbs?|female|feminine`;

/**
 * An English word explained after a colon, as nearly every definition on Wiktionary's Indonesian and Thai pages is:
 * "screen: surface on which pictures, electronic data, etc, may be displayed". Written with brackets, as the other
 * languages have it, the word panel sets the explanation smaller, and Practice can ask for "screen" (29 Dec 2026).
 * Where the words after the colon are the meaning, they stay: "hollow container: bowl, vessel, etc.", and Norwegian
 * "flamme opp: to flare up", which names a phrase.
 */
const EXPLAINED_AFTER_COLON = new RegExp(
  String.raw`^(?!.*\b(?:${NOTE_WORDS})\b[^:]*:)(?!(?!to )[^:]*: to )((?:to |an? |the )?[a-z][a-z'-]*(?: [a-z'-]+){0,3}(?:, [a-z'-]+(?: [a-z'-]+){0,3}){0,4}): (?!(?:to )?[^ ,;]+(?:[,;]|$))(?!(?:to )?[^ ,;]+ [^ ,;]+[,;].*\betc\b)([^:]{12,}?)\.?$`,
  'u',
);

/** What a small word is for, before the words that say what it means: Polish ponad "denotes location; above, over". */
const PURPOSE_NOTE = /^(?:denotes|introduces|used to (?:call|express|indicate|list|place|show)) [^;:]*[;:] (?!also\b|denotes|introduces|used\b)/u;

/** A definition without the notes in square brackets that do not say what the word means (ORIGIN_NOTE, PERIOD_NOTE, USE_NOTE). */
export function withoutNotes(text: string): string {
  return text.replace(ORIGIN_NOTE, '').replace(PERIOD_NOTE, '').replace(USE_NOTE, '').replace(/\s+([,;.])/gu, '$1').trim();
}

/** A definition's text without pointers to parts of the page it does not show, or notes, and with readable measure words. */
function tidyDefinition(text: string): string {
  return readableMeasureWords(withoutNotes(withoutPointers(text)));
}

/** What a word for a woman is beside the word for a man, after the words that say what it means: Spanish abuela "grandmother, female equivalent of abuelo". */
const FEMALE_NOTE = /(?<=\p{L}.*)[,;] (?:female|feminine) equivalent of \S+$/u;

/** A definition's text as the app shows it: tidied, with EXPLAINED_AFTER_COLON in brackets, and without LONG_EXPLANATION, PURPOSE_NOTE or FEMALE_NOTE. */
export function readableDefinition(text: string): string {
  return tidyDefinition(text).replace(EXPLAINED_AFTER_COLON, '$1 ($2)').replace(LONG_EXPLANATION, '').replace(PURPOSE_NOTE, '').replace(FEMALE_NOTE, '');
}

/**
 * Whether a definition as shown is the one `kept` names: a meaning the reader picked is kept as its text as it read
 * then, and a pick made before definitions were made readable (17 Dec 2026: "See usage note", "Classifier: …") must
 * still find its meaning, or the panel quietly goes back to the dictionary's first. So must one made before CC-CEDICT's
 * notes came after its words (cedict-wording.ts, 25 Dec 2026).
 */
export function sameDefinition(shown: string, kept: string): boolean {
  return shown === kept || shown === readableDefinition(kept) || shown === readableGloss(kept);
}

/**
 * The entry with readable definitions (readableDefinition), also one kept from before; the same entry where nothing
 * changes. Two that would read the same keep their explanations, which alone tell them apart (Polish upamiętniać "to
 * commemorate, to mark": with a ceremony, or as a memorial).
 */
export function readableEntry(entry: DictionaryEntry): DictionaryEntry {
  const tidy = (definitions: Definition[]) => {
    const readable = definitions.map((d) => readableDefinition(d.text));
    const made = definitions.map((d, at) => {
      const text = readable.filter((other) => other === readable[at]).length > 1 ? tidyDefinition(d.text) : readable[at]!;
      return text === d.text ? d : { ...d, text };
    });
    return made.some((d, at) => d !== definitions[at]) ? made : definitions;
  };
  const definitions = tidy(entry.definitions);
  const lemmaDefinitions = entry.lemmaDefinitions && tidy(entry.lemmaDefinitions);
  if (definitions === entry.definitions && lemmaDefinitions === entry.lemmaDefinitions) return entry;
  return { ...entry, definitions, ...(lemmaDefinitions && { lemmaDefinitions }) };
}

/**
 * The link to the word a form-of line names: the first link that follows "of" ("plural of casa", "contraction of à +
 * le"), else the first link. A Spanish verb used only with its pronoun names that phrase first: "only used in me
 * escabullía, first-person singular imperfect indicative of escabullirse" is a form of escabullirse, not of the pronoun
 * me (Ane, 10 Dec 2026: escabullía showed "me · me").
 */
function formOfLink(body: HTMLElement): Element | null {
  const links = [...body.querySelectorAll('.form-of-definition-link a')];
  if (links.length === 0) return spellingPointerLink(body);
  const said = (body.textContent ?? '').replace(/\s+/g, ' ');
  const named = links.find((link) => {
    const word = link.textContent?.trim();
    return word ? new RegExp(`\\bof ${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}])`, 'u').test(said) : false;
  });
  return named ?? links[0] ?? null;
}

/**
 * The word a spelling note names, when the whole line is that note: German's "Formerly standard spelling of Flusspferd
 * which was deprecated in the spelling reform of 1996" (Flußpferd) is written as a description, not a form-of line, so
 * without this the note was shown as the word's only definition and "hippopotamus" never came (first-page check of
 * 14 Dec). Only a line that says "spelling of" before the word it mentions counts.
 */
function spellingPointerLink(body: HTMLElement): Element | null {
  const note = body.querySelector(DESCRIPTION);
  if (!note) return null;
  const link = note.querySelector('.mention a, i a');
  const word = link?.textContent?.trim();
  if (!link || !word) return null;
  const said = (note.textContent ?? '').replace(/\s+/g, ' ');
  return new RegExp(`\\bspelling of ${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}])`, 'iu').test(said) ? link : null;
}

/** Whether every bracket in the text is closed after it is opened. */
function balanced(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (char === '(') depth++;
    else if (char === ')' && --depth < 0) return false;
  }
  return depth === 0;
}

/**
 * Text without quotation marks and spaces at its ends, and without brackets around the whole of it: "(“there is”)" is
 * "there is", but "(he/she/it/one) stays" keeps its brackets (bleibt lost its opening one, first-page check of 8 Dec).
 */
function bare(text: string): string {
  let out = text.replace(/^[\s"“”]+|[\s"“”]+$/gu, '').replace(/\s+/g, ' ');
  while (out.startsWith('(') && out.endsWith(')') && balanced(out.slice(1, -1))) out = out.slice(1, -1).replace(/^[\s"“”]+|[\s"“”]+$/gu, '');
  return out;
}

/** A note on where a spelling is still met: Portuguese projecto, "…of projeto; still used where the agreement hasn't come into effect". */
const SAYS_WHERE_USED = /^(?:still )?used (?:where|in|by|until)\b/iu;

/**
 * What a form-of line also says the word means, in words of its own: the gloss Wiktionary gives with the linked word
 * (hay: "third-person singular present indicative of haber (“there is, there are”)"; au: "contraction of à + le,
 * literally “to the, for the, at the”"), else a part of the line set off by a semicolon that does not name the linked
 * word (le: "to him, for him; dative of él"; lo: "accusative of él …; him, you (formal), it, that"). Without it the
 * word showed only the linked word's meanings: le was given the subject pronoun él's "he". '' when there is none.
 */
function glossBeside(body: HTMLElement, text: string, link: Element | null): string {
  // The line's own words before the form-of part come first: "sister; female equivalent of hermano
  // (“brother”)" means sister, not brother (walk of 6 Dec); "grandmother, female equivalent of abuelo" too.
  const outside = wordsBeforeFormOf(body);
  if (outside) return outside;
  const mentioned = [...body.querySelectorAll('.mention-gloss')].map((el) => bare(el.textContent ?? '')).filter(Boolean);
  if (mentioned.length) return mentioned.join('; ');
  const linked = link?.textContent?.trim();
  if (!linked) return '';
  // Parts set off by a semicolon or a colon: "dative of ich: me, to me" means "me, to me" (first-page check of 8 Dec).
  // One inside quotation marks belongs to the gloss, which the export gives without its own mark: Norwegian kveldsmaten,
  // "definite singular of kveldsmat (“supper; evening meal”)", was "evening meal”)" (26 Dec 2026).
  const quoted = /“([^”]*[;:][^”]*)”/u.exec(text)?.[1];
  if (quoted) return bare(quoted);
  const own = text.split(/[;:]/).map(bare).filter((part) => !part.includes(linked) && !SAYS_WHERE_USED.test(part) && /\p{L}{2,}/u.test(part.replace(/\([^)]*\)/g, ' ')));
  return own.join('; ');
}

/**
 * The words a form-of line gives before its form-of part ("sister; female equivalent of hermano"), when it has any;
 * ''. Words after the part tend to go on with it ("accusative of él and usted …"), so they are left to glossBeside.
 */
function wordsBeforeFormOf(body: HTMLElement): string {
  const part = body.querySelector('.form-of-definition');
  if (!part) return '';
  const range = body.ownerDocument.createRange();
  range.setStart(body, 0);
  range.setEndBefore(part);
  const before = bare(range.toString().replace(/^[\s,;:]+|[\s,;:]+$/gu, ''));
  return /\p{L}{2,}/u.test(before) ? before : '';
}

/** Headings for a word as a piece of the writing system, not as a word: a Letter, a kana Syllable, or a numeral Symbol. */
const SCRIPT_PIECES = new Set(['letter', 'syllable', 'symbol']);

/**
 * The sections with a Letter or Syllable last: in running text "y" is the conjunction, not the letter Wiktionary
 * lists first (walk of 6 Dec), Japanese で is the particle "at, in", not "the hiragana syllable で" (language
 * check of 7 Dec), and Arabic لِ "for" is not "the twelfth numeral symbol" (first-page check of 8 Dec).
 */
function inReadingOrder(sections: Section[], word = ''): Section[] {
  const piece = (section: Section) => SCRIPT_PIECES.has(section.partOfSpeech.trim().toLowerCase());
  const isName = (section: Section) => /^proper noun$/iu.test(section.partOfSpeech.trim());
  const formOfAWord = sections.some((section) => !isName(section) && section.definitions.some((d) => d.includes('form-of-definition')));
  const name = (section: Section) => !hasLetterCase(word) && formOfAWord && isName(section);
  const later = (section: Section) => piece(section) || name(section);
  return [...sections.filter((section) => !later(section)), ...sections.filter(name), ...sections.filter(piece)];
}

/**
 * Whether the word is written in a script with capital letters. Where there are none (Arabic, Chinese, Thai), nothing
 * in the print tells a name from a word. When the page also says the word is a form of another word, a name it lists
 * first comes after that reading, as casing.ts puts it after them for a word printed in lower case: الأَسَدِ is "the
 * lion" (definite of أَسَد), not the zodiac's "Leo"; المصرية "Egyptian" (feminine of مصري), not a surname (Arabic
 * starter check, 18 Dec 2026). A name with no such reading keeps its place: مصر is Egypt. The sentence's translation
 * can still choose the name.
 */
function hasLetterCase(word: string): boolean {
  return word.toLowerCase() !== word.toUpperCase();
}

/**
 * Words that make a form-of line say the word is an inflected form of the word it names ("third-person singular
 * present of bleiben", "plural of Vogel", "inflection of vivir"), as against another word it points to: "short for
 * 日曜日", "alternative form of einmal", "clipping of Jahrgangsstufe", "voiced form of た".
 */
const INFLECTION = new RegExp(
  `\\b(?:${[
    'inflection', 'person', 'singular', 'plural', 'dual', 'participle', 'imperative', 'infinitive', 'gerund', 'supine',
    'present', 'past', 'preterite', 'imperfect', 'perfect', 'pluperfect', 'future', 'aorist', 'subjunctive', 'indicative',
    'conditional', 'optative', 'jussive', 'nominative', 'accusative', 'dative', 'genitive', 'vocative', 'ablative',
    'instrumental', 'locative', 'prepositional', 'oblique', 'masculine', 'feminine', 'neuter', 'definite', 'indefinite',
    'comparative', 'superlative', 'strong', 'weak', 'mixed', 'construct', 'conjugation', 'declension', 'apocopic',
    'contraction', 'combining', 'reflexive',
    // Hindi खेल, "stem of खेलना", was the definition shown for "are playing" (26 Dec 2026).
    'stem of',
  ].join('|')})\\b`,
  'iu',
);

/** Whether a form-of line names the word it is an inflected form of, judged by its words before the linked word. */
function isInflection(text: string, lemma: string | null): boolean {
  // The last time the word is named: a short one may be inside a word before it (ir in "third-person … of ir").
  const before = lemma && text.includes(lemma) ? text.slice(0, text.lastIndexOf(lemma)) : text;
  return INFLECTION.test(before);
}

/**
 * Where a language pack gives a word in its dictionary form (Japanese, Chinese, Korean), a form-of
 * line never makes the word another word's form while the entry has meanings of its own (日 is "day, sun", not
 * "short for 日曜日: Sunday"; なる is "to become", not "adnominal of なり").
 */
const givenInDictionaryForm = needsLanguagePack;

/**
 * Whether a line is an editor's note on the word's use rather than words for it: a sentence of its own, capital first
 * and full stop last ("If le or les precedes lo, la, los, or las in a clause, it is replaced with se", "Used primarily
 * in Spain.", "Archaic feminine form: оне́."). Its words matched a translation's ("Lo siento" showed the note on se,
 * first-page check of 14 Dec 2026). English entries are written as such sentences, so there only lines that name a use count (ENGLISH_NOTE).
 */
function isNote(text: string, language: string): boolean {
  if (language === 'en') return ENGLISH_NOTE.test(text.trim());
  // Some entries write glosses as sentences too, a verb's or a thing's: "To quickly shake a carpet, a rug etc." (çırpmak)
  // is a meaning, and "To steal." took its place; so is one that lists glosses after a semicolon, Finnish ei's "The
  // negative verb or negation verb; not, be not, do not, etc." (re-measure of 14 Dec).
  return language !== 'en' && language !== '' && /^\p{Lu}/u.test(text) && !/^(?:To|A|An)\s/u.test(text) && !text.includes(';') && /\.\)?$/.test(text) && text.split(/\s+/).length >= 3;
}

/**
 * English lines that only say how the word is used, never what it means: "Senses relating to exerting force or pulling."
 * (draw), "Chiefly preceded by the" (least), "Used in phrases with existential there" (isn't). They came first in the
 * panel in the English check of 17 Dec 2026. "Used to form …" and "Used as …" stay: those are function words' meanings.
 */
const ENGLISH_NOTE = /^(?:senses? relating to|(?:chiefly|usually|often|mostly|especially) (?:preceded|followed) by|(?:preceded|followed) by|used in (?:the )?(?:phrases?|constructions?|expressions?)\b|used other than)/iu;

/** A line that names the longer word the word is short for. */
const SHORT_FOR = /^(?:abbreviation|clipping|short(?:ening)?|initialism|acronym) of\b/iu;

/** A prefix or a suffix, as Wiktionary names it: "u-", "-vis". */
const AFFIX = /^-|-$/u;

/**
 * A prefix's senses with the ones that are only short for a longer word after the rest: u- is first "abbreviation of
 * utviklings- (development-)" on Wiktionary, and ugjerne "reluctantly" showed "development- + gladly" (Ane, 17 Dec
 * 2026). The prefix that makes a word mean its opposite comes first.
 */
function abbreviationsLast(definitions: Definition[], shortFor: ReadonlySet<Definition>): Definition[] {
  const short = (d: Definition) => SHORT_FOR.test(d.text) || shortFor.has(d);
  return [...definitions.filter((d) => !short(d)), ...definitions.filter(short)];
}

/** The note Wiktionary puts where a sense has no definition yet ({{rfdef}}: "This term needs a translation to English…"). */
const REQUESTS_DEFINITION = /\{\{rfdef\}\}|^this (?:term|word|entry|sense) needs an? (?:translation|definition)/iu;

/** The first words of a heading that names a use of the word, not a sense: "As an auxiliary verb:", "Mental senses …:". */
const USE_HEADING = /^(as|in|of|on|for|with|without|when|where|after|before|used|usage|followed|preceded|chiefly|especially|mainly|mostly|relating|senses?|mental|physical|figurative(ly)?|literal(ly)?|transitive(ly)?|intransitive(ly)?)\b/iu;

/**
 * A heading line over nested senses (it ends in a colon): undefined when it only names a use, otherwise its text
 * without the trailer that leads into the nested senses (", particularly:", ", as:", ":").
 */
export function withoutHeadingTrailer(text: string): string | undefined {
  if (USE_HEADING.test(text.trim())) return undefined;
  const kept = text.replace(/[,;]?\s*(?:\b(?:as|particularly|especially|including|in particular|such as|e\.g\.|namely|specifically|for example|e\.g)\b)?\s*:\s*$/iu, '').trim();
  return /\p{L}/u.test(kept) ? kept : undefined;
}

/** A form-of line naming the verb a noun or adjective was made from: "verbal noun of ضَاءَ (“to shine”)". */
const MADE_FROM_A_VERB = /\b(?:verbal noun|nominalization|gerund|agent noun) of\b/iu;

/**
 * The entry made of a language's sections: every definition, as text, up to
 * MAX_TOTAL. Null when there are none. Sets `lemma` when
 * the first definition is a form-of reference. A form-of line with the
 * readings of the form nested in it (Arabic "inflection of فَخَرَ:", then
 * "non-past active:" and three moods) is kept as one line, without them.
 *
 * A form-of line that points to another word rather than naming the word's
 * inflection ("short for 日曜日", "alternative form of einmal", "clipping of
 * Jahrgangsstufe"), in an entry that has meanings of its own, is one more
 * meaning, after them: it no longer makes the word that other word's form
 * because Wiktionary happened to list it first (first-page check of 8 Dec). A pointer that also gives the meaning
 * keeps its place, except in Japanese, Chinese and Korean (givenInDictionaryForm): moto is "clipping of motocicleta; motorcycle",
 * then "milestone", and "motorcycle" stays first (Ane's Practice card of 10 Dec 2026); 日 stays "the sun" first.
 */
export function entryFrom(sections: Section[], word: string, prefer: (lemma: string) => boolean = () => false, language = ''): DictionaryEntry | null {
  const definitions: (Definition & { pointer?: true })[] = [];
  /** The forms named by lines that also give a meaning, kept for Forms after the meanings. */
  const formsSaid: Definition[] = [];
  // Senses that are only short for a longer word (see abbreviationsLast).
  const shortFor = new Set<Definition>();
  // Meanings read off a line that names the verb the word was made from (see MADE_FROM_A_VERB).
  const madeFromVerb = new Set<Definition & { pointer?: true }>();
  for (const section of inReadingOrder(sections, word)) {
    const partOfSpeech = partOfSpeechLabel(section.partOfSpeech);
    const group = sections.indexOf(section);
    const read = section.readings ? { readings: section.readings } : {};
    for (let i = 0; i < section.definitions.length; i++) {
      // A line with a second label is two senses: poner's "(transitive) to put (cause to assume a specified state),
      // (reflexive) to become, to get" (Ane, 10 Dec 2026: poniéndose rojo showed "to put").
      for (const part of splitAtLaterLabels(section.definitions[i] ?? '')) {
        const line = readDefinition(part);
        if (line.lemma && line.nested > 0) i += line.nested;
        // Only labels, no definition: a heading over the senses nested under it ("[with accusative]", then "onto, on"),
        // or a label with nothing after it ("Quebec, colloquial"). Neither is a definition (first-page check, 8 Dec).
        if (!/\p{L}/u.test(line.text)) continue;
        // A character and a colon with nothing after it ("閥:" among a Korean syllable's Hanja): nothing is defined. An
        // English word and a colon is a sense over the senses nested under it (Thai บ้าน "house:", then "residence",
        // "household"; 16 Dec 2026: บ้าน showed "village"), read as a heading below.
        if (/^[^\s:\p{Script=Latin}]+\s*:$/u.test(line.text)) continue;
        // A heading over the senses nested under it. One that names a use ("As an auxiliary verb:" under English be,
        // 14 Dec 2026) defines nothing; one that defines ("Small, not large, limited, particularly:" under little,
        // "Someone or something that farms, as:") is the word's sense without its trailer (round 16, 15 Dec 2026).
        if (!line.formOf && /:\s*$/u.test(line.text)) {
          const heading = withoutHeadingTrailer(line.text);
          if (heading === undefined) continue;
          line.text = heading;
        }
        // Wiktionary's request for a definition ("This term needs a translation to English. Please help out…
        // {{rfdef}}", Ane, 14 Dec 2026, under Korean 소식): an editors' note, in any language's entry.
        if (REQUESTS_DEFINITION.test(line.text)) continue;
        // "Used other than figuratively or idiomatically: see ir, a." sends the reader to the words: not a definition.
        if (onlyPointsToWords(line.text)) continue;
        const pointer = line.formOf && (givenInDictionaryForm(language) || !isInflection(line.text, line.lemma));
        if (line.gloss) {
          // A meaning of the word itself; the form it names is said in Forms, without sending the word to that one's meanings.
          // Moved after the other meanings only where an analyser gives the word: there a short word that is also short
          // for a longer one (日, 日曜日) is far more often itself. Elsewhere a clipping is the everyday word (moto, foto).
          const after = pointer && givenInDictionaryForm(language);
          const gloss: Definition & { pointer?: true } = { partOfSpeech, text: line.gloss, group, ...read, ...(after && { pointer: true as const }), ...(line.qualified && { qualified: true as const }) };
          if (SHORT_FOR.test(line.text)) shortFor.add(gloss);
          if (MADE_FROM_A_VERB.test(line.text)) madeFromVerb.add(gloss);
          definitions.push(gloss);
          formsSaid.push({ partOfSpeech, text: line.text, formOf: true, group, ...read });
        } else if (line.formOf) {
          definitions.push({ partOfSpeech, text: line.text, formOf: true, group, ...read, ...(line.lemma && { lemma: line.lemma }), ...(pointer && { pointer: true as const }) });
        } else {
          const note = !line.describes && isNote(line.text, language);
          definitions.push({
            partOfSpeech,
            text: line.text,
            group,
            ...read,
            ...(line.labels.length > 0 && { labels: line.labels }),
            ...(line.qualified && { qualified: true as const }),
            ...(line.describes && { describes: true as const }),
            ...(note && { note: true as const, pointer: true as const }),
          });
        }
      }
    }
  }
  if (definitions.length === 0) return null;
  // The meaning given beside a word made from a verb is the verb's, not the word's own:
  // ضَوْء is "verbal noun of ضَاءَ (“to shine”)", then "light"; بُطْء "verbal noun of بَطُؤَ (“to be slow”)", then
  // "slowness" (Arabic starter check, 18 Dec 2026: بِالضَّوْءِ showed "to shine"). Where the same part of speech gives
  // meanings of its own, they come first. Other glosses beside a form-of line are the word's own (le "to him", ihn "him"),
  // and are left where they are.
  for (const gloss of madeFromVerb) {
    if (definitions.some((d) => d.group === gloss.group && !d.formOf && !d.pointer && !madeFromVerb.has(d))) gloss.pointer = true;
  }
  const ownMeanings = definitions.some((d) => !d.formOf && !d.pointer);
  const kept: Definition[] = ((d: Definition[]) => (AFFIX.test(word) ? abbreviationsLast(d, shortFor) : d))(lettersLast(ownMeanings
    ? [...definitions.filter((d) => !d.pointer), ...definitions.filter((d) => d.pointer).map(({ partOfSpeech, text, group, readings, qualified, note }) => ({ partOfSpeech, text, group, ...(readings && { readings }), ...(qualified && { qualified }), ...(note && { note }) }))]
    : definitions.map(({ pointer: _, ...d }) => d)));

  const entry: DictionaryEntry = { word, phonetic: '', definitions: [...kept.slice(0, MAX_TOTAL), ...formsSaid.slice(0, MAX_TOTAL)] };
  // The word a pointer names still offers its meanings, after the word's own: gerne is also gern's "willingly, gladly".
  const seeAlso = ownMeanings ? definitions.find((d) => d.pointer && d.lemma)?.lemma : undefined;
  if (seeAlso && seeAlso !== word) entry.seeAlso = seeAlso;
  const first = kept[0];
  // Of several forms it may be (vive: vivar, vivir), a common one before Wiktionary's order (walk of 6 Dec).
  if (first?.formOf && first.lemma) entry.lemma = kept.flatMap((d) => (d.formOf && d.lemma ? [d.lemma] : [])).find(prefer) ?? first.lemma;
  return entry;
}

/** The dictionary form named by a language's sections: the entry's lemma as entryFrom reads it, the word itself when the entry is not a form-of, null when there are no sections. */
export function lemmaOf(sections: Section[], word: string, language = ''): string | null {
  if (sections.length === 0) return null;
  return oneWordForm(language, word, entryFrom(sections, word, undefined, language)?.lemma ?? word);
}

/**
 * The definitions of an inflected form's dictionary form that are of the form's kind of word: "will", a verb form of
 * wollen, takes wollen's verb senses ("to want"), not its adjective ("woollen"), and "Vögel", the plural of the noun
 * Vogel, only Vogel's noun senses. The kind is the part of speech of the form-of lines that name the dictionary form.
 * All of them when those lines name no kind or none of the definitions is of it.
 */
export function lemmaDefinitionsOfItsKind(entry: DictionaryEntry, lemmaDefinitions: readonly Definition[]): Definition[] {
  // The meanings of each dictionary form the word is a form of are narrowed by the lines that name that one ("baja":
  // the adjective lines of bajo, the verb lines of bajar).
  const forms = [...new Set(lemmaDefinitions.map((d) => d.of))];
  if (forms.length > 1 || forms[0] !== undefined) return forms.flatMap((form) => ofItsKind(entry, form ?? entry.lemma, lemmaDefinitions.filter((d) => d.of === form)));
  return ofItsKind(entry, entry.lemma, lemmaDefinitions);
}

/** The definitions of one dictionary form of the entry's word that are of the kind of the lines naming it (see above). */
function ofItsKind(entry: DictionaryEntry, lemma: string | undefined, lemmaDefinitions: readonly Definition[]): Definition[] {
  const kind = (d: Definition) => d.partOfSpeech.trim().toLowerCase();
  const kinds = new Set(entry.definitions.filter((d) => d.formOf && (!d.lemma || !lemma || d.lemma === lemma) && kind(d)).map((d) => (isMadeFromVerb(d) ? 'verb' : kind(d))));
  const fitting = kinds.size > 0 ? lemmaDefinitions.filter((d) => kinds.has(kind(d))) : [];
  // Only meanings count: im, a contraction of in, would keep just in's own "contraction of in + den" line, and show none.
  return lettersLast(fitting.some((d) => !d.formOf) ? fitting : [...lemmaDefinitions]);
}

/** The entry with its dictionary form's definitions narrowed to the form's kind (see lemmaDefinitionsOfItsKind). */
export function withLemmaDefinitionsOfItsKind(entry: DictionaryEntry): DictionaryEntry {
  if (!entry.lemmaDefinitions) return entry;
  const fitting = lemmaDefinitionsOfItsKind(entry, entry.lemmaDefinitions);
  return fitting.length === entry.lemmaDefinitions.length ? entry : { ...entry, lemmaDefinitions: fitting };
}
