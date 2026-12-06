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
    const { container } = render(<FormsView word="듣다" printed="듣고" entry={null} marks={false} nameLabel={null} onFix={null} />);
    expect(container.querySelector('.forms-what')?.textContent).toBe('듣고 is a form of 듣다.');
  });

  it('calls a printed word the dictionary form when it is saved as it is printed', () => {
    language.value = 'ko';
    const { container } = render(<FormsView word="일부러" printed="일부러" entry={null} marks={false} nameLabel={null} onFix={null} />);
    expect(container.querySelector('.forms-what')?.textContent).toBe('일부러 is the dictionary form.');
  });

  it('does not take a capital letter for another form', () => {
    language.value = 'de';
    const { container } = render(<FormsView word="garten" printed="Garten" entry={null} marks={false} nameLabel={null} onFix={null} />);
    expect(container.querySelector('.forms-what')?.textContent).toBe('Garten is the dictionary form.');
  });
});
