// @vitest-environment node
// Grammar patterns (Ane, 12 Dec 2026): a pattern in any of its forms is one phrase, and the word it is built around stays its own word.
import { describe, expect, it, vi } from 'vitest';
import { isPatternWord, parsePatterns, patternAt, patternEndAt, patternsIn, patternWords, type PatternWord } from '../src/phrases/grammar-patterns';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

/** Words as an analyser gives them: printed form and dictionary form, separated by nothing, or by spaces where written so. */
function words(...pairs: [printed: string, form?: string, before?: string][]): PatternWord[] {
  return pairs.map(([printed, form, before], i) => ({ printed, forms: form ? [form] : [], before: i === 0 ? '' : (before ?? '') }));
}
const spaced = (...pairs: [string, string][]) => words(...pairs.map(([printed, form]): [string, string, string] => [printed, form, ' ']));

const japanese = parsePatterns('〜なければならない\tmust, have to\t-なければ|-なきゃ は? =なる|=いける\n〜てもいい\tmay\t-て|-で も =いい\n');
const korean = parsePatterns('-고 싶다\twant to\t-고 =싶다\n-을 수 있다\tcan\t-ㄹ 수 =있다\n');
const chinese = parsePatterns('要……了\tabout to\t=要|=快要 …4 =了\n雖然……但是……\talthough\t=雖然|=虽然 …,8 =但是\n');

describe('a grammar pattern on the page', () => {
  it('is found in any form of its last word, and the word it is built around is not one of its own', () => {
    const page = words(['行かなければ', '行く'], ['なりませんでした', 'なる']);
    const found = patternAt(page, 1, japanese);
    expect(found).toMatchObject({ first: 0, last: 1, own: [1], printed: '行かなければなりませんでした' });
    expect(found?.pattern.shown).toBe('〜なければならない');
    // The verb it is built around keeps its own meaning when tapped.
    expect(patternAt(page, 0, japanese)).toBeNull();
  });

  it('names the pattern whose end a word carries, which keeps the word its own (変えなければ of 変えなければならない)', () => {
    // The coordinator's screenshot, 17 Dec 2026: 変えなければ showed only its endings, 〜ない + 〜ば ("if not").
    const page = words(['変えなければ', '変える'], ['ならない', 'なる']);
    const found = patternEndAt(page, 0, japanese);
    expect(found?.at.pattern.shown).toBe('〜なければならない');
    expect(found?.end).toBe('なければ');
    expect(patternAt(page, 0, japanese)).toBeNull();
    // ならない is the pattern's own word, not an end; and a word before the pattern carries none of it.
    expect(patternEndAt(page, 1, japanese)).toBeNull();
    expect(patternEndAt(words(['家', '家'], ['に', 'に'], ['帰って', '帰る'], ['も', 'も'], ['いい', 'いい']), 0, japanese)).toBeNull();
  });

  it('in Japanese, matches however a book spells the grammar words: kana or kanji, hiragana or katakana (17 Dec 2026)', () => {
    const patterns = parsePatterns('〜たことがない\thave never\t-た こと が =ない\n〜たびに\tevery time\t-る|-く たび に\n〜じゃだめ\tis no good\t… じゃ だめ\n');
    expect(patternAt(words(['した', 'する'], ['事', '事'], ['が', 'が'], ['無かった', '無い']), 3, patterns)?.pattern.shown).toBe('〜たことがない');
    expect(patternAt(words(['動く', '動く'], ['度', '度'], ['に', 'に']), 1, patterns)?.pattern.shown).toBe('〜たびに');
    expect(patternAt(words(['乙女', '乙女'], ['じゃ', 'じゃ'], ['ダメ', 'ダメ']), 1, patterns)?.pattern.shown).toBe('〜じゃだめ');
    // A word in katakana is read as hiragana only whole: トマス does not end in -す.
    const inOrderTo = parsePatterns('〜には\tin order to\t-る|-す に は\n');
    expect(patternAt(words(['トマス', 'トマス'], ['に', 'に'], ['は', 'は']), 1, inOrderTo)).toBeNull();
    // A kanji in a word of its own folds only as that word: 事故 stays 事故.
    expect(patternAt(words(['した', 'する'], ['事故', '事故'], ['が', 'が'], ['無かった', '無い']), 3, patterns)).toBeNull();
  });

  it('in Japanese, lets は or も stand between two words of a pattern (ことはできない, ようとはしない)', () => {
    const patterns = parsePatterns('〜ことができる\tcan\t… こと が =できる\n');
    expect(patternAt(words(['癒す', '癒す'], ['こと', 'こと'], ['は', 'は'], ['できなかった', 'できる']), 3, patterns)?.printed).toBe('癒すことはできなかった');
    expect(patternAt(words(['癒す', '癒す'], ['こと', 'こと'], ['も', 'も'], ['が', 'が'], ['できる', 'できる']), 4, patterns)?.pattern.shown).toBe('〜ことができる');
    const never = parsePatterns('〜たことがない\thave never\t-た こと が =ない\n〜ではない\tis not\tで は? ない\n');
    expect(patternAt(words(['見た', '見る'], ['こと', 'こと'], ['は', 'は'], ['ない', 'ない']), 3, never)?.pattern.shown).toBe('〜たことがない');
    // Not before ない, where で + も + ない is a phrase of its own: なんでもない, "nothing at all".
    expect(patternAt(words(['なん', 'なん'], ['で', 'で'], ['も', 'も'], ['ない', 'ない']), 3, never)).toBeNull();
    // Only these particles: another word between still breaks the pattern.
    expect(patternAt(words(['癒す', '癒す'], ['こと', 'こと'], ['本', '本'], ['が', 'が'], ['できる', 'できる']), 4, patterns)).toBeNull();
  });

  it('takes a word a step may leave out, and the particles it is written with', () => {
    expect(patternAt(words(['行かなきゃ', '行く'], ['は', 'は'], ['いけない', 'いける']), 2, japanese)?.own).toEqual([1, 2]);
    expect(patternAt(words(['帰って', '帰る'], ['も', 'も'], ['いいです', 'いい']), 1, japanese)?.pattern.shown).toBe('〜てもいい');
  });

  it('reads a lone Korean consonant as the last sound of a syllable (할, 먹을)', () => {
    expect(patternAt(spaced(['할', '하다'], ['수', '수'], ['있어요', '있다']), 2, korean)?.pattern.shown).toBe('-을 수 있다');
    expect(patternAt(spaced(['먹을', '먹다'], ['수', '수'], ['있다', '있다']), 1, korean)?.own).toEqual([1, 2]);
    expect(patternAt(spaced(['나무', '나무'], ['수', '수'], ['있다', '있다']), 2, korean)).toBeNull();
    expect(patternAt(spaced(['먹고', '먹다'], ['싶어요', '싶다']), 1, korean)?.printed).toBe('먹고 싶어요');
  });

  it('takes an end written "-도=다" only on a word whose dictionary form ends so: 가도 되다, not 밤도 되다', () => {
    const may = parsePatterns('-아도 되다\tmay\t-도=다 =되다\n');
    expect(patternAt(spaced(['가도', '가다'], ['돼요', '되다']), 1, may)?.pattern.shown).toBe('-아도 되다');
    expect(patternAt(spaced(['밤도', '밤'], ['되게', '되다']), 1, may)).toBeNull();
    expect(patternWords(may[0]!)).toEqual(['-도', '되다']);
  });

  it('needs an end that has a word before it: 고 alone is not -고', () => {
    expect(patternAt(spaced(['고', '고'], ['싶다', '싶다']), 1, korean)).toBeNull();
  });

  it('finds the words around which it is built between its own, in either script', () => {
    const page = words(['天', '天'], ['要', '要'], ['下雨', '下雨'], ['了', '了']);
    expect(patternAt(page, 3, chinese)).toMatchObject({ first: 1, last: 3, own: [1, 3], printed: '要下雨了' });
    expect(patternAt(page, 2, chinese)).toBeNull();
    // 要 and 了 side by side ("he asked for") are not the pattern: the words between are at least one.
    expect(patternAt(words(['他', '他'], ['要', '要'], ['了', '了'], ['茶', '茶']), 1, chinese)).toBeNull();
  });

  it('runs across a comma only where written so, and never across the end of a sentence', () => {
    const across = words(['虽然', '雖然'], ['很', '很'], ['累', '累'], ['但是', '但是', '，'], ['好', '好']);
    expect(patternAt(across, 3, chinese)?.pattern.shown).toBe('雖然……但是……');
    expect(patternAt(words(['要', '要'], ['走', '走'], ['了', '了', '，']), 2, chinese)).toBeNull();
    expect(patternAt(words(['虽然', '雖然'], ['累', '累'], ['但是', '但是', '。']), 2, chinese)).toBeNull();
  });

  it('is one at a place: the one with the most own words, then the first', () => {
    const page = words(['要', '要'], ['走', '走'], ['了', '了'], ['要', '要'], ['来', '来'], ['了', '了']);
    expect(patternsIn(page, chinese).map((at) => [at.first, at.last])).toEqual([[0, 2], [3, 5]]);
  });

  it('serves a language with spaces and conjugated verbs as well (Spanish "ir a" + infinitive)', () => {
    const spanish = parsePatterns('ir a + infinitive\tgoing to\t=ir a -ar|-er|-ir\n');
    const page = spaced(['vas', 'ir'], ['a', 'a'], ['estar', 'estar']);
    expect(patternAt(page, 0, spanish)).toMatchObject({ first: 0, last: 2, own: [0, 1] });
    expect(patternAt(spaced(['vas', 'ir'], ['a', 'a'], ['casa', 'casa']), 0, spanish)).toBeNull();
  });
});

