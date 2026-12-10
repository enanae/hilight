import { describe, expect, it } from 'vitest';
import { nameRun, runText, startsSentence, suggestedRun, type TextWord } from '../src/text/name-guess';

/** The words of a text, each with what follows it up to the next word. */
function wordsOf(text: string): TextWord[] {
  const found = [...text.matchAll(/[\p{L}\p{M}]+/gu)];
  return found.map((match, i) => ({ printed: match[0], after: text.slice(match.index + match[0].length, found[i + 1]?.index ?? text.length) }));
}

const index = (words: TextWord[], word: string) => words.findIndex((w) => w.printed === word);
const never = () => false;
const run = (text: string, word: string, language = 'es', isWord: (i: number) => boolean = never) => {
  const words = wordsOf(text);
  const found = nameRun(words, index(words, word), language, isWord);
  return found ? runText(words, found.start, found.end) : null;
};

describe('nameRun (NM3)', () => {
  it('reads words in capitals throughout as a name only when the language does not have them (Ane, 10 Dec)', () => {
    const text = '—¡DUDLEY! ¡SEÑOR DURSLEY! ¡VENGAN A VER A LA SERPIENTE! ¡NO VAN A CREER LO QUE ESTÁ HACIENDO!';
    const words = wordsOf(text);
    const ordinary = new Set(['señor', 'vengan', 'a', 'ver', 'la', 'serpiente', 'no', 'van', 'creer', 'lo', 'que', 'está', 'haciendo']);
    const isWord = (i: number) => ordinary.has(words[i]!.printed.toLowerCase());
    const at = (word: string) => {
      const found = nameRun(words, index(words, word), 'es', isWord);
      return found ? runText(words, found.start, found.end) : null;
    };
    expect(at('SERPIENTE')).toBeNull();
    expect(at('VER')).toBeNull();
    expect(at('DURSLEY')).toBe('DURSLEY');
    expect(at('DUDLEY')).toBe('DUDLEY');
  });

  it('takes a name of two words from either of them', () => {
    expect(run('Su hermano Tomás Ruiz hablaba poco.', 'Tomás')).toBe('Tomás Ruiz');
    expect(run('Su hermano Tomás Ruiz hablaba poco.', 'Ruiz')).toBe('Tomás Ruiz');
  });

  it('keeps the linking words inside a name, never at its ends', () => {
    expect(run('los vecinos de Villanueva del Río.', 'Río')).toBe('Villanueva del Río');
    expect(run('los vecinos de Villanueva del Río.', 'Villanueva')).toBe('Villanueva del Río');
    expect(run('en la calle San Martín, donde', 'Martín')).toBe('San Martín');
  });

  it('does not cross punctuation', () => {
    expect(run('Su vecina, doña Rosa, tenía un jardín.', 'Rosa')).toBe('Rosa');
    expect(run('y vino Marta. Tomás no.', 'Marta')).toBe('Marta');
  });

  it('leaves out a dictionary word that only starts the sentence', () => {
    const words = wordsOf('Paz llegó. Ayer Tomás Ruiz vino.');
    const isWord = (i: number) => ['Paz', 'Ayer'].includes(words[i]!.printed);
    expect(nameRun(words, index(words, 'Paz'), 'es', isWord)).toBeNull();
    const found = nameRun(words, index(words, 'Tomás'), 'es', isWord);
    expect(found && runText(words, found.start, found.end)).toBe('Tomás Ruiz');
  });

  it('takes a word at the start of a sentence that is not in the dictionary', () => {
    expect(run('Marta vivía en una casa pequeña.', 'Marta')).toBe('Marta');
  });

  it('gives nothing for a word in lower case', () => {
    expect(run('flores de color rosa.', 'rosa')).toBeNull();
  });

  it('is off in German, where every noun has a capital', () => {
    expect(run('Der Hund von Frau Müller bellt.', 'Müller', 'de')).toBeNull();
  });

  it('says where a sentence starts', () => {
    const words = wordsOf('—¿Vienes? Marta dijo que sí.');
    expect(startsSentence(words, 0)).toBe(true);
    expect(startsSentence(words, index(words, 'Marta'))).toBe(true);
    expect(startsSentence(words, index(words, 'dijo'))).toBe(false);
  });
});

describe('suggestedRun (Chinese)', () => {
  it('finds the suggested name that covers a word', () => {
    const words: TextWord[] = ['骆', '闻', '舟', '笑', '了'].map((printed) => ({ printed, after: '' }));
    expect(suggestedRun(words, 1, ['骆闻舟'])).toEqual({ start: 0, end: 2 });
    expect(suggestedRun(words, 3, ['骆闻舟'])).toBeNull();
  });
});
