// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { asMet, languageParadigms, parseParadigms, spellingsOf } from '../src/forms/paradigms';

const FILE = [
  '#hilight-paradigms 1 nb',
  '@noun indef.sg def.sg indef.pl def.pl',
  '@verb inf pres past perf imp pass part.pres',
  'barn\tnoun\t= 4et = 4a/4ene\tn',
  'seng\tnoun\t= 4a/4en 4er 4ene\tmf',
  'skje\tnoun\t= 4en 4er 4ene\tm',
  'esel\tnoun\t= 4et = 4a\tn',
  'mor\tnoun\t= 3en/3a 1ødre 1ødrene\tmf',
  'dra\tverb\t= 3r 2o/2og 3tt = 3s 3gende',
  'kan\tverb\t= = 2nne 2nnet - - -',
  '!unsplit kanskje',
  '',
].join('\n');

describe('a cell with several spellings (Bokmål)', () => {
  const table = parseParadigms(FILE);

  it('shows the most used one and keeps the others', () => {
    const [seng] = table.of('seng');
    expect(seng!.cells.get('def.sg')).toBe('senga');
    expect(spellingsOf(seng!, 'def.sg')).toEqual(['senga', 'sengen']);
  });

  it('finds the dictionary word from any spelling', () => {
    expect(table.lemmasOf('sengen')).toEqual(['seng']);
    expect(table.lemmasOf('drog')).toEqual(['dra']);
    expect(table.lemmasOf('barnene')).toEqual(['barn']);
  });

  it('shows the spelling the book printed', () => {
    const [seng] = table.of('seng');
    expect(asMet(seng!, (form) => form === 'sengen').cells.get('def.sg')).toBe('sengen');
    expect(asMet(seng!, () => false).cells.get('def.sg')).toBe('senga');
  });
});

describe('compound nouns and the genitive (Bokmål)', () => {
  const table = languageParadigms('nb', FILE);

  it('makes a compound from its last noun when the first part is a word', () => {
    expect(table.lemmasOf('eselbarnet')).toEqual(['eselbarn']);
    const [eselbarn] = table.of('eselbarn');
    expect([...eselbarn!.cells.values()]).toEqual(['eselbarn', 'eselbarnet', 'eselbarn', 'eselbarna']);
    expect(spellingsOf(eselbarn!, 'def.pl')).toEqual(['eselbarna', 'eselbarnene']);
  });

  it('does not split a name that only ends in a noun', () => {
    expect(table.lemmasOf('simbegbarn')).toEqual([]);
    expect(table.of('simbegbarn')).toEqual([]);
  });

  it('does not split a word the file lists as no compound', () => {
    expect(table.lemmasOf('kanskje')).toEqual([]);
    expect(table.of('kanskje')).toEqual([]);
  });

  it('reads a genitive as its noun', () => {
    expect(table.lemmasOf('morens')).toEqual(['mor']);
    expect(table.lemmasOf('eselbarnets')).toEqual(['eselbarn']);
  });

  it('leaves languages whose file has no list as they were', () => {
    expect(languageParadigms('sv', FILE.replace('!unsplit kanskje', '')).lemmasOf('eselbarnet')).toEqual([]);
  });
});
