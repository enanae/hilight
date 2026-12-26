/**
 * The Forms tab's piece of the word's table (Ane, 9 Dec: "slightly more informative than just 'inflection of'"): the
 * one tense or grid that holds the form in the book, as a grammar book prints it, with this form picked out. "vivía"
 * shows the imperfect, yo vivía beside nosotros vivíamos; "casa" shows la casa, las casas. The whole table stays on the
 * Vocabulary word page. No ruled rows (Ane rejected hairline lists in the panel): the cells stand in a plain grid.
 */
import { shortVowelsLeftOut } from '../../../languages/writing';
import { Fragment, type JSX } from 'preact';
import { layParadigm, type FoundCard, type LaidCard, type LaidCell, type LaidTable } from '../../../forms/paradigm-layout';
import type { ParadigmTable } from '../../../forms/paradigms';
import { vowelledPrint, vowelsAgree } from '../../../dictionary/arabic-vowels';
import { normalizeWord } from '../../../text/tokenizer';
import { vocabulary } from '../../../vocab/vocabulary';
import { PanelWord } from '../vocab/PanelWord';
import { primaryLanguage } from '../../../text/word-key';

/** The card that holds `printed`: among the cards that hold it, the one the dictionary's description names, else the first. */
export function cardHolding(tables: readonly LaidTable[], printed: string, lang: string, described: string): FoundCard | null {
  const sameLetters = (form: string) => normalizeWord(form, lang) === normalizeWord(printed, lang);
  // An Arabic print's vowels tell its forms apart where the letters do not: أَقْرَأُ is "I read" (present), not
  // أَقْرَأَ "he made someone read" (past); كَتَبْتُ is "I wrote", كَتَبْتَ "you wrote" (Ane, 18 Dec 2026).
  const vowelled = vowelledPrint(primaryLanguage(lang), printed) !== null;
  const agrees = (form: string) => sameLetters(form) && vowelsAgree(printed, form, { strictEnd: true });
  const anyAgrees = vowelled && tables.some((table) => table.groups.some((group) => group.cards.some((card) => card.cells.some((cell) => agrees(cell.form)))));
  // A vowelled print that no form's vowels fit is no form of this word's table: no card rather than a wrong one.
  const same = !vowelled ? sameLetters : anyAgrees ? agrees : () => false;
  // Written without vowels, one Arabic spelling is most often several persons: رفضت is "she", "I" and "you refused".
  const severalPersons = shortVowelsLeftOut(lang);
  const found = tables.flatMap((table) =>
    table.groups.flatMap((group) =>
      group.cards
        .filter((card) => card.cells.some((cell) => same(cell.form)))
        .map((card) => ({ card, group: table.groups.length > 1 ? group.name : '', place: severalPersons ? everyPlace(card, same) : placeOf(card, same) })),
    ),
  );
  const text = described.toLowerCase();
  return found.find(({ card }) => text.includes(card.title.toLowerCase())) ?? found[0] ?? null;
}

/** A grid's cell named by its column and row ("feminine plural"), leaving out a row named by articles ("la / las"); a
 * tense's by its person ("yo"). */
function placeOf(card: LaidCard, same: (form: string) => boolean): string {
  const grid = card.grid;
  if (!grid) return card.cells.find((cell) => same(cell.form))?.label ?? '';
  for (const row of grid.rows) {
    const i = row.cells.findIndex((cell) => cell !== null && same(cell.form));
    if (i < 0) continue;
    const rowName = row.label.includes('/') ? '' : row.label;
    return [grid.columns[i] ?? '', rowName].filter(Boolean).join(' ');
  }
  return '';
}

/**
 * Every place of a card that holds the print, as one: an Arabic present such as تَكْتُبُ is "you (a man)" and "she"
 * alike, so the row names both (held-out check, 18 Dec 2026). A print without vowels holds more of them: only the first
 * was named, so "the court refused" said "I (past)" (check of modern articles, 23 Dec 2026). Joined with " | " (form-meaning.ts splits them).
 */
function everyPlace(card: LaidCard, same: (form: string) => boolean): string {
  if (card.grid) return placeOf(card, same);
  return [...new Set(card.cells.filter((cell) => same(cell.form)).map((cell) => cell.label))].join(' | ');
}

/** Card titles that only name the kind of word ("Noun"): a hint says the place in them without the title. */
const KIND_TITLES: ReadonlySet<string> = new Set(['noun', 'verb', 'adjective', 'article', 'pronoun', 'cases', 'plural', 'with particles', 'other forms']);

/** The form a gap asks for, in parts: the persons it stands for, each shown as a chip ("yo", "él"), and the rest in words
 * ("imperfect", "feminine plural", "gerund"). */
export interface FormHintParts {
  persons: string[];
  text: string;
}

/**
 * The form a gap asks for, in the table's own words (Practice's Produce, Ane 10 Dec: "tengo" also fit "No ___ nada"):
 * the persons the form stands for and its tense (yo, él and "imperfect"), a grid's cell ("feminine plural"), or a form
 * with a name of its own ("gerund"). The persons go in short, as a grid of tenses names them, each its own chip, so that
 * "yo, él" reads as "either of these" (tense-hint round, 10 Dec). Null where the table names no place.
 */
