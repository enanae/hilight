// @vitest-environment node
// Golden tests of the one same-word rule (RC1, src/text/word-key.ts): a real sample sentence per language, with the
// keys its tricky words are saved under. Every language of LANGUAGES (src/app/state.ts) has a row.
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../src/app/state';
import { normalizeWord, wordsOf } from '../src/text/tokenizer';
import { tableKey } from '../src/forms/table';
import { findByKey, keyVersion, sameWord, searchFold, spellingKeyOf, wordKeyOf, wordKeyWithMarks } from '../src/text/word-key';

interface Golden {
  sentence: string;
  /** Printed word → its key. */
  keys: [string, string][];
}

const NFD = (text: string) => text.normalize('NFD');

const GOLDEN: Record<string, Golden> = {
  en: { sentence: 'Don’t look now, said Mr. Dursley.', keys: [['Don’t', "don't"], ['Dursley', 'dursley']] },
  es: { sentence: '—¿Qué hora es? —preguntó Álvaro.', keys: [['Qué', 'qué'], ['Álvaro', 'álvaro']] },
  fr: { sentence: 'Aujourd’hui, maman est morte. L’eau était froide.', keys: [['Aujourd’hui', "aujourd'hui"], ['était', 'était']] },
  de: { sentence: 'Die STRASSE war leer, doch die Straße nach STRAẞBURG war voll.', keys: [['Straße', 'straße'], ['STRAẞBURG', 'straßburg'], ['STRASSE', 'strasse']] },
  it: { sentence: 'Nel mezzo del cammin di nostra vita, tra mezz’ora.', keys: [['mezz’ora', "mezz'ora"], ['Nel', 'nel']] },
  pt: { sentence: 'Não sei o que é a saudade, disse ela.', keys: [['Não', 'não'], [NFD('saudação'), 'saudação']] },
  ko: { sentence: '옛날 옛적에 호랑이가 살았어요.', keys: [['호랑이가', '호랑이가'], ['옛날', '옛날']] },
  ja: { sentence: '吾輩は猫である。名前はまだ無い。', keys: [['猫', '猫'], ['ＡＢＣ', 'ａｂｃ']] },
  zh: { sentence: '我们明天去北京看长城。', keys: [['北京', '北京'], ['Ａ', 'ａ']] },
  ar: {
    sentence: 'كَتَبَ الوَلَدُ الدَّرْسَ، ثُمَّ ذَهَبَ إلى المدرسة.',
    keys: [['كَتَبَ', 'كتب'], ['كتب', 'كتب'], ['الدَّرْسَ', 'الدرس'], ['إلى', 'إلى'], ['أَكَلَ', 'أكل'], ['آمَنَ', 'آمن'], ['هٰذا', 'هذا'], ['كـتـاب', 'كتاب']],
  },
  ru: { sentence: 'Молоко́ стои́т на столе́, а ёжик спит.', keys: [['Молоко́', 'молоко'], ['ёжик', 'ёжик'], ['чай', 'чай']] },
  hi: { sentence: 'मैं हिंदी सीख रहा हूँ।', keys: [['हिंदी', 'हिंदी'], ['हूँ', 'हूँ']] },
  th: { sentence: 'แม่ไปตลาดเมื่อวานนี้', keys: [['แม่', 'แม่'], ['ตลาด', 'ตลาด']] },
  vi: { sentence: NFD('Học sinh học bài ở trường.'), keys: [[NFD('Học'), 'học'], [NFD('trường'), 'trường']] },
  tr: { sentence: 'İnek ılık sütü içti, Işık ise İstanbul’a gitti.', keys: [['İnek', 'inek'], ['Işık', 'ışık'], ['İstanbul’a', "istanbul'a"]] },
  uk: { sentence: 'Кни́га лежи́ть на столі́, а м’яч їде.', keys: [['Кни́га', 'книга'], ['м’яч', "м'яч"], ['їде', 'їде']] },
  id: { sentence: 'Anak-anak membaca bukunya di Jum’at pagi.', keys: [['Anak-anak', 'anak-anak'], ['bukunya', 'bukunya'], ['Jum’at', "jum'at"]] },
  pl: { sentence: 'Łódź leży w centrum Polski.', keys: [['Łódź', 'łódź'], ['leży', 'leży']] },
  nl: { sentence: "’t Is mooi weer vandaag, zei 's morgens de man.", keys: [['’t', "'t"], ['Is', 'is']] },
  sv: { sentence: 'Det är en vacker dag i Göteborg.', keys: [['Göteborg', 'göteborg'], ['är', 'är']] },
  nb: { sentence: 'Blåbærsyltetøy er godt på brødskiva.', keys: [['Blåbærsyltetøy', 'blåbærsyltetøy'], ['på', 'på']] },
  da: { sentence: 'Øen ligger langt ude i havet.', keys: [['Øen', 'øen'], ['ude', 'ude']] },
  fi: { sentence: 'Hyvää päivää, mitä kuuluu?', keys: [['Hyvää', 'hyvää'], ['päivää', 'päivää']] },
};

