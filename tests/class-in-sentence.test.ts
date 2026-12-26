// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { AFTER_ARTICLE, BEFORE_NOUN, classFromWordBefore, usualClass } from '../src/text/degree-words';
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

describe('a number after a preposition or an article', () => {
  const dos: SenseLine[] = [
    { text: 'two', partOfSpeech: 'Numeral' },
    { text: 'dung, excrement', partOfSpeech: 'Noun' },
  ];

  it('is read as the number, not only as a noun (con dos minaretes)', () => {
    expect(fittingSense(dos, null, AFTER_ARTICLE)).toBe(0);
  });

  it('is still a noun where an analyser calls it one', () => {
    expect(fittingSense(dos, null, 'Noun')).toBe(1);
  });
});
