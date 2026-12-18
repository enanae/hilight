import { describe, expect, it } from 'vitest';
import { patternPiecesIn } from '../src/phrases/also-seen';
import { loadPatterns } from '../src/phrases/grammar-patterns';
import type { SavedPhrase } from '../src/phrases/store';

const row = (language: string, text: string, words: string[]): SavedPhrase => ({ language, id: words.join(' '), text, words, translation: null, sentence: null, book: null, level: 2, saved: '' });
const FORMS: Record<string, string> = { volvió: 'volver', volviera: 'volver' };
const formOf = (word: string) => FORMS[word] ?? word;

describe('a sentence cut at a pattern\'s own words', () => {
  it('keeps "volvió a" as one piece and the reader\'s verb apart', async () => {
    await loadPatterns('es');
    const pieces = patternPiecesIn('Al día siguiente, Marta volvió a abrir la carta.', 'es', row('es', 'volver a + infinitive', ['volver', 'a', '-ar']), formOf);
    expect(pieces?.filter((p) => p.own).map((p) => p.text)).toEqual(['volvió a']);
    expect(pieces?.map((p) => p.text).join('')).toBe('Al día siguiente, Marta volvió a abrir la carta.');
  });

  it('marks both halves of a Chinese pattern', async () => {
    await loadPatterns('zh');
    const pieces = patternPiecesIn('他趁大家睡覺的時候，偷偷地走了。', 'zh', row('zh', '趁……的時候', ['趁', '…', '時候']), formOf);
    expect(pieces?.filter((p) => p.own).map((p) => p.text).join('|')).toMatch(/^趁\|.*時候$/);
  });

  it('marks every place of the pattern in the sentence, so a second one does not give the blank away (break test, 18 Dec)', async () => {
    await loadPatterns('es');
    // Unamuno, Niebla: only the first "ni" was blanked at Produce, and "ni muerto ni vivo" stood beside the gap.
    const sentence = 'Te dije antes que no estabas ni despierto ni dormido, y ahora te digo que no estás ni muerto ni vivo.';
    const ni = patternPiecesIn(sentence, 'es', row('es', 'ni … ni', ['ni', '…', 'ni']), formOf);
    expect(ni?.filter((p) => p.own).map((p) => p.text)).toEqual(['ni', 'ni', 'ni', 'ni']);
    const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
    const goingTo = patternNamed('es', 'ir a + infinitive')!;
    const going = patternPiecesIn('—Pero eso se va a acabar y voy a encontrarme otra vez libre.', 'es', row('es', goingTo.shown, patternWords(goingTo)), formOf);
    expect(going?.filter((p) => p.own).map((p) => p.text)).toEqual(['va a', 'voy a']);
  });

  it('is null when the pattern is not there', async () => {
    await loadPatterns('es');
    expect(patternPiecesIn('Marta abrió la carta.', 'es', row('es', 'volver a + infinitive', ['volver', 'a', '-ar']), formOf)).toBeNull();
  });
});

describe('a pattern saved by the start of its word (German ge-, 17 Dec)', () => {
  it('is saved as a grammar pattern, so the page and Practice find it (haben + participle)', async () => {
    const { isSavedPattern, chunkPatterns } = await import('../src/phrases/chunks');
    const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
    await loadPatterns('de');
    const perfect = patternNamed('de', 'haben + participle')!;
    const saved = row('de', perfect.shown, patternWords(perfect));
    expect(saved.words).toEqual(['habe', 'ge-']);
    expect(isSavedPattern(saved)).toBe(true);
    expect(chunkPatterns([saved], (word) => word, 'de')?.grammar?.saved.has('haben + participle')).toBe(true);
    const pieces = patternPiecesIn('Sie hat das Buch gekauft.', 'de', saved, (word) => ({ gekauft: 'kaufen' })[word] ?? word);
    expect(pieces?.filter((p) => p.own).map((p) => p.text)).toEqual(['hat']);
  });
});