describe('the Spanish and Norwegian patterns', () => {
  const file = (language: string) => parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));

  it('find "ir a" + infinitive in its present forms, not "fue a" (went to)', () => {
    const es = file('es');
    expect(patternAt(spaced(['Vas', 'ir'], ['a', 'a'], ['estar', 'estar']), 0, es)?.pattern.shown).toBe('ir a + infinitive');
    expect(patternAt(spaced(['voy', 'ir'], ['a', 'a'], ['decírselo', 'decir']), 1, es)?.printed).toBe('voy a decírselo');
    expect(patternAt(spaced(['fue', 'ir'], ['a', 'a'], ['vivir', 'vivir']), 0, es)).toBeNull();
    expect(patternAt(spaced(['tenía', 'tener'], ['que', 'que'], ['hacer', 'hacer']), 1, es)?.pattern.shown).toBe('tener que + infinitive');
    expect(patternAt(spaced(['estaba', 'estar'], ['arañando', 'arañar']), 0, es)?.pattern.shown).toBe('estar + gerund');
  });

  it('take haber of a compound tense in, and name the verb that was read (Ane, 13 Dec)', () => {
    const es = file('es');
    const page = spaced(['he', 'haber'], ['vuelto', 'volver'], ['a', 'a'], ['perder', 'perder']);
    expect(patternAt(page, 1, es)).toMatchObject({ first: 0, last: 3, own: [0, 1, 2], pattern: { shown: 'volver a + infinitive' } });
    expect(patternAt(spaced(['comenzó', 'comenzar'], ['a', 'a'], ['empujar', 'empujar']), 0, es)?.pattern.shown).toBe('comenzar a + infinitive');
    expect(patternAt(spaced(['se', 'se'], ['ha', 'haber'], ['puesto', 'poner'], ['a', 'a'], ['llorar', 'llorar']), 2, es)?.printed).toBe('se ha puesto a llorar');
    expect(patternAt(spaced(['ha', 'haber'], ['ido', 'ir'], ['a', 'a'], ['comprar', 'comprar']), 1, es)).toBeNull();
  });

  it('give each verb its own pattern, so the one read is the one named (comenzó a: comenzar a, not empezar a)', () => {
    for (const language of ['es', 'nb']) {
      for (const pattern of file(language)) {
        for (const step of pattern.steps) if (step.kind === 'words') expect([pattern.shown, step.shapes.filter((shape) => shape.kind === 'form').length <= 1]).toEqual([pattern.shown, true]);
      }
    }
    expect(patternAt(spaced(['fortsatte', 'fortsette'], ['å', 'å'], ['lese', 'lese']), 0, file('nb'))?.pattern.shown).toBe('fortsette å + verb');
  });

  it('find a Norwegian verb with å and the verb after it, in any form', () => {
    const nb = file('nb');
    const page = spaced(['Han', 'han'], ['holdt', 'holde'], ['på', 'på'], ['å', 'å'], ['lese', 'lese']);
    expect(patternAt(page, 1, nb)).toMatchObject({ first: 1, last: 4, own: [1, 2, 3] });
    expect(patternAt(spaced(['huset', 'hus'], ['sitt', 'sitte'], ['og', 'og'], ['bodde', 'bo']), 1, nb)).toBeNull();
  });
});

describe('a saved grammar pattern', () => {
  it('is kept under words no page holds, so it is never drawn as an ordinary phrase', () => {
    expect(patternWords(japanese[0]!)).toEqual(['〜なければ', 'なる']);
    expect(patternWords(korean[0]!)).toEqual(['-고', '싶다']);
    expect(patternWords(chinese[0]!)).toEqual(['要', '…', '了']);
    expect(['〜なければ', '-고', '…'].every(isPatternWord)).toBe(true);
    expect(isPatternWord('なる')).toBe(false);
  });
});

describe('Korean patterns that look alike but say the opposite', () => {
  const file = parsePatterns(readFileSync('src/phrases/patterns/patterns-ko.txt', 'utf8'));
  const found = (...tokens: [string, string][]) => patternsIn(words(...tokens), file).map((at) => at.pattern.shown);

  it('reads -ㄹ 수밖에 없다 as "have no choice but to", not -을 수 없다', () => {
    expect(found(['갈', '가다'], ['수밖에', '수'], ['없었다', '없다'])).toEqual(['-을 수밖에 없다']);
    expect(found(['갈', '가다'], ['수', '수'], ['없었다', '없다'])).toEqual(['-을 수 없다']);
  });

  it('reads 데다(가) as "on top of", after a noun with 이다 or a verb, not as -는 데 "in doing"', () => {
    expect(found(['머글인', '머글'], ['데다', '데'], ['마법에', '마법'])).toEqual(['-ㄴ 데다']);
    expect(found(['오는', '오다'], ['데다가', '데'])).toEqual(['-ㄴ 데다']);
    expect(found(['가는', '가다'], ['데', '데'])).toEqual(['-는 데']);
  });

  it('takes -서, -가 and -러 before 보다, 있다 or 가다 only from a verb that ends so (29 Dec 2026)', () => {
    expect(found(['없어서', '없다'], ['봤는데', '보다'])).not.toContain('-아 보다');
    expect(found(['할수가', '하다'], ['있지', '있다'])).not.toContain('-아 있다');
    expect(found(['만나러', '만나다'], ['갑니다', '가다'])).toEqual(['-러 가다']);
    expect(found(['일어서', '일어서다'], ['있었다', '있다'])).toEqual(['-아 있다']);
    expect(found(['흘러', '흐르다'], ['갔다', '가다'])).toContain('-아 가다');
    expect(found(['먹어', '먹다'], ['보세요', '보다'])).toEqual(['-아 보다']);
  });

  it('reads a verb written apart (돌아 오다 "to return") as no "keep (doing)"', () => {
    expect(found(['돌아', '돌다'], ['왔다', '오다'])).not.toContain('-아 오다');
    expect(found(['살아', '살다'], ['온', '오다'])).toEqual(['-아 오다']);
  });

  it('reads 좋다 after -면 as a wish only where it is one', () => {
    expect(found(['왔으면', '오다'], ['좋겠어요', '좋다'])).toEqual(['-으면 좋겠다']);
    expect(found(['보면', '보다'], ['좋은', '좋다'])).not.toContain('-으면 좋겠다');
  });

  it('reads 사이 after a verb as "while", and 사이 after a noun as itself', () => {
    expect(found(['감탄하는', '감탄하다'], ['사이', '사이'])).toEqual(['-는 사이']);
    expect(found(['자는', '자다'], ['사이에', '사이'])).toEqual(['-는 사이']);
    expect(found(['친구', '친구'], ['사이', '사이'])).toEqual([]);
  });

  it('reads 단 before 한 or 하나 as "just one, a single" (단 한마디 말도 … 없다)', () => {
    expect(found(['단', '단'], ['한마디', '한마디'], ['말도', '말'])).toEqual(['단 한마디']);
    expect(found(['단', '단'], ['한', '한'], ['번도', '번'])).toEqual(['단 한 …']);
    expect(found(['단', '단'], ['하나뿐인', '하나'])).toEqual(['단 하나']);
  });

  it('reads 뿐만 아니라 as "not only … but also", not -을 뿐이다', () => {
    expect(found(['할', '하다'], ['뿐만', '뿐'], ['아니라', '아니다'])).toEqual(['-을 뿐만 아니라']);
    expect(found(['그것', '그것'], ['뿐만', '뿐'], ['아니라', '아니다'])).toEqual(['뿐만 아니라']);
    expect(found(['할', '하다'], ['뿐이다', '뿐'])).toEqual(['-을 뿐이다']);
  });
});

describe('Chinese patterns found where the word list splits a word, or only where they mean what they say', () => {
  const file = parsePatterns(readFileSync('src/phrases/patterns/patterns-zh.txt', 'utf8'));
  const named = (shown: string) => file.filter((pattern) => pattern.shown === shown);

  it('finds 對……來說 though 來說 is two words', () => {
    expect(patternsIn(words(['對'], ['他'], ['來'], ['說']), named('對……來說'))).toHaveLength(1);
  });

  it('finds 一……也…… "(not) at all" only before a no', () => {
    expect(patternsIn(words(['一'], ['顆'], ['糖'], ['也'], ['沒有']), named('一……也……'))).toHaveLength(1);
    expect(patternsIn(words(['一'], ['年'], ['也'], ['考']), named('一……也……'))).toHaveLength(0);
  });

  it('finds 要……了 "about to" where 了 ends its clause, and not where 要 is "want" or "if"', () => {
    expect(patternsIn(words(['要'], ['下雨'], ['了'], ['他', undefined, '，']), named('要……了'))).toHaveLength(1);
    expect(patternsIn(words(['要'], ['到'], ['了'], ['吗']), named('要……了'))).toHaveLength(1);
    expect(patternsIn(words(['要'], ['杀'], ['了'], ['她']), named('要……了'))).toHaveLength(0);
    expect(patternsIn(words(['要'], ['真是'], ['离家'], ['出走'], ['了']), named('要……了'))).toHaveLength(0);
    expect(patternWords(named('要……了')[0]!)).toEqual(['要', '…', '了']);
  });
});

describe('a step of words a pattern must not have (一……就……)', () => {
  const file = parsePatterns(readFileSync('src/phrases/patterns/patterns-zh.txt', 'utf8'));
  const soonAs = file.filter((pattern) => pattern.shown === '一……就……');

  it('is found with a verb after 一, and not with a measure word', () => {
    expect(patternsIn(words(['他'], ['一'], ['看'], ['就'], ['懂']), soonAs)).toHaveLength(1);
    expect(patternsIn(words(['一'], ['到'], ['家'], ['就'], ['睡']), soonAs)).toHaveLength(1);
    expect(patternsIn(words(['一'], ['隻'], ['狗'], ['就'], ['跑']), soonAs)).toHaveLength(0);
  });

  it('keeps the words a saved 一……就…… is kept under', () => {
    expect(patternWords(soonAs[0]!)).toEqual(['一', '…', '就', '…']);
  });
});

describe('set phrases (Korean, read as patterns are, opened as phrases)', () => {
  const phrases = parsePatterns(readFileSync('src/phrases/patterns/patterns-ko-phrases.txt', 'utf8'));

  it('finds 어이가 없다 in any form of 없다 (Ane, 14 Dec: 어이 showed "a way")', () => {
    const found = patternAt(spaced(['어이가', '어이'], ['없었는지', '없다']), 0, phrases);
    expect(found?.pattern.shown).toBe('어이가 없다');
    expect(found?.pattern.setPhrase).toBe(true);
    expect(patternAt(spaced(['화가', '화'], ['나서', '나다']), 1, phrases)?.pattern.definition).toMatch(/angry/u);
  });

  it('leaves out words that are mostly their own words written apart: 물이 드는 is water going in', () => {
    expect(patternAt(spaced(['물이', '물'], ['드는', '들다']), 0, phrases)).toBeNull();
    expect(patternAt(spaced(['수가', '수'], ['없다', '없다']), 0, phrases)).toBeNull();
  });
});

describe('the files of patterns', () => {
  it('ko: the patterns and the set phrases, as the app reads them together, have names of their own', () => {
    const patterns = parsePatterns(`${readFileSync('src/phrases/patterns/patterns-ko.txt', 'utf8')}\n${readFileSync('src/phrases/patterns/patterns-ko-phrases.txt', 'utf8')}`);
    expect(new Set(patterns.map((p) => p.shown)).size).toBe(patterns.length);
  });

  for (const language of ['ja', 'ko', 'zh', 'es', 'nb', 'pt', 'fr', 'it', 'de', 'sv', 'da', 'ru', 'fi', 'en', 'nl', 'pl', 'tr', 'hi', 'ar', 'th', 'vi', 'id', 'uk']) {
    it(`${language}: every line is read, and no two patterns share their name or their saved words`, () => {
      const text = readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8');
      const lines = text.split('\n').filter((line: string) => line.trim() && !line.startsWith('#') && !line.startsWith('@'));
      const patterns = parsePatterns(text);
      expect(patterns.length).toBe(lines.length);
      expect(new Set(patterns.map((p) => p.shown)).size).toBe(patterns.length);
      expect(new Set(patterns.map((p) => patternWords(p).join(' '))).size).toBe(patterns.length);
    });
  }
});

