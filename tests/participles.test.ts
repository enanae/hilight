// @vitest-environment node
// A participle with an ending the table of forms does not list follows its verb (src/forms/participles.ts).
import { describe, expect, it } from 'vitest';
import { verbOfParticiple } from '../src/forms/participles';

/** A table of forms: each spelling's dictionary forms; a spelling it lacks is null. */
const table = (rows: Record<string, string[]>) => (spelling: string) => rows[spelling] ?? null;

const russian = table({
  построенный: ['построить'],
  смотрящий: ['смотреть'],
  отличающийся: ['отличаться'],
  любимый: ['любить', 'любимый'],
  взятый: ['взять'],
  питый: ['пить'],
  каменный: ['каменный'],
});

const verbsOf = (language: string, words: string[], answers: (spelling: string) => string[] | null) =>
  Object.fromEntries(words.map((word) => [word, verbOfParticiple(language, word, answers)]));

describe('a participle with an ending', () => {
  it('follows its verb in Russian, in its long and short forms and with -ся', () => {
    expect(verbsOf('ru', ['построенные', 'построена', 'смотрящих', 'отличающимся', 'взяты'], russian)).toEqual({
      построенные: ['построить'],
      построена: ['построить'],
      смотрящих: ['смотреть'],
      отличающимся: ['отличаться'],
      взяты: ['взять'],
    });
  });

  it('keeps the participle too where the dictionary has it as a word of its own', () => {
    expect(verbOfParticiple('ru', 'любимыми', russian)).toEqual(['любить', 'любимый']);
  });

  it('is no verb where the first form is only an adjective, or unknown', () => {
    expect(verbsOf('ru', ['каменные', 'неизвестными', 'Москва'], russian)).toEqual({ каменные: null, неизвестными: null, Москва: null });
  });

  it('leaves a short name that ends as a short form does (Пита, of Пит)', () => {
    expect(verbOfParticiple('ru', 'пита', russian)).toBeNull();
  });

  it('follows its verb in Polish', () => {
    const polish = table({ siedzący: ['siedzieć', 'siedzący'], zbudowany: ['zbudować'] });
    expect(verbsOf('pl', ['siedzącego', 'zbudowanych'], polish)).toEqual({ siedzącego: ['siedzieć', 'siedzący'], zbudowanych: ['zbudować'] });
  });

  it('follows its verb in Finnish, where the stem changes before an ending', () => {
    const finnish = table({ oleva: ['olla'], koskeva: ['koskea'], annettu: ['antaa'], tehty: ['tehdä'], tapahtunut: ['tapahtua'], esittämä: ['esittää'], Varsova: ['Varsova'] });
    expect(verbsOf('fi', ['olevien', 'koskevasta', 'annetun', 'tehdyissä', 'tapahtuneen', 'esittämät'], finnish)).toEqual({
      olevien: ['olla'],
      koskevasta: ['koskea'],
      annetun: ['antaa'],
      tehdyissä: ['tehdä'],
      tapahtuneen: ['tapahtua'],
      esittämät: ['esittää'],
    });
  });

  it('finds the "more" and "most" of a Finnish adjective, which are no verb', () => {
    const finnish = table({ suurempi: [], uusin: ['uusi'] });
    expect(verbsOf('fi', ['suurempaa', 'uusimman'], finnish)).toEqual({ suurempaa: ['suurempi'], uusimman: ['uusi'] });
  });

  it('is left alone in a language without rules', () => {
    expect(verbOfParticiple('es', 'построенные', russian)).toBeNull();
  });
});
