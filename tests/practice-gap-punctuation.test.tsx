/** @vitest-environment jsdom */
// A gap at a line's end keeps the punctuation touching it on its line (Ane, 10 Dec: a full stop alone on the next line).
import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CardSentence, PatternSentence, PhraseSentence, withHidden } from '../src/app/components/practice/card-parts';

afterEach(cleanup);

describe('a gap and the punctuation touching it', () => {
  it('stand together in one unbroken piece, the rest of the sentence as it was', () => {
    const { container } = render(<CardSentence text="contemplando el brillo de su piel." word="piel" lang="es" level={1} blank />);
    const kept = container.querySelector('.practice-kept')!;
    expect(kept.querySelector('.practice-blank')).not.toBeNull();
    expect(kept.textContent).toBe('___.');
    expect(container.querySelector('.practice-sentence')!.textContent).toBe('contemplando el brillo de su ___.');
  });

  it('take an opening mark before it and a closing one after it, up to the spaces', () => {
    const { container } = render(<CardSentence text='Dijo: «¿Piel?» y se fue.' word="piel" lang="es" level={1} blank />);
    expect(container.querySelector('.practice-kept')!.textContent).toBe('«¿___?»');
    expect(container.querySelector('.practice-sentence')!.textContent).toBe('Dijo: «¿___?» y se fue.');
  });

  it("hold in a phrase's sentence, in a grammar pattern's and in a definition with the word hidden too", () => {
    const phrase = render(<PhraseSentence text="Lo hizo de nuevo." phrase="de nuevo" lang="es" level={1} blank />).container;
    expect(phrase.querySelector('.practice-kept')!.textContent).toBe('___.');
    const pattern = render(<PatternSentence pieces={[{ text: 'Lo voy a ', own: false }, { text: 'hacer', own: true }, { text: '.', own: false }]} lang="es" level={1} blank />).container;
    expect(pattern.querySelector('.practice-kept')!.textContent).toBe('___.');
    const definition = render(<p>{withHidden('to look at a piel.', ['piel'])}</p>).container;
    expect(definition.querySelector('.practice-kept')!.textContent).toBe('___.');
  });

  it('stop at the nearest letter in a script without spaces, so that the sentence can go on to the next line', () => {
    const { container } = render(<CardSentence text="４羽の鳥も水を飲もうとしている。" word="鳥" lang="ja" level={1} blank={false} />);
    expect(container.querySelector('.practice-kept')).toBeNull();
    expect(container.querySelector('.practice-sentence')!.textContent).toBe('４羽の鳥も水を飲もうとしている。');
  });

  it('leave a gap between spaces as it was', () => {
    const { container } = render(<CardSentence text="la piel blanca" word="piel" lang="es" level={1} blank />);
    expect(container.querySelector('.practice-kept')).toBeNull();
    expect(container.querySelector('.practice-sentence')!.textContent).toBe('la ___ blanca');
  });
});
