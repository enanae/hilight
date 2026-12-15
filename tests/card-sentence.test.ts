/** Which sentence a practice card shows (src/app/card-sentence.ts, R22). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { LookupResult } from '../src/types';

const missing: LookupResult = { ok: false, reason: 'not-found' };
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: async () => missing }));

const { recordEncounter } = await import('../src/app/encounters');
const { cardSentence } = await import('../src/app/card-sentence');

const GLOSSARY =
  'Dieu, God. différent,-e, different. difficile, hard, difficult. digérer, to digest. digue, f., dike. dimanche, m., Sunday. ' +
  'dîner, m., dinner. dire, to say. ramassa, picked up. Amour, m., Love.';

/** The open section, as the reader shows it: a paragraph with the word in a word span. */
function openSection(text: string, word: string): void {
  const host = document.createElement('div');
  const scroller = document.createElement('div');
  scroller.className = 'epub-scroller';
  scroller.append(host);
  const root = host.attachShadow({ mode: 'open' });
  const p = document.createElement('p');
  const at = text.indexOf(word);
  const span = document.createElement('span');
  span.className = 'hl-word';
  span.dataset.word = word;
  span.textContent = word;
  p.append(text.slice(0, at), span, text.slice(at + word.length));
  root.append(p);
  document.body.replaceChildren(scroller);
}

const signal = new AbortController().signal;

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
});

describe('the sentence on a practice card', () => {
  it('is the one where the word was looked up and marked, before one in the section open now', () => {
    recordEncounter('fr', 'ramassa', { sentence: 'Le vieux pêcheur ramassa son filet.', book: 'Contes', at: 1 });
    openSection('Elle ramassa les pommes tombées dans le jardin.', 'ramassa');
    expect(cardSentence('ramassa', 'fr', signal)).toBe('Le vieux pêcheur ramassa son filet.');
  });

  it('is never an entry of the glossary open now', async () => {
    openSection(GLOSSARY, 'ramassa');
    expect(await cardSentence('ramassa', 'fr', signal)).toBe(null);
    openSection(GLOSSARY, 'Amour');
    expect(await cardSentence('amour', 'fr', signal)).toBe(null);
  });

  it('is not a page of the glossary saved as one sentence before', () => {
    recordEncounter('fr', 'ramassa', { sentence: GLOSSARY, book: 'Contes', at: 2 });
    openSection('Elle ramassa les pommes tombées dans le jardin.', 'ramassa');
    expect(cardSentence('ramassa', 'fr', signal)).toBe('Elle ramassa les pommes tombées dans le jardin.');
  });

  it('is cut around the word when it is long', () => {
    const long = `${'Au matin, quand la mer se retira enfin et que les mouettes revinrent, '.repeat(3)}le pêcheur ramassa son filet${', puis il rentra chez lui sans rien dire'.repeat(3)}.`;
    openSection(long, 'ramassa');
    const shown = cardSentence('ramassa', 'fr', signal) as string;
    expect(shown).toContain('ramassa');
    expect(shown.length).toBeLessThanOrEqual(202);
  });
});
