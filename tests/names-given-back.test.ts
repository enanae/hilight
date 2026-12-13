import { beforeEach, describe, expect, it } from 'vitest';
import { addNameRun, correctionsOf, splitMixedNames } from '../src/app/corrections';

const ordinary = new Set(['ahora', 'tío', 'piedra', 'filosofal', 'terrenos']);
const isOrdinary = (word: string) => ordinary.has(word.toLowerCase());
const linking = new Set(['de', 'del', 'la']);

describe('splitMixedNames (Ane, 13 Dec)', () => {
  beforeEach(() => localStorage.clear());

  it('gives back an ordinary word glued onto a name, and keeps the name ignored', () => {
    addNameRun('es', 'Ginny Ahora', { quiet: true });
    expect(splitMixedNames('es', isOrdinary, linking)).toEqual(['Ahora']);
    const { names, joins } = correctionsOf('es');
    expect(names).toEqual(['Ginny']);
    expect(joins).toEqual([]);
  });

  it('leaves names made only of names, or only of ordinary words', () => {
    addNameRun('es', 'Harry Potter', { quiet: true });
    addNameRun('es', 'Piedra Filosofal', { quiet: true });
    addNameRun('es', 'Terrenos de Hogwarts', { quiet: true });
    expect(splitMixedNames('es', isOrdinary, linking)).toEqual([]);
    expect(correctionsOf('es').names).toEqual(['Harry Potter', 'Piedra Filosofal', 'Terrenos de Hogwarts']);
  });
});
