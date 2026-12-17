import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/preact';
import { patternNameParts, patternSortText } from '../src/phrases/grammar-patterns';
import { PhraseName } from '../src/app/components/vocab/PhraseName';
import { patternFormGroups } from '../src/app/components/vocab/PhraseView';

describe("a pattern's name in Vocabulary", () => {
  it('names the place for the reader\'s word in plain words', () => {
    expect(patternNameParts('volver a + infinitive')).toEqual([{ text: 'volver a' }, { slot: 'do' }]);
    expect(patternNameParts('estar + gerund')).toEqual([{ text: 'estar' }, { slot: 'doing' }]);
    expect(patternNameParts('holder på å + verb')).toEqual([{ text: 'holder på å' }, { slot: 'do' }]);
    expect(patternNameParts('〜なければならない')).toEqual([{ slot: '…' }, { text: 'なければならない' }]);
    expect(patternNameParts('-고 싶다')).toEqual([{ slot: '…' }, { text: '고 싶다' }]);
    expect(patternNameParts('趁……的時候')).toEqual([{ text: '趁' }, { slot: '…' }, { text: '的時候' }]);
    expect(patternNameParts('一邊……一邊……')).toEqual([{ text: '一邊' }, { slot: '…' }, { text: '一邊' }, { slot: '…' }]);
  });

  it('keeps a "+ word" it does not know as written', () => {
    expect(patternNameParts('gå + til + noun')).toEqual([{ text: 'gå + til + noun' }]);
  });

  it('is filed under its first fixed word', () => {
    expect(patternSortText('〜なければならない')).toBe('なければならない');
    expect(patternSortText('volver a + infinitive')).toBe('volver a');
  });

  it('draws the own words in the level\'s mark and the place as a gap, read out as the dictionary names it', () => {
    const { container } = render(<PhraseName row={{ text: 'volver a + infinitive', words: ['volver', 'a', '-ar'], level: 2 }} />);
    expect(container.querySelector('.pattern-name')?.getAttribute('aria-label')).toBe('volver a + infinitive');
    expect([...container.querySelectorAll('.level-mark')].map((el) => el.textContent)).toEqual(['volver a']);
    expect(container.querySelector('.pattern-name-slot')?.textContent).toBe('do');
  });

  it('leaves a fixed phrase as it is', () => {
    const { container } = render(<PhraseName row={{ text: 'darse cuenta', words: ['darse', 'cuenta'], level: 2 }} />);
    expect(container.querySelector('.pattern-name')).toBeNull();
    expect(container.querySelector('.level-mark')?.textContent).toBe('darse cuenta');
  });
});

describe("a pattern's forms in the book", () => {
  it('groups the places by the words there, a sentence start read as inside one, most met first', () => {
    const at = (sentence: string, form: string) => ({ sentence, start: sentence.indexOf(form), end: sentence.indexOf(form) + form.length });
    const groups = patternFormGroups([at('He vuelto a perder las llaves.', 'He vuelto a perder'), at('Vuelvo a leer la carta.', 'Vuelvo a leer'), at('Y vuelvo a leer.', 'vuelvo a leer')], 'es');
    expect(groups.map((g) => [g.form, g.places.length])).toEqual([['vuelvo a leer', 2], ['he vuelto a perder', 1]]);
  });
});