/** Languages written with spaces, whose sample sentences split into the words listed without an analyser. */
const SPACED = new Set(['en', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'uk', 'vi', 'tr', 'id', 'pl', 'nl', 'sv', 'nb', 'da', 'fi', 'ar']);

describe('the same-word rule, per language', () => {
  it('has a sample for every language the app offers', () => {
    expect(Object.keys(GOLDEN).sort()).toEqual(LANGUAGES.map((l) => l.code).sort());
  });

  for (const [language, { sentence, keys }] of Object.entries(GOLDEN)) {
    it(`keys the tricky words of a ${language} sentence`, () => {
      for (const [printed, key] of keys) {
        expect(wordKeyOf(printed, language), printed).toBe(key);
        expect(normalizeWord(printed, language)).toBe(key);
        // A key is its own key.
        expect(wordKeyOf(key, language)).toBe(key);
      }
      if (SPACED.has(language)) {
        const words = wordsOf(sentence, language);
        for (const [printed, key] of keys) if (sentence.includes(printed)) expect(words, printed).toContain(key);
      }
    });
  }
});

describe('the rule in detail', () => {
  it('Arabic: vowel marks, superscript alef and tatweel go; hamza forms and alef variants stay', () => {
    expect(sameWord('كَتَبَ', 'كتب', 'ar')).toBe(true);
    expect(sameWord('أكل', 'اكل', 'ar')).toBe(false);
    expect(sameWord('على', 'علي', 'ar')).toBe(false);
    expect(wordKeyWithMarks('كَتَبَ', 'ar')).toBe('كَتَبَ');
    expect(tableKey('ar', 'كَتَبَ')).toBe('كتب');
  });

  it('Turkish lower case by its own rules; other languages take İ as i', () => {
    expect(wordKeyOf('IŞIK', 'tr')).toBe('ışık');
    expect(wordKeyOf('İstanbul', 'en')).toBe('istanbul');
    expect(wordKeyOf('I', 'en')).toBe('i');
  });

  it('German: ẞ is ß, STRASSE stays apart from Straße in the key and meets it in search', () => {
    expect(sameWord('STRAẞE', 'Straße', 'de')).toBe(true);
    expect(sameWord('STRASSE', 'Straße', 'de')).toBe(false);
    expect(searchFold('STRASSE', 'de')).toBe(searchFold('Straße', 'de'));
  });

  it('keeps the capital of a dictionary form in its spelling key, but not a noun\'s where every noun has one (R21)', () => {
    expect(spellingKeyOf('Madrid', 'es')).toBe('Madrid');
    // German Büffel and büffel are one word: a noun's dictionary form is saved as its key, as the word met is.
    expect(spellingKeyOf('Haus', 'de')).toBe('haus');
    expect(spellingKeyOf('Büffel', 'de-AT')).toBe('büffel');
    expect(keyVersion('de')).toBeGreaterThan(keyVersion('es'));
    expect(spellingKeyOf('كَتَبَ', 'ar')).toBe('كتب');
    expect(spellingKeyOf(NFD('trường'), 'vi')).toBe('trường');
  });

  it('search folds accents and the letters a keyboard may lack', () => {
    expect(searchFold('Łódź', 'pl')).toBe('lodz');
    expect(searchFold('blåbærsyltetøy', 'nb')).toBe('blabaersyltetoy');
    expect(searchFold('كَتَبَ', 'ar')).toBe('كتب');
  });

  it('finds a word in printed text by its key, as offsets in the text', () => {
    const text = 'ثُمَّ كَتَبَ الوَلَدُ';
    const found = findByKey(text, 'كتب', 'ar')!;
    expect(text.slice(found.start, found.end)).toBe('كَتَبَ');
    const turkish = 'Dün İnek geldi.';
    const inek = findByKey(turkish, 'inek', 'tr')!;
    expect(turkish.slice(inek.start, inek.end)).toBe('İnek');
    expect(findByKey('Hallo Welt', 'katze', 'de')).toBeNull();
  });
});
