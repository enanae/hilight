/**
 * A word opened from Vocabulary (stories VT6, VT15; Context tab option C, 8 Dec): Context as one list of the book's
 * sentences, Other forms as a conjugation table, History only for a word with a history, Back to list (no stepping to
 * the words before and after it: Ane, 8 Dec).
 */
import { backTo } from '../src/app/components/frame/FrameParts';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordSheet } from '../src/app/components/vocab/WordSheet';
import { forms } from '../src/phrases/forms';
import { notes } from '../src/notes/notes';
import { saveRecord } from '../src/practice/store';
import type { Book } from '../src/types';

// Only decir has an entry here: a verb ("to say") and a noun ("saying").
vi.mock('../src/dictionary/lookup', () => ({
  lookupWord: vi.fn(async (_language: string, word: string) =>
    word === 'decir'
      ? {
          ok: true,
          entry: {
            word: 'decir',
            phonetic: '',
            definitions: [
              { partOfSpeech: 'Verb', text: 'to say' },
              { partOfSpeech: 'Noun', text: 'saying' },
            ],
          },
        }
      : { ok: false, reason: 'not-found' },
  ),
  fetchLemmas: vi.fn(async () => new Map()),
}));
// Only hacer has a history here.
vi.mock('../src/dictionary/word-history', async (actual) => ({
  drawnAsCharacters: (await actual<typeof import('../src/dictionary/word-history')>()).drawnAsCharacters,
  keptHistory: () => undefined,
  fetchWordHistory: async (_language: string, word: string) =>
    word === 'hacer'
      ? { kind: 'found', groups: [{ history: { first: 'From Latin facere.', more: true, steps: [{ language: 'Latin', word: 'facere' }], parts: [] }, partsOfSpeech: [] }] }
      : { kind: 'none' },
}));
vi.mock('../src/forms/paradigms', async () => {
  const actual = await vi.importActual<typeof import('../src/forms/paradigms')>('../src/forms/paradigms');
  const text = [
    '#hilight-paradigms 1 es',
    '@verb ind.pres.1s ind.pres.2s ind.pres.3s ind.pres.1p ind.pres.2p ind.pres.3p sub.pres.1s inf',
    'cantar\tverb\t4o 4as 4a 4amos 4áis 4an 4e =',
    'decir\tverb\t1igo 1ices 1ice 3imos 3ís 1icen 1iga =',
    '@noun sg pl f.sg f.pl',
    '@adj m.sg f.sg m.pl f.pl',
    'chico\tadj\t= 4a 5s 4as',
    'chico\tnoun\t= 5s 4a 4as\tm',
    'canto\tnoun\t= 5s - -\tm',
    'decir\tnoun\t= 5es - -\tm',
  ].join('\n');
  return { ...actual, loadParadigms: vi.fn(async () => actual.parseParadigms(text)) };
});

/** A book of one section holding the given blocks. */
function bookOf(blocks: string[]): Book {
  return { title: '', author: '', sectionCount: 1, toc: [], textBlocks: async () => blocks } as unknown as Book;
}

function sheet(props: Partial<Parameters<typeof WordSheet>[0]> & { book: Book | null }) {
  const group = { key: 'cantar', words: [{ word: 'cantar', level: 1 as const }] };
  return render(
    <WordSheet
      group={group}
      language="es"
      splitting={0}
      chapterOf={null}
      onReadThere={() => {}}
      family={null}
      back={null}
      onOpenWord={() => {}}
      {...props}
    />,
  );
}

afterEach(cleanup);