describe('the core patterns of Portuguese, French, Italian, German, Swedish, Danish and Russian (15 Dec)', () => {
  const file = (language: string) => parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));

  it('find a verb with an infinitive after it', () => {
    expect(patternAt(spaced(['vient', 'venir'], ['de', 'de'], ['sortir', 'sortir']), 0, file('fr'))?.pattern.shown).toBe('venir de + infinitive');
    expect(patternAt(spaced(['stava', 'stare'], ['per', 'per'], ['passare', 'passare']), 0, file('it'))?.pattern.shown).toBe('stare per + infinitive');
    expect(patternAt(spaced(['höll', 'hålla'], ['på', 'på'], ['att', 'att'], ['supa', 'supa']), 0, file('sv'))?.pattern.shown).toBe('hålla på att + verb');
    expect(patternAt(spaced(['begyndte', 'begynde'], ['at', 'at'], ['læse', 'læse']), 0, file('da'))?.pattern.shown).toBe('begynde at + verb');
    expect(patternAt(spaced(['нельзя', 'нельзя'], ['думать', 'думать']), 0, file('ru'))?.pattern.shown).toBe('нельзя + infinitive');
    expect(patternAt(spaced(['um', 'um'], ['Ron', 'Ron'], ['zu', 'zu'], ['gratulieren', 'gratulieren']), 0, file('de'))?.pattern.shown).toBe('um … zu + infinitive');
  });

  it('take a gerund only where its dictionary form is a verb ("foi quando" is no ir + gerund)', () => {
    const pt = file('pt');
    expect(patternAt(spaced(['fui', 'ir'], ['andando', 'andar']), 0, pt)?.pattern.shown).toBe('ir + gerund');
    expect(patternAt(spaced(['foi', 'ir'], ['quando', 'quando']), 0, pt)).toBeNull();
  });

  it('take no word named with "!" for an infinitive: il faisait noir, ça fait plaisir', () => {
    const fr = file('fr');
    expect(patternAt(spaced(['faisait', 'faire'], ['noir', 'noir']), 0, fr)).toBeNull();
    expect(patternAt(spaced(['fait', 'faire'], ['plaisir', 'plaisir']), 0, fr)).toBeNull();
    expect(patternAt(spaced(['fait', 'faire'], ['venir', 'venir']), 0, fr)?.pattern.shown).toBe('faire + infinitive');
  });

  it('take no French noun ending as a verb does for an infinitive ("faut autre")', () => {
    expect(patternAt(spaced(['faut', 'falloir'], ['autre', 'autre']), 0, file('fr'))).toBeNull();
  });
});

