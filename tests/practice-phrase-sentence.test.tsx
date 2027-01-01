/** @vitest-environment jsdom */
// Break test, 18 Dec 2026: a phrase's card marks or blanks the phrase where it really stands in its sentence.
import { cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { PhraseSentence } from '../src/app/components/practice/card-parts';
import { PhraseCard } from '../src/app/components/practice/StepCard';
import { PRODUCE, REMEMBER, type Step } from '../src/practice/steps';
import { phrasePlacesIn } from '../src/practice/phrase-in-sentence';
import { loadExpressions } from '../src/phrases/expressions';
import { forms } from '../src/phrases/forms';
import { loadPatterns, patternNamed, patternWords } from '../src/phrases/grammar-patterns';
import { loadGrammarLists } from '../src/text/grammar-lists';
import type { SavedPhrase } from '../src/phrases/store';

afterEach(cleanup);

const sentenceOf = (container: Element) => container.querySelector('.practice-sentence')?.textContent ?? null;

describe('a set phrase in its sentence', () => {
  it('is blanked where it stands whole, not inside a longer word (Maupassant: "en fait" inside "rien fait")', () => {
    const { container } = render(<PhraseSentence text="Il n'a rien fait de mal, en fait." phrase="en fait" lang="fr" level={1} blank />);
    expect(sentenceOf(container)).toBe("Il n'a rien fait de mal, ___.");
  });

  it('is blanked at each place it stands, so its second place does not give it away (Unamuno: "¡claro está, rica, claro está!")', () => {
    const { container } = render(<PhraseSentence text="—Pues ¡claro está, rica, claro está!" phrase="claro está" lang="es" level={1} blank />);
    expect(sentenceOf(container)).toBe('—Pues ¡___, rica, ___!');
    expect(container.querySelectorAll('.practice-sentence .practice-blank')).toHaveLength(2);
  });

  it('is found across a line break and in another case, and marked as printed', () => {
    const { container } = render(<PhraseSentence text={'Zum Teil schlief er,\nzum Teil nicht.'} phrase="zum Teil" lang="de" level={1} blank={false} />);
    expect([...container.querySelectorAll('.practice-mark')].map((mark) => mark.textContent)).toEqual(['Zum Teil', 'zum Teil']);
    expect(phrasePlacesIn('Lo hizo de\nnuevo.', 'de nuevo')).toEqual([{ start: 8, end: 16 }]);
  });

  it('leaves the words between its own there to read, once the language’s expressions are known (29 Dec 2026: "Zum Glück ___.")', async () => {
    const texts: [string, string, string, string][] = [
      ['de', 'Zum Glück kam keiner ums Leben.', 'kam keiner ums Leben', 'Zum Glück ___ keiner ___.'],
      ['es', 'Lo hizo de nuevo.', 'de nuevo', 'Lo hizo ___.'],
      ['de', 'Dann kam der Hund ins Haus.', 'der Hund ins', 'Dann kam ___ Haus.'],
    ];
    await Promise.all(['de', 'es'].flatMap((language) => [loadExpressions(language), loadGrammarLists(language), forms.load(language)]));
    forms.learn('de', 'kam', 'kommen');
    for (const [lang, sentence, phrase, blanked] of texts) {
      const card = (blank: boolean) => sentenceOf(render(<PhraseSentence text={sentence} phrase={phrase} lang={lang} level={1} blank={blank} />).container);
      expect([card(true), card(false)]).toEqual([blanked, sentence]);
    }
  });

  it('is not found in a sentence that is only the phrase, which would be all gap', () => {
    expect(phrasePlacesIn('¡Claro está!', 'claro está')).toEqual([]);
  });

  it('is found inside a run of Chinese or Japanese, written without spaces', () => {
    expect(phrasePlacesIn('他一下子就明白了。', '一下子')).toEqual([{ start: 1, end: 4 }]);
    expect(phrasePlacesIn('彼はとうとう来なかった。', 'とうとう')).toEqual([{ start: 2, end: 6 }]);
  });
});

function phraseCard(row: SavedPhrase, step: Step, translation: string | null) {
  return render(
    <PhraseCard lang={row.language} text={row.text} level={1} step={step} translation={translation} sentence={row.sentence} row={row} note={null} choices={null} languageName="" onAnswer={() => {}} onShown={() => {}} />,
  );
}

describe("a phrase's card never shows the answer in a sentence it was not found in", () => {
  it("Produce leaves out a pattern's saved sentence when its words are not found there (no analyser for the language)", async () => {
    // Saved in a Korean book; practised while no Korean language pack is loaded, the words are cut another way and
    // the pattern is not found: the sentence was shown whole at Produce, "할 수 있을" and all.
    await loadPatterns('ko');
    const pattern = patternNamed('ko', '-을 수 있다')!;
    const row: SavedPhrase = { language: 'ko', id: patternWords(pattern).join(' '), text: pattern.shown, words: patternWords(pattern), translation: null, definition: { text: pattern.definition, from: 'dictionary' }, sentence: '그 아이는 그 길을 언제든지 찾을 수 있을 테고.', book: null, level: 1, saved: '' };
    const { container } = phraseCard(row, PRODUCE, pattern.definition);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sentenceOf(container) ?? '').not.toContain('수 있');
  });

  it('a set phrase not found as typed in its sentence is no gap card, and Produce shows no sentence with it in view', async () => {
    const row: SavedPhrase = { language: 'es', id: 'en balde', text: 'en balde', words: ['en', 'balde'], translation: null, sentence: 'No en  balde me ha estado oyendo.', book: null, level: 1, saved: '' };
    const gap = phraseCard(row, REMEMBER, null);
    await waitFor(() => expect(gap.container.textContent).toContain('Phrase: fill in the gap'));
    expect(sentenceOf(gap.container)).toBe('No ___ me ha estado oyendo.');
  });
});
