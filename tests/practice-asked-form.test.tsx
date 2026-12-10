/** @vitest-environment jsdom */
// Produce's gap names the form it asks for, and the answer shows that form in its tense (Ane, 10 Dec: "tengo" also fit
// "No ___ nada que hacer aquí", which asked for "tenemos").
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { cardHolding, formHint, tablesFor } from '../src/app/components/word-panel/FormCard';
import { practiceAnswerHidden } from '../src/app/state';
import { loadParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { PRODUCE } from '../src/practice/steps';
import type { LookupResult } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');

/** The language's tables as the app fetches them, read from the built file. */
function tablesOf(language: string): Promise<ParadigmTable | null> {
  // Unzipped here, as a server sending it with Content-Encoding would have it: jsdom's Blob cannot stream.
  const bytes = gunzipSync(readFileSync(`public/forms/paradigms.${language}.txt.gz`));
  const response = { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  return loadParadigms(language, async () => response as unknown as Response);
}

const tables: Record<string, ParadigmTable> = {};

beforeAll(async () => {
  for (const language of ['es', 'fr', 'de']) tables[language] = (await tablesOf(language))!;
});

afterEach(() => {
  cleanup();
  practiceAnswerHidden.value = false;
});

function hint(language: string, lemma: string, printed: string): string | null {
  const found = tablesFor(tables[language]!, lemma, printed, language);
  const card = found && cardHolding(found.tables, printed, language, '');
  return card && formHint(card, printed, language);
}

describe('the form a gap asks for', () => {
  it('names the person and the tense, in the words of the form table', () => {
    expect(hint('es', 'tener', 'tenemos')).toBe('nosotros · present');
    expect(hint('fr', 'parler', 'parlons')).toBe('nous · present');
  });

  it('names every person a form stands for, so that each fits', () => {
    expect(hint('es', 'hablar', 'hablaba')).toBe('yo, él · imperfect');
  });

  it('names a form with a name of its own, and a noun or adjective by its place in the grid', () => {
    expect(hint('es', 'tener', 'teniendo')).toBe('gerund');
    expect(hint('es', 'bueno', 'buenas')).toBe('feminine plural');
    expect(hint('es', 'casa', 'casas')).toBe('plural');
  });
});

describe('a Produce card', () => {
  const found: LookupResult = { ok: true, entry: { word: 'tener', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to have' }] } };

  function produce() {
    return render(
      <WordCard
        lang="es"
        word="tenemos"
        level={1}
        step={PRODUCE}
        result={found}
        choices={null}
        right={null}
        findSentence={() => 'No tenemos nada que hacer aquí.'}
        languageName="Spanish"
        labelled={false}
        onAnswer={() => {}}
        onShown={() => {}}
        onSkip={() => {}}
        onRetry={() => {}}
        onPickDefinition={() => {}}
      />,
    );
  }

  it('names the asked-for form in its gap, without showing the word', async () => {
    produce();
    await waitFor(() => expect(document.querySelector('.practice-blank-hint')?.textContent).toBe('nosotros · present'));
    expect(document.querySelector('.practice-blank')?.getAttribute('aria-label')).toBe('missing word, nosotros · present');
    expect(document.querySelector('.practice-sentence')?.textContent).not.toContain('tenemos');
  });

  it('shows the answer in its tense, the asked-for form picked out among the others', async () => {
    produce();
    await waitFor(() => expect(document.querySelector('.practice-blank-hint')).not.toBeNull());
    fireEvent.click(document.querySelector('.practice-show')!);
    const card = document.querySelector('.practice-answer .forms-card')!;
    expect(card.querySelector('.forms-card-title')?.textContent).toBe('Present (indicative)');
    expect(card.querySelector('.forms-this')?.textContent).toBe('tenemos');
    expect(card.textContent).toContain('tengo');
  });
});
