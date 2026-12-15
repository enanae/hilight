// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { parseParadigms } from '../src/forms/paradigms';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');

const SAMPLE = ['#hilight-paradigms 1 es', '@verb ind.pres.1s ind.pres.2s inf', '@noun sg pl f.sg', 'tener\tverb\t3go 1ienes =', 'casa\tnoun\t= 4s -', 'casa\tverb\t3o - ='].join('\n');

describe('parseParadigms (story VT15)', () => {
  it("decodes each cell from the word's letters kept and the rest", () => {
    const [tener] = parseParadigms(SAMPLE).of('tener');
    expect(tener?.kind).toBe('verb');
    expect([...tener!.cells]).toEqual([['ind.pres.1s', 'tengo'], ['ind.pres.2s', 'tienes'], ['inf', 'tener']]);
  });

  it('gives every kind of a word, and leaves empty cells out', () => {
    const tables = parseParadigms(SAMPLE).of('casa');
    expect(tables.map((t) => t.kind)).toEqual(['noun', 'verb']);
    expect(tables[0]!.cells.has('f.sg')).toBe(false);
    expect(parseParadigms(SAMPLE).of('perro')).toEqual([]);
  });

  it('reads the Spanish file as built, with tener conjugated as in a grammar book', () => {
    const text = new TextDecoder().decode(gunzipSync(readFileSync('public/forms/paradigms.es.txt.gz')));
    const table = parseParadigms(text);
    const tener = table.of('tener').find((t) => t.kind === 'verb')!;
    expect(tener.cells.get('ind.pres.1s')).toBe('tengo');
    expect(tener.cells.get('ind.pret.3p')).toBe('tuvieron');
    expect(tener.cells.get('sub.pres.3p')).toBe('tengan');
    expect(tener.cells.get('sub.impf.1p')).toBe('tuviéramos');
    expect(tener.cells.get('imp.2s')).toBe('ten');
    expect(tener.cells.get('ger')).toBe('teniendo');
    expect(table.of('bueno').find((t) => t.kind === 'adj')?.cells.get('f.pl')).toBe('buenas');
    expect(table.of('grande').find((t) => t.kind === 'adj')?.cells.get('f.sg')).toBe('grande');
  });

  it('reads the Korean file as built: verbs by speech level, adjectives as verbs, nouns with their particles', () => {
    const text = new TextDecoder().decode(gunzipSync(readFileSync('public/forms/paradigms.ko.txt.gz')));
    const table = parseParadigms(text);
    const go = table.of('가다').find((t) => t.kind === 'verb')!;
    expect(go.cells.get('st.now.plain')).toBe('간다');
    expect(go.cells.get('st.now.casual')).toBe('가');
    expect(go.cells.get('st.past.polite')).toBe('갔어요');
    expect(go.cells.get('q.now.formal')).toBe('갑니까');
    expect(go.cells.get('mod.past')).toBe('간');
    // The honorific -시- forms of the page's second table are left out.
    expect([...go.cells.values()].filter((form) => form.includes('시'))).toEqual(['갑시오', '가십시다']);
    expect(table.of('크다').find((t) => t.kind === 'verb')?.cells.get('st.past.plain')).toBe('컸다');
    const cloud = table.of('구름').find((t) => t.kind === 'noun')!;
    expect([...cloud.cells.values()]).toEqual(['구름은', '구름이', '구름을', '구름의', '구름에', '구름에서', '구름으로', '구름과', '구름도', '구름만', '구름에게']);
    // After a vowel, and 로 after ㄹ.
    expect(table.of('바다').find((t) => t.kind === 'noun')?.cells.get('topic')).toBe('바다는');
    expect(table.of('물').find((t) => t.kind === 'noun')?.cells.get('toward')).toBe('물로');
  });
});