describe('In context', () => {
  it('lists every sentence once, the form met marked, the first open with Open in book; a tap opens or closes one', async () => {
    forms.learn('es', 'cantaba', 'cantar');
    const onReadThere = vi.fn();
    sheet({ book: bookOf(['Ella cantaba sola. Nadie oía.', 'Quiero cantar contigo.']), onReadThere, startTab: 'context' });
    await waitFor(() => expect(document.querySelectorAll('.vt-sentence')).toHaveLength(2));
    expect([...document.querySelectorAll('.vt-sentence')].map((s) => s.textContent)).toEqual(['Ella cantaba sola.', 'Quiero cantar contigo.']);
    expect(document.querySelector('.vt-sentence .vb-met')?.textContent).toBe('cantaba');
    // No stepper and no second list of the same sentences.
    expect(screen.queryByRole('button', { name: 'Next sentence' })).toBeNull();
    expect(screen.queryByText(/of 2/)).toBeNull();
    const toggles = [...document.querySelectorAll<HTMLButtonElement>('.vt-sentence-toggle')];
    expect(toggles.map((t) => t.getAttribute('aria-expanded'))).toEqual(['true', 'false']);
    expect(screen.getAllByRole('button', { name: 'Open in book' })).toHaveLength(1);
    // Several can be open at once, and an open one closes again.
    fireEvent.click(toggles[1]!);
    expect(toggles.map((t) => t.getAttribute('aria-expanded'))).toEqual(['true', 'true']);
    fireEvent.click(toggles[0]!);
    expect(toggles.map((t) => t.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    fireEvent.click(screen.getByRole('button', { name: 'Open in book' }));
    expect(onReadThere).toHaveBeenCalledWith(expect.objectContaining({ sentence: 'Quiero cantar contigo.' }));
  });

  it('writes each chapter once, as a heading with its count', async () => {
    const book = { title: '', author: '', sectionCount: 2, toc: [], textBlocks: async (i: number) => (i === 0 ? ['Yo canto. Tú cantas.'] : ['Quiero cantar.']) } as unknown as Book;
    forms.learn('es', 'canto', 'cantar');
    forms.learn('es', 'cantas', 'cantar');
    const chapters = [
      { number: 1, title: 'El coro' },
      { number: 2, title: 'La voz' },
    ];
    sheet({ book, chapterOf: Object.assign((section: number) => chapters[section] ?? null, { chapters }), startTab: 'context' });
    await waitFor(() => expect(document.querySelectorAll('.vt-chapter-head')).toHaveLength(2));
    expect([...document.querySelectorAll('.vt-chapter-head')].map((h) => h.textContent)).toEqual(['Chapter 1 · El coro · 2 sentences', 'Chapter 2 · La voz · 1 sentence']);
  });

  it('says to open a book when none is open', () => {
    sheet({ book: null, startTab: 'context' });
    expect(screen.getByText('Open a book to see this word in its sentences.')).toBeTruthy();
  });
});

describe('Forms', () => {
  it('lays the verb out as a table by mood and tense, forms met wearing their mark, and a tap shows their sentences', async () => {
    forms.learn('es', 'canto', 'cantar');
    sheet({ book: bookOf(['Yo canto. Yo canto bien.', 'Quiero cantar.']), startTab: 'context' });
    await waitFor(() => expect(document.querySelectorAll('.vt-sentence')).toHaveLength(3));
    fireEvent.click(screen.getByRole('tab', { name: 'Forms' }));
    await screen.findByText('Present');
    // The key: a seen form beside "Seen in this book: 2 of 8", a grey one beside "Not seen yet" (style guide 2.12).
    const key = document.querySelector('.vt-forms-key');
    expect(key?.textContent?.replace(/\s+/g, ' ')).toContain('Seen in this book: 2 of 8');
    expect(key?.textContent).toContain('Not seen yet');
    expect(key?.querySelector('.vt-form-met')).toBeTruthy();
    expect(key?.querySelector('.vt-form-unmet')).toBeTruthy();
    expect([...document.querySelectorAll('.vt-moods button')].map((b) => b.textContent)).toEqual(['Indicative', 'Subjunctive']);
    const rows = [...document.querySelectorAll('.vt-tense-table tr')].map((r) => [r.querySelector('th')?.textContent, r.querySelector('td')?.textContent]);
    // The infinitive, gerund and participle come first, above the moods, as conjugation tables print them.
    expect(rows[0]).toEqual(['infinitive', 'cantar']);
    expect(rows).toContainEqual(['yo', 'canto']);
    expect(document.querySelector('.vt-tense + .vt-moods-band > .vt-moods')).toBeTruthy();
    expect(document.querySelector('.vt-tense-seen')?.textContent).toBe('1 seen');
    expect(document.querySelectorAll('.vt-form-unmet').length).toBeGreaterThan(0);
    // The form in the table (the key shows the same form as its sample of a seen one, and answers the same way).
    const inTable = [...document.querySelectorAll<HTMLButtonElement>('.vt-tense-table .vt-form-met')].find((b) => b.getAttribute('aria-label') === 'Show sentences with canto');
    fireEvent.click(inTable!);
    await waitFor(() => expect(document.querySelectorAll('.vt-sentence')).toHaveLength(2));
    expect(document.querySelector('.vt-showing')?.textContent).toContain('Showing only canto: 2 sentences');
    expect(screen.getByRole('tab', { name: 'Context' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('Other forms of a noun or adjective (VT17)', () => {
  it('lays an adjective out by gender and number, with the noun as one line under it', async () => {
    forms.learn('es', 'chicas', 'chico');
    const group = { key: 'chico', words: [{ word: 'chico', level: 1 as const }] };
    sheet({ group, book: bookOf(['Las chicas cantan.']) });
    fireEvent.click(screen.getByRole('tab', { name: 'Forms' }));
    await screen.findByText('masculine');
    const rows = [...document.querySelectorAll('.vt-form-grid tbody tr')].map((r) => [...r.children].map((c) => c.textContent));
    expect(rows).toEqual([
      ['singular', 'chico', 'chica'],
      ['plural', 'chicos', 'chicas'],
    ]);
    expect(document.querySelector('.vt-tense-head')).toBeNull();
    expect(document.querySelector('.vt-noun-line')?.textContent).toBe('As a noun: el chico, los chicos, la chica, las chicas.');
  });
});

describe('Forms follows the definition chosen on Define', () => {
  it('a noun definition shows the noun\'s forms only, a verb definition the verb\'s (Ane, 10 Dec: decir "saying")', async () => {
    const group = { key: 'decir', words: [{ word: 'decir', level: 1 as const }] };
    sheet({ group, book: bookOf(['Es un decir.']) });
    fireEvent.click(await screen.findByRole('button', { name: 'saying' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Forms' }));
    await waitFor(() => expect(document.querySelector('.vt-forms')?.textContent).toContain('decires'));
    expect(document.querySelector('.vt-forms')?.textContent).not.toContain('digo');
    fireEvent.click(screen.getByRole('tab', { name: 'Define' }));
    fireEvent.click(screen.getByRole('button', { name: 'to say' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Forms' }));
    await waitFor(() => expect(document.querySelector('.vt-forms')?.textContent).toContain('digo'));
    expect(document.querySelector('.vt-forms')?.textContent).not.toContain('decires');
  });
});

describe('a word that is two dictionary words in the Forms tab', () => {
  it('offers both as a pick-one row, starting on the word itself, and shows the chosen one’s table', async () => {
    const group = { key: 'canto', words: [{ word: 'canto', level: 1 as const }] };
    sheet({ group, book: bookOf(['Yo canto.']) });
    fireEvent.click(screen.getByRole('tab', { name: 'Forms' }));
    const row = await screen.findByRole('group', { name: 'Which word this is' });
    expect([...row.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['cantonoun', 'cantarverb']);
    expect(row.querySelector('[aria-pressed="true"]')?.textContent).toBe('cantonoun');
    fireEvent.click(row.querySelectorAll('button')[1]!);
    await waitFor(() => expect(document.querySelector('.vt-forms')?.textContent).toContain('cantamos'));
    expect(row.querySelector('[aria-pressed="true"]')?.textContent).toBe('cantarverb');
  });
});

describe('the last row', () => {
  it('holds the step back alone, where the frame has no Close row: no stepping to the words before and after it in the list', () => {
    const onBack = vi.fn();
    sheet({ book: null, back: backTo('list', onBack) });
    // No line under the "Aa" samples: the chosen cell shows the level (Ane, 10 Dec, as on the low panel).
    expect(document.querySelector('.level-band-chosen')).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Previous|Next) word/ })).toBeNull();
    expect([...document.querySelectorAll('.vt-word-last > button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Back to list']);
    fireEvent.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('has no Family tab where the language has no family data, and keeps Origin greyed out in its place for a word without a history', async () => {
    sheet({ book: null, startTab: 'context' });
    // While the history is asked for, Origin waits greyed out in its place, so that the other tabs do not move when it comes (Ane, 17 Dec 2026).
    const tabs = () => screen.getAllByRole('tab').map((t) => [t.textContent, t.getAttribute('aria-disabled')]);
    const waiting = [
      ['Define', null],
      ['Context', null],
      ['Forms', null],
      ['Origin', 'true'],
    ];
    expect(tabs()).toEqual(waiting);
    // None found: Origin stays where it was, greyed out, so no tab moves (taking it away moved the others 60 px, 18 Dec).
    await waitFor(() => expect(document.querySelector('.vt-history-line')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(tabs()).toEqual(waiting);
    fireEvent.click(screen.getByRole('tab', { name: 'Origin' }));
    await waitFor(() => expect(document.querySelector('.vt-history-line')?.textContent).toBe('No history of this word was found.'));
    expect(tabs()).toEqual(waiting);
  });

  it('gives a word with a history a History tab, drawn as steps down the page, and keeps it out of the top', async () => {
    sheet({ book: null, group: { key: 'hacer', words: [{ word: 'hacer', level: 1 as const }] } });
    await waitFor(() => expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Define', 'Context', 'Forms', 'Origin']));
    expect(document.querySelector('.vt-word-top .vt-history')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Origin' }));
    expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['facere', 'hacer']);
    expect(screen.getByRole('link', { name: 'Read more on Wiktionary' })).toBeTruthy();
  });

  it('keeps the note at the top of Define, the field of the book\'s word panel (R21 D; Define first, 10 Dec)', async () => {
    await notes.set('es', 'cantar', 'like a bird');
    sheet({ book: null });
    expect(screen.getByRole('tab', { name: 'Define' }).getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('.vt-word-top .vt-word-note')).toBeNull();
    await waitFor(() => expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note about cantar' }).value).toBe('like a bird'));
  });

  it('offers "Add a note" at the top of Define while the word has none, which opens the field', async () => {
    sheet({ book: null, group: { key: 'bailar', words: [{ word: 'bailar', level: 1 as const }] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Add a note' }));
    expect(screen.getByRole('textbox', { name: 'Note about bailar' })).toBeTruthy();
  });

  it('draws the word\'s last practice answers under its definition, a miss as a larger ring (R21 D)', () => {
    saveRecord('es', 'cantar', { box: 1, due: Date.now(), answers: 'rmrmrr' });
    sheet({ book: null, startTab: 'context' });
    const dots = [...document.querySelectorAll('.vt-word-top .vt-word-dots .practice-dot')].map((d) => (d.classList.contains('missed') ? 'm' : 'r'));
    expect(dots.join('')).toBe('rmrmrr');
    expect(document.querySelector('.vt-word-dots')?.textContent).toBe('Recent practiceLast 6 practices: 4 right, 2 missed');
    localStorage.clear();
  });

  it('draws no dots for a word never practised', () => {
    sheet({ book: null, startTab: 'context' });
    expect(document.querySelector('.vt-word-dots')).toBeNull();
  });
});