describe('a pattern whose steps give only words (sein + participle, -er als, ……死了; pat2-5, 17 Dec)', () => {
  // Saved as its example words ("bin gegangen", "größer als", "嚇 死 了"), the page marked only those words while the
  // panel said the pattern was saved; أقل … من was the expression أقل من ("less than"). A grammar pattern is known as a pattern.
  const cases: [string, string, string, string][] = [
    ['de', 'sein + participle', 'Er ist gestern gekommen.', 'ist'],
    ['de', '-er als', 'Sie ist kleiner als er.', 'als'],
    ['da', 'er + participle', 'Hun er kommet hjem.', 'er'],
    ['fr', 'être + participle', 'Elle est venue hier.', 'est'],
    ['zh', '……死了 (very)', '我餓死了。', '死了'],
  ];
  for (const [language, name, sentence, own] of cases) {
    it(`${language} ${name}: saved as a pattern, and found in “${sentence}”`, async () => {
      const { isSavedPattern, chunkPatterns } = await import('../src/phrases/chunks');
      const { patternNamed, patternWords, patternsIn } = await import('../src/phrases/grammar-patterns');
      await loadPatterns(language);
      const pattern = patternNamed(language, name)!;
      const saved = row(language, pattern.shown, patternWords(pattern));
      expect(isSavedPattern(saved)).toBe(true);
      expect(chunkPatterns([saved], (word) => word, language)?.grammar?.saved.has(name)).toBe(true);
      // Chinese is cut into words by its dictionary, which node does not have: the sentence's words as it cuts them.
      const pieces =
        language === 'zh'
          ? patternsIn(['我', '餓', '死', '了'].map((printed) => ({ printed, forms: [printed], before: '' })), [pattern]).map((at) => at.printed)
          : patternPiecesIn(sentence, language, saved, (word) => word)?.filter((piece) => piece.own).map((piece) => piece.text);
      expect(pieces?.some((text) => text.includes(own))).toBe(true);
    });
  }

  it('ar أقل … من is never saved as the expression أقل من (less than)', async () => {
    const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
    await loadPatterns('ar');
    expect(patternWords(patternNamed('ar', 'أقل … من')!).join(' ')).not.toBe('أقل من');
    expect(patternWords(patternNamed('ar', 'أكثر … من')!).join(' ')).not.toBe('أكثر من');
  });
});

describe('a participle pattern is not found at a noun, an adjective or a name (break test, 18 Dec)', () => {
  // Modern Norwegian news: about 8% of "ha/bli + participle" places were such words, with a participle's ending.
  const notFound: [string, string][] = [
    ['ha + participle', 'Hun har mulighet til å komme.'],
    ['ha + participle', 'Vi har lyst til å reise.'],
    ['ha + participle', 'De har plikt til å svare.'],
    ['bli + participle', 'Det ble svært kaldt.'],
    ['bli + participle', 'Hun ble størst i klassen.'],
    ['ha + participle', 'Saken har Arbeiderpartiet tatt opp.'],
    // A noun with the article on its end: its only dictionary form is itself without -et.
    ['ha + participle', 'Vi har resultatet nå.'],
    ['bli + participle', 'Stasjonen blir knutepunktet i byen.'],
  ];
  const found: [string, string, string[]][] = [
    ['ha + participle', 'Hun har lest boka.', ['har']],
    ['ha + participle', 'Har han snakket med deg?', ['Har']],
  ];
  for (const [name, sentence] of notFound) {
    it(`nb ${name} is not in “${sentence}”`, async () => {
      const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
      await loadPatterns('nb');
      const pattern = patternNamed('nb', name)!;
      const formOf = (word: string) => ({ har: 'ha', ble: 'bli', blir: 'bli', resultatet: 'resultat', knutepunktet: 'knutepunkt' })[word] ?? word;
      expect(patternPiecesIn(sentence, 'nb', row('nb', pattern.shown, patternWords(pattern)), formOf)).toBeNull();
    });
  }
  for (const [name, sentence, own] of found) {
    it(`nb ${name} is in “${sentence}”`, async () => {
      const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
      await loadPatterns('nb');
      const pattern = patternNamed('nb', name)!;
      const formOf = (word: string) => ({ har: 'ha', Har: 'ha', snakket: 'snakke' })[word] ?? word;
      expect(patternPiecesIn(sentence, 'nb', row('nb', pattern.shown, patternWords(pattern)), formOf)?.filter((p) => p.own).map((p) => p.text)).toEqual(own);
    });
  }
});

