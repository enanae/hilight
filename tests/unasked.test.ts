import { describe, expect, it } from 'vitest';
import { gluedToPicture, insideSentence, markableUnasked } from '../src/reader/unasked';

function paragraph(html: string): HTMLElement {
  const p = document.createElement('p');
  p.innerHTML = html;
  document.body.append(p);
  return p;
}

const word = (p: HTMLElement, text: string) => [...p.querySelectorAll<HTMLElement>('.hl-word')].find((s) => s.textContent === text)!;
const w = (text: string) => `<span class="hl-word" data-word="${text.toLowerCase()}">${text}</span>`;

describe('words the app may mark on its own', () => {
  it('leaves out a word piece right after a picture letter, also inside an inline element', () => {
    const p = paragraph(`<img alt="E">${w('ntre')} ${w('nos')} <span class="cap"><img alt="A"></span><em>${w('lgo')}</em>`);
    expect(gluedToPicture(word(p, 'ntre'))).toBe(true);
    expect(gluedToPicture(word(p, 'nos'))).toBe(false);
    expect(gluedToPicture(word(p, 'lgo'))).toBe(true);
  });

  it('a picture with a space after it does not glue', () => {
    const p = paragraph(`<img alt="x"> ${w('casa')}`);
    expect(gluedToPicture(word(p, 'casa'))).toBe(false);
  });

  it('leaves out a word printed only with a capital that is not an ordinary word, where capitals show names', () => {
    const p = paragraph(`${w('Luis')} ${w('Entonces')} ${w('Rosa')} ${w('rosa')}`);
    const lower = new Set(['rosa']);
    const context = (language: string) => ({ language, seenInLowerCase: (x: string) => lower.has(x), capitalInsideSentence: (x: string) => x !== 'pasaba', ordinary: (_l: string, printed: string) => printed === 'Entonces' });
    expect(markableUnasked(word(p, 'Luis'), context('es'))).toBe(false);
    expect(markableUnasked(word(p, 'Entonces'), context('es'))).toBe(true);
    // Printed in lower case elsewhere in the chapter: a word.
    expect(markableUnasked(word(p, 'Rosa'), context('es'))).toBe(true);
    // A capital only ever at a sentence's start says nothing.
    const q = paragraph(`${w('Pasaba')}`);
    expect(markableUnasked(word(q, 'Pasaba'), context('es'))).toBe(true);
    // German nouns all have capitals: capitals say nothing.
    expect(markableUnasked(word(p, 'Luis'), context('de'))).toBe(true);
  });

  it('tells a word inside a sentence from one at its start', () => {
    const p = paragraph(`${w('Pasaba')} el día. ${w('Luego')} vio a ${w('Luis')} y dijo: «${w('Vamos')}». ¿${w('Qué')}?`);
    expect(insideSentence(word(p, 'Pasaba'))).toBe(false);
    expect(insideSentence(word(p, 'Luego'))).toBe(false);
    expect(insideSentence(word(p, 'Luis'))).toBe(true);
    expect(insideSentence(word(p, 'Vamos'))).toBe(true);
  });

  it('leaves out a word inside a saved phrase on the page, but counts the same word met outside it', () => {
    const p = paragraph(`<span class="hl-chunk" data-level="2">${w('河馬')}${w('沒有')}</span>${w('沒有')}`);
    const context = { language: 'zh', seenInLowerCase: () => true, capitalInsideSentence: () => false, ordinary: () => true };
    const spans = [...p.querySelectorAll<HTMLElement>('.hl-word')];
    expect(spans.map((s) => markableUnasked(s, context))).toEqual([false, false, true]);
  });
});
