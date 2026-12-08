/**
 * A word opened from Vocabulary (stories VT6, VT15): In context one sentence at a time, Other forms as a conjugation
 * table, the words before and after it, Back to list.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordSheet, type WordSteps } from '../src/app/components/vocab/WordSheet';
import { forms } from '../src/phrases/forms';
import type { Book } from '../src/types';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(async () => ({ ok: false, reason: 'not-found' })), fetchLemmas: vi.fn(async () => new Map()) }));
vi.mock('../src/forms/paradigms', async () => {
  const actual = await vi.importActual<typeof import('../src/forms/paradigms')>('../src/forms/paradigms');
  const text = [
    '#hilight-paradigms 1 es',
    '@verb ind.pres.1s ind.pres.2s ind.pres.3s ind.pres.1p ind.pres.2p ind.pres.3p sub.pres.1s inf',
    'cantar\tverb\t4o 4as 4a 4amos 4áis 4an 4e =',
    '@noun sg pl f.sg f.pl',
    '@adj m.sg f.sg m.pl f.pl',
    'chico\tadj\t= 4a 5s 4as',
    'chico\tnoun\t= 5s 4a 4as\tm',
  ].join('\n');
  return { ...actual, loadParadigms: vi.fn(async () => actual.parseParadigms(text)) };
});

/** A book of one section holding the given blocks. */
function bookOf(blocks: string[]): Book {
  return { sectionCount: 1, toc: [], textBlocks: async () => blocks } as unknown as Book;
}

const NO_STEPS: WordSteps = { previous: null, next: null, orderName: 'Recent', onStep: () => {} };

function sheet(props: Partial<Parameters<typeof WordSheet>[0]> & { book: Book | null }) {
  const group = { key: 'cantar', words: [{ word: 'cantar', level: 1 as const }] };
  return render(
    <WordSheet
      group={group}
      language="es"
      splitting={0}
      note={null}
      chapterOf={null}
      onReadThere={() => {}}
      family={null}
      steps={NO_STEPS}
      backLabel="Back to list"
      onBack={() => {}}
      onOpenWord={() => {}}
      {...props}
    />,
  );
}

afterEach(cleanup);

describe('In context', () => {
  it('shows one sentence at a time with the form met marked, "1 of 2", and steps with the arrows', async () => {
    forms.learn('es', 'cantaba', 'cantar');
    sheet({ book: bookOf(['Ella cantaba sola. Nadie oía.', 'Quiero cantar contigo.']) });
    await screen.findByText('1 of 2');
    expect(document.querySelector('.vt-sentence')?.textContent).toBe('Ella cantaba sola.');
    expect(document.querySelector('.vt-sentence .vb-met')?.textContent).toBe('cantaba');
    expect(screen.getByRole('button', { name: 'Previous sentence' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Next sentence' }));
    await screen.findByText('2 of 2');
    expect(document.querySelector('.vt-sentence')?.textContent).toBe('Quiero cantar contigo.');
  });

  it('says to open a book when none is open', () => {
    sheet({ book: null });
    expect(screen.getByText('Open a book to see this word in its sentences.')).toBeTruthy();
  });
});

describe('Forms', () => {
  it('lays the verb out as a table by mood and tense, forms met wearing their mark, and a tap shows their sentences', async () => {
    forms.learn('es', 'canto', 'cantar');
    sheet({ book: bookOf(['Yo canto. Yo canto bien.', 'Quiero cantar.']) });
    await screen.findByText('1 of 3');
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
    await screen.findByText('1 of 2');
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

describe('the last row', () => {
  it('steps to the words before and after it in the list, greyed out at an end, with Back to list between', () => {
    const onStep = vi.fn();
    const onBack = vi.fn();
    sheet({ book: null, steps: { previous: 'bailar', next: null, orderName: 'A to Z', onStep }, onBack });
    // The line under the "Aa" samples names the level and says whose it is (iPhone-native round, Row 3).
    expect(document.querySelector('.level-band-chosen')?.textContent).toBe('Unknown · your level for this word');
    fireEvent.click(screen.getByRole('button', { name: 'Previous word: bailar' }));
    expect(onStep).toHaveBeenCalledWith('bailar');
    expect(screen.getByRole('button', { name: 'Next word' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('has no Family tab where the language has no family data', () => {
    sheet({ book: null });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Context', 'Forms']);
  });

  it('shows the note under the definition', async () => {
    sheet({ book: null, note: 'like a bird' });
    await waitFor(() => expect(document.querySelector('.vt-word-note')?.textContent).toBe('Your note: “like a bird”'));
  });
});
