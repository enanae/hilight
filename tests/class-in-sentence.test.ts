// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { ADJECTIVE_BEFORE_VERB, AFTER_ARTICLE, BEFORE_NOUN, NOT_A_VERB, NOUN_OR_NUMBER, classFromWordBefore, usualClass } from '../src/text/degree-words';
import { ANY_BUT_VERB } from '../src/text/verb-or-noun';
import { loadGrammarLists } from '../src/text/grammar-lists';
import { fittingSense, type SenseLine } from '../src/dictionary/sense-fit';

describe('a word read by the class it nearly always has, where no translation chooses (round 18)', () => {
  it('counts English words used nearly always as one class', () => {
    expect(usualClass('dress', 'en')).toBe('noun');
    expect(usualClass('playing', 'en')).toBe('verb');
    expect(usualClass('little', 'en')).toBe('adjective');
    expect(usualClass('work', 'en')).toBeUndefined(); // as often a verb as a noun
  });

  it('gives an English word its usual class when the word before says nothing', () => {
    expect(classInSentence('This ', 'en', 'dress')).toBe('noun');
    expect(classInSentence('when my brother is busy ', 'en', 'playing')).toBe('verb');
    // The word before still comes first: after "to" a verb.
    expect(classInSentence('is deliberately used to ', 'en', 'present')).toBe('verb');
    expect(classInSentence('they gave it to ', 'en', 'people')).toBe('noun');
    // Before another ordinary word it is an adjective, where it has one.
    expect(classInSentence('joined ', 'en', 'annual', ' contest')).toBeUndefined();
    expect(classInSentence('from a ', 'en', 'caring', ' listener')).toBe(BEFORE_NOUN);
    // A word that is nearly always a noun stays one there.
    expect(classInSentence('returned the ', 'en', 'money', ' belonging')).toBe(AFTER_ARTICLE);
    expect(classInSentence('ran the ', 'en', 'criminal', ' and')).toBe(AFTER_ARTICLE);
    expect(classInSentence('I want to ', 'en', 'dress')).toBe('verb');
  });

  it('leaves the end of a joined word, and a verb after a preposition, to the dictionary', () => {
    expect(classInSentence('adult learners reach native-', 'en', 'like')).toBeUndefined();
    expect(classInSentence('native-like levels of ', 'en', 'use')).toBeUndefined();
  });

  it('reads a word between an article and its noun as an adjective or a number, else a noun (en ny trend)', () => {
    const senses = (...parts: string[]): SenseLine[] => parts.map((partOfSpeech) => ({ partOfSpeech, text: partOfSpeech }));
    expect(classInSentence('udvælger vi en begivenhed, en ', 'da', 'ny', ' trend')).toBe(BEFORE_NOUN);
    expect(classInSentence('på ', 'sv', 'rätt', ' väg')).toBe(BEFORE_NOUN);
    expect(classInSentence('лоб весь в ', 'ru', 'красном', ' песке')).toBe(BEFORE_NOUN);
    expect(classInSentence('był w ', 'pl', 'chorym', ' sercu')).toBe(BEFORE_NOUN);
    // The end of the clause: no word of its own class follows.
    expect(classInSentence('дело в ', 'ru', 'красном', '.')).toBe(AFTER_ARTICLE);
    expect(classInSentence('fabrikken betalte en ', 'da', 'ringe', ' løn')).toBe(BEFORE_NOUN);
    expect(fittingSense(senses('Noun', 'Adjective'), null, BEFORE_NOUN)).toBe(1);
    expect(fittingSense(senses('Noun', 'Numeral'), null, BEFORE_NOUN)).toBe(1);
    expect(fittingSense(senses('Verb', 'Noun'), null, BEFORE_NOUN)).toBe(1);
  });

  it('reads the few adjectives that stand before their noun in French, Spanish, Italian and Portuguese (une bonne idée)', () => {
    expect(classInSentence("C'est une ", 'fr', 'bonne', ' idée')).toBe(BEFORE_NOUN);
    expect(classInSentence('Tuvo una ', 'es', 'buena', ' idea')).toBe(BEFORE_NOUN);
    expect(classInSentence('È un ', 'it', 'buon', ' amico')).toBe(BEFORE_NOUN);
    expect(classInSentence('Foi uma ', 'pt', 'boa', ' ideia')).toBe(BEFORE_NOUN);
    // Any other word there is the noun, with its adjective after it (una casa blanca), and so is a listed word the sentence ends with.
    expect(classInSentence('Vive en una ', 'es', 'casa', ' blanca')).not.toBe(BEFORE_NOUN);
    expect(classInSentence("C'est la ", 'fr', 'bonne', '.')).not.toBe(BEFORE_NOUN);
  });

  it('reads a participle after a helping verb as a verb in Italian and French (si è formata)', () => {
    expect(classInSentence('Si è ', 'it', 'formata', ' una goccia')).toBe('verb');
    expect(classInSentence('Non ha ', 'it', 'passato', " l'esame")).toBe('verb');
    expect(classInSentence('Il a ', 'fr', 'élevé', ' trois enfants')).toBe('verb');
    expect(classInSentence("Le temps s'est ", 'fr', 'couvert')).toBe('verb');
    // After "to be" alone, only of verbs that make their past with it.
    expect(classInSentence('La donna è ', 'it', 'entrata', ' in casa')).toBe('verb');
    expect(classInSentence('Elle est ', 'fr', 'partie')).toBe('verb');
    expect(classInSentence('Elle est vite ', 'fr', 'partie')).toBe('verb');
    expect(classInSentence('È già ', 'it', 'partita')).toBe('verb');
    expect(classInSentence('Cosa è ', 'it', 'successo')).toBe('verb');
    expect(classInSentence('La lattina è stata ', 'it', 'schiacciata')).toBe('verb');
  });

  it('does not read as a verb a noun after "to have", or a word after "there are" or "to be" alone', () => {
    expect(classInSentence('Lui ha ', 'it', 'torto')).toBe(AFTER_ARTICLE);
    expect(classInSentence('Ci sono ', 'it', 'molti', ' libri')).toBeUndefined();
    expect(classInSentence('Il film è ', 'it', 'finito')).toBe(ADJECTIVE_BEFORE_VERB);
    expect(classInSentence('Il a ', 'fr', 'envie', ' de partir')).toBe(AFTER_ARTICLE);
    expect(classInSentence('Nous sommes ', 'fr', 'surpris')).toBe(ADJECTIVE_BEFORE_VERB);
  });

  it('does not make an adjective a noun after an article (the biggest hair)', () => {
    expect(classFromWordBefore('Cathy has the ', 'en', false, 'biggest')).toBeUndefined();
    expect(classFromWordBefore('Cathy has the ', 'en', false, 'hair')).toBe(AFTER_ARTICLE);
  });

  it('leaves a book read with a translation to the translation', () => {
    expect(classInSentence('', 'es', 'vestido')).toBeUndefined();
  });

  it('then picks the first sense of that class', () => {
    const senses: SenseLine[] = [
      { text: 'To prepare (oneself); to make ready.', partOfSpeech: 'Verb' } as SenseLine,
      { text: 'An item of clothing worn by women.', partOfSpeech: 'Noun' } as SenseLine,
    ];
    expect(fittingSense(senses, null, classInSentence('This ', 'en', 'dress'))).toBe(1);
  });
});