describe('the Finnish learner list, A1 to B2 (17 Dec)', () => {
  const fi = parsePatterns(readFileSync('src/phrases/patterns/patterns-fi.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, fi)?.pattern.shown ?? null;

  it('find the "not" verb, the perfect and its negative', () => {
    expect(shown(0, ['en', 'ei'], ['tiedä', 'tietää'])).toBe('ei + verb');
    expect(shown(0, ['olen', 'olla'], ['käynyt', 'käydä'])).toBe('olla + -nut');
    expect(shown(0, ['en', 'ei'], ['ole', 'olla'], ['käynyt', 'käydä'])).toBe('ei ole + -nut');
    expect(shown(0, ['meillä', 'me'], ['on', 'olla'], ['koira', 'koira'])).toBe('minulla on');
  });

  it('take for an infinitive only a word that is its own dictionary form: haluan mennä, but not haluan rahaa', () => {
    expect(shown(0, ['haluan', 'haluta'], ['mennä', 'mennä'])).toBe('haluta + infinitive');
    expect(shown(0, ['haluan', 'haluta'], ['rahaa', 'raha'])).toBeNull();
    expect(shown(0, ['olen', 'olla'], ['vaatteet', 'vaate'])).toBeNull();
  });

  it('tell "must" from "like" after pitää', () => {
    expect(shown(0, ['pitää', 'pitää'], ['lähteä', 'lähteä'])).toBe('pitää + infinitive');
    expect(shown(0, ['pidän', 'pitää'], ['kahvista', 'kahvi'])).toBe('pitää + -sta');
  });
});

describe('the German learner list, A1 to B2 (17 Dec)', () => {
  const de = parsePatterns(readFileSync('src/phrases/patterns/patterns-de.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt([...spaced(...pairs), { printed: 'x', forms: [], before: '. ' }], at, de)?.pattern.shown ?? null;

  it('find the verb at the end of the clause: the perfect, the passive and the future', () => {
    expect(shown(0, ['habe', 'haben'], ['das', 'der'], ['Buch', 'Buch'], ['gelesen', 'lesen'])).toBe('haben + participle');
    expect(shown(0, ['wird', 'werden'], ['schnell', 'schnell'], ['gebaut', 'bauen'])).toBe('werden + participle');
    expect(shown(0, ['wird', 'werden'], ['morgen', 'morgen'], ['kommen', 'kommen'])).toBe('werden + infinitive');
  });

  it('take a participle only where it starts as one and its dictionary form is a verb: not Geld, not Wagen', () => {
    expect(shown(0, ['habe', 'haben'], ['kein', 'kein'], ['Geld', 'Geld'])).toBeNull();
    expect(shown(0, ['habe', 'haben'], ['einen', 'ein'], ['Wagen', 'Wagen'])).toBeNull();
    expect(shown(0, ['wird', 'werden'], ['von', 'von'], ['Trainern', 'Trainer'])).toBeNull();
  });
});

describe('the French learner list, A1 to B2 (17 Dec)', () => {
  const fr = parsePatterns(readFileSync('src/phrases/patterns/patterns-fr.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, fr)?.pattern.shown ?? null;

  it('find the negation around the verb, the passé composé and a verb with se', () => {
    expect(shown(0, ['ne', 'ne'], ['sais', 'savoir'], ['pas', 'pas'])).toBe('ne … pas');
    expect(shown(1, ['il', 'il'], ['a', 'avoir'], ['mangé', 'manger'])).toBe('avoir + participle');
    expect(shown(2, ['il', 'il'], ["s'", 'se'], ['est', 'être'], ['levé', 'lever'])).toBe('se + participle');
  });

  it('take a participle only where its dictionary form is a verb: il a un ami is no passé composé', () => {
    expect(shown(1, ['il', 'il'], ['a', 'avoir'], ['un', 'un'], ['ami', 'ami'])).toBeNull();
  });
});

describe('the Russian learner list, A1 to B2 (17 Dec)', () => {
  const ru = parsePatterns(readFileSync('src/phrases/patterns/patterns-ru.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, ru)?.pattern.shown ?? null;

  it('find "I have", "I like" and "so that" with a verb in the past', () => {
    expect(shown(0, ['у', 'у'], ['меня', 'я'], ['есть', 'быть'], ['кот', 'кот'])).toBe('у меня есть');
    expect(shown(0, ['мне', 'я'], ['нравится', 'нравиться'], ['музыка', 'музыка'])).toBe('мне нравится');
    expect(shown(0, ['чтобы', 'чтобы'], ['он', 'он'], ['пришёл', 'прийти'])).toBe('чтобы + past');
  });

  it('take no noun in -ость for an infinitive (стала неисправность)', () => {
    expect(shown(0, ['стала', 'стать'], ['неисправность', 'неисправность'])).toBeNull();
    expect(shown(0, ['стала', 'стать'], ['читать', 'читать'])).toBe('стать + infinitive');
  });
});

describe('the Danish learner list, A1 to B2 (17 Dec)', () => {
  const da = parsePatterns(readFileSync('src/phrases/patterns/patterns-da.txt', 'utf8'));
  const shown = (at: number, ...words: [string, string, string?][]) =>
    patternAt(words.map(([printed, form, before], i) => ({ printed, forms: [form], before: i === 0 ? '' : (before ?? ' ') })), at, da)?.pattern.shown ?? null;

  it('find "der er" (there is) at the start of a sentence or after at, hvis, om', () => {
    expect(shown(0, ['Der', 'der'], ['er', 'være'], ['en', 'en'], ['kat', 'kat'])).toBe('der er');
    expect(shown(2, ['Jeg', 'jeg'], ['sov', 'sove'], ['Der', 'der', '. '], ['er', 'være'], ['en', 'en'])).toBe('der er');
    expect(shown(1, ['hvis', 'hvis'], ['der', 'der'], ['er', 'være'], ['tid', 'tid'])).toBe('at der er');
  });

  it('take no "der" that means "who" after a noun for "there is" (en mand, der var far)', () => {
    expect(shown(2, ['en', 'en'], ['mand', 'mand'], ['der', 'der', ', '], ['var', 'være'], ['far', 'far'])).toBeNull();
  });

  it('find a modal verb with the verb after it, and the perfect with har', () => {
    expect(shown(0, ['kan', 'kunne'], ['ikke', 'ikke'], ['komme', 'komme'])).toBe('modal verb + verb');
    expect(shown(0, ['har', 'have'], ['spist', 'spise'])).toBe('har + participle');
  });

  it('find "være ved at" with its subject inside, and not the "ved at" of "by doing" (29 Dec)', () => {
    const doing = 'være … ved at + verb';
    expect(shown(0, ['var', 'være'], ['drengene', 'dreng'], ['ved', 'ved'], ['at', 'at'], ['pakke', 'pakke'])).toBe(doing);
    expect(shown(0, ['er', 'være'], ['skabt', 'skabe'], ['ved', 'ved'], ['at', 'at'], ['spare', 'spare'])).not.toBe(doing);
  });
});

describe('the Swedish learner list, A1 to B2 (17 Dec)', () => {
  const sv = parsePatterns(readFileSync('src/phrases/patterns/patterns-sv.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, sv)?.pattern.shown ?? null;

  it('find the perfect, a modal verb with its verb, and "there is"', () => {
    expect(shown(0, ['har', 'ha'], ['ätit', 'äta'])).toBe('har + supine');
    expect(shown(0, ['kan', 'kunna'], ['inte', 'inte'], ['komma', 'komma'])).toBe('modal verb + verb');
    expect(shown(0, ['Det', 'det'], ['finns', 'finnas'], ['kaffe', 'kaffe'])).toBe('det finns');
    expect(shown(0, ['Det', 'det'], ['har', 'ha'], ['regnat', 'regna'])).toBeNull();
  });

  it('read "ansvarar för att" + verb as "responsible for", not "in order to"', () => {
    expect(shown(1, ['ansvarar', 'ansvara'], ['för', 'för'], ['att', 'att'], ['transportera', 'transportera'])).toBe('ansvara för att + verb');
  });
});

describe('the Portuguese learner list, A1 to B2 (17 Dec)', () => {
  const pt = parsePatterns(readFileSync('src/phrases/patterns/patterns-pt.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, pt)?.pattern.shown ?? null;

  it('find the passive, "ago" and age with ter', () => {
    expect(shown(0, ['foi', 'ser'], ['construído', 'construir'])).toBe('ser + participle');
    expect(shown(0, ['há', 'haver'], ['dois', 'dois'], ['anos', 'ano'])).toBe('há + time');
    expect(shown(0, ['tem', 'ter'], ['vinte', 'vinte'], ['anos', 'ano'])).toBe('ter … anos');
  });

  it('take no noun in -ado for a participle (é um mercado)', () => {
    expect(shown(0, ['é', 'ser'], ['um', 'um'], ['mercado', 'mercar'])).toBeNull();
  });
});

describe('the English learner list, A1 to B2 (17 Dec)', () => {
  const en = parsePatterns(readFileSync('src/phrases/patterns/patterns-en.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, en)?.pattern.shown ?? null;

  it('find the perfect, the passive and "used to"', () => {
    expect(shown(0, ['has', 'have'], ['eaten', 'eat'])).toBe('present perfect');
    expect(shown(0, ['was', 'be'], ['built', 'build'])).toBe('passive');
    expect(shown(0, ['used', 'use'], ['to', 'to'], ['smoke', 'smoke'])).toBe('used to + verb');
    expect(shown(1, ['was', 'be'], ['used', 'use'], ['to', 'to'], ['observe', 'observe'])).toBe('be used to + verb');
  });

  it('take no adjective for a passive or a verb in -ing, and no adverb for a verb', () => {
    expect(shown(0, ['is', 'be'], ['worried', 'worry'])).toBeNull();
    expect(shown(0, ['is', 'be'], ['amazing', 'amaze'])).toBeNull();
    expect(shown(0, ['can', 'can'], ['reasonably', 'reasonably'])).toBeNull();
  });

  it('let only adverbs stand between the verb be and a passive participle (held-out novel, 17 Dec)', () => {
    expect(shown(0, ['was', 'be'], ['in', 'in'], ['the', 'the'], ['dignified', 'dignify'])).toBeNull();
    expect(shown(0, ['was', 'be'], ['quickly', 'quickly'], ['built', 'build'])).toBe('passive');
    expect(shown(0, ['was', 'be'], ['not', 'not'], ['always', 'always'], ['built', 'build'])).toBe('passive');
  });
});

describe('the Dutch learner list, A1 to B2 (17 Dec)', () => {
  const nl = parsePatterns(readFileSync('src/phrases/patterns/patterns-nl.txt', 'utf8'));
  const at = (index: number, ...pairs: [string, string][]) =>
    patternAt([...spaced(...pairs), { printed: 'x', forms: [], before: '. ' }], index, nl)?.pattern.shown ?? null;

  it('find a modal verb with its verb at the end, and the perfect', () => {
    expect(at(0, ['ik', 'ik'], ['kan', 'kunnen'], ['niet', 'niet'], ['komen', 'komen'])).toBeNull();
    expect(at(1, ['ik', 'ik'], ['kan', 'kunnen'], ['niet', 'niet'], ['komen', 'komen'])).toBe('modal verb + verb');
    expect(at(0, ['heb', 'hebben'], ['het', 'het'], ['boek', 'boek'], ['gelezen', 'lezen'])).toBe('hebben + participle');
  });

  it('find the passive with a separable verb (wordt aangeboden)', () => {
    expect(at(0, ['wordt', 'worden'], ['aangeboden', 'aanbieden'])).toBe('worden + participle');
  });
});

describe('the Polish learner list, A1 to B2 (17 Dec)', () => {
  const pl = parsePatterns(readFileSync('src/phrases/patterns/patterns-pl.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, pl)?.pattern.shown ?? null;

  it('tell "one has to" from "one can", and find the passive', () => {
    expect(shown(0, ['trzeba', 'trzeba'], ['zachować', 'zachować'])).toBe('trzeba + infinitive');
    expect(shown(0, ['można', 'można'], ['wypłacić', 'wypłacić'])).toBe('można + infinitive');
    expect(shown(0, ['został', 'zostać'], ['wybrany', 'wybrać'])).toBe('passive');
  });

  it('take no noun in -ść or -ć for an infinitive (chce pięć)', () => {
    expect(shown(0, ['chce', 'chcieć'], ['pięć', 'pięć'])).toBeNull();
  });
});

describe('the Turkish learner list, A1 to B2 (17 Dec)', () => {
  const tr = parsePatterns(readFileSync('src/phrases/patterns/patterns-tr.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, tr)?.pattern.shown ?? null;

  it('find "have to" and the yes or no question', () => {
    expect(shown(1, ['gitmek', 'gitmek'], ['zorundayım', 'zorunda'])).toBe('-mek zorunda');
    expect(shown(1, ['geliyor', 'gelmek'], ['musun', 'mu'])).toBe('question mi');
  });

  it('take "en azından" (at least) as no superlative', () => {
    expect(shown(0, ['en', 'en'], ['güzel', 'güzel'])).toBe('en + adjective');
    expect(shown(0, ['en', 'en'], ['azından', 'az'])).toBeNull();
  });

  // A sentence that opens with "İster" (capital dotted İ) lower-cases without Turkish rules to "i̇ster", i and a
  // combining dot, which is no "ister": "İster çay ister kahve" found nothing.
  it('find "ister … ister" where a sentence opens with a capital İ', () => {
    expect(shown(0, ['İster', 'istemek'], ['çay', 'çay'], ['ister', 'istemek'], ['kahve', 'kahve'])).toBe('ister … ister');
  });
});

describe('the Hindi learner list, A1 to B2 (17 Dec)', () => {
  const hi = parsePatterns(readFileSync('src/phrases/patterns/patterns-hi.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, hi)?.pattern.shown ?? null;

  it('find "have to", "should" and the passive with जाना (on the second word, the one the list writes out)', () => {
    expect(shown(1, ['जाना', 'जाना'], ['पड़ा', 'पड़ना'])).toBe('-ना पड़ना');
    expect(shown(1, ['करना', 'करना'], ['चाहिए', 'चाहिए'])).toBe('-ना चाहिए');
    expect(shown(1, ['किया', 'करना'], ['गया', 'जाना'])).toBe('passive with जाना');
  });

  it('take a word such as अपना or पानी for no verb in -ना', () => {
    expect(shown(1, ['अपना', 'अपना'], ['है', 'है'])).toBeNull();
    expect(shown(1, ['चला', 'चलना'], ['गया', 'जाना'])).toBeNull();
  });

  // Hindi text often prints ड़ as one letter (U+095C), which Unicode's composed form (NFC) writes as ड and a nukta,
  // as the list does: "जाना पड़ा" in such a book was no "have to".
  it('find a word with a nukta printed as one letter (पड़ा with U+095C)', () => {
    expect(shown(1, ['जाना', 'जाना'], ['प\u095Cा', 'पड़ना'])).toBe('-ना पड़ना');
  });

  // सामने (in front) and अपने (own) end in -ने but are no verbs: "सामने वाला घर" is the house opposite.
  it('take सामने, अपने or मैंने for no verb in -ने (सामने वाला: the one opposite)', () => {
    expect(shown(1, ['सामने', 'सामने'], ['वाला', 'वाला'], ['घर', 'घर'])).toBeNull();
    expect(shown(2, ['वे', 'वह'], ['अपने', 'अपना'], ['लगते', 'लगना'], ['हैं', 'है'])).toBeNull();
    expect(shown(1, ['मैंने', 'मैं'], ['लगा', 'लगना'], ['दिया', 'देना'])).toBeNull();
    expect(shown(1, ['छूटने', 'छूटना'], ['वाली', 'वाला'], ['है', 'है'])).toBe('-ने वाला');
    expect(shown(1, ['होने', 'होना'], ['लगी', 'लगना'])).toBe('-ने लगना');
  });
});

describe('the Arabic learner list, A1 to B2 (17 Dec)', () => {
  const ar = parsePatterns(readFileSync('src/phrases/patterns/patterns-ar.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, ar)?.pattern.shown ?? null;

  it('tell قد + present (may) from قد + past (has done)', () => {
    expect(shown(0, ['قد', 'قد'], ['يكون', 'كان'])).toBe('قد + present');
    expect(shown(0, ['وقد', 'وقد'], ['تطورت', 'تطورت'])).toBe('قد + past');
  });

  it('take أنّ + a noun in -ة for no أن + verb (أن تكلفة)', () => {
    expect(shown(0, ['أن', 'أن'], ['يذهب', 'يذهب'])).toBe('أن + verb');
    expect(shown(0, ['أن', 'أن'], ['تكلفة', 'تكلفة'])).toBeNull();
    expect(shown(0, ['أن', 'أن'], ['تقديرات', 'تقديرات'])).toBeNull();
  });

  it('give "less than" its own definition, apart from "more than"', () => {
    expect(shown(0, ['أقل', 'أقل'], ['من', 'من'])).toBe('أقل … من');
    expect(shown(0, ['أكبر', 'أكبر'], ['من', 'من'])).toBe('أكثر … من');
  });
});

describe('the Thai learner list, A1 to B2 (17 Dec)', () => {
  const th = parsePatterns(readFileSync('src/phrases/patterns/patterns-th.txt', 'utf8'));
  const shown = (at: number, ...pairs: [string, string][]) => patternAt(words(...pairs.map(([printed, form]): [string, string, string] => [printed, form, ''])), at, th)?.pattern.shown ?? null;

  it('read ที่จะ as "to (do)" and ควรที่จะ as "should", not as "will"', () => {
    expect(shown(1, ['ละเลย', 'ละเลย'], ['ที่', 'ที่'], ['จะ', 'จะ'], ['รักษา', 'รักษา'])).toBe('ที่จะ + verb');
    expect(shown(0, ['ควร', 'ควร'], ['ที่', 'ที่'], ['จะ', 'จะ'], ['นอบน้อม', 'นอบน้อม'])).toBe('ควร + verb');
    expect(shown(0, ['จะ', 'จะ'], ['ไป', 'ไป'])).toBe('จะ + verb');
  });

  it('take ในที่สุด (finally) for no superlative, and ผู้ต้องสงสัย for no "must"', () => {
    expect(shown(1, ['ใน', 'ใน'], ['ที่สุด', 'ที่สุด'])).toBeNull();
    expect(shown(1, ['ดี', 'ดี'], ['ที่สุด', 'ที่สุด'])).toBe('adjective + ที่สุด');
    expect(shown(0, ['ต้อง', 'ต้อง'], ['สงสัย', 'สงสัย'])).toBeNull();
  });
});

describe('the stronger languages\' lists, filled in to B2 (17 Dec)', () => {
  const file = (language: string) => parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));
  const shownIn = (language: string) => {
    const patterns = file(language);
    return (at: number, ...pairs: [string, string][]) => patternAt(spaced(...pairs), at, patterns)?.pattern.shown ?? null;
  };

  it('es: find haber + participle, me gusta and "ago" with hace', () => {
    const shown = shownIn('es');
    expect(shown(0, ['he', 'haber'], ['comido', 'comer'])).toBe('haber + participle');
    expect(shown(1, ['me', 'yo'], ['gusta', 'gustar'], ['el', 'el'], ['café', 'café'])).toBe('gustar');
    expect(shown(0, ['hace', 'hacer'], ['dos', 'dos'], ['años', 'año'])).toBe('hace + time');
    expect(shown(0, ['ni', 'ni'], ['tú', 'tú'], ['ni', 'ni'], ['yo', 'yo'])).toBe('ni … ni');
  });

  it('it: find avere + participle, c\'è and "ago" with fa', () => {
    const shown = shownIn('it');
    expect(shown(0, ['ho', 'avere'], ['mangiato', 'mangiare'])).toBe('avere + participle');
    expect(shown(0, ["c'", 'ci'], ['è', 'essere'], ['un', 'un'], ['problema', 'problema'])).toBe("c'è, ci sono");
    expect(shown(2, ['due', 'due'], ['anni', 'anno'], ['fa', 'fare'])).toBe('… fa');
  });

  it('nb: find ha + participle past an adverb, and for … siden', () => {
    const shown = shownIn('nb');
    expect(shown(0, ['har', 'ha'], ['ikke', 'ikke'], ['spist', 'spise'])).toBe('ha + participle');
    expect(shown(0, ['for', 'for'], ['to', 'to'], ['år', 'år'], ['siden', 'siden'])).toBe('for … siden');
    expect(shown(0, ['både', 'både'], ['du', 'du'], ['og', 'og'], ['jeg', 'jeg'])).toBe('både … og');
  });

  it('ko: find 못 + verb and -에 따라', () => {
    const shown = shownIn('ko');
    expect(shown(0, ['못', '못'], ['가요', '가다'])).toBe('못 + verb');
    expect(shown(1, ['날씨에', '날씨'], ['따라', '따르다'])).toBe('-에 따라');
  });

  it('vi: read vừa … vừa as "both … and", and được after a verb as "managed to"', () => {
    const shown = shownIn('vi');
    expect(shown(0, ['vừa', 'vừa'], ['ăn', 'ăn'], ['vừa', 'vừa'], ['nói', 'nói'])).toBe('vừa … vừa');
    expect(shown(1, ['tôi', 'tôi'], ['được', 'được'], ['khen', 'khen'])).toBe('được + verb');
    expect(shown(2, ['gặt', 'gặt'], ['hái', 'hái'], ['được', 'được'], ['nhiều', 'nhiều'])).toBe('verb + được');
    expect(shown(0, ['chưa', 'chưa'], ['bao giờ', 'bao giờ'], ['đi', 'đi'])).toBe('chưa bao giờ');
  });
});

describe('C1 and C2 frames in every language but Chinese and Japanese (17 Dec)', () => {
  const file = (language: string) => parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));
  const cases: [language: string, at: number, words: [string, string][], shown: string][] = [
    ['de', 0, [['soll', 'sollen'], ['es', 'es'], ['gewusst', 'wissen'], ['haben', 'haben']], 'soll … haben'],
    ['de', 0, [['kaum', 'kaum'], ['war', 'sein'], ['er', 'er'], ['da', 'da'], ['als', 'als']], 'kaum … als'],
    ['fr', 1, [['il', 'il'], ['ne', 'ne'], ['mange', 'manger'], ['guère', 'guère']], 'ne … guère'],
    ['es', 0, [['por', 'por'], ['mucho', 'mucho'], ['que', 'que'], ['lo', 'lo'], ['intente', 'intentar']], 'por … que'],
    ['it', 0, [['va', 'andare'], ['fatto', 'fare']], 'andare + participle'],
    ['pt', 0, [['a', 'a'], ['não', 'não'], ['ser', 'ser'], ['que', 'que']], 'a não ser que'],
    ['en', 0, [['no', 'no'], ['sooner', 'soon'], ['had', 'have'], ['he', 'he'], ['left', 'leave'], ['than', 'than']], 'no sooner … than'],
    ['nl', 0, [['hoe', 'hoe'], ['moeilijk', 'moeilijk'], ['het', 'het'], ['ook', 'ook']], 'hoe … ook'],
    ['sv', 0, [['hur', 'hur'], ['svårt', 'svår'], ['det', 'det'], ['än', 'än']], 'vad … än'],
    ['da', 0, [['hvor', 'hvor'], ['svært', 'svær'], ['det', 'det'], ['end', 'end']], 'hvor … end'],
    ['nb', 0, [['hvor', 'hvor'], ['vanskelig', 'vanskelig'], ['det', 'det'], ['enn', 'enn']], 'hvor … enn'],
    ['ru', 0, [['не', 'не'], ['столько', 'столько'], ['умный', 'умный'], ['сколько', 'сколько']], 'не столько … сколько'],
    ['pl', 0, [['nie', 'nie'], ['sposób', 'sposób'], ['zapomnieć', 'zapomnieć']], 'nie sposób + infinitive'],
    ['fi', 0, [['jos', 'jos'], ['sataa', 'sataa'], ['niin', 'niin']], 'jos … niin'],
    ['tr', 1, [['bildiği', 'bilmek'], ['halde', 'halde']], '-dığı halde'],
    ['hi', 1, [['पहुँचते', 'पहुँचना'], ['ही', 'ही']], '-ते ही'],
    ['ar', 0, [['كلما', 'كلما'], ['قرأت', 'قرأ'], ['كلما', 'كلما']], 'كلما … كلما'],
    ['th', 0, [['เนื่องจาก', 'เนื่องจาก'], ['ฝนตก', 'ฝนตก'], ['เขา', 'เขา'], ['จึง', 'จึง']], 'เนื่องจาก … จึง'],
    ['ko', 1, [['비에도', '비'], ['불구하고', '불구하다']], '-에도 불구하고'],
    ['vi', 0, [['thà', 'thà'], ['chết', 'chết'], ['còn', 'còn'], ['hơn', 'hơn']], 'thà … còn hơn'],
  ];

  for (const [language, at, pairs, shown] of cases) {
    it(`${language}: finds ${shown}`, () => {
      expect(patternAt(spaced(...pairs), at, file(language))?.pattern.shown).toBe(shown);
    });
  }
});

describe('Chinese frames and Korean gaps from the phrase and grammar check (15 Dec)', () => {
  const file = (name: string) => parsePatterns(readFileSync(`src/phrases/patterns/patterns-${name}.txt`, 'utf8'));

  it('zh: 是……的 with two words or more between, and 被 for the passive', () => {
    const zh = file('zh');
    expect(patternAt(spaced(['是', '是'], ['不', '不'], ['算', '算'], ['偷', '偷'], ['的', '的']), 0, zh)?.pattern.shown).toBe('是……的');
    expect(patternAt(spaced(['是', '是'], ['我', '我'], ['的', '的']), 0, zh)).toBeNull();
    expect(patternAt(spaced(['被', '被'], ['驅逐', '驅逐']), 0, zh)?.pattern.shown).toBe('被 + verb');
  });

  it('zh: 將 as the written 把, 還是……的好 and 一面……一面 across commas', () => {
    const zh = file('zh');
    expect(patternAt(spaced(['將', '將'], ['書名', '書名'], ['忘卻', '忘卻']), 0, zh)?.pattern.shown).toBe('將 (will, or like 把)');
    expect(patternAt(spaced(['將', '將'], ['要', '要'], ['走', '走']), 0, zh)).toBeNull();
    expect(patternAt(spaced(['將', '將'], ['交由', '交由'], ['保險', '保險'], ['公司', '公司'], ['處理', '處理']), 0, zh)).toBeNull();
    expect(patternAt(words(['因為', '因為'], ['神學', '神學'], ['有', '有'], ['而', '而', '，'], ['自發', '自發']), 0, zh)).toBeNull();
    expect(patternAt(words(['因為', '因為'], ['下雨', '下雨'], ['而', '而'], ['取消', '取消']), 0, zh)?.pattern.shown).toBe('因為……而……');
    expect(patternAt(spaced(['還是', '還是'], ['我們', '我們'], ['走', '走'], ['的', '的'], ['好', '好']), 0, zh)?.pattern.shown).toBe('還是……的好');
  });

  it('zh: a pattern goes on into a title or a quoted name, but not into what someone says (24 Dec 2026)', () => {
    const zh = file('zh');
    const named = (...given: [string, string][]) => patternAt(words(...given.map(([printed, before]): [string, string, string] => [printed, printed, before])), 0, zh)?.pattern.shown;
    expect(named(['根据', ''], ['人民日报', '《'], ['报道', '》'])).toBe('根據……');
    expect(named(['由', ''], ['人民日报', '《'], ['发表', '》'])).toBe('由……');
    expect(named(['把', ''], ['问题', '“'], ['说', '”'])).toBe('把 + object + verb');
    expect(named(['根据', ''], ['我', '：“'], ['知道', ''])).toBeUndefined();
    expect(named(['根据', ''], ['我', '，“'], ['知道', ''])).toBeUndefined();
  });

  it('zh: small words before a verb, and pairs of words far apart (24 Dec 2026)', () => {
    const zh = file('zh');
    const first = (...given: string[]) => patternAt(spaced(...given.map((w): [string, string] => [w, w])), 0, zh)?.pattern.shown;
    expect(first('给', '老板', '打工')).toBe('給……');
    expect(first('往', '后', '靠')).toBe('往……');
    expect(first('在', '猶豫', '要不要')).toBe('在 + verb');
    expect(first('朝', '我', '走')).toBe('朝……');
    // The dynasty: 嘉慶朝刑部 "the Ministry of Justice under Jiaqing".
    expect(first('朝', '刑部', '員外郎')).toBeUndefined();
    // 对得上 is "matches", not "to, about".
    expect(first('对', '得', '上')).not.toBe('對……');
    expect(first('从', '眼前', '的', '事', '问', '起')).toBe('從……起');
  });

  it('zh: ……過來 after a verb, not after a person or 不 (你過來, 我出去一下, 想不出來 are no direction ending)', () => {
    const zh = file('zh');
    const direction = (...pairs: [string, string][]) => patternsIn(words(...pairs.map(([printed, form]): [string, string, string] => [printed, form, ''])), zh).some((at) => at.pattern.shown === '……過來 (direction)');
    expect(direction(['他', '他'], ['走', '走'], ['過來', '過來'])).toBe(true);
    expect(direction(['拿', '拿'], ['出來', '出來'])).toBe(true);
    expect(direction(['請', '請'], ['你', '你'], ['過來', '過來'], ['一下', '一下'])).toBe(false);
    expect(direction(['我', '我'], ['出去', '出去'], ['一下', '一下'])).toBe(false);
    expect(direction(['我們', '我們'], ['過去', '過去'], ['看看', '看看'])).toBe(false);
    expect(direction(['還是', '還是'], ['想', '想'], ['不', '不'], ['出來', '出來'])).toBe(false);
  });

  it('zh: 一方面……另一方面, 在……期間 and 任命……為 (held-out GSD dev, 15 Dec)', () => {
    const zh = file('zh');
    expect(patternAt(words(['一方面', '一方面'], ['發展', '發展'], ['經濟', '經濟'], ['另一方面', '另一方面', '，'], ['保護', '保護']), 0, zh)?.pattern.shown).toBe('一方面……一方面');
    expect(patternAt(spaced(['在', '在'], ['戰爭', '戰爭'], ['期間', '期間']), 0, zh)?.pattern.shown).toBe('在……期間');
    expect(patternAt(spaced(['任命', '任命'], ['他', '他'], ['為', '為'], ['部長', '部長']), 0, zh)?.pattern.shown).toBe('任命……為……');
  });

  it('zh: 的 after a closing quote, 同……一樣 over a long gap, 由 for the doer (round 5, 17 Dec)', () => {
    const zh = file('zh');
    expect(patternAt(words(['無倫次', '無倫次'], ['的', '的', '』'], ['表現', '表現']), 1, zh)?.pattern.shown).toBe('……的……');
    expect(patternAt(spaced(['同', '同'], ['那', '那'], ['一', '一'], ['伙', '伙'], ['想', '想'], ['吃', '吃'], ['人', '人'], ['的', '的'], ['人', '人'], ['一樣', '一樣']), 0, zh)?.pattern.shown).toBe('同……一樣');
    expect(patternAt(spaced(['由', '由'], ['學院', '學院'], ['創刊', '創刊']), 0, zh)?.pattern.shown).toBe('由……');
    expect(patternAt(spaced(['由', '由'], ['他', '他'], ['負責', '負責']), 0, zh)?.pattern.shown).toBe('由……負責');
  });

  it('ja: a quote closed before と stays a quote (round 5, 17 Dec)', () => {
    const ja = file('ja');
    expect(patternAt(words(['止めよう', '止める'], ['といった', 'といった', '」'], ['表情', '表情']), 1, ja)).toBeNull();
    expect(patternAt(spaced(['怒っ', '怒る'], ['という', 'という'], ['表情', '表情']), 1, ja)?.pattern.shown).toBe('〜という + noun');
  });

  it('zh: 由……組成, 從……開始, 與……相比 (held-out GSD train, 15 Dec)', () => {
    const zh = file('zh');
    expect(patternAt(spaced(['由', '由'], ['五', '五'], ['人', '人'], ['組成', '組成']), 0, zh)?.pattern.shown).toBe('由……組成');
    expect(patternAt(spaced(['從', '從'], ['明天', '明天'], ['開始', '開始']), 0, zh)?.pattern.shown).toBe('從……開始');
    expect(patternAt(words(['與', '與'], ['去年', '去年'], ['相比', '相比'], ['今年', '今年', '，']), 0, zh)?.pattern.shown).toBe('與……相比');
    expect(patternAt(spaced(['當', '當'], ['他', '他'], ['回家', '回家'], ['時', '時']), 0, zh)?.pattern.shown).toBe('當……時');
    expect(patternAt(spaced(['將', '將'], ['出任', '出任'], ['新', '新'], ['職', '職']), 0, zh)).toBeNull();
  });

  it('zh: phrases and frames of the Chinese starter book, and 得 as "have to" (17 Dec)', () => {
    const zh = file('zh');
    expect(patternAt(spaced(['有', '有'], ['一', '一'], ['天', '天']), 0, zh)?.pattern.shown).toBe('有一天');
    expect(patternAt(spaced(['很', '很'], ['久', '久'], ['很', '很'], ['久', '久'], ['以前', '以前']), 0, zh)?.pattern.shown).toBe('很久很久以前');
    expect(patternAt(spaced(['當', '當'], ['他', '他'], ['回家', '回家'], ['的', '的'], ['時候', '時候']), 0, zh)?.pattern.shown).toBe('當……的時候');
    expect(patternAt(spaced(['跑', '跑'], ['得', '得'], ['飛快', '飛快']), 1, zh)?.pattern.shown).toBe('……得……');
    expect(patternAt(spaced(['我', '我'], ['得', '得'], ['回家', '回家']), 1, zh)?.pattern.shown).toBe('得 (must)');
    expect(patternAt(spaced(['一共', '一共'], ['得', '得'], ['了', '了']), 1, zh)).toBeNull();
  });

  it('ja: frames of the Japanese starter book (17 Dec)', () => {
    const ja = file('ja');
    expect(patternAt(spaced(['飲もう', '飲む'], ['と', 'と'], ['している', 'する']), 1, ja)?.pattern.shown).toBe('〜ようとする');
    expect(patternAt(spaced(['ある', 'ある'], ['日', '日']), 0, ja)?.pattern.shown).toBe('ある日');
    expect(patternAt(spaced(['探し', '探す'], ['に', 'に'], ['行き', '行く']), 1, ja)?.pattern.shown).toBe('〜に行く');
    expect(patternAt(spaced(['学校', '学校'], ['に', 'に'], ['行き', '行く']), 1, ja)?.pattern.shown).not.toBe('〜に行く');
    expect(patternAt(spaced(['十数年', '十数年'], ['前', '前'], ['に', 'に']), 1, ja)).toBeNull();
  });

  it('zh: frames from Lu Xun (17 Dec, round 2)', () => {
    const zh = file('zh');
    expect(patternAt(spaced(['下', '下'], ['起', '起'], ['雪', '雪'], ['來', '來']), 1, zh)?.pattern.shown).toBe('……起……來');
    expect(patternAt(spaced(['除', '除'], ['燒火', '燒火'], ['之外', '之外']), 0, zh)?.pattern.shown).toBe('除……之外');
    expect(patternAt(spaced(['算', '算'], ['得', '得'], ['什麼', '什麼']), 1, zh)).toBeNull();
    expect(patternAt(spaced(['將', '將'], ['到', '到'], ['新年', '新年']), 0, zh)).toBeNull();
  });

  it('ja: frames from Sōseki (17 Dec, round 2)', () => {
    const ja = file('ja');
    const makeru = words(['負ける', '負ける', ''], ['もの', 'もの', ''], ['か', 'か', ''], ['と', 'と', '。']);
    expect([0, 1, 2].map((at) => patternAt(makeru, at, ja)?.pattern.shown)).toContain('〜ものか');
    expect(patternAt(spaced(['刺した', '刺す'], ['に', 'に'], ['相違', '相違'], ['ない', 'ない']), 1, ja)?.pattern.shown).toBe('〜に相違ない');
  });

  it('zh: particles as grammar, alone and together (Ane, 17 Dec)', () => {
    const zh = file('zh');
    const foot = words(['踩到', '踩到', ''], ['我', '我', ''], ['的', '的', ''], ['腳', '腳', ''], ['了', '了', ''], ['嗎', '嗎', ''], ['他', '他', '？']);
    expect(patternAt(foot, 5, zh)?.pattern.shown).toBe('……了嗎');
    expect(patternAt(spaced(['該死', '該死'], ['的', '的'], ['河馬', '河馬']), 1, zh)?.pattern.shown).toBe('……的……');
    // Only the word right before 的 describes the word after it: in 聽河馬的解釋 "listen to the hippo's explanation",
    // 河馬 describes 解釋, and 聽 is no part of it (17 Dec: the card showed 聽河馬 as what describes it).
    const hippo = patternAt(spaced(['聽', '聽'], ['河馬', '河馬'], ['的', '的'], ['解釋', '解釋']), 2, zh);
    expect([hippo?.pattern.shown, hippo?.first, hippo?.last]).toEqual(['……的……', 1, 3]);
    // 著 in 睡不著 is no -ing particle: the whole is "can't (fall asleep)".
    expect(patternAt(spaced(['睡', '睡'], ['不', '不'], ['著', '著']), 2, zh)?.pattern.shown).toBe("……得…… / ……不…… (can or can't do it)");
    const onPurpose = words(['是', '是', ''], ['故意', '故意', ''], ['的', '的', ''], ['總', '總', '！']);
    expect(patternAt(onPurpose, 0, zh)?.pattern.shown).toBe('是……的');
    const mine = words(['是', '是', ''], ['我', '我', ''], ['的', '的', ''], ['總', '總', '。']);
    expect(patternAt(mine, 0, zh)?.pattern.shown).not.toBe('是……的');
  });

  it('sv: dels … dels, and a "-a" adjective after försöka is no infinitive', () => {
    const sv = file('sv');
    expect(patternAt(words(['dels', 'dels', ' '], ['roligt', 'rolig', ' '], ['dels', 'dels', ', '], ['sorgligt', 'sorglig', ' ']), 0, sv)?.pattern.shown).toBe('dels … dels …');
    expect(patternAt(spaced(['försöka', 'försöka'], ['nya', 'ny'], ['funder', 'fund']), 0, sv)).toBeNull();
  });

  it('zh: 只要 … 也就 is still "as long as … then"', () => {
    const zh = file('zh');
    expect(patternAt(spaced(['只要', '只要'], ['他', '他'], ['來', '來'], ['，', '，'], ['我', '我'], ['也就', '也就'], ['放心', '放心']), 0, zh)?.pattern.shown).toBe('只要……就……');
  });

  it('zh: 把 after a number is a measure word, and 是 … 家的 says whose', () => {
    const zh = file('zh');
    expect(patternAt(spaced(['一', '一'], ['把', '把'], ['交椅', '交椅'], ['上', '上'], ['坐', '坐']), 1, zh)?.pattern.shown).toBe('number + 把');
    expect(patternAt(spaced(['把', '把'], ['門', '門'], ['關上', '關上']), 0, zh)?.pattern.shown).toBe('把 + object + verb');
    expect(patternAt(spaced(['是', '是'], ['你', '你'], ['家', '家'], ['的', '的']), 0, zh)?.pattern.shown).toBe('是……家的');
  });

  it('ko: 할수 있다 written without its space, and the asking -지 않았나', () => {
    const ko = file('ko');
    expect(patternAt(spaced(['할수', '하다'], ['있다', '있다']), 1, ko)?.pattern.shown).toBe('-을수 있다');
    expect(patternAt(spaced(['하지', '하다'], ['않았나', '않다']), 1, ko)?.pattern.shown).toBe('-지 않았나');
    expect(patternAt(spaced(['하지', '하다'], ['않았다', '않다']), 1, ko)?.pattern.shown).toBe('-지 않다');
  });
});

describe('a Japanese "not" glued onto its verb (17 Dec 2026)', () => {
  const only = parsePatterns('〜しか〜ない\tonly\t… しか …? =ない\n〜しかない\thave no choice but to\t… しか =ない\n');

  it('ends a pattern after a gap, taken as the verb\'s end so the verb stays its own word', () => {
    const page = words(['私'], ['しか'], ['分かりません', '分かる']);
    const at = patternAt(page, 1, only);
    expect(at?.pattern.shown).toBe('〜しか〜ない');
    expect(at?.own).toEqual([1]);
    expect(patternEndAt(page, 2, only)?.end).toBe('ません');
  });

  it('does not end a pattern whose ない follows the word before it', () => {
    // ぼくしかいない is "only I am here", not 〜しかない "have no choice but to".
    expect(patternsIn(words(['ぼく'], ['しか'], ['いない', 'いる']), only).map((at) => at.pattern.shown)).toEqual(['〜しか〜ない']);
  });

  it('is no adjective that happens to end in ない', () => {
    expect(patternsIn(words(['私'], ['しか'], ['少ない', '少ない']), only)).toHaveLength(0);
  });
});

describe('a Chinese verb said twice (17 Dec 2026)', () => {
  const twice = parsePatterns('看了看\tdid it briefly\t!的|!了|!一 =了|=一 &2\n嘗嘗\thave a go\t!哈|!一 &1\n');

  it('is found with any verb, the second time the same word', () => {
    expect(patternsIn(words(['他'], ['搓'], ['了'], ['搓'], ['下巴']), twice).map((at) => [at.pattern.shown, at.first, at.last])).toEqual([['看了看', 1, 3]]);
    expect(patternsIn(words(['你'], ['尝'], ['尝']), twice).map((at) => at.pattern.shown)).toEqual(['嘗嘗']);
  });

  it('is not found when the second word differs, or for a laugh', () => {
    expect(patternsIn(words(['搓'], ['了'], ['手']), twice)).toHaveLength(0);
    expect(patternsIn(words(['哈'], ['哈']), twice)).toHaveLength(0);
  });
});

describe('Japanese patterns that look like plain words (29 Dec 2026)', () => {
  const file = parsePatterns(readFileSync('src/phrases/patterns/patterns-ja.txt', 'utf8'));
  const found = (...tokens: [string, string][]) => patternsIn(words(...tokens), file).map((at) => at.pattern.shown);

  it('reads にかかる as "depends on", not as falling ill', () => {
    expect(found(['努力', '努力'], ['に', 'に'], ['かかっている', 'かかる'])).toContain('〜にかかっている');
    expect(found(['病気', '病気'], ['に', 'に'], ['かかっている', 'かかる'])).not.toContain('〜にかかっている');
  });

  it('reads もの as "because, after all" only where a clause is explained, not after a plain "thing that …"', () => {
    expect(found(['知らない', '知る'], ['もの', 'もの'])).toContain('〜もの (sentence end)');
    expect(found(['した', 'する'], ['もの', 'もの'])).not.toContain('〜もの (sentence end)');
    expect(found(['した', 'する'], ['もの', 'もの'])).not.toContain('〜もん');
  });

  it('reads には after a verb as "in order to", not after よう', () => {
    expect(found(['治す', '治す'], ['に', 'に'], ['は', 'は'])).toContain('〜には (in order to)');
    expect(found(['よう', 'よう'], ['に', 'に'], ['は', 'は'])).not.toContain('〜には (in order to)');
  });
});

describe('Turkish kadar (29 Dec 2026)', () => {
  const file = parsePatterns(readFileSync('src/phrases/patterns/patterns-tr.txt', 'utf8'));
  const found = (...tokens: [string, string][]) => patternsIn(spaced(...tokens), file).map((at) => at.pattern.shown);

  it('means "until" after a word in -a or -e, and "as … as" after any other', () => {
    expect(found(['acıkana', 'acıkmak'], ['kadar', 'kadar'])).toEqual(['-a kadar']);
    expect(found(['eve', 'ev'], ['kadar', 'kadar'])).toEqual(['-a kadar']);
    expect(found(['senin', 'sen'], ['kadar', 'kadar'])).toEqual(['kadar']);
  });
});

describe('Japanese set phrases (17 Dec)', () => {
  const ja = parsePatterns(readFileSync('src/phrases/patterns/patterns-ja.txt', 'utf8'));

  // 時間があまりありません is "there is not much time": the analyser reads ありません as a form of ある, and the set
  // phrase あまりある (more than enough) said the opposite of the sentence.
  it('take あまり before a "not" (あまりありません: not much) for no あまりある (more than enough)', () => {
    expect(patternAt(words(['時間', '時間'], ['が', 'が'], ['あまり', 'あまり'], ['ありません', 'ある']), 2, ja)?.pattern.shown ?? null).not.toBe('あまりある');
    expect(patternAt(words(['想像', '想像'], ['に', 'に'], ['あまり', 'あまり'], ['ある', 'ある']), 2, ja)?.pattern.shown).toBe('あまりある');
  });
});

describe('a step that looks at the next word or the one before, and takes none (17 Dec)', () => {
  const ja = parsePatterns(readFileSync('src/phrases/patterns/patterns-ja.txt', 'utf8'));
  const shown = (index: number, ...pairs: [string, string][]) => patternAt(words(...pairs), index, ja)?.pattern.shown ?? null;

  // Words as Sudachi gives them in the browser (e2e probe, 17 Dec).
  it('ja: その通り is not followed by を (その通りを歩いた: walked along that street)', () => {
    expect(shown(4, ['私', '私'], ['たち', 'たち'], ['は', 'は'], ['その', 'その'], ['通り', '通り'], ['を', 'を'], ['歩いた', '歩く'])).toBeNull();
    expect(shown(1, ['その', 'その'], ['通り', '通り'], ['です', 'です'])).toBe('その通り');
    expect(patternAt(words(['まさに', 'まさに'], ['その', 'その'], ['通り', '通り', ''], ['。', '。', '']).slice(0, 3), 2, ja)?.pattern.shown).toBe('その通り');
    expect(shown(1, ['言った', '言う'], ['通り', '通り'], ['に', 'に'], ['した', 'する'])).toBe('〜通り');
  });

  it('ja: とばかり "as if to say" goes on with に (友達とばかり遊んでいる: plays only with friends)', () => {
    expect(shown(2, ['友達', '友達'], ['と', 'と'], ['ばかり', 'ばかり'], ['遊んでいる', '遊ぶ'])).toBeNull();
    expect(shown(2, ['待ってました', '待つ'], ['と', 'と'], ['ばかり', 'ばかり'], ['に', 'に'], ['立ち上がった', '立ち上がる'])).toMatch(/とばかり/u);
  });

  it('ja: まである "it could even be" is not after a time (三時まであります: until three)', () => {
    expect(shown(2, ['授業', '授業'], ['は', 'は'], ['三時', '三時'], ['まで', 'まで'], ['あります', 'ある'])).not.toBe('まである');
    expect(shown(3, ['会議', '会議'], ['は', 'は'], ['明日', '明日'], ['まで', 'まで'], ['あります', 'ある'])).not.toBe('まである');
    expect(shown(2, ['する', 'する'], ['もの', 'もの'], ['まで', 'まで'], ['ある', 'ある'])).toBe('まである');
    // At the start of a sentence there is no word before, and nothing to leave out.
    expect(shown(0, ['まで', 'まで'], ['ある', 'ある'])).toBe('まである');
  });

  it('is no word of the pattern, saved or marked', () => {
    const [look] = parsePatterns('とばかり\tas if to say\t=と =ばかり >に\nX\tx\t<!時 =まで =ある\n');
    expect(look?.setPhrase).toBe(true);
    expect(patternWords(look!)).toEqual(['と', 'ばかり']);
    expect(patternAt(words(['と', 'と'], ['ばかり', 'ばかり'], ['に', 'に']), 0, [look!])).toMatchObject({ first: 0, last: 1, own: [0, 1] });
  });

  it('fi: a named step that may be left out ("@NEG?": minulla ei ole, I have not)', () => {
    const fi = parsePatterns(readFileSync('src/phrases/patterns/patterns-fi.txt', 'utf8'));
    expect(patternAt(spaced(['minulla', 'minulla'], ['ei', 'ei'], ['ole', 'olla'], ['kissaa', 'kissa']), 0, fi)?.pattern.shown).toBe('minulla on');
    expect(patternAt(spaced(['minulla', 'minulla'], ['on', 'olla'], ['kissa', 'kissa']), 0, fi)?.pattern.shown).toBe('minulla on');
  });
});

describe('zh ……過……來 (direction, split): only a verb’s direction, with what moves or where between (pat2-6, 17 Dec)', () => {
  const zh = parsePatterns(readFileSync('src/phrases/patterns/patterns-zh.txt', 'utf8'));
  const split = (...printed: string[]) => patternsIn(words(...printed.map((p): [string, string] => [p, p])), zh).some((at) => at.pattern.shown === '……過……來 (direction, split)');

  // Words as the CC-CEDICT word list cuts them.
  it('is no 過幾天去 (in a few days, go) or 下了班就去 (after work, go)', () => {
    expect(split('我', '過', '幾天', '去', '北京')).toBe(false);
    expect(split('我', '下', '了', '班', '就', '去', '找', '你')).toBe(false);
    expect(split('我', '過', '兩', '天', '再', '來')).toBe(false);
  });

  it('is still 拿出一本書來, 探過身來 and 走進教室來', () => {
    expect(split('他', '拿出', '一', '本', '書', '來')).toBe(true);
    expect(split('他', '探', '過', '身', '來')).toBe(true);
    expect(split('她', '走進', '教室', '來')).toBe(true);
  });

  it('is saved under the same words as before', () => {
    expect(patternWords(zh.find((p) => p.shown === '……過……來 (direction, split)')!)).toEqual(['進', '…', '來']);
  });
});

describe('every pattern of every file, as saved (pat2-5, 17 Dec)', () => {
  // A grammar pattern is known as a pattern (Ane, 17 Dec 2026): saved as only plain words ("bin gegangen", "أقل من"),
  // the page marked those words as an ordinary phrase and nothing else, and some were a saved expression's id.
  const languages = ['ja', 'ko', 'zh', 'es', 'nb', 'pt', 'fr', 'it', 'de', 'sv', 'da', 'ru', 'fi', 'en', 'nl', 'pl', 'tr', 'hi', 'ar', 'th'];
  for (const language of languages) {
    it(`${language}: a pattern is saved with a word no page holds, and a set phrase names no place for a word`, () => {
      const files = language === 'ko' ? ['ko', 'ko-phrases'] : [language];
      const patterns = parsePatterns(files.map((name) => readFileSync(`src/phrases/patterns/patterns-${name}.txt`, 'utf8')).join('\n'));
      const plain = patterns.filter((p) => !p.setPhrase && !patternWords(p).some(isPatternWord)).map((p) => p.shown);
      const namedAsPatterns = patterns.filter((p) => p.setPhrase && /[…〜～]|\s\+\s/u.test(p.shown)).map((p) => p.shown);
      const short = patterns.filter((p) => !p.setPhrase && patternWords(p).length < 2).map((p) => p.shown);
      expect({ plain, namedAsPatterns, short }).toEqual({ plain: [], namedAsPatterns: [], short: [] });
    });
  }
});

describe('a named step for an open word class is a slot, never an own word', () => {
  // 18 Dec 2026, a hand check of modern Swedish pages: "tro" in "kunde inte tro" opened "modal verb + verb" instead of
  // "believe", because @V writes short verbs out (tro, gå, få) and a written-out word was taken as the pattern's own.
  const swedish = parsePatterns(
    ['@V\t-a|gå|tro', 'modal verb + verb\tcan, must\tkan|kunde …2? @V', '@HAR\thar|hade', 'har + supine\thas done\t@HAR -t'].join('\n'),
  );
  const page = words(['kunde'], ['inte'], ['tro']);

  it('leaves the verb out of the own words, written out or found by its end', () => {
    expect(patternAt(page, 2, swedish)).toBeNull();
    expect(patternAt(words(['kunde'], ['inte'], ['komma']), 2, swedish)).toBeNull();
  });

  it('still finds the pattern from its own word', () => {
    const found = patternAt(page, 0, swedish);
    expect(found?.pattern.shown).toBe('modal verb + verb');
    expect(found?.own).toEqual([0]);
    expect(found?.last).toBe(2);
  });

  it('keeps a named step of closed-class words own', () => {
    expect(patternAt(words(['har'], ['ätit']), 0, swedish)?.pattern.shown).toBe('har + supine');
  });
});

describe('words that look like a pattern and are not (27 Dec 2026)', () => {
  const file = (language: string) => parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));

  it('reads どのような as "what kind of", not as 〜ような "like"', () => {
    expect(patternAt(words(['どの', 'どの'], ['よう', 'よう'], ['な', 'だ'], ['選手', '選手']), 1, file('ja'))?.pattern.shown).toBe('どのような');
    expect(patternAt(words(['夢', '夢'], ['の', 'の'], ['よう', 'よう'], ['な', 'だ'], ['話', '話']), 2, file('ja'))?.pattern.shown).toBe('〜ような');
  });

  it('reads どのように as "how", not as このように "in this way"', () => {
    expect(patternAt(words(['どの', 'どの'], ['よう', 'よう'], ['に', 'に']), 1, file('ja'))?.pattern.shown).toBe('どのように');
    expect(patternAt(words(['その', 'その'], ['よう', 'よう'], ['に', 'に']), 1, file('ja'))?.pattern.shown).toBe('このように');
  });

  it('reads 通り as "as" after 時間, and not where it is the street', () => {
    const at = (...before: string[]) => patternAt(words(...before.map((word): [string, string] => [word, word]), ['通り', '通り'], ['で', 'で']), before.length, file('ja'))?.pattern.shown;
    expect(at('時間')).toBe('〜通り');
    expect(at('彼', 'は')).not.toBe('〜通り');
    expect(at('同じ')).not.toBe('〜通り');
  });

  it('reads にも関わらず as "despite", also in this spelling, and 少なくなる as no 〜なくなる', () => {
    expect(patternAt(words(['努力', '努力'], ['に', 'に'], ['も', 'も'], ['関わらず', '関わる']), 3, file('ja'))?.pattern.shown).toBe('〜にもかかわらず');
    expect(patternAt(words(['少なく', '少ない'], ['なる', 'なる']), 1, file('ja'))?.pattern.shown).not.toBe('〜なくなる');
    expect(patternAt(words(['見えなく', '見える'], ['なる', 'なる']), 1, file('ja'))?.pattern.shown).toBe('〜なくなる');
  });

  it('reads 一般 as "like" after a noun and before 的, not where it is "usually"', () => {
    expect(patternAt(words(['鐵', '鐵'], ['一般', '一般'], ['的', '的']), 1, file('zh'))?.pattern.shown).toBe('……一般');
    expect(patternAt(words(['他', '他'], ['一般', '一般'], ['不', '不'], ['吃', '吃']), 1, file('zh'))).toBeNull();
  });

  it('reads 麼 at the end as 嗎, not inside 甚麼 "what"', () => {
    expect(patternAt(words(['抄', '抄'], ['下來', '下來'], ['麼', '麼']), 2, file('zh'))?.pattern.shown).toBe('……麼 (older 嗎)');
    expect(patternAt(words(['在', '在'], ['做', '做'], ['甚', '甚'], ['麼', '麼']), 3, file('zh'))?.pattern.shown).not.toBe('……麼 (older 嗎)');
  });

  it('keeps 〜のほか "besides" out of の他の "other"', () => {
    expect(patternAt(words(['軍', '軍'], ['の', 'の'], ['他', '他'], ['の', 'の'], ['人', '人']), 2, file('ja'))?.pattern.shown).not.toBe('〜のほか');
    expect(patternAt(words(['軍', '軍'], ['の', 'の'], ['ほか', 'ほか'], ['警察', '警察']), 2, file('ja'))?.pattern.shown).toBe('〜のほか');
  });

  it('finds the Portuguese "mais … do que", kept under the same words as before, and no "sem que" after "mais"', () => {
    const pt = file('pt');
    const found = patternAt(spaced(['mais', 'mais'], ['alto', 'alto'], ['do', 'do'], ['que', 'que'], ['ele', 'ele']), 0, pt);
    expect(found?.own).toEqual([0, 2, 3]);
    expect(patternWords(found!.pattern).join(' ')).toBe('mais … que');
    expect(patternAt(spaced(['mais', 'mais'], ['antigos', 'antigo'], ['sem', 'sem'], ['que', 'que'], ['haja', 'haver']), 0, pt)).toBeNull();
  });

  it('reads no passive in "são uma espécie protegida"', () => {
    expect(patternAt(spaced(['são', 'ser'], ['uma', 'um'], ['espécie', 'espécie'], ['protegida', 'proteger']), 0, file('pt'))).toBeNull();
    expect(patternAt(spaced(['foram', 'ser'], ['ontem', 'ontem'], ['detidas', 'deter']), 0, file('pt'))?.pattern.shown).toBe('ser + participle');
  });

  it('reads Vietnamese được after a noun as "was done", and after a verb such as "receive" as "managed to"', () => {
    const vi = file('vi');
    const named = (...page: [string, string][]) => patternAt(spaced(...page), 1, vi)?.pattern.shown;
    expect(named(['cáo buộc', 'cáo buộc'], ['được', 'được'], ['công bố', 'công bố'])).toBe('noun + được + verb');
    expect(named(['nhận', 'nhận'], ['được', 'được'], ['tin tức', 'tin tức'])).toBe('verb + được');
    expect(patternWords(vi.find((pattern) => pattern.shown === 'verb + được')!)).toEqual(['…', 'được']);
  });

  it('reads Finnish "yhtä helposti kuin" as "as … as", and "jos … niin" not where niin is "so many"', () => {
    const fi = file('fi');
    expect(patternAt(spaced(['yhtä', 'yhtä'], ['helposti', 'helposti'], ['kuin', 'kuin']), 0, fi)?.pattern.shown).toBe('yhtä … kuin');
    expect(patternAt(spaced(['Jos', 'jos'], ['kokee', 'kokea'], ['niin', 'niin'], ['monia', 'moni'], ['asioita', 'asia']), 0, fi)).toBeNull();
    expect(patternAt(words(['Jos', 'jos'], ['sataa', 'sataa', ' '], ['niin', 'niin', ', '], ['jään', 'jäädä', ' ']), 0, fi)?.pattern.shown).toBe('jos … niin');
  });

  it('reads Polish by after a comma as "so that", and "będzie musiał" and "ma nadzieję" as no future and no "supposed to"', () => {
    const pl = file('pl');
    const named = (at: number, ...page: [string, string][]) => patternAt(spaced(...page), at, pl)?.pattern.shown;
    expect(named(0, ['by', 'by'], ['konferencja', 'konferencja'], ['się', 'się'], ['odbyła', 'odbyć'])).toBe('żeby + past form');
    expect(named(1, ['on', 'on'], ['by', 'by'], ['przyszedł', 'przyjść'])).toBe('by + past form');
    expect(named(0, ['będzie', 'być'], ['musiał', 'musieć'], ['popracować', 'popracować'])).not.toBe('będzie + infinitive');
    expect(named(0, ['ma', 'mieć'], ['nadzieję', 'nadzieja'], ['wystąpić', 'wystąpić'])).not.toBe('mieć + infinitive');
  });

  it('reads English May and Will as names inside a sentence, and as verbs where a sentence starts', () => {
    const en = file('en');
    const named = (at: number, ...page: [string, string][]) => patternAt(spaced(...page), at, en)?.pattern.shown;
    expect(named(1, ['Mrs', 'mrs'], ['May', 'may'], ['said', 'say'])).not.toBe('may + verb');
    expect(named(1, ['she', 'she'], ['may', 'may'], ['say', 'say'])).toBe('may + verb');
    expect(named(0, ['May', 'may'], ['I', 'i'], ['ask', 'ask'])).toBe('may + verb');
    expect(named(0, ['as', 'as'], ['well', 'well'], ['as', 'as'], ['bats', 'bat'])).not.toBe('as … as');
  });

  it('reads English "Should you …" as "if you should" only where a comma ends the clause, not in a question', () => {
    const named = (last: string, ...page: [string, string][]) =>
      patternAt([...spaced(...page), { printed: 'call', forms: ['call'], before: last }], 0, file('en'))?.pattern.shown;
    const clause: [string, string][] = [['Should', 'should'], ['you', 'you'], ['have', 'have'], ['questions', 'question']];
    expect(named(', ', ...clause)).toBe('had I known (inversion)');
    expect(named('? ', ...clause)).toBe('should + verb');
    expect(named(' ', ...clause)).toBe('should + verb');
  });

  it('reads English "the rich" as people only where no noun follows', () => {
    const named = (...page: [string, string][]) => patternAt(spaced(...page), 0, file('en'))?.pattern.shown;
    expect(named(['the', 'the'], ['rich', 'rich'])).toBe('the + adjective');
    expect(named(['the', 'the'], ['rich', 'rich'], ['are', 'be'])).toBe('the + adjective');
    expect(named(['the', 'the'], ['rich', 'rich'], ['food', 'food'])).toBeUndefined();
    const listed = [...spaced(['the', 'the'], ['poor', 'poor']), { printed: 'workers', forms: ['worker'], before: ', ' }];
    expect(patternAt(listed, 0, file('en'))?.pattern.shown).toBe('the + adjective');
  });
});

describe('patterns that everyday sentences do not mean (29 Dec 2026)', () => {
  const file = (language: string) => parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));
  const cases: [language: string, at: number, words: [string, string][], shown: string | undefined][] = [
    // "I don't think that", not "only".
    ['fr', 0, [['ne', 'ne'], ['pense', 'penser'], ['pas', 'pas'], ['que', 'que']], 'ne … pas'],
    ['fr', 0, [['ne', 'ne'], ['reste', 'rester'], ['que', 'que']], 'ne … que'],
    ['de', 0, [['darauf', 'darauf'], ['dass', 'dass']], 'darauf, dass'],
    ['de', 0, [['so', 'so'], ['kalt', 'kalt'], ['dass', 'dass']], 'so …, dass'],
    ['de', 0, [['so', 'so'], ['dass', 'dass'], ['er', 'er']], 'so dass'],
    ['nl', 0, [['lijkt', 'lijken'], ['te', 'te'], ['werken', 'werken']], 'lijken te + verb'],
    // "Is learning", not "by learning".
    ['da', 1, [['er', 'være'], ['ved', 've'], ['at', 'at'], ['lære', 'lære']], 'være ved at + verb'],
    ['tr', 1, [['ne', 'ne'], ['kadar', 'kadar'], ['zor', 'zor']], undefined],
    ['sv', 0, [['var', 'vara'], ['starkare', 'stark'], ['än', 'än']], undefined],
    ['sv', 0, [['vad', 'vad'], ['du', 'du'], ['än', 'än']], 'vad … än'],
    ['fi', 0, [['ole', 'olla'], ['olemassa', 'olemassa']], 'olla olemassa'],
  ];
  it.each(cases)('%s: at word %i of %j: %s', (language, at, words, shown) => expect(patternAt(spaced(...words), at, file(language))?.pattern.shown).toBe(shown));
});
