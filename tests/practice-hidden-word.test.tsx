/** @vitest-environment jsdom */
// The card's question hides the word only where it stands whole (Ane, 10 Dec: "moto" was blanked inside
// "motorcycle", and the question read "___rcycle").
import { render } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { withHidden } from '../src/app/components/practice/card-parts';

const shown = (text: string, hide: string[]) => render(<p>{withHidden(text, hide)}</p>).container.textContent;

describe('the word hidden in a definition', () => {
  it('leaves a longer word that starts with it whole', () => {
    expect(shown('motorcycle', ['moto'])).toBe('motorcycle');
    expect(shown('a small motorbike', ['moto'])).toBe('a small motorbike');
  });

  it('still hides the word where it stands whole', () => {
    expect(shown('taco (a Mexican dish); Taco Tuesday', ['taco'])).toBe('___ (a Mexican dish); ___ Tuesday');
  });
});