describe('an Arabic word with the article al- (sprint 2, 15 Dec 2026)', () => {
  it('is a noun or an adjective, also after a joined preposition or "and"', () => {
    expect(classInSentence('يرتفع ', 'ar', 'الطلب')).toBe('noun or adjective');
    expect(classInSentence('الاحتياطات ', 'ar', 'الاكبر')).toBe('adjective, else noun');
    expect(classInSentence('', 'ar', 'وبالتالي')).toBe('noun or adjective');
    expect(classInSentence('', 'ar', 'للطاقة')).toBe('noun or adjective');
    // Right after its noun with the article, after a plural with a pronoun, or after "not", it describes that noun.
    expect(classInSentence('خلف القبعة غير ', 'ar', 'العملية')).toBe('adjective, else noun');
    expect(classInSentence('ذات الحافة ', 'ar', 'العريضة')).toBe('adjective, else noun');
    expect(classInSentence('عن تصميماتهم ', 'ar', 'اللافتة')).toBe('adjective, else noun');
    expect(classInSentence('تصميماتهم اللافتة ', 'ar', 'للنظر')).toBe('noun or adjective');
    expect(classInSentence('للتخفيف من ', 'ar', 'أثر')).toBe('noun, adjective or adverb');
    expect(classInSentence('يمكن أن ', 'ar', 'أثر')).toBeUndefined();
    expect(classInSentence('التي ', 'ar', 'العملية')).toBe('noun or adjective');
    expect(classInSentence('قال ', 'ar', 'الرئيس')).toBe('noun or adjective');
  });

  it('is not read so where ال starts a word with no article', () => {
    expect(classInSentence('', 'ar', 'الذي')).not.toBe('noun or adjective');
    expect(classInSentence('', 'ar', 'إلى')).not.toBe('noun or adjective');
    expect(classInSentence('', 'ar', 'طلب')).not.toBe('noun or adjective');
  });

  it('shows the noun sense before the verb sense the page lists first', () => {
    const talab: SenseLine[] = [
      { partOfSpeech: 'Verb', text: 'to set out, to get underway' },
      { partOfSpeech: 'Noun', text: 'demand, request' },
    ];
    expect(fittingSense(talab, null, classInSentence('يرتفع ', 'ar', 'الطلب'))).toBe(1);
  });
});

it('an Arabic word printed with a tanween is no verb', () => {
  for (const word of ['شعورًا', 'شعوراً', 'معلمةٌ', 'بصوتٍ', 'هدًى']) expect(classInSentence('', 'ar', word), word).toBe('noun, adjective or adverb');
  expect(classInSentence('', 'ar', 'شعروا')).toBeUndefined();
});

