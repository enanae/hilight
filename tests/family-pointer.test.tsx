/** @vitest-environment jsdom */
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FamilyPointer } from '../src/app/components/word-panel/FamilyPointer';

afterEach(cleanup);

describe('the way from Context to the parts on the Family tab (root cause 5)', () => {
  it('shows the parts as the low line splits them, and a press opens Family', () => {
    const onOpen = vi.fn();
    render(<FamilyPointer parts={{ kind: 'parts', parts: [{ text: 'Schlaf', meaning: 'sleep' }, { text: 'Zimmer', meaning: 'room' }] }} lang="de" word="Schlafzimmer" onOpen={onOpen} />);
    const button = document.querySelector<HTMLButtonElement>('.family-pointer')!;
    expect(button.textContent).toBe('Schlaf + Zimmer');
    expect(button.getAttribute('aria-label')).toBe('The parts of Schlafzimmer, on the Family tab');
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('names the shared syllable and the word it comes from for Korean', () => {
    render(<FamilyPointer parts={{ kind: 'shared', shared: { syllable: '관', hanja: '館', example: '도서관', exampleMeaning: 'library' } }} lang="ko" word="미술관" onOpen={() => {}} />);
    expect(document.querySelector('.family-pointer')!.textContent).toBe('관 · 도서관');
  });

  it('is not there for a word with no parts', () => {
    render(<FamilyPointer parts={null} lang="de" word="jetzt" onOpen={() => {}} />);
    expect(document.querySelector('.family-pointer')).toBeNull();
  });
});
