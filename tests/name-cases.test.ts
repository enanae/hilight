// Names printed in another case than their page's (src/dictionary/name-cases.ts).
import { describe, expect, it } from 'vitest';
import { nameForms } from '../src/dictionary/compounds';
import { nameCaseForms } from '../src/dictionary/name-cases';

describe('nameCaseForms', () => {
  it.each([
    ['uk', 'Барселоні', 'Барселона'],
    ['uk', 'Каталонії', 'Каталонія'],
    ['uk', 'Китаю', 'Китай'],
    ['uk', 'Уельсу', 'Уельс'],
    ['uk', 'Іваном', 'Іван'],
    ['uk', 'Сергієві', 'Сергій'],
    ['uk', 'Ользі', 'Ольга'],
    ['uk', 'Павла', 'Павло'],
    ['uk', 'Мукачева', 'Мукачево'],
    ['ru', 'Италии', 'Италия'],
    ['ru', 'Лондоном', 'Лондон'],
    ['ru', 'Китае', 'Китай'],
    ['ru', 'Волгой', 'Волга'],
    ['ru', 'Казани', 'Казань'],
    ['pl', 'Japonii', 'Japonia'],
    ['pl', 'Londynie', 'Londyn'],
    ['pl', 'Krakowie', 'Kraków'],
    ['pl', 'Włoszech', 'Włochy'],
    ['pl', 'Kanadyjczykiem', 'Kanadyjczyk'],
  ])('gives the dictionary form of a name in another case (%s %s)', (language, printed, name) => {
    expect(nameCaseForms(language, printed)).toContain(name);
  });

  it('does not read a name in -а as one in -о: Роза is Rose, not Розо (Roseau)', () => {
    expect(nameCaseForms('uk', 'Роза')).toEqual(['Роз']);
  });

  it('leaves a Polish adjective to its own word: Nowego (Jorku) is "new", not the town Nowe', () => {
    expect(nameCaseForms('pl', 'Nowego')).toEqual([]);
  });

  it('does not read an adjective as a town: Советском is no Советск', () => {
    expect(nameCaseForms('ru', 'Советском')).toEqual([]);
  });

  it('gives none for a short name, or for a language without rules', () => {
    expect(nameCaseForms('uk', 'Яну')).toEqual([]);
    expect(nameCaseForms('fi', 'Barcelonassa')).toEqual([]);
  });
});

it('asks for the name as it is printed first', () => {
  expect(nameForms('uk', 'Барселоні')[0]).toBe('Барселоні');
  expect(nameForms('uk', 'Барселоні')).toContain('Барселона');
});