describe('a number after a preposition or "the"', () => {
  const dos: SenseLine[] = [
    { text: 'two', partOfSpeech: 'Numeral' },
    { text: 'dung, excrement', partOfSpeech: 'Noun' },
  ];

  it('is read as the number, not only as a noun (con dos minaretes)', () => {
    expect(fittingSense(dos, null, NOUN_OR_NUMBER)).toBe(0);
    expect(fittingSense(dos, null, AFTER_ARTICLE)).toBe(1);
  });

  it('may stand there in Spanish, French, Italian and Portuguese, but not after "a"', async () => {
    await Promise.all(['es', 'fr', 'it', 'pt'].map(loadGrammarLists));
    expect(classFromWordBefore('Vive con ', 'es', false, 'dos', ' perros.')).toBe(NOUN_OR_NUMBER);
    expect(classFromWordBefore('El ', 'es', false, 'dos', ' de mayo')).toBe(NOUN_OR_NUMBER);
    expect(classFromWordBefore('Il ne reste pas un ', 'fr', false, 'cent', '.')).toBe(AFTER_ARTICLE);
  });

  it('keeps the winds of Italian "i venti"', async () => {
    await loadGrammarLists('it');
    expect(classFromWordBefore('I ', 'it', false, 'venti', ' soffiano forte.')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Il ', 'it', false, 'venti', ' maggio')).toBe(NOUN_OR_NUMBER);
  });

  it('keeps a noun in the languages that read a number by the noun after it (Swedish "om sex")', async () => {
    await loadGrammarLists('sv');
    expect(classFromWordBefore('De pratar om ', 'sv', false, 'sex', '.')).not.toBe(NOUN_OR_NUMBER);
  });

  it('reads Norwegian "et tre" as a tree, and "tre barn" as three', async () => {
    await loadGrammarLists('nb');
    expect(classFromWordBefore('Under et ', 'nb', false, 'tre', ' sitter en rev.')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Fuglen bor i et stort ', 'nb', false, 'tre', ' ved elva.')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Et hus med ', 'nb', false, 'tre', ' rom')).not.toBe(AFTER_ARTICLE);
  });
});

describe('a word after an article that may also be a pronoun', () => {
  const read = (language: string, before: string, word: string, after: string) => classInSentence(before, language, word, after);

  it('is a noun in French and Italian unless the words before put a verb there (la porte, il la porte)', async () => {
    await Promise.all(['fr', 'it'].map(loadGrammarLists));
    expect(read('fr', 'La ', 'porte', ' est fermée.')).toBe(NOUN_OR_NUMBER);
    expect(read('fr', 'Il regarde la ', 'montre', '.')).toBe(NOUN_OR_NUMBER);
    expect(read('fr', "Il demande l'", 'aide', ' de son père.')).toBe(NOUN_OR_NUMBER);
    expect(read('fr', 'Il la ', 'porte', ' sur son dos.')).toBeUndefined();
    expect(read('fr', 'Elle ne les ', 'marque', ' pas.')).toBeUndefined();
    expect(read('fr', "Il l’", 'aide', ' beaucoup.')).toBeUndefined();
    expect(read('it', 'La ', 'porta', ' è chiusa.')).toBe(NOUN_OR_NUMBER);
    expect(read('fr', "J'ai lu les ", 'marques', ' de ses pas.')).toBe(NOUN_OR_NUMBER);
    expect(read('fr', 'Il part sans le ', 'savoir', '.')).toBeUndefined();
    expect(read('it', 'Una donna che la ', 'porta', ' via.')).toBeUndefined();
    expect(read('it', 'Gli ', 'piace', ' il mare.')).toBeUndefined();
    expect(read('it', 'Gli ', 'studi', '.')).toBe(NOUN_OR_NUMBER);
  });

  it('is only no verb before an ordinary word, which it may describe (la vecchia nave)', async () => {
    await Promise.all(['fr', 'it', 'es'].map(loadGrammarLists));
    expect(read('fr', 'Pendant la ', 'seconde', ' Guerre mondiale.')).toBe(NOT_A_VERB);
    expect(read('it', 'Vide le ', 'vecchie', ' navi.')).toBe(NOT_A_VERB);
    expect(read('es', 'Uno de los ', 'viejos', ' barcos.')).toBe(NOT_A_VERB);
  });

  it('is a noun in Spanish and Portuguese only after a preposition (de la llama, but La llama)', async () => {
    await Promise.all(['es', 'pt'].map(loadGrammarLists));
    expect(read('es', 'El calor de la ', 'llama', '.')).toBe(NOUN_OR_NUMBER);
    expect(read('es', 'La ', 'llama', ' cada noche.')).toBeUndefined();
    expect(read('es', 'El resto de la ', 'Unión', ' Europea.')).toBe(ANY_BUT_VERB); // a name: its senses keep their order
    expect(read('pt', 'Falou com a ', 'conta', ' na mão.')).toBe(NOUN_OR_NUMBER);
  });
});