describe('a word that may stand between a pattern\'s words is not one of them (break test, 18 Dec)', () => {
  // Hamsun, Markens grøde: "ha + participle" blanked "hadde ikke" and "hadde hun" at Produce, so the answer shown
  // after Show held a "not" and a "she" that the definition ("had done") never asked for.
  const cases: [string, string, string[]][] = [
    ['ha + participle', 'Den tiden hadde ikke vært god for ham.', ['hadde']],
    ['ha + participle', 'Retnu saa hadde hun været aarsgammel.', ['hadde']],
    ['skulle + verb', 'Vi skal nok reise i morgen.', ['skal']],
  ];
  // Maupassant: "pour + infinitive" blanked "pour nous" and "pour vous la" for "in order to".
  const clitics: [string, string, string, string[]][] = [
    ['fr', 'pour + infinitive', 'Dites-nous quelque chose pour nous faire rire.', ['pour']],
    ['fr', 'sans + infinitive', 'Il partit sans me voir.', ['sans']],
    ['pt', 'para + infinitive', 'Ela veio para me ajudar.', ['para']],
  ];
  for (const [language, name, sentence, own] of clitics) {
    it(`${language} ${name} in “${sentence}”`, async () => {
      const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
      await loadPatterns(language);
      const pattern = patternNamed(language, name)!;
      const pieces = patternPiecesIn(sentence, language, row(language, pattern.shown, patternWords(pattern)), (word) => word);
      expect(pieces?.filter((p) => p.own).map((p) => p.text)).toEqual(own);
    });
  }
  for (const [name, sentence, own] of cases) {
    it(`nb ${name} in “${sentence}”`, async () => {
      const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
      await loadPatterns('nb');
      const pattern = patternNamed('nb', name)!;
      const pieces = patternPiecesIn(sentence, 'nb', row('nb', pattern.shown, patternWords(pattern)), (word) => ({ hadde: 'ha', skal: 'skulle', vært: 'være' })[word] ?? word);
      expect(pieces?.filter((p) => p.own).map((p) => p.text)).toEqual(own);
    });
  }
});

describe('"more … than" is not found where its "que" is not the comparison (break test, 18 Dec)', () => {
  // Unamuno and Maupassant: about a third of the Spanish places were "más de una vez que", "lo más terrible que hay",
  // "menos mal que", "más compleja de lo que": the card blanked "más" and a "que" that says no "than".
  const cases: [string, string, string, boolean][] = [
    ['es', 'más … que', 'Me ha dicho más de una vez que no quisiera morirse.', false],
    ['es', 'más … que', 'Le despierta lo más terrible que hay en el hombre.', false],
    ['es', 'más … que', 'La vida es mucho más compleja de lo que tú te figuras.', false],
    ['es', 'menos … que', 'Y menos mal que ese público no se ha dado cuenta.', false],
    ['es', 'menos … que', 'Estoy por lo menos persuadido de que carezco de eso.', false],
    ['es', 'más … que', 'La nada le parecía más pavorosa que el dolor.', true],
    ['es', 'menos … que', 'Me parece no menos difícil que él.', true],
    ['fr', 'plus … que', 'On n\'entendait plus rien dedans que le crépitement de l\'incendie.', false],
    ['fr', 'moins … que', 'Il devenait moins croyant depuis que la République tendait à la séparation.', false],
    ['fr', 'plus … que', 'Tu as l\'air plus vieux que ton âge.', true],
  ];
  for (const [language, name, sentence, found] of cases) {
    it(`${language} ${name} ${found ? 'is' : 'is not'} in “${sentence}”`, async () => {
      const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
      await loadPatterns(language);
      const pattern = patternNamed(language, name)!;
      expect(patternPiecesIn(sentence, language, row(language, pattern.shown, patternWords(pattern)), (word) => word) !== null).toBe(found);
    });
  }
});

describe('Chinese 對…… "to, toward" is not 對 "right" or 對門 "across the way" (Lu Xun, 18 Dec)', () => {
  it('is not found in 對麼 or 斜對門, and is in 對我說', async () => {
    const { patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
    await loadPatterns('zh');
    const pattern = patternNamed('zh', '對……')!;
    const saved = row('zh', pattern.shown, patternWords(pattern));
    expect(patternPiecesIn('吃人的事，對麼？', 'zh', saved, (word) => word)).toBeNull();
    expect(patternPiecesIn('早看見對門的王九媽在街上。', 'zh', saved, (word) => word)).toBeNull();
    expect(patternPiecesIn('他對我說了一句話。', 'zh', saved, (word) => word)?.filter((p) => p.own).map((p) => p.text)).toEqual(['對']);
  });
});
