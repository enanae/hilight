import { render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { FormsView } from '../src/app/components/word-panel/FormsView';
import { language } from '../src/app/state';

describe("the Forms tab's first line", () => {
  afterEach(() => {
    language.value = 'es';
  });

  it('calls a printed word a form of the dictionary form the analyser saved it under', () => {
    language.value = 'ko';
    const { container } = render(<FormsView word="듣다" printed="듣고" entry={null} />);
    expect(container.querySelector('.forms-what')?.textContent).toBe('듣고 is a form of 듣다.');
  });

  it('calls a printed word the dictionary form when it is saved as it is printed', () => {
    language.value = 'ko';
    const { container } = render(<FormsView word="일부러" printed="일부러" entry={null} />);
    expect(container.querySelector('.forms-what')?.textContent).toBe('일부러 is the dictionary form.');
  });

  it('does not take a noun\'s capital in the dictionary\'s entry for another form (first-page check: Schwester is a form of Schwester)', () => {
    language.value = 'de';
    const entry = { word: 'Schwester', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'sister' }] };
    const { container } = render(<FormsView word="schwester" printed="Schwester" entry={entry} />);
    expect(container.querySelector('.forms-what')?.textContent).toBe('Schwester is the dictionary form.');
  });

  it('does not take a capital letter for another form', () => {
    language.value = 'de';
    const { container } = render(<FormsView word="garten" printed="Garten" entry={null} />);
    expect(container.querySelector('.forms-what')?.textContent).toBe('Garten is the dictionary form.');
  });

  it('names only the forms of the dictionary entry whose meaning is shown (first-page check: dans is not the plural of dan)', () => {
    language.value = 'fr';
    const entry = {
      word: 'dans',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Preposition', text: 'in, inside', group: 0 },
        { partOfSpeech: 'Noun', text: 'plural of dan', formOf: true as const, lemma: 'dan', group: 1 },
      ],
    };
    const own = render(<FormsView word="dans" printed="dans" entry={entry} shown={{ text: 'in, inside', partOfSpeech: 'preposition' }} />);
    expect(own.container.querySelector('.forms-what')?.textContent).toBe('dans is the dictionary form.');
    expect(own.container.textContent).not.toContain('dan ');
    own.unmount();
    // Without a meaning shown (or with an entry cached before groups were kept) every form line is named, as before.
    const all = render(<FormsView word="dans" printed="dans" entry={entry} />);
    expect(all.container.querySelector('.forms-what')?.textContent).toBe('dans: plural of dan');
  });

  it('names the forms of the shown meaning\'s own entry (porte "door" is a noun, "inflection of porter" another word)', () => {
    language.value = 'fr';
    const entry = {
      word: 'porte',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'door', group: 0 },
        { partOfSpeech: 'Verb', text: 'inflection of porter', formOf: true as const, lemma: 'porter', group: 1 },
        { partOfSpeech: 'Verb', text: 'to carry', group: 1 },
      ],
    };
    const door = render(<FormsView word="porte" printed="porte" entry={entry} shown={{ text: 'door', partOfSpeech: 'noun' }} />);
    expect(door.container.querySelector('.forms-what')?.textContent).toBe('porte is the dictionary form.');
    door.unmount();
    const carry = render(<FormsView word="porte" printed="porte" entry={entry} shown={{ text: 'to carry', partOfSpeech: 'verb' }} />);
    expect(carry.container.querySelector('.forms-what')?.textContent).toBe('porte: inflection of porter');
  });
});