export function formHintParts(found: FoundCard, printed: string, lang: string): FormHintParts | null {
  const { card } = found;
  const same = (form: string) => normalizeWord(form, lang) === normalizeWord(printed, lang);
  if (card.grid) return found.place ? { persons: [], text: found.place } : null;
  const cells = card.cells.filter((cell) => same(cell.form));
  const persons = [...new Set(cells.map((cell) => cell.short || cell.label))].filter(Boolean);
  if (persons.length === 0) return null;
  const title = card.title.toLowerCase();
  // A form with a name of its own ("gerund"): the name, no person.
  const named = cells.find((cell) => title.includes(cell.label.toLowerCase()));
  if (named) return { persons: [], text: named.label };
  // A card titled only by the kind of word (a Norwegian verb's "Verb", an adjective's) lists forms by name, not by
  // person: "past", "comparative" are the form, in words, not chips that read as persons.
  if (KIND_TITLES.has(title)) return { persons: [], text: persons.join(', ') };
  return { persons, text: title };
}

/** The hint as one line, for a screen reader and for tests: "yo, él · imperfect". */
export function formHint(found: FoundCard, printed: string, lang: string): string | null {
  const parts = formHintParts(found, printed, lang);
  return parts && hintText(parts);
}

export function hintText({ persons, text }: FormHintParts): string {
  return [persons.join(', '), text].filter(Boolean).join(' · ');
}

/**
 * The form told in plain words from its place in the table, for a dictionary line that only says "inflection of
 * lesen": "the ich form of lesen, in the present (indicative)". Null where the table does not name the place.
 */
export function placeWords(found: FoundCard, lemma: string): string | null {
  const { card, group } = found;
  if (!found.place) return null;
  const place = found.place.split(' | ').join(', ');
  // A form with a name of its own (gerund, past participle) needs no tense: "the gerund of dormir".
  if (card.title.toLowerCase().includes(place.toLowerCase())) return `the ${place} of ${lemma}`;
  const tense = card.grid ? '' : `, in the ${card.title.toLowerCase()}${group ? ` (${group.toLowerCase()})` : ''}`;
  return `the ${place} form of ${lemma}${tense}`;
}

/** The tables of the word the printed form belongs to, and that word: its dictionary form's, else those of the first
 * word whose table holds it (puedo: poder's), so that a form the dictionary has no entry for still finds its tense. */
export function tablesFor(paradigms: ParadigmTable, lemma: string, printed: string, lang: string): { word: string; tables: LaidTable[] } | null {
  const words = [lemma, ...paradigms.lemmasOf(printed).filter((word) => word !== lemma)];
  for (const word of words) {
    const tables = paradigms
      .of(word)
      .map((paradigm) => layParadigm(lang, paradigm, () => 0, printed))
      .filter((table): table is LaidTable => table !== null);
    if (tables.length > 0) return { word, tables };
  }
  return null;
}

export function FormCard({ found, printed, lang }: { found: FoundCard; printed: string; lang: string }): JSX.Element {
  const { card, group } = found;
  const title = card.title === 'Noun' || card.title === 'Adjective' ? null : card.title;
  return (
    <section class="forms-card" aria-label={[title ?? card.title, group.toLowerCase()].filter(Boolean).join(', ')}>
      {title && (
        <h4 class="forms-card-title">
          {title}
          {group && <span class="forms-card-group"> ({group.toLowerCase()})</span>}
        </h4>
      )}
      {card.grid ? <Grid card={card} printed={printed} lang={lang} /> : <Persons cells={card.cells} printed={printed} lang={lang} />}
    </section>
  );
}

/** A tense: one cell per person. Six persons stand as grammar books print them, the singular beside the plural. */
function Persons({ cells, printed, lang }: { cells: readonly LaidCell[]; printed: string; lang: string }): JSX.Element {
  const paired = cells.length === 6;
  return (
    <div class={'forms-card-cells' + (paired ? ' forms-card-paired' : '')}>
      {(paired ? [0, 3, 1, 4, 2, 5].map((i) => cells[i]!) : cells).map((cell) => (
        <p key={cell.label} class="forms-card-cell">
          <span class="forms-card-label">{paired ? cell.short : cell.label}</span> <Form form={cell.form} printed={printed} lang={lang} />
        </p>
      ))}
    </div>
  );
}

/** A noun's or adjective's grid: number down the side, gender across the top, with no ruled lines. */
function Grid({ card, printed, lang }: { card: LaidCard; printed: string; lang: string }): JSX.Element {
  const grid = card.grid!;
  const heads = grid.columns.some((column) => column !== '');
  const labels = grid.rows.some((row) => row.label !== '');
  const columns = `${labels ? 'max-content ' : ''}repeat(${grid.columns.length}, minmax(0, 1fr))`;
  return (
    <div class="forms-card-grid" style={{ gridTemplateColumns: columns }}>
      {heads && (
        <>
          {labels && <span />}
          {grid.columns.map((column) => (
            <span key={column} class="forms-card-label">
              {column}
            </span>
          ))}
        </>
      )}
      {grid.rows.map((row) => (
        <Fragment key={row.label}>
          {labels && <span class="forms-card-label forms-card-row">{row.label}</span>}
          {row.cells.map((cell, i) => (
            <span key={`${row.label}-${i}`}>
              {cell ? (
                <Form form={cell.form} printed={printed} lang={lang} />
              ) : (
                <span class="forms-card-none" aria-label="no such form">
                  –
                </span>
              )}
            </span>
          ))}
        </Fragment>
      ))}
    </div>
  );
}

/**
 * A form, wearing its level's mark and answering a tap as in the book; the one in the book is picked out with an ink
 * ring around its mark, never a colour of its own (Ane, 10 Dec: rumor was green in the sentence and yellow here).
 */
function Form({ form, printed, lang }: { form: string; printed: string; lang: string }): JSX.Element {
  const here = normalizeWord(form, lang) === normalizeWord(printed, lang);
  return (
    <span class={'forms-card-form book-lang' + (here ? ' forms-this' : '')} lang={lang}>
      <PanelWord word={form} level={vocabulary.level(lang, form)} lang={lang} class="forms-chip">
        {form}
      </PanelWord>
    </span>
  );
}