// Each test parses a whole language's real form table (about a second alone): a busy machine needs more than 5 s.
describe('the form tables of story CH8, as built', { timeout: 20_000 }, () => {
  const read = (language: string) => parseParadigms(new TextDecoder().decode(gunzipSync(readFileSync(`public/forms/paradigms.${language}.txt.gz`))));
  const cell = (table: ReturnType<typeof read>, word: string, kind: string, name: string) => table.of(word).find((t) => t.kind === kind)?.cells.get(name);

  // One irregular or telling form per language: if the build reads a table wrongly, one of these moves.
  const EXPECTED: [language: string, word: string, kind: string, cell: string, form: string][] = [
    ['fr', 'être', 'verb', 'ind.pres.1s', 'suis'],
    ['fr', 'aller', 'verb', 'ind.fut.3p', 'iront'],
    ['fr', 'beau', 'adj', 'f.pl', 'belles'],
    // Italian tables mark the stress (pàrlo); books do not.
    ['it', 'parlare', 'verb', 'ind.pres.1s', 'parlo'],
    ['it', 'essere', 'verb', 'ind.past.3s', 'fu'],
    ['pt', 'ser', 'verb', 'sub.fut.1s', 'for'],
    ['de', 'gehen', 'verb', 'ind.pret.1s', 'ging'],
    ['de', 'Haus', 'noun', 'dat.pl', 'Häusern'],
    // The weak adjective without its article (der große).
    ['de', 'groß', 'adj', 'weak.nom.m', 'große'],
    ['nl', 'lopen', 'verb', 'past.sg', 'liep'],
    ['sv', 'bil', 'noun', 'def.pl', 'bilarna'],
    ['da', 'bil', 'noun', 'def.pl', 'bilerne'],
    ['en', 'go', 'verb', 'past', 'went'],
    ['en', 'mouse', 'noun', 'pl', 'mice'],
    // Russian without its stress marks (говорю́).
    ['ru', 'говорить', 'verb', 'pres.1s', 'говорю'],
    ['ru', 'сказать', 'verb', 'fut.3p', 'скажут'],
    ['ru', 'книга', 'noun', 'acc.sg', 'книгу'],
    // Polish tables lose the first and second person: their order tells them apart.
    ['pl', 'robić', 'verb', 'pres.1s', 'robię'],
    ['pl', 'robić', 'verb', 'pres.2s', 'robisz'],
    ['pl', 'duży', 'adj', 'nom.f', 'duża'],
    ['fi', 'kirja', 'noun', 'gen.pl', 'kirjojen'],
    ['fi', 'olla', 'verb', 'pres.3p', 'ovat'],
    ['hi', 'बोलना', 'verb', 'hab.f.pl', 'बोलतीं'],
    ['hi', 'लड़का', 'noun', 'obl.pl', 'लड़कों'],
    // Hindi pronouns (9 Dec): their cases, the -से form read by its ending, the genitive's feminine made from its masculine.
    ['hi', 'वह', 'pron', 'erg.pl', 'उन्होंने'],
    ['hi', 'वह', 'pron', 'se.sg', 'उससे'],
    ['hi', 'मैं', 'pron', 'gen.i.sg', 'मेरी'],
    ['hi', 'यह', 'pron', 'dir.pl', 'ये'],
    ['hi', 'का', 'adj', 'dir.f.sg', 'की'],
    ['hi', 'होना', 'verb', 'pres.3s', 'है'],
    ['hi', 'होना', 'verb', 'past.f.sg', 'थी'],
    // 9 Dec: Finnish se, joka and mikä decline as nouns do; Bokmål's commonest pronouns; possessives change as adjectives do.
    ['fi', 'se', 'pron', 'gen.sg', 'sen'],
    ['fi', 'joka', 'pron', 'gen.sg', 'jonka'],
    ['fi', 'hän', 'pron', 'nom.pl', 'he'],
    ['nb', 'jeg', 'pron', 'obj', 'meg'],
    ['it', 'suo', 'adj', 'f.sg', 'sua'],
    ['pt', 'meu', 'adj', 'f.sg', 'minha'],
    // Personal pronouns (9 Dec): each person's row of the pronoun table, named by its subject form.
    ['sv', 'han', 'pron', 'obj', 'honom'],
    ['sv', 'hon', 'pron', 'poss', 'hennes'],
    ['da', 'han', 'pron', 'obj', 'ham'],
    // Bokmål's own pages give no table for han, jeg or vi; hun has one.
    ['nb', 'hun', 'pron', 'obj', 'henne'],
    ['nl', 'hij', 'pron', 'obj', 'hem'],
    ['de', 'er', 'pron', 'dat', 'ihm'],
    ['de', 'ich', 'pron', 'acc', 'mich'],
    ['ru', 'он', 'pron', 'dat', 'ему'],
    ['ru', 'она', 'pron', 'prep', 'ней'],
    ['pl', 'on', 'pron', 'dat', 'jemu'],
    ['fi', 'hän', 'pron', 'all.sg', 'hänelle'],
    // Articles (9 Dec): the language's two articles, each one table.
    ['es', 'el', 'art', 'f.pl', 'las'],
    ['fr', 'le', 'art', 'm.pl', 'les'],
    ['it', 'il', 'art', 'm.pl', 'i'],
    ['pt', 'um', 'art', 'f.sg', 'uma'],
    ['de', 'der', 'art', 'art.dat.m', 'dem'],
    ['de', 'ein', 'art', 'art.gen.f', 'einer'],
    // Korean pronouns (9 Dec) take the noun's particles; 나 + 가 is 내가.
    ['ko', '그것', 'pron', 'object', '그것을'],
    ['ko', '나', 'pron', 'subject', '내가'],
    // Japanese (9 Dec): made by the class Wiktionary names; 行く is the godan verb with 行って.
    ['ja', '食べる', 'verb', 'polite.past', '食べました'],
    ['ja', '書く', 'verb', 'te', '書いて'],
    ['ja', '行く', 'verb', 'plain.past', '行った'],
    ['ja', 'する', 'verb', 'plain.not', 'しない'],
    ['ja', '来る', 'verb', 'cmd', '来い'],
    ['ja', '高い', 'adj', 'plain.past.not', '高くなかった'],
    ['ja', 'いい', 'adj', 'plain.past', 'よかった'],
    // A kanji spelling Wiktionary sends to the kana page (広い to ひろい) takes its class.
    ['ja', '広い', 'adj', 'te', '広くて'],
    // Turkish (9 Dec): cases and possessives by their tags, verb tenses by their place in the table.
    ['tr', 'kitap', 'noun', 'dat.sg', 'kitaba'],
    ['tr', 'baba', 'noun', 'poss.3s', 'babası'],
    ['tr', 'ev', 'noun', 'poss3.loc', 'evinde'],
    ['tr', 'gelmek', 'verb', 'pres.1s', 'geliyorum'],
    ['tr', 'gitmek', 'verb', 'past.3s', 'gitti'],
    ['tr', 'olmak', 'verb', 'fut.3p', 'olacaklar'],
    ['tr', 'gelmek', 'verb', 'neg.past.3s', 'gelmedi'],
  ];

  it.each(EXPECTED)('%s %s (%s): %s is %s', (language, word, kind, name, form) => {
    expect(cell(read(language), word, kind, name)).toBe(form);
  });

  it('finds a German noun from its lower-case key and keeps its capital', () => {
    const [house] = read('de').of('haus').filter((t) => t.kind === 'noun');
    expect(house?.word).toBe('Haus');
    expect(house?.gender).toBe('n');
    expect(house?.cells.get('nom.pl')).toBe('Häuser');
  });

  it("names the dictionary words that have a form, for a printed word whose level follows nothing (French parlait)", () => {
    const french = read('fr');
    expect(french.lemmasOf('parlait')).toEqual(['parler']);
    expect(french.lemmasOf('Parlait')).toEqual(['parler']);
  });

  it('gives nouns their gender where the language has one', () => {
    expect(read('fr').of('maison').find((t) => t.kind === 'noun')?.gender).toBe('f');
    expect(read('sv').of('hus').find((t) => t.kind === 'noun')?.gender).toBe('n');
    expect(read('nl').of('tafel').find((t) => t.kind === 'noun')?.gender).toBe('c');
    expect(read('ru').of('книга').find((t) => t.kind === 'noun')?.gender).toBe('f');
  });
});
