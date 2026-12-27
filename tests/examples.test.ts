import { describe, expect, it } from 'vitest';
import { exampleQuality, isGoodExample, keysOfExample, keysOfSentence, tidyExample } from '../src/text/examples';
import { splitSentences } from './support/split-sentences';
import { joinDropCaps } from '../src/epub/drop-caps';

describe('example sentences for practice cards (fix story S7)', () => {
  it('gives the words of a good example in one go, the same as asked for apart, and none for a poor one', () => {
    for (const sentence of ['Marta vivía en una casa con Nick Casi Decapitado.', ' «Sucesores de Rivadeneyra». ', 'Buenas noches.', 'Capítulo uno: La casa del río', 'ntre la muerte del rey.']) {
      const quality = exampleQuality(sentence, 'es');
      expect(keysOfExample(sentence, 'es')).toEqual(quality && { keys: keysOfSentence(sentence, 'es'), quality });
    }
  });

  it('knows a whole sentence of two words as a short one, and a single word or a heading as none', () => {
    expect(exampleQuality('Estoy cantando.', 'es')).toBe('short');
    expect(exampleQuality('¿Qué estás haciendo?', 'es')).toBe('good');
    expect(exampleQuality('¡Zas!', 'es')).toBe(null);
    expect(exampleQuality('El fuego', 'es')).toBe(null);
  });

  it('takes whole sentences of running text', () => {
    expect(isGoodExample('Marta vivía en una casa pequeña junto al río.', 'es')).toBe(true);
    expect(isGoodExample('—¿Y por qué soy yo Rey?', 'es')).toBe(true);
    expect(isGoodExample('El niño comenzó a rezar:', 'es')).toBe(true);
    expect(isGoodExample('«Sucesores de Rivadeneyra».', 'es')).toBe(true);
    expect(isGoodExample('一人の下人が、羅生門の下で雨やみを待っていた。', 'ja')).toBe(true);
  });

  it('knows the end of a sentence in every script, and a Thai one that no mark ends', () => {
    expect(exampleQuality('सब जगह बड़े-बड़े खेत फैल चुके थे।', 'hi')).toBe('good');
    expect(exampleQuality('هل سيتذكر اخي أن يسقي أشجاري؟', 'ar')).toBe('good');
    expect(exampleQuality('มันบินได้เร็วกว่าความเร็วเสียง', 'th')).toBe('good');
    expect(exampleQuality('เด็กคนหนึ่งคือลูก', 'th')).toBe('short');
    for (const [heading, language] of [['स्तर 1', 'hi'], ['المستوى 1', 'ar'], ['ระดับ 1', 'th'], ['เช่นกัน', 'th']] as const) expect(exampleQuality(heading, language)).toBe(null);
  });

  it('leaves out contents lines, headings, page numbers and pieces cut short', () => {
    expect(isGoodExample('« 11Una donnina', 'it')).toBe(false);
    expect(isGoodExample('Capítulo uno: La casa del río', 'es')).toBe(false);
    expect(isGoodExample('Buenas noches.', 'es')).toBe(false);
    expect(isGoodExample('ntre la muerte del rey que rabió y el advenimiento.', 'es')).toBe(false);
    expect(isGoodExample('Acordóse, sin embargo, de que', 'es')).toBe(false);
  });

  it('drops a quote mark that opens or closes a quotation running on beyond the sentence', () => {
    expect(tidyExample('«Hola, Marta, ¿cómo estás?')).toBe('Hola, Marta, ¿cómo estás?');
    expect(tidyExample('Ya es tarde.»')).toBe('Ya es tarde.');
    expect(tidyExample('Dijo «basta» y se fue.')).toBe('Dijo «basta» y se fue.');
    expect(tidyExample('"Come here.')).toBe('Come here.');
    expect(tidyExample('He said "no" twice.')).toBe('He said "no" twice.');
  });

  it('does not end a sentence at an initial', () => {
    expect(splitSentences('Pero S. M. no dijo nada. Luego se fue.', 'es')).toEqual(['Pero S. M. no dijo nada.', 'Luego se fue.']);
    expect(splitSentences('Vino a las 5 p. m. y se fue.', 'es')).toEqual(['Vino a las 5 p. m. y se fue.']);
    // After "!" or "?" a lowercase word stays in a sentence of its own (a test of the popup puts "¡Marta!" before "vivía").
    expect(splitSentences('¡Marta! vivía en una casa.', 'es')).toEqual(['¡Marta!', 'vivía en una casa.']);
  });
});

describe('drop caps drawn as pictures', () => {
  const parse = (html: string) => new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');

  it('puts the letter back into its word', () => {
    const doc = parse('<p class="nind"><span class="figleftup"><img alt="E" src="e.png"/></span>ntre la muerte</p>');
    expect(joinDropCaps(doc)).toBe(1);
    expect(doc.body.textContent).toBe('Entre la muerte');
    expect(doc.querySelector('span.figleftup')?.textContent).toBe('E');
  });

  it('leaves other pictures alone', () => {
    const doc = parse('<p>Una casa <img alt="A" src="a.png"/> grande.</p><p><img alt="Mapa" src="m.png"/>al norte</p><p><img alt="B" src="b.png"/> Bonito.</p>');
    expect(joinDropCaps(doc)).toBe(0);
    expect(doc.querySelectorAll('img')).toHaveLength(3);
  });
});

describe('line breaks inside Japanese and Chinese text (fix story S8)', () => {
  it('are dropped between two of their characters, and kept elsewhere', async () => {
    const { joinCjkLineBreaks } = await import('../src/epub/cjk-line-breaks');
    const doc = new DOMParser().parseFromString('<body><p>大きな円柱に、きりぎ\nりすが一匹。広い門 \n の下には</p><p>Two\nlines 日本\nhere</p><pre>行\n行</pre></body>', 'text/html');
    joinCjkLineBreaks(doc);
    const [first, second] = [...doc.querySelectorAll('p')].map((p) => p.textContent);
    expect(first).toBe('大きな円柱に、きりぎりすが一匹。広い門の下には');
    expect(second).toBe('Two\nlines 日本\nhere');
    expect(doc.querySelector('pre')!.textContent).toBe('行\n行');
  });
});
